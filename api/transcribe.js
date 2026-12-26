import { checkToken, methodGuard, readJsonBody } from './_lib.js'

// Proxy transkrip BYOK per-request, key tidak disimpan/di-log.
// provider 'groq'  : Whisper, timestamp segmen presisi.
// provider 'gemini': audio inline ke model Gemini, timestamp PERKIRAAN
//                    (ditandai approxTimestamp supaya UI jujur).
// Error rate limit diteruskan sebagai { code, retryAfterSec } supaya
// frontend bisa hitung mundur dan lanjut dari chunk yang sama.

function parseRetryAfter(resp, bodyText) {
  const header = resp.headers.get('retry-after')
  if (header) {
    const sec = Number(header)
    if (Number.isFinite(sec) && sec > 0) return Math.ceil(sec)
    const when = Date.parse(header)
    if (Number.isFinite(when)) return Math.max(1, Math.ceil((when - Date.now()) / 1000))
  }
  // Groq: "... Please try again in 7.66s" / "in 1m30s" / "in 32m10.5s"
  const m = String(bodyText || '').match(/try again in (?:(\d+)m)?([\d.]+)s/i)
  if (m) return Math.ceil((Number(m[1]) || 0) * 60 + Number(m[2]))
  // Gemini: error.details RetryInfo "retryDelay": "37s"
  const g = String(bodyText || '').match(/"retryDelay"\s*:\s*"([\d.]+)s"/)
  if (g) return Math.ceil(Number(g[1]))
  return null
}

function classify(status, bodyText) {
  const t = String(bodyText || '').toLowerCase()
  if (status === 429) {
    const daily = /per day|daily|requests per day|rpd|quota.*day/.test(t)
    return daily ? 'daily_quota' : 'rate_limited'
  }
  if (status === 401 || status === 403) return 'invalid_key'
  if (/api key not valid|api_key_invalid|invalid api key/.test(t)) return 'invalid_key'
  return 'provider_error'
}

function fail(res, providerLabel, status, bodyText, resp) {
  const code = classify(status, bodyText)
  const retryAfterSec = status === 429 ? parseRetryAfter(resp, bodyText) : null
  const messages = {
    rate_limited: `Kuota ${providerLabel} kena rate limit.`,
    daily_quota: `Kuota harian ${providerLabel} habis.`,
    invalid_key: `${providerLabel} API Key ditolak. Cek di Settings.`,
    provider_error: `${providerLabel} error ${status}.`,
  }
  return res.status(status === 429 ? 429 : code === 'invalid_key' ? 401 : 502)
    .json({ error: messages[code], code, retryAfterSec })
}

async function viaGroq(res, audio, key) {
  const form = new FormData()
  form.append('file', new Blob([audio], { type: 'audio/ogg' }), 'audio.ogg')
  form.append('model', process.env.GROQ_WHISPER_MODEL || 'whisper-large-v3-turbo')
  form.append('response_format', 'verbose_json')
  form.append('timestamp_granularities[]', 'segment')
  const resp = await fetch('https://api.groq.com/openai/v1/audio/transcriptions', {
    method: 'POST',
    headers: { Authorization: `Bearer ${key}` },
    body: form,
  })
  if (!resp.ok) return fail(res, 'Groq', resp.status, await resp.text().catch(() => ''), resp)
  const data = await resp.json()
  return res.status(200).json({
    provider: 'groq',
    approxTimestamp: false,
    text: data.text || '',
    language: data.language || null,
    segments: (data.segments || []).map((s) => ({
      start: Number(s.start) || 0, end: Number(s.end) || 0, text: s.text || '',
    })),
  })
}

const GEMINI_PROMPT = (chunkSec) => `Transcribe this audio exactly as spoken (Indonesian or English, keep original language).
Audio duration is about ${Math.round(chunkSec)} seconds. Split into segments of roughly 5-10 seconds.
Return ONLY raw JSON: {"text":"full transcript","segments":[{"start":0.0,"end":6.5,"text":"..."}]}
start/end are seconds from the beginning of THIS audio. Do not invent speech that is not there.`

async function viaGemini(res, audioBase64, key, chunkSec) {
  const model = process.env.GEMINI_TRANSCRIBE_MODEL || process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite'
  const resp = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
      body: JSON.stringify({
        contents: [{ parts: [
          { text: GEMINI_PROMPT(chunkSec || 480) },
          { inline_data: { mime_type: 'audio/ogg', data: audioBase64 } },
        ] }],
        generationConfig: { temperature: 0.1, responseMimeType: 'application/json' },
      }),
    })
  if (!resp.ok) return fail(res, 'Gemini', resp.status, await resp.text().catch(() => ''), resp)
  const data = await resp.json()
  const raw = data?.candidates?.[0]?.content?.parts?.map((p) => p.text || '').join('') || ''
  let parsed
  try {
    parsed = JSON.parse(raw.replace(/```json/g, '').replace(/```/g, '').trim())
  } catch {
    // Model balas teks polos: pakai sebagai satu segmen, timestamp kasar.
    const text = raw.trim()
    if (!text) return res.status(502).json({ error: 'Gemini mengembalikan transkrip kosong.', code: 'provider_error' })
    parsed = { text, segments: [{ start: 0, end: chunkSec || 0, text }] }
  }
  const segments = (Array.isArray(parsed.segments) ? parsed.segments : [])
    .map((s) => ({ start: Math.max(0, Number(s.start) || 0),
                   end: Math.max(0, Number(s.end) || 0), text: String(s.text || '') }))
    .filter((s) => s.text.trim())
  return res.status(200).json({
    provider: 'gemini',
    approxTimestamp: true, // timestamp Gemini perkiraan, bukan sepresisi Whisper
    text: String(parsed.text || segments.map((s) => s.text).join(' ')),
    language: null,
    segments,
  })
}

export default async function handler(req, res) {
  if (!methodGuard(req, res) || !checkToken(req, res)) return
  const body = readJsonBody(req, res)
  if (!body) return
  const { audioBase64, groq_api_key, google_api_key, provider = 'groq', chunkSec } = body
  if (!audioBase64 || typeof audioBase64 !== 'string') {
    return res.status(400).json({ error: 'Audio kosong.' })
  }
  const audio = Buffer.from(audioBase64, 'base64')
  if (audio.length === 0 || audio.length > 3_500_000) {
    return res.status(413).json({ error: 'Chunk audio terlalu besar.' })
  }
  try {
    if (provider === 'gemini') {
      if (!google_api_key || typeof google_api_key !== 'string') {
        return res.status(400).json({ error: 'Gemini API Key belum diisi. Buka Settings.', code: 'invalid_key' })
      }
      return await viaGemini(res, audioBase64, google_api_key, Number(chunkSec) || 0)
    }
    if (!groq_api_key || typeof groq_api_key !== 'string') {
      return res.status(400).json({ error: 'Groq API Key belum diisi. Buka Settings.', code: 'invalid_key' })
    }
    return await viaGroq(res, audio, groq_api_key)
  } catch {
    return res.status(502).json({ error: 'Tidak bisa menghubungi provider transkrip.', code: 'provider_error' })
  }
}
