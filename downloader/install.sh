#!/usr/bin/env bash
# Install IDClipperOn downloader di VPS (aaPanel terminal). Idempoten, tidak menyentuh container lain.
set -euo pipefail
DIR="${INSTALL_DIR:-/opt/idclipperon-downloader}"
REPO_TARBALL="https://codeload.github.com/bungrahman/idclipperon-web/tar.gz/refs/heads/main"
command -v docker >/dev/null || { echo "Docker belum ada. Install Docker dulu lewat aaPanel > Docker."; exit 1; }
docker compose version >/dev/null 2>&1 || { echo "Docker Compose plugin belum ada."; exit 1; }
mkdir -p "$DIR"
TMP="$(mktemp -d)"; trap 'rm -rf "$TMP"' EXIT
echo "Mengunduh downloader..."
curl -fsSL "$REPO_TARBALL" | tar -xz -C "$TMP" --strip-components=2 idclipperon-web-main/downloader
# salin file, JANGAN timpa .env yang sudah ada (token lama tetap berlaku)
for f in "$TMP"/*; do [ "$(basename "$f")" = ".env" ] || cp -f "$f" "$DIR/"; done
cd "$DIR"
if [ ! -f .env ] || ! grep -q '^DOWNLOADER_TOKEN=.\{16,\}' .env; then
  TOKEN="$(openssl rand -hex 32 2>/dev/null || head -c 32 /dev/urandom | od -An -tx1 | tr -d ' \n')"
  printf 'DOWNLOADER_TOKEN=%s\nAPP_ORIGIN=https://idclipperon-web.vercel.app\n' "$TOKEN" > .env
  chmod 600 .env
  NEW_TOKEN=1
else
  TOKEN="$(grep '^DOWNLOADER_TOKEN=' .env | cut -d= -f2-)"
  NEW_TOKEN=0
fi
echo "Build & start container (n8n/LiteLLM tidak disentuh)..."
docker compose up -d --build
echo "Menunggu health..."
for i in $(seq 1 30); do
  curl -fs http://127.0.0.1:8787/health >/dev/null 2>&1 && break
  sleep 2
  [ "$i" = 30 ] && { echo "Health belum OK, cek: docker compose -f $DIR/docker-compose.yml logs"; exit 1; }
done
echo ""
echo "================================================================"
echo "DOWNLOADER HIDUP di 127.0.0.1:8787"
echo ""
echo "1) Isi env ini di Vercel (project idclipperon-web > Settings > Environment Variables), lalu Redeploy:"
echo "   DOWNLOADER_URL=https://dl.appku.qzz.io"
echo "   DOWNLOADER_TOKEN=$TOKEN"
[ "$NEW_TOKEN" = 0 ] && echo "   (token lama, tidak berubah)"
echo ""
echo "2) Buat pintu publik https://dl.appku.qzz.io -> 127.0.0.1:8787, pilih satu:"
echo "   a. Cloudflare Tunnel: public hostname dl.appku.qzz.io -> http://localhost:8787"
echo "   b. aaPanel: Website > Add site dl.appku.qzz.io, SSL Let's Encrypt,"
echo "      lalu Reverse Proxy ke http://127.0.0.1:8787 (DNS A record dl -> IP VPS ini)"
echo ""
echo "3) Tes: curl https://dl.appku.qzz.io/health"
echo "================================================================"
