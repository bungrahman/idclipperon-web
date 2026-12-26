// Mesin transkrip per chunk: cache, rotasi provider, tunggu otomatis saat
// rate limit, analisis parsial, dan batal. Logika murni dengan dependensi
// yang disuntik (cache + requestChunk) supaya bisa dites simulasi 429.
//
// Provider transkrip: Groq Whisper (utama) -> Gemini (cadangan, timestamp
// perkiraan). DeepSeek tidak punya transkrip audio, tidak dipaksakan.
import { chunkCacheKey } from './transcriptCache.js'

export const PROVIDER_LABEL = { groq: 'Groq', gemini: 'Gemini', deepseek: 'DeepSeek' }
export const attemptLabel = (a) => `${PROVIDER_LABEL[a.provider]} Key ${a.keyIndex + 1}`

export class CancelledError extends Error {
  constructor() { super('Proses dibatalkan. Chunk yang sudah selesai tetap tersimpan di cache.'); this.cancelled = true }
}

/**
 * Urutan percobaan rotasi: semua key provider pertama satu per satu,
 * lalu provider berikutnya. Transkrip: Groq -> Gemini (DeepSeek tidak
 * bisa audio). Analisis: Groq -> Gemini -> DeepSeek.
 * keys = { groq: [...], gemini: [...], deepseek: [...] }.
 * Rotasi mati = percobaan pertama saja.
 */
export function buildAttempts(keys, rotation, kind) {
  const order = kind === 'transcribe' ? ['groq', 'gemini'] : ['groq', 'gemini', 'deepseek']
  const attempts = []
  for (const provider of order) {
    ;(keys[provider] || []).forEach((key, keyIndex) => {
      if (key) attempts.push({ provider, key, keyIndex })
    })
  }
  return rotation ? attempts : attempts.slice(0, 1)
}

/** Kontrol dari UI: tombol Batal dan tombol Analisis parsial. */
export function createControl() {
  const waiters = new Set()
  const notify = () => { for (const w of [...waiters]) w() }
  return {
    cancelled: false,
    partialRequested: false,
    cancel() { this.cancelled = true; notify() },
    requestPartial() { this.partialRequested = true; notify() },
    _waiters: waiters,
  }
}

const isRateLimit = (e) => e && (e.status === 429 || e.code === 'rate_limited')
const isDailyQuota = (e) => e && e.code === 'daily_quota'
const isInvalidKey = (e) => e && (e.status === 401 || e.status === 403 || e.code === 'invalid_key')

/** Tunggu yang bisa disela Batal / Analisis parsial. Tick tiap detik. */
function interruptibleWait(ms, control, onTick) {
  return new Promise((resolve) => {
    const deadline = Date.now() + ms
    let timer = null
    const finish = (how) => {
      clearInterval(timer)
      control._waiters.delete(check)
      resolve(how)
    }
    const check = () => {
      if (control.cancelled) finish('cancel')
      else if (control.partialRequested) finish('partial')
    }
    const tick = () => {
      check()
      const left = deadline - Date.now()
      if (left <= 0) { finish('timeout'); return }
      if (onTick) onTick(Math.ceil(left / 1000))
    }
    control._waiters.add(check)
    if (onTick) onTick(Math.ceil(ms / 1000))
    timer = setInterval(tick, Math.min(1000, Math.max(10, ms)))
    check()
  })
}

/** Tunggu keputusan pengguna tanpa batas waktu (kuota harian habis). */
function waitForChoice(control) {
  return new Promise((resolve) => {
    const check = () => {
      if (control.cancelled) { control._waiters.delete(check); resolve('cancel') }
      else if (control.partialRequested) { control._waiters.delete(check); resolve('partial') }
    }
    control._waiters.add(check)
    check()
  })
}

/**
 * Transkrip semua chunk. requestChunk(provider, key, chunk, index) harus
 * mengembalikan { text, segments:[{start,end,text}] relatif chunk,
 * approxTimestamp? } atau throw error ber- { status, code, retryAfterSec }.
 * onStatus menerima event untuk UI. Mengembalikan transkrip gabungan;
 * partial=true bila pengguna memilih analisis dari bagian yang sudah ada.
 */
