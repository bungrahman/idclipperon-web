import { checkToken, methodGuard, readJsonBody } from './_lib.js'

// Daftar model chat yang tersedia untuk key Groq pengguna (BYOK per-request,
// key tidak disimpan/di-log server). Yang ditandai free = free-tier Groq.
const FREE_KNOWN = new Set(['openai/gpt-oss-120b', 'openai/gpt-oss-20b'])
const EXCLUDE = /whisper|tts|embed|guard|safeguard|orpheus|playai|distil|compound/i

export default async function handler(req, res) {
  if (!methodGuard(req, res) || !checkToken(req, res)) return
  const body = readJsonBody(req, res, 8192)
  if (!body) return
  const key = body.groq_api_key
  if (!key || typeof key !== 'string') {
    return res.status(400).json({ error: 'Groq API Key belum diisi. Buka Settings.' })
  }
  try {
    const resp = await fetch('https://api.groq.com/openai/v1/models', {
      headers: { Authorization: `Bearer ${key}` },
    })
    if (resp.status === 401) return res.status(401).json({ error: 'Groq API Key ditolak. Cek di Settings.' })
    if (!resp.ok) return res.status(502).json({ error: `Groq error ${resp.status} saat mengambil daftar model.` })
    const data = await resp.json()
    const models = (data.data || [])
      .map((m) => m.id)
      .filter((id) => typeof id === 'string' && !EXCLUDE.test(id))
      .map((id) => ({ id, free: FREE_KNOWN.has(id) }))
      .sort((a, b) => (b.free - a.free) || a.id.localeCompare(b.id))
    const def = models.some((m) => m.id === 'openai/gpt-oss-120b')
      ? 'openai/gpt-oss-120b'
      : (models[0]?.id || 'openai/gpt-oss-120b')
    return res.status(200).json({ models, default: def })
  } catch {
    return res.status(502).json({ error: 'Tidak bisa menghubungi Groq.' })
  }
}
