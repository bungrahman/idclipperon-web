// Cache hasil transkrip per chunk di IndexedDB browser pengguna.
// Chunk yang sudah selesai tidak ditranskrip ulang (hemat kuota Groq/Gemini),
// termasuk setelah reload halaman dan video yang sama diambil lagi.
// DB yang sama dengan riwayat klip (historyStore) — versi 2, dua store.
const DB_NAME = 'idclipperon'
const DB_VERSION = 2
export const CLIPS_STORE = 'clips'
export const TRANSCRIPT_STORE = 'transcriptChunks'
const MAX_ENTRIES = 240
const MAX_AGE_MS = 14 * 24 * 60 * 60 * 1000

export function openDb() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION)
    req.onupgradeneeded = () => {
      const db = req.result
      if (!db.objectStoreNames.contains(CLIPS_STORE)) db.createObjectStore(CLIPS_STORE, { keyPath: 'id' })
      if (!db.objectStoreNames.contains(TRANSCRIPT_STORE)) db.createObjectStore(TRANSCRIPT_STORE, { keyPath: 'key' })
    }
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
}

/**
 * Sidik video yang stabil antar unduhan ulang: nama + ukuran + durasi.
 * (lastModified sengaja tidak dipakai, file hasil download ulang berubah.)
 */
export async function videoFingerprint(file, duration) {
  const raw = `${file.name}|${file.size}|${Math.round(duration || 0)}`
  try {
    const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(raw))
    return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('').slice(0, 32)
  } catch {
    let h = 5381
    for (let i = 0; i < raw.length; i++) h = ((h << 5) + h + raw.charCodeAt(i)) >>> 0
    return `h${h.toString(16)}-${file.size}`
  }
}

export const chunkCacheKey = (fingerprint, index, start, end) =>
  `${fingerprint}:${index}:${Math.round(start)}-${Math.round(end)}`

export async function getCachedChunk(key) {
  try {
    const db = await openDb()
    const entry = await new Promise((resolve, reject) => {
      const req = db.transaction(TRANSCRIPT_STORE).objectStore(TRANSCRIPT_STORE).get(key)
      req.onsuccess = () => resolve(req.result || null)
      req.onerror = () => reject(req.error)
    })
    if (!entry) return null
    if (Date.now() - (entry.created || 0) > MAX_AGE_MS) return null
    return entry
  } catch {
    return null // cache gagal tidak boleh menggagalkan pipeline
  }
}

export async function putCachedChunk(entry) {
  try {
    const db = await openDb()
    await new Promise((resolve, reject) => {
      const tx = db.transaction(TRANSCRIPT_STORE, 'readwrite')
      tx.objectStore(TRANSCRIPT_STORE).put({ ...entry, created: Date.now() })
      tx.oncomplete = resolve
      tx.onerror = () => reject(tx.error)
    })
    pruneCache(db).catch(() => {})
  } catch { /* abaikan: transkrip tetap jalan tanpa cache */ }
}

async function pruneCache(db) {
  const all = await new Promise((resolve, reject) => {
    const req = db.transaction(TRANSCRIPT_STORE).objectStore(TRANSCRIPT_STORE).getAll()
    req.onsuccess = () => resolve(req.result || [])
    req.onerror = () => reject(req.error)
  })
  const now = Date.now()
  const stale = all.filter((e) => now - (e.created || 0) > MAX_AGE_MS)
  const fresh = all.filter((e) => now - (e.created || 0) <= MAX_AGE_MS)
    .sort((a, b) => (b.created || 0) - (a.created || 0))
  const drop = [...stale, ...fresh.slice(MAX_ENTRIES)]
  if (!drop.length) return
  await new Promise((resolve, reject) => {
    const tx = db.transaction(TRANSCRIPT_STORE, 'readwrite')
    const store = tx.objectStore(TRANSCRIPT_STORE)
    for (const e of drop) store.delete(e.key)
    tx.oncomplete = resolve
    tx.onerror = () => reject(tx.error)
  })
}
