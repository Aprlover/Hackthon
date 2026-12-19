import { useEffect, useState } from 'react'

export interface MiniGameProps {
  onComplete: (summary: string, passedCount: number, totalCount: number) => void
}

/**
 * Loads a backdrop artwork image safely for HTML5 Canvas 2D drawing.
 * Returns null while loading or on error so Canvas renders clean gradient fallback immediately.
 */
export function useBackdropImage(src: string): HTMLImageElement | null {
  const [img, setImg] = useState<HTMLImageElement | null>(null)

  useEffect(() => {
    let cancelled = false
    const image = new Image()
    image.decoding = 'async'
    image.onload = () => {
      if (!cancelled) setImg(image)
    }
    image.onerror = () => {
      if (!cancelled) setImg(null)
    }
    image.src = src
    return () => {
      cancelled = true
    }
  }, [src])

  return img
}

/**
 * Draws an image with CSS "object-cover" framing + a subtle dark atmospheric vignette
 * so bright Canvas 2D foreground elements always pop with sharp contrast.
 */
export function drawCoverBackdrop(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement | null,
  w: number,
  h: number,
  fallbackTop: string,
  fallbackBottom: string,
  dimAlpha = 0.34,
): void {
  if (img && img.naturalWidth > 0 && img.naturalHeight > 0) {
    const imgRatio = img.naturalWidth / img.naturalHeight
    const boxRatio = w / h
    let dw = w
    let dh = h
    let dx = 0
    let dy = 0
    if (imgRatio > boxRatio) {
      dh = h
      dw = h * imgRatio
      dx = (w - dw) / 2
    } else {
      dw = w
      dh = w / imgRatio
      dy = (h - dh) / 2
    }
    ctx.drawImage(img, dx, dy, dw, dh)
    ctx.fillStyle = `rgba(5, 9, 18, ${dimAlpha})`
    ctx.fillRect(0, 0, w, h)
  } else {
    const g = ctx.createLinearGradient(0, 0, 0, h)
    g.addColorStop(0, fallbackTop)
    g.addColorStop(1, fallbackBottom)
    ctx.fillStyle = g
    ctx.fillRect(0, 0, w, h)
  }
}

export function setupHiDpiCanvas(canvas: HTMLCanvasElement, cssW: number, cssH: number): CanvasRenderingContext2D | null {
  const dpr = Math.min(window.devicePixelRatio || 1, 2)
  const targetW = Math.max(1, Math.round(cssW * dpr))
  const targetH = Math.max(1, Math.round(cssH * dpr))
  if (canvas.width !== targetW || canvas.height !== targetH) {
    canvas.width = targetW
    canvas.height = targetH
  }
  const ctx = canvas.getContext('2d')
  if (!ctx) return null
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  return ctx
}
