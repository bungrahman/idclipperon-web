import { checkToken, methodGuard, readJsonBody } from './_lib.js'

// Proxy transkrip Groq Whisper. Audio chunk dari browser (opus mono 24kbps),
// key BYOK per-request, tidak disimpan/di-log.
export default async function handler(req, res) {
  if (!methodGuard(req, res) || !checkToken(req, res)) return
  const body = readJsonBody(req, res)
  if (!body) return
  const { audioBase64, groq_api_key } = body
  if (!groq_api_key || typeof groq_api_key !== 'string') {
    return res.status(400).json({ error: 'Groq API Key belum diisi. Buka Settings.' })
  }
  if (!audioBase64 || typeof audioBase64 !== 'string') {
    return res.status(400).json({ error: 'Audio kosong.' })
  }
  const audio = Buffer.from(audioBase64, 'base64')
  if (audio.length === 0 || audio.length > 3_500_000) {
    return res.status(413).json({ error: 'Chunk audio terlalu besar.' })
  }
  const form = new FormData()
  form.append('file', new Blob([audio], { type: 'audio/ogg' }), 'audio.ogg')
  form.append('model', process.env.GROQ_WHISPER_MODEL || 'whisper-large-v3-turbo')
  form.append('response_format', 'verbose_json')
  form.append('timestamp_granularities[]', 'segment')
  try {
    const resp = await fetch('https://api.groq.com/openai/v1/audio/transcriptions', {
      method: 'POST',
      headers: { Authorization: `Bearer ${groq_api_key}` },
      body: form,
    })
    if (resp.status === 401) return res.status(401).json({ error: 'Groq API Key ditolak. Cek di Settings.' })
    if (resp.status === 429) return res.status(429).json({ error: 'Kuota Groq habis / rate limit. Tunggu sebentar.' })
    if (!resp.ok) return res.status(502).json({ error: `Groq error ${resp.status}.` })
    const data = await resp.json()
    return res.status(200).json({
      text: data.text || '',
      language: data.language || null,
      segments: (data.segments || []).map((s) => ({
        start: Number(s.start) || 0, end: Number(s.end) || 0, text: s.text || '',
      })),
    })
  } catch {
    return res.status(502).json({ error: 'Tidak bisa menghubungi Groq.' })
  }
}