export async function transcribeChunks({
  chunks, fingerprint, keys, rotation = true, cache, requestChunk,
  onStatus = () => {}, control = createControl(), opts = {},
}) {
  const attempts = buildAttempts(keys, rotation, 'transcribe')
  if (!attempts.length) throw new Error('Isi API key Groq atau Gemini dulu di Settings.')
  const baseWaitMs = opts.baseWaitMs ?? 60_000
  const maxWaitStepMs = opts.maxWaitStepMs ?? 300_000
  const maxTotalWaitMs = opts.maxTotalWaitMs ?? 70 * 60_000
  let totalWaitedMs = 0

  const parts = []        // teks per chunk selesai, urut indeks
  const segments = []     // segmen absolut
  const providersUsed = []
  let approxChunks = 0
  let doneChunks = 0
  let transcribedUntil = 0

  const finish = (partial) => ({
    text: parts.join(' ').trim(),
    segments,
    doneChunks,
    totalChunks: chunks.length,
    partial,
    transcribedUntil,
    providersUsed: [...new Set(providersUsed)],
    approxChunks,
  })

  for (let i = 0; i < chunks.length; i++) {
    if (control.cancelled) throw new CancelledError()
    const chunk = chunks[i]
    const key = chunkCacheKey(fingerprint, i, chunk.start, chunk.end)

    const cached = cache ? await cache.get(key) : null
    if (cached) {
      parts.push(cached.text || '')
      segments.push(...(cached.segments || []).map((s) => ({
        start: s.start + chunk.start, end: s.end + chunk.start, text: s.text })))
      if (cached.provider) providersUsed.push(cached.provider)
      if (cached.approxTimestamp) approxChunks++
      doneChunks++; transcribedUntil = chunk.end
      onStatus({ type: 'cache-hit', index: i, total: chunks.length, doneChunks, provider: cached.provider })
      continue
    }

    let attempt = 0
    for (;;) {
      if (control.cancelled) throw new CancelledError()
      attempt++
      const failures = []
      let result = null
      let usedProvider = null
      let usedLabel = null
      for (const att of attempts) {
        onStatus({ type: 'chunk-start', index: i, total: chunks.length, doneChunks,
                   provider: att.provider, keyIndex: att.keyIndex, label: attemptLabel(att), attempt })
        try {
          result = await requestChunk(att.provider, att.key, chunk, i)
          usedProvider = att.provider
          usedLabel = attemptLabel(att)
          break
        } catch (e) {
          if (control.cancelled || e?.name === 'AbortError') throw new CancelledError()
          failures.push({ provider: att.provider, label: attemptLabel(att), error: e })
          const next = attempts[attempts.indexOf(att) + 1]
          if (next && (isRateLimit(e) || isDailyQuota(e) || isInvalidKey(e))) {
            onStatus({ type: 'provider-switch', index: i, total: chunks.length, doneChunks,
                       from: att.provider, to: next.provider,
                       fromLabel: attemptLabel(att), toLabel: attemptLabel(next),
                       reason: isInvalidKey(e) ? 'key ditolak' : isDailyQuota(e) ? 'kuota harian habis' : 'rate limit' })
            continue
          }
          break
        }
      }

      if (result) {
        const entry = {
          key, index: i, start: chunk.start, end: chunk.end,
          text: result.text || '',
          segments: (result.segments || []).map((s) => ({
            start: Number(s.start) || 0, end: Number(s.end) || 0, text: s.text || '' })),
          provider: usedProvider,
          approxTimestamp: Boolean(result.approxTimestamp),
        }
        if (cache) await cache.put(entry)
        parts.push(entry.text)
        segments.push(...entry.segments.map((s) => ({
          start: s.start + chunk.start, end: s.end + chunk.start, text: s.text })))
        providersUsed.push(usedProvider)
        if (entry.approxTimestamp) approxChunks++
        doneChunks++; transcribedUntil = chunk.end
        onStatus({ type: 'chunk-done', index: i, total: chunks.length, doneChunks, provider: usedProvider, label: usedLabel })
        break
      }

      // Semua provider gagal di chunk ini. Klasifikasikan:
      const last = failures[failures.length - 1]?.error
      const allDaily = failures.length && failures.every((f) => isDailyQuota(f.error))
      const anyRate = failures.some((f) => isRateLimit(f.error))
      const summary = failures.map((f) => `${f.label}: ${f.error.message || 'gagal'}`).join(' · ')

      if (allDaily) {
        // Kuota harian: retry tidak ada gunanya. Tawarkan parsial / batal.
        if (!doneChunks) throw new Error(`Kuota harian habis (${summary}). Coba lagi besok atau pakai key provider lain.`)
        onStatus({ type: 'daily-quota', index: i, total: chunks.length, doneChunks, message: summary })
        const choice = await waitForChoice(control)
        if (choice === 'cancel') throw new CancelledError()
        onStatus({ type: 'partial', doneChunks, total: chunks.length })
        return finish(true)
      }
      if (!anyRate) {
        // Key salah / error lain: berhenti jelas, jangan retry membabi buta.
        throw new Error(summary || 'Transkripsi gagal.')
      }

      // Rate limit: tunggu hitung mundur lalu coba chunk yang sama lagi.
      const retryAfterSec = Math.max(0, ...failures.map((f) => Number(f.error.retryAfterSec) || 0))
      let waitMs = retryAfterSec > 0
        ? Math.min(retryAfterSec * 1000, 15 * 60_000)
        : Math.min(baseWaitMs * 2 ** (attempt - 1), maxWaitStepMs)
      if (totalWaitedMs + waitMs > maxTotalWaitMs) {
        if (doneChunks) {
          onStatus({ type: 'wait-exhausted', index: i, total: chunks.length, doneChunks, message: summary })
          const choice = await waitForChoice(control)
          if (choice === 'cancel') throw new CancelledError()
          onStatus({ type: 'partial', doneChunks, total: chunks.length })
          return finish(true)
        }
        throw new Error(`Rate limit tidak pulih setelah menunggu lama (${summary}). Chunk yang sudah selesai tersimpan, coba Generate lagi nanti.`)
      }
      onStatus({ type: 'waiting', index: i, total: chunks.length, doneChunks,
                 seconds: Math.ceil(waitMs / 1000), attempt, message: summary })
      const how = await interruptibleWait(waitMs, control, (secondsLeft) =>
        onStatus({ type: 'waiting-tick', index: i, total: chunks.length, doneChunks, secondsLeft, attempt }))
      totalWaitedMs += waitMs
      if (how === 'cancel') throw new CancelledError()
      if (how === 'partial') {
        if (!doneChunks) { control.partialRequested = false; continue }
        onStatus({ type: 'partial', doneChunks, total: chunks.length })
        return finish(true)
      }
      // timeout -> ulangi chunk yang sama; chunk selesai tidak diulang.
    }
  }
  return finish(false)
}
