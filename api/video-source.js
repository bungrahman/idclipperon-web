// Tiket download YouTube: browser stream LANGSUNG dari downloader VPS,
// bukan lewat function ini (hindari timeout & bandwidth Vercel).
// Token downloader hanya ada di env server, tidak pernah sampai browser.
import { checkToken, methodGuard, readJsonBody } from './_lib.js'

const YT_HOSTS = new Set(['youtube.com', 'www.youtube.com', 'm.youtube.com', 'music.youtube.com',
  'youtu.be', 'www.youtu.be', 'youtube-nocookie.com', 'www.youtube-nocookie.com'])

export default async function handler(req, res) {
  if (!methodGuard(req, res)) return
  if (!checkToken(req, res)) return
  const body = readJsonBody(req, res, 8192)
  if (!body) return
  let url
  try { url = new URL(String(body.url || '').trim()) } catch { url = null }
  if (!url || !['http:', 'https:'].includes(url.protocol) || !YT_HOSTS.has(url.hostname.toLowerCase())) {
    return res.status(400).json({ error: 'Hanya URL YouTube yang didukung saat ini.' })
  }
  const base = (process.env.DOWNLOADER_URL || '').trim().replace(/\/$/, '')
  const token = (process.env.DOWNLOADER_TOKEN || '').trim()
  if (!base || !token) {
    return res.status(503).json({
      code: 'downloader_not_configured',
      error: 'Fitur ambil dari YouTube belum terhubung ke server download. Pakai Upload File dulu ya.',
    })
  }
  try {
    const resp = await fetch(`${base}/ticket`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ url: url.toString() }),
      signal: AbortSignal.timeout(55_000),
    })
    const data = await resp.json().catch(() => ({}))
    if (!resp.ok) {
      return res.status(resp.status === 401 ? 503 : resp.status).json({
        error: resp.status === 401
          ? 'Server download menolak token. Cek DOWNLOADER_TOKEN di Vercel.'
          : (data.error || 'Server download gagal memproses URL.'),
      })
    }
    return res.status(200).json({
      streamUrl: `${base}/stream/${data.ticket}`,
      title: data.title, duration: data.duration, size: data.size, height: data.height,
    })
  } catch {
    return res.status(503).json({
      code: 'downloader_unreachable',
      error: 'Server download tidak bisa dihubungi. Pakai Upload File dulu ya.',
    })
  }
}
