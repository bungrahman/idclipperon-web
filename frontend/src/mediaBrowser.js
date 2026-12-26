// Semua kerja media di browser pengguna (WebCodecs + Mediabunny). Server tidak encode.
import { Input, Output, Conversion, ALL_FORMATS, BlobSource, BufferTarget,
         Mp4OutputFormat, OggOutputFormat, Quality, canEncodeAudio } from 'mediabunny'
import { drawCaptionText, ensureCaptionFont } from './captionDraw'

let _aacReady = null
async function ensureAac() {
  if (!_aacReady) {
    _aacReady = (async () => {
      if (!(await canEncodeAudio('aac'))) {
        const { registerAacEncoder } = await import('@mediabunny/aac-encoder')
        registerAacEncoder()
      }
    })()
  }
  return _aacReady
}

export async function getMediaInfo(file) {
  const input = new Input({ source: new BlobSource(file), formats: ALL_FORMATS })
  const duration = await input.computeDuration()
  const vt = await input.getPrimaryVideoTrack()
  if (!vt) throw new Error('File tidak punya trek video yang didukung browser.')
  return { duration, width: await vt.getDisplayWidth(), height: await vt.getDisplayHeight() }
}

/**
 * Ekstrak audio mono 16kHz opus 24kbps, dipotong per chunk 8 menit.
 * 8 menit x 24kbps = ~1,44MB (base64 ~1,92MB) — aman di bawah limit body Vercel ~4,5MB.
 */
export async function extractAudioChunks(file, duration, onProgress) {
  const CHUNK_SEC = 8 * 60
  const chunks = []
  const total = Math.max(1, Math.ceil(duration / CHUNK_SEC))
  for (let i = 0; i < total; i++) {
    const start = i * CHUNK_SEC
    const end = Math.min(duration, start + CHUNK_SEC)
    const input = new Input({ source: new BlobSource(file), formats: ALL_FORMATS })
    const output = new Output({ format: new OggOutputFormat(), target: new BufferTarget() })
    const conversion = await Conversion.init({
      input, output,
      trim: { start, end },
      video: { discard: true },
      audio: { codec: 'opus', numberOfChannels: 1, sampleRate: 16000, bitrate: 24000, forceTranscode: true },
    })
    if (!conversion.isValid) throw new Error('Browser tidak bisa mengekstrak audio dari file ini.')
    await conversion.execute()
    const blob = new Blob([output.target.buffer], { type: 'audio/ogg' })
    chunks.push({ blob, start, end, bytes: blob.size })
    if (onProgress) onProgress(Math.round(((i + 1) / total) * 100))
  }
  return chunks
}

export async function blobToBase64(blob) {
  const buf = new Uint8Array(await blob.arrayBuffer())
  let binary = ''
  const STEP = 0x8000
  for (let i = 0; i < buf.length; i += STEP) {
    binary += String.fromCharCode.apply(null, buf.subarray(i, i + STEP))
  }
  return btoa(binary)
}

function targetSize(srcW, srcH, aspectRatio) {
  if (aspectRatio === '9:16') return { width: 720, height: 1280 }
  const ratio = Math.min(1, 1280 / srcW, 720 / srcH)
  return { width: Math.max(2, Math.round(srcW * ratio / 2) * 2),
           height: Math.max(2, Math.round(srcH * ratio / 2) * 2) }
}

/**
 * Potong satu klip di browser. Tanpa caption/watermark & format cocok -> transmux copy.
 * Dengan caption/watermark -> decode + canvas + encode H.264 hardware.
 * segments relatif terhadap awal klip.
 */
export async function cutClipInBrowser(args) {
  try {
    return await cutClipAttempt(args, 'prefer-hardware')
  } catch (e) {
    if (/unsupported|not supported/i.test(String(e && e.message || e))) {
      return cutClipAttempt(args, 'prefer-software')
    }
    throw e
  }
}

async function cutClipAttempt({ file, start, end, segments = [], style = {},
                                         burnCaptions = false, aspectRatio = '16:9',
                                         useBorder = false, watermarkText = '', watermarkPos = 'top_right', onProgress }, hw) {
  await ensureAac()
  if (burnCaptions) await ensureCaptionFont(style)
  const info = await getMediaInfo(file)
  const { width, height } = targetSize(info.width, info.height, aspectRatio)
  const needsCanvas = burnCaptions || !!watermarkText
  const canvas = document.createElement('canvas')
  canvas.width = width; canvas.height = height
  const ctx = canvas.getContext('2d')

  const input = new Input({ source: new BlobSource(file), formats: ALL_FORMATS })
  const output = new Output({ format: new Mp4OutputFormat({ fastStart: 'in-memory' }),
                              target: new BufferTarget() })
  const videoOpts = {
    width, height,
    fit: aspectRatio === '9:16' ? (useBorder ? 'contain' : 'cover') : 'fill',
    codec: 'avc', quality: new Quality('high'),
    hardwareAcceleration: hw,
  }
  if (needsCanvas) {
    videoOpts.forceTranscode = true
    videoOpts.processedWidth = width
    videoOpts.processedHeight = height
    videoOpts.process = (sample) => {
      ctx.fillStyle = '#000'; ctx.fillRect(0, 0, width, height)
      sample.drawWithFit(ctx, { fit: videoOpts.fit })
      const t = sample.timestamp >= start - 0.5 ? sample.timestamp - start : sample.timestamp
      if (burnCaptions) {
        const seg = segments.find((s) => t >= s.start && t < s.end)
        if (seg && seg.text.trim()) drawCaptionText(ctx, canvas, seg.text.trim(), style)
      }
      if (watermarkText) {
        const fs = Math.max(16, height * 0.035)
        ctx.font = `700 ${fs}px Arial, sans-serif`
        const right = watermarkPos.includes('right'), bottom = watermarkPos.includes('bottom')
        const wx = watermarkPos === 'center' ? width / 2 : right ? width - 20 : 20
        const wy = watermarkPos === 'center' ? height / 2 : bottom ? height - 16 : 16
        ctx.textAlign = watermarkPos === 'center' ? 'center' : right ? 'right' : 'left'
        ctx.textBaseline = watermarkPos === 'center' ? 'middle' : bottom ? 'bottom' : 'top'
        ctx.lineWidth = fs / 6; ctx.strokeStyle = 'rgba(0,0,0,0.8)'; ctx.lineJoin = 'round'
        ctx.strokeText(watermarkText, wx, wy)
        ctx.fillStyle = '#fff'; ctx.fillText(watermarkText, wx, wy)
      }
      return canvas
    }
  }
  const conversion = await Conversion.init({
    input, output, trim: { start, end },
    video: videoOpts, audio: { codec: 'aac' },
  })
  if (!conversion.isValid) {
    const reasons = conversion.discardedTracks.map((d) => d.reason).join(', ')
    throw new Error(`Browser tidak bisa memotong file ini (${reasons || 'codec tidak didukung'}). Coba file MP4 H.264.`)
  }
  if (onProgress) conversion.onProgress = (p) => onProgress(Math.round(p * 100))
  await conversion.execute()
  return new Blob([output.target.buffer], { type: 'video/mp4' })
}
