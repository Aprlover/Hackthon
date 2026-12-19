/**
 * Cover Image & Continent Backdrop Utilities for TeaHouse Video/Game Publishing & Homework Arena.
 * Supports:
 * 1) Uploading & center-cropping custom 16:9 cover images
 * 2) Capturing live frames directly from HTMLVideoElement (<video>)
 * 3) Capturing live gameplay screenshots directly from HTMLCanvasElement (Game Forge Engine A)
 * 4) Synthesizing sleek 16:9 discipline-themed covers for forged games / external Bilibili videos
 * 5) Mapping all 9 shattered-continent disciplines to their authentic backdrop artwork
 */

import { getDomainById } from '../data/axiomverseDomains'
import { GAME_ART_STYLE_META, GAME_MECHANIC_META, type ForgedGameItem } from './gameForgeStore'

export const DOMAIN_BACKDROP_URLS: Record<string, string> = {
  axiom: '/assets/bg_axiom_city.jpg',
  entropy: '/assets/minigames/entropy.jpg',
  elementia: '/assets/minigames/elementia.jpg',
  cybermatrix: '/assets/minigames/cybermatrix.jpg',
  babel: '/assets/minigames/babel.jpg',
  chronos: '/assets/minigames/chronos.jpg',
  eden: '/assets/minigames/eden.jpg',
  terra: '/assets/minigames/terra.jpg',
  ark: '/assets/minigames/ark.jpg',
}

export function getDomainBackdropUrl(worldId: string): string {
  return DOMAIN_BACKDROP_URLS[worldId] || DOMAIN_BACKDROP_URLS.axiom
}

/**
 * Safe vertical boundary (out of 360px canvas height) for synthesized 16:9 covers.
 * Keep y >= POSTER_BOTTOM_SAFE_ZONE_Y completely free of text so HTML title/author overlays
 * in TeaHouse cards & publish previews never collide with canvas-drawn copy.
 */
export const POSTER_BOTTOM_SAFE_ZONE_Y = 260

/**
 * Center exclusion zone (640x360 canvas coords) reserved for TeaHouse feed card's
 * centered circular Play / Gamepad launch button (`left-1/2 top-[44%]`).
 * Synthesized posters keep this central reticle free of canvas text so zero glyphs
 * ever sit behind the launch button.
 */
export const POSTER_CENTER_BUTTON_SAFE_BOX = {
  xMin: 266,
  xMax: 374,
  yMin: 102,
  yMax: 214,
} as const

export interface FrameRect {
  dx: number
  dy: number
  dw: number
  dh: number
}

/**
 * Compute aspect-ratio-preserving `contain` destination rectangle so 100% of a live game canvas
 * (including top HUD hearts/score bar and bottom gameplay floor) is preserved inside a 16:9 cover.
 */
export function computeContainFrameRect(
  srcW: number,
  srcH: number,
  destW: number,
  destH: number,
  pad = 0,
): FrameRect {
  const safeSrcW = Math.max(1, srcW)
  const safeSrcH = Math.max(1, srcH)
  const availW = Math.max(1, destW - pad * 2)
  const availH = Math.max(1, destH - pad * 2)
  const scale = Math.min(availW / safeSrcW, availH / safeSrcH)
  const dw = Math.round(safeSrcW * scale)
  const dh = Math.round(safeSrcH * scale)
  const dx = Math.round((destW - dw) / 2)
  const dy = Math.round((destH - dh) / 2)
  return { dx, dy, dw, dh }
}

/**
 * Draw any source media (Image, Video, Canvas) into a crisp 16:9 cover canvas using object-fit: cover math.
 */
function drawCoverFit(
  ctx: CanvasRenderingContext2D,
  source: CanvasImageSource,
  srcW: number,
  srcH: number,
  destW: number,
  destH: number,
): void {
  const safeSrcW = Math.max(1, srcW)
  const safeSrcH = Math.max(1, srcH)
  const srcRatio = safeSrcW / safeSrcH
  const destRatio = destW / destH

  let sx = 0
  let sy = 0
  let sw = safeSrcW
  let sh = safeSrcH

  if (srcRatio > destRatio) {
    sw = safeSrcH * destRatio
    sx = (safeSrcW - sw) / 2
  } else {
    sh = safeSrcW / destRatio
    sy = (safeSrcH - sh) / 2
  }

  ctx.fillStyle = '#060d16'
  ctx.fillRect(0, 0, destW, destH)
  ctx.drawImage(source, sx, sy, sw, sh, 0, 0, destW, destH)
}

