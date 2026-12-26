// Same-origin API + BYOK: token & API key hanya disimpan di browser pengguna.
const TOKEN_KEY = 'idclipperon_access_token'
const KEYS_KEY = 'idclipperon_byok_keys'

export const getToken = () => localStorage.getItem(TOKEN_KEY) || ''
export const setToken = (t) => t ? localStorage.setItem(TOKEN_KEY, t) : localStorage.removeItem(TOKEN_KEY)

export function getKeys() {
  try {
    return { groq_api_key: '', google_api_key: '', deepseek_api_key: '',
             ...JSON.parse(localStorage.getItem(KEYS_KEY) || '{}') }
  } catch {
    return { groq_api_key: '', google_api_key: '', deepseek_api_key: '' }
  }
}
export const setKeys = (keys) => localStorage.setItem(KEYS_KEY, JSON.stringify(keys))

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
