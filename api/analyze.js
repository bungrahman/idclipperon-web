import { checkToken, methodGuard, readJsonBody } from './_lib.js'

// Analisis LLM BYOK: Groq dulu, Gemini cadangan. Mode: viral | metadata.
const VIRAL_PROMPT = (duration) => `You are an expert video editor specializing in viral social media clips (TikTok, Reels, Shorts).
Analyze the transcript and identify 5-9 high-potential viral moments. Video duration: ${duration}s.
Rules: clip duration 30-180 seconds, complete value loop (hook -> context -> payoff).
If transcript is INDONESIAN, title/description MUST be INDONESIAN. If ENGLISH, MUST be ENGLISH.
Return ONLY a raw JSON array: [{"start_time":10.0,"end_time":55.0,"title":"...","description":"...","hashtags":["#Tag"],"virality_score":85}]`

const META_PROMPT = `You are an expert video editor. Based on the transcript segment, generate a catchy Title, SEO Description, and 5-7 viral hashtags.
If transcript is INDONESIAN, Title/Desc MUST be INDONESIAN. If ENGLISH, MUST be ENGLISH.
Return RAW JSON ONLY: {"title":"...","description":"...","hashtags":["#tag1"]}`

// AI mengembalikan hashtag berformat "#Tag"; normalisasi jadi tanpa pagar
// supaya UI/Copy Meta yang menambah pagar tidak menghasilkan "##Tag".
function normalizeHashtags(tags) {
  const seen = new Set(); const out = []
  for (const t of Array.isArray(tags) ? tags : []) {
    const clean = String(t || '').trim().replace(/^#+/, '').replace(/\s+/g, '')
    if (!clean || seen.has(clean.toLowerCase())) continue
    seen.add(clean.toLowerCase()); out.push(clean)
  }
  return out
}
function normalizeResult(result) {
  if (Array.isArray(result)) return result.map((r) =>
    r && typeof r === 'object' ? { ...r, hashtags: normalizeHashtags(r.hashtags) } : r)
  if (result && typeof result === 'object' && 'hashtags' in result)
    return { ...result, hashtags: normalizeHashtags(result.hashtags) }
  return result
}

function parseJsonLoose(text) {
  const clean = String(text).replace(/```json/g, '').replace(/```/g, '').trim()
  const data = JSON.parse(clean)
  if (Array.isArray(data)) return data
  if (data && typeof data === 'object') {
    for (const k of Object.keys(data)) if (Array.isArray(data[k])) return data[k]
  }
  return data
}

// llama-3.3-70b-versatile dimatikan Groq 16 Agu 2026 (free/developer),
// pengganti resmi: openai/gpt-oss-120b, cadangan kecilnya gpt-oss-20b.
function retryAfterOf(resp, message) {
  const header = resp.headers.get('retry-after')
  if (header && Number.isFinite(Number(header))) return Math.ceil(Number(header))
  const m = String(message || '').match(/try again in (?:(\d+)m)?([\d.]+)s/i)
  if (m) return Math.ceil((Number(m[1]) || 0) * 60 + Number(m[2]))
  return null
}

function providerError(label, resp, model, bodyText) {
  const e = new Error(`${label} ${resp.status} model ${model}`)
  e.status = resp.status
  e.retryAfterSec = retryAfterOf(resp, bodyText)
  const g = String(bodyText || '').match(/"retryDelay"\s*:\s*"([\d.]+)s"/)
  if (g) e.retryAfterSec = Math.ceil(Number(g[1]))
  return e
}

async function groqChat(prompt, key, model) {
  const resp = await fetch('https://api.groq.com/openai/v1/chat/completions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
    body: JSON.stringify({
      model,
      messages: [
        { role: 'system', content: 'You are a professional video editor. Return RAW JSON ONLY.' },
        { role: 'user', content: prompt },
      ],
      response_format: { type: 'json_object' },
      temperature: 0.2,
      ...(model.startsWith('openai/gpt-oss') ? { reasoning_effort: 'low' } : {}),
    }),
  })
  if (!resp.ok) {
    const err = await resp.json().catch(() => ({}))
    const code = err?.error?.code || ''
    const e = new Error(`Groq ${resp.status} model ${model}${code ? ` (${code})` : ''}`)
    e.status = resp.status
    e.code = code
    e.retryAfterSec = retryAfterOf(resp, err?.error?.message)
    throw e
  }
  const data = await resp.json()
  return parseJsonLoose(data.choices[0].message.content)
}

