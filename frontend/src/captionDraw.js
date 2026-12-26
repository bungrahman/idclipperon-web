export async function ensureCaptionFont(style = {}) {
  const font = style.font || 'Arial'
  try { await document.fonts.load(`700 32px "${font}"`) } catch {}
}

export function drawCaptionText(ctx, canvas, text, style = {}) {
  const scale = canvas.height / 720
  const fontSize = Math.max(18, (style.size || 24) * 1.6 * scale)
  ctx.font = `700 ${fontSize}px ${style.font || 'Arial'}, sans-serif`
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  const maxWidth = canvas.width * 0.88
  const words = text.split(/\s+/).filter(Boolean)
  const lines = []
  let line = ''
  for (const w of words) {
    const test = line ? `${line} ${w}` : w
    if (ctx.measureText(test).width > maxWidth && line) { lines.push(line); line = w }
    else line = test
  }
  if (line) lines.push(line)
  const shown = lines.slice(0, 3)
  const lineHeight = fontSize * 1.25
  const blockH = shown.length * lineHeight
  let y
  if (style.position === 'top') y = blockH / 2 + 24 * scale
  else if (style.position === 'middle' || style.position === 'center') y = canvas.height / 2
  else y = canvas.height - blockH / 2 - 36 * scale
  shown.forEach((ln, i) => {
    const ly = y - blockH / 2 + lineHeight * (i + 0.5)
    ctx.lineWidth = Math.max(3, fontSize / 7)
    ctx.strokeStyle = style.outline || '#000000'
    ctx.lineJoin = 'round'
    ctx.strokeText(ln, canvas.width / 2, ly)
    ctx.fillStyle = style.color || '#ffffff'
    ctx.fillText(ln, canvas.width / 2, ly)
  })
}
