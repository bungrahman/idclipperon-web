# IDClipperOn Web v1 — GitHub + Vercel + Browser

Arsitektur: frontend Vite/React statis di Vercel, API route serverless tipis di `/api`,
dan semua kerja media (ekstrak audio, potong klip, bakar caption) jalan **di browser pengguna**
pakai WebCodecs + Canvas + Mediabunny. Tidak ada server FFmpeg, tidak ada VPS.

Alur: upload file -> browser ekstrak audio opus mono 24kbps per chunk 8 menit (~1,44MB,
base64 ~1,92MB, aman di bawah limit body Vercel ~4,5MB) -> `/api/transcribe` meneruskan ke
Groq Whisper pakai API key pengguna (BYOK) -> `/api/analyze` minta rencana klip ke Groq/Gemini
(BYOK) -> browser memotong klip + membakar caption -> unduh MP4. Riwayat klip tersimpan di
IndexedDB browser (maks 30), settings/API key di localStorage browser. Server tidak menyimpan
API key, license key, video, atau hasil klip.

## Deploy ke Vercel dari GitHub

1. Push folder ini ke repo GitHub (branch apa pun).
2. Di vercel.com: **Add New > Project > Import** repo tersebut.
3. Root Directory: biarkan root repo (jangan diubah ke `frontend`, karena `/api` ada di root).
   Build command dan output directory sudah diatur di `vercel.json`
   (`cd frontend && npm ci && npm run build`, output `frontend/dist`). Framework preset: Other.
4. Environment Variables (opsional, lihat `.env.example`):
   - `APP_ACCESS_TOKEN` — isi token acak panjang kalau aplikasi mau dikunci token.
   - `LICENSE_REQUIRED=1` — kalau mau wajib aktivasi lisensi EDD (server appku.qzz.io).
5. Deploy. Selesai, tidak ada langkah lain.

Catatan: Vercel **Hobby gratis hanya untuk penggunaan non-komersial**. Kalau IDClipperOn Web
dijual/dipakai komersial, naik ke Vercel Pro atau pindah hosting statis+functions lain
(mis. Cloudflare Pages/Workers) — kode `/api` plain JS, porting-nya kecil.

## Batasan jujur v1

- **Upload file saja.** Tempel URL YouTube/TikTok tidak ikut v1 (butuh worker yt-dlp terpisah,
  fase 2 opsional). UI tidak menjanjikan fitur itu.
- **Browser harus mendukung WebCodecs**: Chrome/Edge terbaru paling aman. Safari/Firefox
  dukungan H.264 encode-nya terbatas; aplikasi menampilkan peringatan, bukan gagal diam-diam.
  Encode dicoba hardware dulu, fallback software otomatis.
- File sumber yang codec-nya tidak bisa di-decode browser (mis. HEVC di sebagian browser,
  MKV dengan codec aneh) akan ditolak dengan pesan jelas. MP4 H.264 + AAC paling aman.
- Video maks 60 menit (batas UI), output maks 720p (landscape) / 720x1280 (portrait 9:16).
- Transkripsi/analisis memakai kuota API key pengguna sendiri (Groq gratis ada batas harian).
- Riwayat hanya di browser itu; ganti perangkat/hapus data browser = riwayat hilang.
- Background music dan overlay green-screen versi desktop tidak ikut v1.

## Struktur

- `frontend/` — aplikasi React/Vite (`src/mediaBrowser.js` mesin media browser,
  `src/captionBurn.js` bakar caption ulang, `src/historyStore.js` riwayat IndexedDB)
- `api/` — Vercel Functions: `transcribe.js`, `analyze.js`, `license.js`, `health.js`
- `vercel.json` — build + rewrite SPA
