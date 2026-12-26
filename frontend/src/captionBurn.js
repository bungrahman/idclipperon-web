// Bakar caption DI BROWSER pengguna: WebCodecs (hardware) + Canvas 2D + Mediabunny muxer.
// Server tidak ikut encode sama sekali di jalur ini.
import { drawCaptionText, ensureCaptionFont } from './captionDraw'
import { Input, Output, Conversion, ALL_FORMATS, BlobSource, BufferTarget, Mp4OutputFormat, Quality, canEncodeAudio } from 'mediabunny'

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

export async function supportsBrowserCaptionBurn() {
  if (!('VideoEncoder' in window) || !('VideoDecoder' in window)) return false
  try {
    const res = await VideoEncoder.isConfigSupported({
      codec: 'avc1.64001f', width: 1280, height: 720,
      bitrate: 2_500_000, framerate: 30, hardwareAcceleration: hw,
    })
    return !!res.supported
  } catch {
    return false
  }
}


/**
 * segments: [{start,end,text}] relatif terhadap awal klip (detik).
 * Return Blob MP4 (H.264 + AAC, audio dipertahankan/di-encode ulang oleh Mediabunny).
 */
export async function burnCaptionsInBrowser(args) {
  try {
    return await burnAttempt(args, 'prefer-hardware')
  } catch (e) {
    if (/unsupported|not supported/i.test(String(e && e.message || e))) {
      return burnAttempt(args, 'prefer-software')
    }
    throw e
  }
}

async function burnAttempt({ blob, segments, style = {}, onProgress }, hw) {
  await ensureAac()
  await ensureCaptionFont(style)
  const input = new Input({ source: new BlobSource(blob), formats: ALL_FORMATS })
  const videoTrack = await input.getPrimaryVideoTrack()
  if (!videoTrack) throw new Error('File tidak punya trek video.')
  const srcW = await videoTrack.getDisplayWidth()
  const srcH = await videoTrack.getDisplayHeight()
  // Batasi maks 720p (landscape) / lebar 720 (portrait), dimensi genap buat H.264
  const ratio = Math.min(1, (srcW >= srcH ? 1280 : 720) / srcW, (srcW >= srcH ? 720 : 1280) / srcH)
  const width = Math.max(2, Math.round(srcW * ratio / 2) * 2)
  const height = Math.max(2, Math.round(srcH * ratio / 2) * 2)

  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')

  const output = new Output({
    format: new Mp4OutputFormat({ fastStart: 'in-memory' }),
    target: new BufferTarget(),
  })
  const conversion = await Conversion.init({
    input,
    output,
    video: {
      width, height, fit: 'fill',
      codec: 'avc',
      quality: new Quality('high'),
      hardwareAcceleration: hw,
      forceTranscode: true,
      processedWidth: width,
      processedHeight: height,
      process: (sample) => {
        sample.draw(ctx, 0, 0, width, height)
        const t = sample.timestamp
        const seg = segments.find((s) => t >= s.start && t < s.end)
        if (seg && seg.text.trim()) drawCaptionText(ctx, canvas, seg.text.trim(), style)
        return canvas
      },
    },
    audio: { codec: 'aac' },
  })
  if (!conversion.isValid) {
    const reasons = conversion.discardedTracks.map((d) => d.reason).join(', ')
    throw new Error(`Browser tidak bisa memproses file ini (${reasons || 'track tidak didukung'}).`)
  }
  if (onProgress) conversion.onProgress = (p) => onProgress(Math.round(p * 100))
  await conversion.execute()
  return new Blob([output.target.buffer], { type: 'video/mp4' })
}
