// Normalisasi hashtag: AI sering mengembalikan "#Tag" padahal UI menambah
// pagar sendiri, hasilnya chip dobel "##Tag". Simpan selalu tanpa pagar;
// pagar ditambah sekali saat ditampilkan/disalin.
export function normalizeHashtags(tags) {
  const seen = new Set()
  const out = []
  for (const t of Array.isArray(tags) ? tags : []) {
    const clean = String(t || '').trim().replace(/^#+/, '').replace(/\s+/g, '')
    if (!clean || seen.has(clean.toLowerCase())) continue
    seen.add(clean.toLowerCase())
    out.push(clean)
  }
  return out
}

export function formatHashtags(tags) {
  return normalizeHashtags(tags).map((t) => `#${t}`).join(' ')
}
