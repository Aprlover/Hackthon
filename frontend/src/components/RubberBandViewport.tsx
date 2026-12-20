import { useEffect, useRef, useState, type ReactNode } from 'react'

interface RubberBandViewportProps {
  children: ReactNode
  className?: string
  maxPull?: number
}

/**
 * Native App Single-Screen Viewport with Elastic Rubber-Band Overscroll Bounce (Mobile < 768px):
 * - Fits all visible page content inside 100dvh with ZERO normal page scrolling required.
 * - Allows vertical touch dragging: reveals clean dark canvas whitespace above/below with exponential resistance,
 *   then smoothly springs back to translateY(0) on release!
 * - Automatically ignores gestures originating inside `[data-no-rubber="true"]` (e.g., 3D chessboard orbit drag,
 *   canvas blackout painter, or scrollable modal overlays).
 * - On desktop (>= 768px), renders as a normal spacious web container.
 */
export function RubberBandViewport({ children, className = '', maxPull = 115 }: RubberBandViewportProps) {
  const [pullY, setPullY] = useState(0)
  const [dragging, setDragging] = useState(false)
  const pullYRef = useRef(0)
  const startYRef = useRef<number | null>(null)
  const startXRef = useRef<number | null>(null)
  const activeRef = useRef(false)
  const containerRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const el = containerRef.current
    if (!el) return

    const isMobileViewport = () => window.innerWidth < 768

    const shouldIgnoreTarget = (target: EventTarget | null): boolean => {
      if (!(target instanceof HTMLElement)) return false
      if (target.closest('[data-no-rubber="true"]')) return true
      if (target.closest('input, textarea, select, [contenteditable="true"]')) return true
      // Respect scrollable inner containers (drawers, modals, overflow-y-auto lists)
      let cur: HTMLElement | null = target
      while (cur && cur !== el) {
        const style = window.getComputedStyle(cur)
        if ((style.overflowY === 'auto' || style.overflowY === 'scroll') && cur.scrollHeight > cur.clientHeight + 2) {
          return true
        }
        cur = cur.parentElement
      }
      return false
    }

    const onTouchStart = (e: TouchEvent) => {
      if (!isMobileViewport() || e.touches.length !== 1) return
      if (shouldIgnoreTarget(e.target)) {
        activeRef.current = false
        return
      }
      startYRef.current = e.touches[0].clientY
      startXRef.current = e.touches[0].clientX
      activeRef.current = true
      setDragging(true)
    }

    const onTouchMove = (e: TouchEvent) => {
      if (!activeRef.current || startYRef.current === null || startXRef.current === null) return
      if (e.touches.length !== 1) return
      const dy = e.touches[0].clientY - startYRef.current
      const dx = e.touches[0].clientX - startXRef.current
      // Only hijack clearly vertical drag gestures
      if (Math.abs(dy) < 6 && Math.abs(dx) < 6) return
      if (Math.abs(dx) > Math.abs(dy) * 1.15 && Math.abs(pullYRef.current) < 2) {
        activeRef.current = false
        setDragging(false)
        return
      }
      e.preventDefault()
      const sign = dy >= 0 ? 1 : -1
      const damped = sign * maxPull * (1 - Math.exp(-Math.abs(dy) / 210))
      pullYRef.current = damped
      setPullY(damped)
    }

    const onTouchEnd = () => {
      if (!activeRef.current) return
      activeRef.current = false
      startYRef.current = null
      startXRef.current = null
      pullYRef.current = 0
      setDragging(false)
      setPullY(0)
    }

    el.addEventListener('touchstart', onTouchStart, { passive: true })
    el.addEventListener('touchmove', onTouchMove, { passive: false })
    el.addEventListener('touchend', onTouchEnd, { passive: true })
    el.addEventListener('touchcancel', onTouchEnd, { passive: true })
    return () => {
      el.removeEventListener('touchstart', onTouchStart)
      el.removeEventListener('touchmove', onTouchMove)
      el.removeEventListener('touchend', onTouchEnd)
      el.removeEventListener('touchcancel', onTouchEnd)
    }
  }, [maxPull])

  return (
    <div
      ref={containerRef}
      className="h-[calc(var(--vh,1vh)*100)] md:h-auto md:min-h-screen w-full overflow-hidden md:overflow-visible ui-canvas relative"
    >
      <div
        style={{
          transform: pullY !== 0 ? `translate3d(0, ${pullY.toFixed(1)}px, 0)` : undefined,
          transition: dragging ? 'none' : 'transform 420ms cubic-bezier(0.22, 1.28, 0.36, 1)',
          willChange: dragging || pullY !== 0 ? 'transform' : undefined,
        }}
        className={`h-full md:h-auto w-full flex flex-col ${className}`}
      >
        {children}
      </div>
    </div>
  )
}
