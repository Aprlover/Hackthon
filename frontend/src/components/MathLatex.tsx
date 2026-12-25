import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import katex from 'katex'
import { sanitizeLatexForKatex } from '../utils/mathText'

interface Props {
  latex: string
  displayMode?: boolean
  className?: string
  /** Auto-fit display equations to narrow mobile cards before falling back to horizontal scroll (default true). */
  autoFit?: boolean
}

const MIN_FIT_SCALE = 0.66

export function MathLatex({ latex, displayMode = false, className = '', autoFit = true }: Props) {
  const cleaned = useMemo(() => sanitizeLatexForKatex(latex), [latex])
  const html = useMemo(() => {
    if (!cleaned) return ''
    try {
      return katex.renderToString(cleaned, {
        displayMode,
        throwOnError: false,
        strict: false,
      })
    } catch {
      return cleaned
    }
  }, [cleaned, displayMode])

  const boxRef = useRef<HTMLDivElement | null>(null)
  const innerRef = useRef<HTMLDivElement | null>(null)
  const [fitPercent, setFitPercent] = useState(100)
  const [needsScroll, setNeedsScroll] = useState(false)

  useLayoutEffect(() => {
    if (!displayMode || !autoFit) {
      setFitPercent(100)
      setNeedsScroll(false)
      return
    }
    const box = boxRef.current
    const inner = innerRef.current
    if (!box || !inner) return

    const measure = () => {
      const available = box.clientWidth
      if (available <= 0) return
      // Temporarily reset to 100% synchronously inside layout phase to read natural width with zero flicker
      const prevFontSize = inner.style.fontSize
      inner.style.fontSize = '100%'
      const katexEl = inner.querySelector<HTMLElement>('.katex') || inner
      const natural = katexEl.scrollWidth
      inner.style.fontSize = prevFontSize

      if (natural > available - 2) {
        const ratio = (available - 4) / natural
        const clamped = Math.max(MIN_FIT_SCALE, Math.min(1, ratio))
        setFitPercent(Math.floor(clamped * 1000) / 10)
        setNeedsScroll(ratio < MIN_FIT_SCALE)
      } else {
        setFitPercent(100)
        setNeedsScroll(false)
      }
    }

    let cancelled = false
    const safeMeasure = () => {
      if (!cancelled) measure()
    }
    safeMeasure()
    if (typeof document !== 'undefined' && document.fonts?.ready) {
      void document.fonts.ready.then(safeMeasure)
    }
    if (typeof ResizeObserver === 'undefined') {
      return () => { cancelled = true }
    }
    const ro = new ResizeObserver(safeMeasure)
    ro.observe(box)
    return () => {
      cancelled = true
      ro.disconnect()
    }
  }, [html, displayMode, autoFit])

  if (!displayMode) {
    return (
      <span
        className={`math-inline-span ${className}`.trim()}
        dangerouslySetInnerHTML={{ __html: html }}
      />
    )
  }

  return (
    <div ref={boxRef} className={`math-display-box w-full max-w-full ${className}`.trim()}>
      <div className={`math-display-scroll ${needsScroll ? 'is-scrollable' : ''}`}>
        <div
          ref={innerRef}
          className="math-display-inner"
          style={{ fontSize: `${fitPercent}%` }}
          dangerouslySetInnerHTML={{ __html: html }}
        />
      </div>
      {needsScroll && (
        <div className="mt-1 text-center text-[10px] tracking-wide text-[var(--text-muted)] dark:text-slate-400 select-none">
          ← 左右滑动查看完整公式 →
        </div>
      )}
    </div>
  )
}