/**
 * Compress & center-crop an uploaded cover image file to a lightweight 16:9 JPEG data URL (~30-55KB).
 */
export function compressCoverImageFile(file: File, width = 640, height = 360): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onerror = () => reject(new Error('读取封面图片失败'))
    reader.onload = () => {
      const img = new Image()
      img.onerror = () => reject(new Error('封面图片格式不受支持，请选用 JPG / PNG / WebP'))
      img.onload = () => {
        const canvas = document.createElement('canvas')
        canvas.width = width
        canvas.height = height
        const ctx = canvas.getContext('2d')
        if (!ctx) {
          reject(new Error('浏览器画布初始化失败'))
          return
        }
        drawCoverFit(ctx, img, img.naturalWidth || img.width, img.naturalHeight || img.height, width, height)
        resolve(canvas.toDataURL('image/jpeg', 0.78))
      }
      img.src = String(reader.result || '')
    }
    reader.readAsDataURL(file)
  })
}

/**
 * Capture the current frame of an HTMLVideoElement as a 16:9 JPEG data URL.
 */
export function captureVideoElementFrame(
  videoEl: HTMLVideoElement,
  width = 640,
  height = 360,
): string {
  if (!videoEl || videoEl.readyState < 2 || !videoEl.videoWidth || !videoEl.videoHeight) {
    throw new Error('视频画面尚未加载就绪，请等待 1 秒或先播放后再截取')
  }
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  if (!ctx) {
    throw new Error('画布初始化失败，无法截取视频帧')
  }
  drawCoverFit(ctx, videoEl, videoEl.videoWidth, videoEl.videoHeight, width, height)
  try {
    return canvas.toDataURL('image/jpeg', 0.8)
  } catch {
    throw new Error('该外部视频因跨域保护限制像素截取，请上传自定义封面或使用一键生成片头封面')
  }
}

/**
 * Capture the live rendered gameplay screen from a Canvas element as a 16:9 JPEG data URL.
 * Uses aspect-preserving full-frame framing over a color-matched ambient backdrop so taller
 * game canvases (e.g. 16:10 CanvasDslPlayer) NEVER crop off the top HUD bar (♥♥♥ / score)
 * or bottom gameplay floor.
 */
export function captureCanvasElementCover(
  canvasEl: HTMLCanvasElement | null,
  width = 640,
  height = 360,
): string | null {
  if (!canvasEl || canvasEl.width === 0 || canvasEl.height === 0) return null
  const out = document.createElement('canvas')
  out.width = width
  out.height = height
  const ctx = out.getContext('2d')
  if (!ctx) return null
  try {
    // Soft ambient color-matched backdrop so slight pillarbox margins feel seamless
    const bgGrad = ctx.createLinearGradient(0, 0, width, height)
    bgGrad.addColorStop(0, '#071222')
    bgGrad.addColorStop(1, '#03070f')
    ctx.fillStyle = bgGrad
    ctx.fillRect(0, 0, width, height)

    ctx.save()
    ctx.globalAlpha = 0.24
    drawCoverFit(ctx, canvasEl, canvasEl.width, canvasEl.height, width, height)
    ctx.restore()

    ctx.fillStyle = 'rgba(4, 9, 18, 0.72)'
    ctx.fillRect(0, 0, width, height)

    // Draw the entire crisp gameplay canvas uncropped (preserving top HUD + full playfield)
    const { dx, dy, dw, dh } = computeContainFrameRect(canvasEl.width, canvasEl.height, width, height, 4)
    ctx.drawImage(canvasEl, 0, 0, canvasEl.width, canvasEl.height, dx, dy, dw, dh)

    // Subtle precision frame around the captured gameplay viewport
    ctx.strokeStyle = 'rgba(63, 224, 238, 0.28)'
    ctx.lineWidth = 1
    ctx.strokeRect(dx + 0.5, dy + 0.5, Math.max(0, dw - 1), Math.max(0, dh - 1))

    return out.toDataURL('image/jpeg', 0.84)
  } catch {
    return null
  }
}

