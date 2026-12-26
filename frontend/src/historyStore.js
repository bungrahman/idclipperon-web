// Riwayat klip di IndexedDB browser pengguna (blob + metadata), bukan server.
const DB_NAME = 'idclipperon'
const STORE = 'clips'

function openDb() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1)
    req.onupgradeneeded = () => req.result.createObjectStore(STORE, { keyPath: 'id' })
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
}

export async function saveClipToHistory(clip) {
  const db = await openDb()
  const entry = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    name: clip.file_path, title: clip.title || clip.file_path,
    description: clip.description || '', hashtags: clip.hashtags || [],
    transcript: clip.transcript || '', segments: clip.segments || [],
    start_time: clip.start_time, end_time: clip.end_time,
    created: Date.now(), blob: clip.blob,
  }
  await new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, 'readwrite')
    tx.objectStore(STORE).put(entry)
    tx.oncomplete = resolve
    tx.onerror = () => reject(tx.error)
  })
  // jaga-jaga kuota: simpan maks 30 klip terakhir
  const all = await listHistory()
  for (const old of all.slice(30)) await deleteHistory(old.id)
  return entry
}

export async function listHistory() {
  const db = await openDb()
  const items = await new Promise((resolve, reject) => {
    const req = db.transaction(STORE).objectStore(STORE).getAll()
    req.onsuccess = () => resolve(req.result || [])
    req.onerror = () => reject(req.error)
  })
  return items.sort((a, b) => b.created - a.created)
}

export async function deleteHistory(id) {
  const db = await openDb()
  await new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, 'readwrite')
    tx.objectStore(STORE).delete(id)
    tx.oncomplete = resolve
    tx.onerror = () => reject(tx.error)
  })
}
