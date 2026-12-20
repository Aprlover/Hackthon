// Pixel coordinates and frame numbers are from the 480 × 848, 24 fps cut of 第三笔.
export const REVEAL_AT = 217 / 24

export function drawFinisherFx(ctx: CanvasRenderingContext2D, seconds: number) {
  const frame = seconds * 24
  ctx.clearRect(0, 0, 480, 848)
  ctx.save()
  ctx.globalCompositeOperation = 'lighter'

  const glint = (x: number, y: number, size: number, alpha: number) => {
    ctx.globalAlpha = alpha
    ctx.fillStyle = '#a6fbff'
    ctx.beginPath()
    ctx.moveTo(x - size, y)
    ctx.quadraticCurveTo(x, y, x, y - size * .55)
    ctx.quadraticCurveTo(x, y, x + size, y)
    ctx.quadraticCurveTo(x, y, x, y + size * .55)
    ctx.quadraticCurveTo(x, y, x - size, y)
    ctx.fill()
  }

  // Dust lifts from the book, then returns around the edge of the closing shot.
  if (frame < 35 || frame >= 176) {
    const closing = frame >= 176
    const t = closing ? (frame - 176) / 64 : frame / 35
    for (let i = 0; i < 38; i++) {
      const p = (t * .82 + i * .37) % 1
      const spread = (i % 2 ? -1 : 1) * ((i * 97) % 100)
      const x = closing ? 240 + Math.sign(spread || 1) * (145 + Math.abs(spread)) : 240 + spread * (1 + 1.7 * p)
      const y = closing ? 845 - p * 775 : 612 - p * (215 + i % 6 * 40)
      ctx.globalAlpha = Math.sin(Math.PI * p) * Math.min(1, t * 8, (1 - t) * 6) * .86
      ctx.fillStyle = closing ? '#ffdc8a' : '#8ffaff'
      ctx.beginPath()
      ctx.arc(x, y, 1 + i % 4 * .48, 0, Math.PI * 2)
      ctx.fill()
    }
  }
  // Short highlights on the pen and the trailing edge of the diagonal stroke.
  if (frame >= 90 && frame < 105) {
    const p = (frame - 90) / 15
    glint(205, 317, 52 * Math.sin(Math.PI * p), .72)
  }
  if (frame >= 112 && frame < 119) {
    const p = (frame - 112) / 7
    for (let i = 0; i < 14; i++) {
      const x = (i * 71) % 520 - 70 + p * 135
      const y = 715 - 1.12 * x + (i % 4 - 2) * 38 - p * 90
      ctx.globalAlpha = Math.sin(Math.PI * p) * .65
      ctx.lineWidth = i % 3 + 1
      ctx.strokeStyle = i % 3 ? '#8efcff' : '#ffe6a5'
      ctx.beginPath()
      ctx.moveTo(x, y)
      ctx.lineTo(x + 75, y - 85)
      ctx.stroke()
    }
  }
  // The shockwave ends on the first frame of the paper wipe.
  if (frame >= 162 && frame < 170) {
    const p = (frame - 162) / 8
    ctx.translate(240, 436)
    for (let i = 0; i < 2; i++) {
      ctx.globalAlpha = (1 - p) * .8
      ctx.strokeStyle = i ? '#ffdc85' : '#75ecff'
      ctx.lineWidth = i ? 1.8 : 4
      ctx.beginPath()
      ctx.arc(0, 0, (44 + 435 * (1 - (1 - p) ** 2)) * (i ? .78 : 1), 0, Math.PI * 2)
      ctx.stroke()
    }
    for (let i = 0; i < 44; i++) {
      const a = i * 2.4
      const radius = 55 + p * (200 + (i * 59) % 310)
      glint(Math.cos(a) * radius, Math.sin(a) * radius, 4 + i % 8, 1 - p)
    }
  }
  ctx.restore()
}