function drawAstrolabeDecor(ctx: CanvasRenderingContext2D, w: number, h: number, accent: string): void {
  ctx.save()
  // Architectural outer orbit arcs
  ctx.strokeStyle = `${accent}36`
  ctx.lineWidth = 1.15
  ctx.beginPath()
  ctx.arc(w * 0.84, h * 0.22, h * 0.34, 0, Math.PI * 2)
  ctx.stroke()

  ctx.setLineDash([6, 5])
  ctx.strokeStyle = 'rgba(230, 195, 106, 0.28)'
  ctx.beginPath()
  ctx.arc(w * 0.84, h * 0.22, h * 0.44, 0, Math.PI * 2)
  ctx.stroke()

  ctx.beginPath()
  ctx.arc(w * 0.12, h * 0.86, h * 0.36, 0, Math.PI * 2)
  ctx.stroke()

  // Center celestial focus ring aligned to TeaHouse feed's `left-1/2 top-[44%]` launch button
  const cx = w * 0.5
  const cy = h * 0.44
  ctx.setLineDash([4, 4])
  ctx.strokeStyle = 'rgba(230, 195, 106, 0.36)'
  ctx.lineWidth = 1.1
  ctx.beginPath()
  ctx.arc(cx, cy, 44, 0, Math.PI * 2)
  ctx.stroke()

  ctx.setLineDash([])
  ctx.strokeStyle = `${accent}44`
  ctx.lineWidth = 1
  ctx.beginPath()
  ctx.arc(cx, cy, 34, 0, Math.PI * 2)
  ctx.stroke()
  ctx.restore()
}

function wrapCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number,
): string[] {
  const chars = Array.from(text.trim().replace(/\s+/g, ' '))
  const lines: string[] = []
  let current = ''
  for (const ch of chars) {
    const test = current + ch
    if (ctx.measureText(test).width > maxWidth && current.length > 0) {
      lines.push(current)
      current = ch
      if (lines.length >= maxLines) break
    } else {
      current = test
    }
  }
  if (current && lines.length < maxLines) {
    lines.push(current)
  }
  const truncated = lines.length === maxLines && chars.length > lines.join('').length
  if (truncated) {
    let last = lines[maxLines - 1]
    while (last.length > 1 && ctx.measureText(`${last}…`).width > maxWidth) {
      last = last.slice(0, -1)
    }
    lines[maxLines - 1] = `${last}…`
  } else if (lines.length >= 2) {
    // Prevent ugly 1-character orphan final line by balancing 1-2 chars from the previous line
    const lastIdx = lines.length - 1
    const lastChars = Array.from(lines[lastIdx])
    const prevChars = Array.from(lines[lastIdx - 1])
    if (lastChars.length === 1 && prevChars.length >= 4) {
      const moved = prevChars.pop()!
      const candidateLast = moved + lines[lastIdx]
      if (ctx.measureText(candidateLast).width <= maxWidth) {
        lines[lastIdx - 1] = prevChars.join('')
        lines[lastIdx] = candidateLast
      }
    }
  }
  return lines
}

