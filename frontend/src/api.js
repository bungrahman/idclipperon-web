// Same-origin API + BYOK: token & API key hanya disimpan di browser pengguna.
const TOKEN_KEY = 'idclipperon_access_token'
const KEYS_KEY = 'idclipperon_byok_keys'

export const getToken = () => localStorage.getItem(TOKEN_KEY) || ''
export const setToken = (t) => t ? localStorage.setItem(TOKEN_KEY, t) : localStorage.removeItem(TOKEN_KEY)

// Key repeater: banyak key per provider, urutan = urutan rotasi.
// Format lama { groq_api_key, google_api_key, deepseek_api_key } dimigrasi
// otomatis ke daftar tanpa hilang.
const EMPTY_KEYS = () => ({ groq: [], gemini: [], deepseek: [] })
const cleanList = (v) => (Array.isArray(v) ? v : [v]).map((x) => String(x || '').trim()).filter(Boolean)

export function getKeys() {
  try {
    const raw = JSON.parse(localStorage.getItem(KEYS_KEY) || '{}')
    if (Array.isArray(raw.groq) || Array.isArray(raw.gemini) || Array.isArray(raw.deepseek)) {
      return { groq: cleanList(raw.groq), gemini: cleanList(raw.gemini), deepseek: cleanList(raw.deepseek) }
    }
    const migrated = {
      groq: cleanList(raw.groq_api_key),
      gemini: cleanList(raw.google_api_key),
      deepseek: cleanList(raw.deepseek_api_key),
    }
    if (migrated.groq.length || migrated.gemini.length || migrated.deepseek.length) {
      localStorage.setItem(KEYS_KEY, JSON.stringify(migrated))
    }
    return migrated
  } catch {
    return EMPTY_KEYS()
  }
}
export const setKeys = (keys) => localStorage.setItem(KEYS_KEY, JSON.stringify({
  groq: cleanList(keys.groq), gemini: cleanList(keys.gemini), deepseek: cleanList(keys.deepseek),
}))
export const countKeys = (keys) => keys.groq.length + keys.gemini.length + keys.deepseek.length

const MODEL_KEY = 'idclipperon_groq_model'
export const DEFAULT_GROQ_MODEL = 'openai/gpt-oss-120b'
export const FALLBACK_MODELS = [
  { id: 'openai/gpt-oss-120b', free: true },
  { id: 'openai/gpt-oss-20b', free: true },
]
// Rotasi provider AI: Groq -> Gemini -> DeepSeek (analisis),
// Groq Whisper -> Gemini (transkrip). Default aktif.
const ROTATION_KEY = 'idclipperon_provider_rotation'
export const getRotation = () => localStorage.getItem(ROTATION_KEY) !== '0'
export const setRotation = (on) => localStorage.setItem(ROTATION_KEY, on ? '1' : '0')

export const getGroqModel = () => localStorage.getItem(MODEL_KEY) || DEFAULT_GROQ_MODEL
export const setGroqModel = (m) => m
  ? localStorage.setItem(MODEL_KEY, m)
  : localStorage.removeItem(MODEL_KEY)

export const authHeaders = () => {
  const t = getToken()
  return t ? { 'X-App-Token': t } : {}
}

// URL file video: <video>/download tidak bisa kirim header, jadi token via query.
export const fileUrl = (path) => {
  const t = getToken()
  if (!path) return path
  const clean = path.startsWith('http') ? new URL(path).pathname : path
  return t ? `${clean}${clean.includes('?') ? '&' : '?'}token=${encodeURIComponent(t)}` : clean
}

export async function apiFetch(path, options = {}) {
  const resp = await fetch(path, {
    ...options,
    headers: { ...(options.headers || {}), ...authHeaders() },
  })
  if (resp.status === 401) {
    window.dispatchEvent(new Event('idclipperon-unauthorized'))
  }
  return resp
}