async function viaGroq(prompt, key, chosenModel) {
  const valid = typeof chosenModel === 'string' && /^[\w.\/-]{1,80}$/.test(chosenModel)
  const primary = (valid && chosenModel) || process.env.GROQ_LLM_MODEL || 'openai/gpt-oss-120b'
  try {
    return await groqChat(prompt, key, primary)
  } catch (e) {
    const modelGone = e.status === 404 ||
      (e.status === 400 && /model/i.test(e.code || e.message))
    if (!modelGone || primary === 'openai/gpt-oss-20b') throw e
    return groqChat(prompt, key, 'openai/gpt-oss-20b')
  }
}

async function viaDeepSeek(prompt, key) {
  // deepseek-chat/reasoner pensiun 24 Jul 2026; model current: deepseek-flash.
  const model = process.env.DEEPSEEK_MODEL || 'deepseek-flash'
  const resp = await fetch('https://api.deepseek.com/chat/completions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
    body: JSON.stringify({
      model,
      messages: [
        { role: 'system', content: 'You are a professional video editor. Return RAW JSON ONLY.' },
        { role: 'user', content: prompt },
      ],
      temperature: 0.2,
    }),
  })
  if (!resp.ok) throw providerError('DeepSeek', resp, model, await resp.text().catch(() => ''))
  const data = await resp.json()
  return parseJsonLoose(data.choices[0].message.content)
}

async function viaGemini(prompt, key) {
  // gemini-2.5-flash deprecated 1 Des 2026, pengganti resmi gemini-3.5-flash-lite.
  const model = process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite'
  const resp = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
      body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }] }),
    })
  if (!resp.ok) throw providerError('Gemini', resp, model, await resp.text().catch(() => ''))
  const data = await resp.json()
  return parseJsonLoose(data.candidates[0].content.parts[0].text)
}

export default async function handler(req, res) {
  if (!methodGuard(req, res) || !checkToken(req, res)) return
  const body = readJsonBody(req, res, 300_000)
  if (!body) return
  const { mode = 'viral', transcript = '', duration = 0, rotation = true,
          groq_api_key, google_api_key, deepseek_api_key, groq_model } = body
  // Repeater key: daftar per provider (key lama tunggal tetap diterima).
  const listOf = (arr, single) => [...(Array.isArray(arr) ? arr : []), single]
    .map((k) => String(k || '').trim()).filter(Boolean).slice(0, 10)
  const groqKeys = listOf(body.groq_api_keys, groq_api_key)
  const geminiKeys = listOf(body.google_api_keys, google_api_key)
  const deepseekKeys = listOf(body.deepseek_api_keys, deepseek_api_key)
  if (!transcript || typeof transcript !== 'string' || transcript.length > 60_000) {
    return res.status(400).json({ error: 'Transkrip kosong atau terlalu panjang.' })
  }
  const prompt = mode === 'metadata'
    ? `${META_PROMPT}\n\nTRANSCRIPT:\n${transcript.slice(0, 5000)}`
    : `${VIRAL_PROMPT(Math.round(Number(duration) || 0))}\n\nTranscript:\n${transcript.slice(0, 25000)}`
  // Rotasi analisis: Groq -> Gemini -> DeepSeek sesuai key yang terisi.
  // Rotasi mati = provider pertama saja.
  const chain = [
    ...groqKeys.map((k, i) => ['groq', i, () => viaGroq(prompt, k, groq_model)]),
    ...geminiKeys.map((k, i) => ['gemini', i, () => viaGemini(prompt, k)]),
    ...deepseekKeys.map((k, i) => ['deepseek', i, () => viaDeepSeek(prompt, k)]),
  ]
  if (!chain.length) {
    return res.status(400).json({ error: 'Isi API key AI dulu di Settings (Groq/Gemini/DeepSeek).' })
  }
  const attempts = []
  for (const [provider, keyIndex, run] of (rotation ? chain : chain.slice(0, 1))) {
    try {
      const result = await run()
      attempts.push({ provider, keyIndex, ok: true })
      return res.status(200).json({ result: normalizeResult(result), provider, keyIndex, attempts })
    } catch (e) {
      attempts.push({ provider, keyIndex, ok: false, status: e.status || null,
                      error: e.message, retryAfterSec: e.retryAfterSec || null })
    }
  }
  const allRate = attempts.every((a) => a.status === 429)
  return res.status(allRate ? 429 : 502).json({
    error: `Analisis AI gagal (${attempts.map((a) => a.error).join('; ')}). Cek API key/kuota.`,
    code: allRate ? 'rate_limited' : 'provider_error',
    attempts,
  })
}