function fitCanvasSingleLine(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string {
  const clean = text.trim()
  if (ctx.measureText(clean).width <= maxWidth) return clean
  const chars = Array.from(clean)
  while (chars.length > 1 && ctx.measureText(`${chars.join('')}…`).width > maxWidth) {
    chars.pop()
  }
  return `${chars.join('')}…`
}

/**
 * Deterministically render a crisp 16:9 poster/preview cover for a Game Forge item
 * (useful as an instant cover or for Engine B sandboxed HTML5 games where iframe pixels are isolated).
 */
export function synthesizeGameCoverCanvas(game: ForgedGameItem, customTitle?: string): string {
  if (typeof document === 'undefined') return ''
  const w = 640
  const h = 360
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')
  if (!ctx) return ''

  const styleMeta = GAME_ART_STYLE_META.find((s) => s.id === game.artStyle) || GAME_ART_STYLE_META[0]
  const mechMeta = GAME_MECHANIC_META.find((m) => m.id === game.templateId) || GAME_MECHANIC_META[0]
  const domain = getDomainById(game.worldId)

  // Deep obsidian backdrop gradient matching art style
  const grad = ctx.createLinearGradient(0, 0, w, h)
  grad.addColorStop(0, styleMeta.bg)
  grad.addColorStop(0.55, '#091525')
  grad.addColorStop(1, '#050a12')
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, w, h)

  // Radial glow
  const rad = ctx.createRadialGradient(w * 0.72, h * 0.34, 10, w * 0.72, h * 0.34, 240)
  rad.addColorStop(0, `${styleMeta.accent}42`)
  rad.addColorStop(1, 'transparent')
  ctx.fillStyle = rad
  ctx.fillRect(0, 0, w, h)

  // Subtle tactical grid
  ctx.strokeStyle = 'rgba(255,255,255,0.045)'
  ctx.lineWidth = 1
  for (let gx = 0; gx < w; gx += 32) {
    ctx.beginPath()
    ctx.moveTo(gx, 0)
    ctx.lineTo(gx, h)
    ctx.stroke()
  }
  for (let gy = 0; gy < h; gy += 32) {
    ctx.beginPath()
    ctx.moveTo(0, gy)
    ctx.lineTo(w, gy)
    ctx.stroke()
  }

  drawAstrolabeDecor(ctx, w, h, styleMeta.accent)

  // Mechanic visual preview vignette on right side (strictly right of center button x >= 392 & above bottom safe zone)
  const cardX = 394
  const cardW = 212
  ctx.save()
  ctx.fillStyle = 'rgba(6, 13, 22, 0.84)'
  ctx.strokeStyle = `${styleMeta.accent}78`
  ctx.lineWidth = 1.5
  ctx.beginPath()
  ctx.roundRect(cardX, 66, cardW, 162, 14)
  ctx.fill()
  ctx.stroke()

  ctx.fillStyle = styleMeta.accent
  ctx.font = 'bold 11.5px monospace'
  ctx.fillText(fitCanvasSingleLine(ctx, `MODE · ${game.templateId.toUpperCase()}`, cardW - 28), cardX + 14, 90)
  ctx.strokeStyle = 'rgba(255,255,255,0.12)'
  ctx.beginPath()
  ctx.moveTo(cardX + 14, 100)
  ctx.lineTo(cardX + cardW - 14, 100)
  ctx.stroke()

  // Draw mechanic-specific schematic bars / waveform / terminal lines
  if (game.templateId === 'terminal_lab') {
    ctx.fillStyle = '#34d399'
    ctx.font = '11.5px monospace'
    ctx.fillText('>>> live_runner.py', cardX + 14, 126)
    ctx.fillStyle = '#e2e8f0'
    ctx.fillText('print(a, b, sep="-")', cardX + 14, 150)
    ctx.fillStyle = '#e6c36a'
    ctx.fillText('OUT: MATCHED ✓', cardX + 14, 176)
    ctx.fillStyle = 'rgba(63, 224, 238, 0.78)'
    ctx.font = 'bold 10.5px monospace'
    ctx.fillText(fitCanvasSingleLine(ctx, `STYLE · ${styleMeta.name}`, cardW - 28), cardX + 14, 210)
  } else if (game.templateId === 'param_balance') {
    ctx.strokeStyle = styleMeta.accent
    ctx.lineWidth = 2.4
    ctx.beginPath()
    for (let i = 0; i <= 168; i += 6) {
      const px = cardX + 20 + i
      const py = 152 + Math.sin(i * 0.08) * 20
      if (i === 0) ctx.moveTo(px, py)
      else ctx.lineTo(px, py)
    }
    ctx.stroke()
    ctx.fillStyle = 'rgba(52, 211, 153, 0.2)'
    ctx.fillRect(cardX + 20, 140, 172, 24)
    ctx.fillStyle = 'rgba(63, 224, 238, 0.78)'
    ctx.font = 'bold 10.5px monospace'
    ctx.fillText(fitCanvasSingleLine(ctx, `STYLE · ${styleMeta.name}`, cardW - 28), cardX + 14, 210)
  } else {
    ctx.fillStyle = `${styleMeta.accent}2c`
    ctx.fillRect(cardX + 18, 114, 80, 38)
    ctx.fillStyle = `${styleMeta.secondary}2c`
    ctx.fillRect(cardX + 112, 114, 80, 38)
    ctx.fillStyle = '#f8fafc'
    ctx.font = 'bold 11px sans-serif'
    ctx.fillText('OPTION A', cardX + 30, 138)
    ctx.fillText('OPTION B', cardX + 124, 138)
    ctx.fillStyle = '#e6c36a'
    ctx.fillRect(cardX + 18, 166, 174, 9)
    ctx.fillStyle = 'rgba(63, 224, 238, 0.78)'
    ctx.font = 'bold 10.5px monospace'
    ctx.fillText(fitCanvasSingleLine(ctx, `STYLE · ${styleMeta.name}`, cardW - 28), cardX + 14, 210)
  }
  ctx.restore()

  // Left Typography Column (strictly x <= 258 so ZERO text collides with center launch button x=266..374!)
  const leftX = 30
  const leftMaxW = 224
  ctx.font = 'bold 11.5px "PingFang SC", "Microsoft YaHei", sans-serif'
  const badgeText = fitCanvasSingleLine(ctx, `${game.subject} · ${mechMeta.name.slice(0, 7)}`, leftMaxW - 24)
  const badgeW = Math.min(leftMaxW, Math.max(120, Math.ceil(ctx.measureText(badgeText).width) + 24))
  ctx.fillStyle = `${domain.accent}33`
  ctx.strokeStyle = `${domain.accent}bb`
  ctx.lineWidth = 1.2
  ctx.beginPath()
  ctx.roundRect(leftX, 66, badgeW, 26, 13)
  ctx.fill()
  ctx.stroke()
  ctx.fillStyle = '#f8fafc'
  ctx.fillText(badgeText, leftX + 12, 83)

  // Hero Title (cleanly left of center button & strictly above bottom safe zone)
  const displayTitle = (customTitle || game.title || '自制学科小游戏').replace(/^《|》$/g, '').trim()
  ctx.fillStyle = '#ffffff'
  ctx.font = 'bold 19px "Noto Serif SC", "PingFang SC", "Microsoft YaHei", serif'
  const titleLines = wrapCanvasText(ctx, displayTitle, leftMaxW, 2)
  titleLines.forEach((line, idx) => {
    ctx.fillText(line, leftX, 126 + idx * 28)
  })

  // Objective subtitle (strictly left of center button & above POSTER_BOTTOM_SAFE_ZONE_Y)
  ctx.fillStyle = '#cbd5e1'
  ctx.font = '12px "PingFang SC", "Microsoft YaHei", sans-serif'
  const subStartY = titleLines.length > 1 ? 186 : 162
  const subLines = wrapCanvasText(ctx, game.dslSpec.objective || game.topicPrompt, leftMaxW, 2)
  subLines.forEach((line, idx) => {
    ctx.fillText(line, leftX, subStartY + idx * 19)
  })

  // Subtle decorative hairline accent (no text in bottom safe zone y >= 260!)
  ctx.strokeStyle = 'rgba(230, 195, 106, 0.45)'
  ctx.lineWidth = 1.5
  ctx.beginPath()
  ctx.moveTo(leftX, 236)
  ctx.lineTo(leftX + 92, 236)
  ctx.stroke()

  // Clean bottom atmospheric fade band reserved exclusively for HTML title/author overlays
  const bottomFade = ctx.createLinearGradient(0, POSTER_BOTTOM_SAFE_ZONE_Y - 12, 0, h)
  bottomFade.addColorStop(0, 'rgba(5, 10, 18, 0)')
  bottomFade.addColorStop(1, 'rgba(5, 10, 18, 0.88)')
  ctx.fillStyle = bottomFade
  ctx.fillRect(0, POSTER_BOTTOM_SAFE_ZONE_Y - 12, w, h - (POSTER_BOTTOM_SAFE_ZONE_Y - 12))

  return canvas.toDataURL('image/jpeg', 0.82)
}

