# IDClipperOn Downloader (VPS)

Pipa streaming YouTube: yt-dlp + bgutil PO-token provider, format tunggal
progresif maks 720p, video TIDAK disimpan di disk (stream stdout -> browser).
Maks 3 download barengan, maks durasi 2 jam, maks 2 GB, tiket sekali pakai
5 menit, token bersama hanya antara Vercel dan downloader.

## Install (terminal aaPanel)
```bash
curl -fsSL https://raw.githubusercontent.com/bungrahman/idclipperon-web/main/downloader/install.sh | bash
```
Script menampilkan DOWNLOADER_TOKEN sekali di akhir: salin ke env Vercel
(DOWNLOADER_URL=https://dl.appku.qzz.io + DOWNLOADER_TOKEN=...), lalu Redeploy.
Jangan kirim token itu ke chat/siapa pun.

## Pintu publik dl.appku.qzz.io -> 127.0.0.1:8787
Pilih satu:
- **Cloudflare Tunnel** (tanpa buka port): DNS otomatis dibuat tunnel;
  public hostname `dl.appku.qzz.io` -> `http://localhost:8787`.
- **aaPanel reverse proxy**: DNS A record `dl` -> IP VPS, buat site
  dl.appku.qzz.io + SSL Let's Encrypt, Reverse Proxy ke http://127.0.0.1:8787.
  Di konfigurasi proxy tambahkan `proxy_buffering off;` dan
  `proxy_read_timeout 3600s;` agar streaming tidak ditahan/dipotong.

Tes: `curl https://dl.appku.qzz.io/health`

Update: jalankan perintah install lagi (token lama dipertahankan).
Log: `docker compose -f /opt/idclipperon-downloader/docker-compose.yml logs`
