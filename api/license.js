import { checkToken, methodGuard, readJsonBody } from './_lib.js'

// Cek lisensi ke server EDD yang sudah ada. Key tidak pernah dikembalikan/di-log.
export default async function handler(req, res) {
  if (!methodGuard(req, res) || !checkToken(req, res)) return
  const body = readJsonBody(req, res, 10_000)
  if (!body) return
  const key = typeof body.key === 'string' ? body.key.trim() : ''
  if (!key) return res.status(400).json({ error: 'License key kosong.' })
  try {
    const form = new URLSearchParams({
      edd_action: 'activate_license', item_id: '269', license: key, url: 'idclipperon-web',
    })
    const resp = await fetch('https://appku.qzz.io/eddtest.php', { method: 'POST', body: form })
    const text = await resp.text()
    let data = null
    try { data = JSON.parse(text) } catch { /* server lisensi bermasalah */ }
    if (!data) return res.status(502).json({ error: 'Server lisensi tidak merespons dengan benar.' })
    if (data.license === 'valid') return res.status(200).json({ valid: true })
    return res.status(200).json({ valid: false, error: data.error || data.message || 'Lisensi tidak valid.' })
  } catch {
    return res.status(502).json({ error: 'Tidak bisa menghubungi server lisensi.' })
  }
}