/**
 * Deterministically render a crisp 16:9 poster cover for external videos (e.g. Bilibili BV links)
 * when cross-origin iframe security prohibits direct pixel capture.
 * Keeps y >= POSTER_BOTTOM_SAFE_ZONE_Y completely free of text for zero double-text overlap.
 */
export function synthesizeVideoCardCover(params: {
  title: string
  worldId: string
  videoBvid?: string
  subtitle?: string
}): string {
  if (typeof document === 'undefined') return ''
  const w = 640
  const h = 360
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')
  if (!ctx) return ''

  const domain = getDomainById(params.worldId)
  const grad = ctx.createLinearGradient(0, 0, w, h)
  grad.addColorStop(0, '#0a1929')
  grad.addColorStop(0.55, '#07111e')
  grad.addColorStop(1, '#04080f')
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, w, h)

  const glow = ctx.createRadialGradient(w * 0.25, h * 0.25, 10, w * 0.25, h * 0.25, 290)
  glow.addColorStop(0, `${domain.accent}48`)
  glow.addColorStop(1, 'transparent')
  ctx.fillStyle = glow
  ctx.fillRect(0, 0, w, h)

  drawAstrolabeDecor(ctx, w, h, domain.accent)

  // Right-side discipline crest & waveform emblem (strictly right of center Play button x >= 394!)
  const emblemX = 414
  const emblemW = 192
  ctx.save()
  ctx.fillStyle = 'rgba(6, 13, 22, 0.76)'
  ctx.strokeStyle = `${domain.accent}78`
  ctx.lineWidth = 1.5
  ctx.beginPath()
  ctx.roundRect(emblemX, 68, emblemW, 154, 16)
  ctx.fill()
  ctx.stroke()

  // Discipline monogram crest
  const crestCx = emblemX + emblemW / 2
  ctx.fillStyle = `${domain.accent}28`
  ctx.strokeStyle = '#e6c36a'
  ctx.lineWidth = 1.5
  ctx.beginPath()
  ctx.arc(crestCx, 126, 30, 0, Math.PI * 2)
  ctx.fill()
  ctx.stroke()
  ctx.fillStyle = '#fef3c7'
  ctx.font = 'bold 20px "Noto Serif SC", serif'
  ctx.textAlign = 'center'
  ctx.fillText(domain.heroMonogram || domain.subject.slice(0, 1), crestCx, 134)
  ctx.textAlign = 'left'

  // Equalizer spectrum bars
  const barHeights = [14, 24, 18, 30, 22, 16, 26, 14]
  barHeights.forEach((bh, idx) => {
    ctx.fillStyle = idx % 2 === 0 ? domain.accent : '#e6c36a'
    ctx.fillRect(emblemX + 40 + idx * 14, 206 - bh, 8, bh)
  })
  ctx.restore()

  // Left Typography Column (strictly x <= 258 so ZERO text sits behind center HTML <Play> button x=266..374!)
  const leftX = 30
  const leftMaxW = 224
  ctx.font = 'bold 11.5px "PingFang SC", "Microsoft YaHei", sans-serif'
  const pillText = fitCanvasSingleLine(
    ctx,
    `${domain.subject} · ${params.videoBvid ? params.videoBvid : domain.name}`,
    leftMaxW - 24,
  )
  const pillW = Math.min(leftMaxW, Math.max(128, Math.ceil(ctx.measureText(pillText).width) + 24))
  ctx.fillStyle = `${domain.accent}35`
  ctx.strokeStyle = `${domain.accent}cc`
  ctx.lineWidth = 1.2
  ctx.beginPath()
  ctx.roundRect(leftX, 68, pillW, 26, 13)
  ctx.fill()
  ctx.stroke()
  ctx.fillStyle = '#ffffff'
  ctx.fillText(pillText, leftX + 12, 85)

  // Title (cleanly in left showcase column, zero overlap with center Play button or bottom HTML bar)
  ctx.fillStyle = '#ffffff'
  ctx.font = 'bold 19px "Noto Serif SC", "PingFang SC", "Microsoft YaHei", serif'
  const lines = wrapCanvasText(ctx, params.title || '高分精讲视频', leftMaxW, 2)
  lines.forEach((line, idx) => {
    ctx.fillText(line, leftX, 128 + idx * 28)
  })

  if (params.subtitle && params.subtitle.trim()) {
    ctx.fillStyle = '#cbd5e1'
    ctx.font = '12px "PingFang SC", "Microsoft YaHei", sans-serif'
    const subStartY = lines.length > 1 ? 188 : 164
    const subs = wrapCanvasText(ctx, params.subtitle, leftMaxW, 2)
    subs.forEach((line, idx) => {
      ctx.fillText(line, leftX, subStartY + idx * 19)
    })
  }

  // Subtle decorative cyan hairline accent (zero text in bottom safe band y >= 260!)
  ctx.strokeStyle = 'rgba(63, 224, 238, 0.42)'
  ctx.lineWidth = 1.5
  ctx.beginPath()
  ctx.moveTo(leftX, 236)
  ctx.lineTo(leftX + 96, 236)
  ctx.stroke()

  // Clean bottom atmospheric fade band reserved exclusively for HTML title/author overlays
  const bottomFade = ctx.createLinearGradient(0, POSTER_BOTTOM_SAFE_ZONE_Y - 12, 0, h)
  bottomFade.addColorStop(0, 'rgba(4, 8, 15, 0)')
  bottomFade.addColorStop(1, 'rgba(4, 8, 15, 0.88)')
  ctx.fillStyle = bottomFade
  ctx.fillRect(0, POSTER_BOTTOM_SAFE_ZONE_Y - 12, w, h - (POSTER_BOTTOM_SAFE_ZONE_Y - 12))

  return canvas.toDataURL('image/jpeg', 0.8)
}
