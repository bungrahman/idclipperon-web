#!/usr/bin/env python3
"""IDClipperOn downloader: pipa streaming YouTube, TANPA menyimpan video.
yt-dlp menulis ke stdout, server meneruskan chunk ke browser. Tidak ada file video di disk."""
import json, os, re, secrets, subprocess, threading, time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlparse

TOKEN = os.environ.get("DOWNLOADER_TOKEN", "").strip()
PORT = int(os.environ.get("PORT", "8787"))
APP_ORIGIN = os.environ.get("APP_ORIGIN", "https://idclipperon-web.vercel.app").strip()
MAX_CONCURRENT = int(os.environ.get("MAX_CONCURRENT", "3"))
MAX_DURATION = int(os.environ.get("MAX_DURATION_SECONDS", "7200"))   # 2 jam
MAX_BYTES = int(os.environ.get("MAX_BYTES", str(2 * 1024**3)))       # 2 GB
POT_URL = os.environ.get("POT_PROVIDER_URL", "http://pot-provider:4416").strip()
EXTRA = os.environ.get("YTDLP_EXTRA_ARGS", "").split()  # kosong di produksi
TICKET_TTL = 300
YT_HOSTS = {"youtube.com", "www.youtube.com", "m.youtube.com", "music.youtube.com", "youtu.be", "www.youtu.be", "youtube-nocookie.com", "www.youtube-nocookie.com"}
sem = threading.BoundedSemaphore(MAX_CONCURRENT)
tickets, lock = {}, threading.Lock()

def ytdlp_args():
    args = ["yt-dlp", "--no-playlist", "--no-cache-dir", "--no-warnings", "--socket-timeout", "30"] + EXTRA
    if POT_URL:
        args += ["--extractor-args", f"youtubepot-bgutilhttp:base_url={POT_URL}"]
    return args

def valid_yt(url):
    try:
        u = urlparse(url)
        return u.scheme in ("http", "https") and (u.hostname or "").lower() in YT_HOSTS
    except Exception:
        return False

def probe(url):
    cmd = ytdlp_args() + ["-J", "-f", "b[height<=720]/b", url]
    p = subprocess.run(cmd, capture_output=True, text=True, timeout=120)
    if p.returncode != 0:
        tail = (p.stderr or "").strip().splitlines()[-1:] or ["yt-dlp gagal"]
        raise ValueError(tail[0][:300])
    info = json.loads(p.stdout)
    if info.get("is_live"):
        raise ValueError("Live stream tidak didukung.")
    dur = info.get("duration") or 0
    if dur > MAX_DURATION:
        raise ValueError(f"Video lebih dari {MAX_DURATION//3600} jam, ditolak.")
    fmt = info
    if fmt.get("acodec") in (None, "none") or fmt.get("vcodec") in (None, "none"):
        raise ValueError("Format tunggal video+audio tidak tersedia untuk video ini.")
    size = fmt.get("filesize") or fmt.get("filesize_approx") or 0
    size_exact = fmt.get("filesize") or 0  # approx TIDAK boleh jadi Content-Length
    if size and size > MAX_BYTES:
        raise ValueError("Video terlalu besar (maks 2 GB).")
    return {"title": (info.get("title") or "video")[:200], "duration": dur,
            "format_id": str(fmt.get("format_id")), "size": size, "size_exact": size_exact,
            "ext": fmt.get("ext") or "mp4", "height": fmt.get("height")}

