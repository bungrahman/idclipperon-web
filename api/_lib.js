// Helper bersama API route. API key BYOK tidak pernah di-log/disimpan.
export function checkToken(req, res) {
  const expected = (process.env.APP_ACCESS_TOKEN || '').trim()
  if (!expected) return true
  const given = req.headers['x-app-token'] || ''
  if (given !== expected) {
    res.status(401).json({ error: 'Token akses tidak valid.' })
    return false
  }
  return true
}

export function readJsonBody(req, res, maxBytes = 4_200_000) {
  const len = Number(req.headers['content-length'] || 0)
  if (len > maxBytes) {
    res.status(413).json({ error: 'Payload terlalu besar.' })
    return null
  }
  if (!req.body || typeof req.body !== 'object') {
    res.status(400).json({ error: 'Body JSON tidak valid.' })
    return null
  }
  return req.body
}

export function methodGuard(req, res, method = 'POST') {
  if (req.method !== method) {
    res.status(405).json({ error: 'Method tidak diizinkan.' })
    return false
  }
  return true
}