class H(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"
    def log_message(self, *a):  # log minimal: tanpa URL/path lengkap
        pass
    def cors(self):
        origin = self.headers.get("Origin", "")
        if origin == APP_ORIGIN:
            self.send_header("Access-Control-Allow-Origin", origin)
            self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
            self.send_header("Access-Control-Allow-Headers", "Content-Type, Authorization")
            self.send_header("Access-Control-Expose-Headers", "Content-Length, Content-Disposition, X-Video-Title")
    def send_json(self, code, obj):
        body = json.dumps(obj).encode()
        self.send_response(code); self.cors()
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body))); self.end_headers()
        self.wfile.write(body)
    def do_OPTIONS(self):
        self.send_response(204); self.cors(); self.send_header("Content-Length", "0"); self.end_headers()
    def do_GET(self):
        path = urlparse(self.path).path
        if path == "/health":
            return self.send_json(200, {"status": "ok", "service": "idclipperon-downloader"})
        m = re.fullmatch(r"/stream/([A-Za-z0-9_-]{20,})", path)
        if m:
            return self.stream(m.group(1))
        self.send_json(404, {"error": "Tidak ditemukan."})
    def do_POST(self):
        if urlparse(self.path).path != "/ticket":
            return self.send_json(404, {"error": "Tidak ditemukan."})
        if not TOKEN or self.headers.get("Authorization", "") != f"Bearer {TOKEN}":
            return self.send_json(401, {"error": "Token tidak valid."})
        try:
            body = json.loads(self.rfile.read(min(int(self.headers.get("Content-Length", 0)), 8192)) or b"{}")
        except Exception:
            return self.send_json(400, {"error": "Body tidak valid."})
        url = str(body.get("url", "")).strip()
        if not valid_yt(url):
            return self.send_json(400, {"error": "Hanya URL YouTube yang didukung."})
        try:
            meta = probe(url)
        except subprocess.TimeoutExpired:
            return self.send_json(504, {"error": "YouTube lama merespons, coba lagi."})
        except ValueError as e:
            return self.send_json(422, {"error": str(e)})
        ticket = secrets.token_urlsafe(32)
        with lock:
            now = time.time()
            for k in [k for k, v in tickets.items() if v["exp"] < now]:
                del tickets[k]
            tickets[ticket] = {"url": url, "exp": now + TICKET_TTL, **meta}
        self.send_json(200, {"ticket": ticket, "expires_in": TICKET_TTL,
                             "title": meta["title"], "duration": meta["duration"],
                             "size": meta["size"], "height": meta["height"]})
    def stream(self, ticket):
        with lock:
            item = tickets.pop(ticket, None)  # sekali pakai
        if not item or item["exp"] < time.time():
            return self.send_json(410, {"error": "Tiket kedaluwarsa, ambil ulang dari aplikasi."})
        if not sem.acquire(blocking=False):
            return self.send_json(429, {"error": "Downloader lagi penuh (3 video barengan), coba lagi sebentar."})
        proc = None
        try:
            cmd = ytdlp_args() + ["-f", item["format_id"], "-o", "-", item["url"]]
            proc = subprocess.Popen(cmd, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL)
            first = proc.stdout.read(262144)
            if not first:
                return self.send_json(502, {"error": "Download dari YouTube gagal (mungkin kena bot-check). Coba lagi."})
            self.send_response(200); self.cors()
            self.send_header("Content-Type", "video/mp4" if item["ext"] == "mp4" else "application/octet-stream")
            if item.get("size_exact"):
                self.send_header("Content-Length", str(item["size_exact"]))
            self.send_header("Connection", "close")
            self.send_header("Cache-Control", "no-store")
            self.end_headers()
            sent = 0
            chunk = first
            while chunk:
                sent += len(chunk)
                if sent > MAX_BYTES:
                    break
                self.wfile.write(chunk)
                chunk = proc.stdout.read(262144)
        except (BrokenPipeError, ConnectionResetError):
            pass
        finally:
            if proc and proc.poll() is None:
                proc.kill()
            sem.release()

if __name__ == "__main__":
    if not TOKEN:
        raise SystemExit("DOWNLOADER_TOKEN wajib diisi")
    print(f"idclipperon-downloader listen :{PORT}", flush=True)
    ThreadingHTTPServer(("0.0.0.0", PORT), H).serve_forever()
