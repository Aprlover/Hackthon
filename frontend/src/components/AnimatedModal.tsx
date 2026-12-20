import { type ReactNode, useCallback, useEffect, useLayoutEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import { animateModalClose, animateModalOpen } from '../utils/animeMotion'
import { useBackHandler } from '../utils/backNavigation'

// Global LIFO modal Escape stack so pressing Escape ONLY closes the topmost modal
// (never collapses parent modals underneath a stacked child modal!).
type EscapeStackEntry = { id: number; trigger: () => void }
let nextModalId = 1
const escapeStack: EscapeStackEntry[] = []

function handleGlobalEscapeKey(e: KeyboardEvent) {
  if (e.key !== 'Escape' || escapeStack.length === 0) return
  const top = escapeStack[escapeStack.length - 1]
  if (!top) return
  e.preventDefault()
  e.stopPropagation()
  top.trigger()
}

function pushEscapeHandler(trigger: () => void): () => void {
  const id = nextModalId++
  if (escapeStack.length === 0 && typeof window !== 'undefined') {
    window.addEventListener('keydown', handleGlobalEscapeKey)
  }
  escapeStack.push({ id, trigger })
  return () => {
    const idx = escapeStack.findIndex((entry) => entry.id === id)
    if (idx !== -1) escapeStack.splice(idx, 1)
    if (escapeStack.length === 0 && typeof window !== 'undefined') {
      window.removeEventListener('keydown', handleGlobalEscapeKey)
    }
  }
}

export interface AnimatedModalProps {
  /** Called once the Anime.js exit animation completes */
  onClose?: () => void
  /** Allow clicking the dark backdrop to trigger animated close (default true) */
  closeOnBackdrop?: boolean
  onBackdropAction?: () => void
  /** Allow pressing Escape to trigger animated close (default true) */
  closeOnEscape?: boolean
  /** Portal into document.body (default true) */
  portal?: boolean
  /** Tailwind z-index class (default z-[85]) */
  zIndexClass?: string
  /** Mobile bottom-sheet alignment vs centered on all sizes (default true = bottom sheet on mobile, centered on sm+) */
  sheetOnMobile?: boolean
  /** Extra classes on backdrop */
  backdropClassName?: string
  /** Extra classes on animated panel container */
  panelClassName?: string
  /** Inline styles on animated panel container */
  panelStyle?: React.CSSProperties
  /** Stagger interval in ms for `[data-anime-stagger]` children */
  staggerMs?: number
  /** Render prop receives `requestClose` so internal close buttons also play the smooth exit animation */
  children: ReactNode | ((requestClose: () => void) => ReactNode)
}

/**
 * Universal Anime.js v5 Modal Shell.
 * Guarantees physical spring open/close choreography, topmost-only LIFO Escape handling,
 * race-safe unmount cleanup, and staggered child reveals.
 */
export function AnimatedModal({
  onClose,
  closeOnBackdrop = true,
  onBackdropAction,
  closeOnEscape = true,
  portal = true,
  zIndexClass = 'z-[85]',
  sheetOnMobile = true,
  backdropClassName = '',
  panelClassName = '',
  panelStyle,
  staggerMs = 42,
  children,
}: AnimatedModalProps) {
  const backdropRef = useRef<HTMLDivElement | null>(null)
  const panelRef = useRef<HTMLDivElement | null>(null)
  const cancelOpenRef = useRef<(() => void) | null>(null)
  const closingRef = useRef(false)
  const cancelCloseRef = useRef<(() => void) | null>(null)
  const onCloseRef = useRef(onClose)
  onCloseRef.current = onClose

  const requestClose = useCallback(() => {
    const closeFn = onCloseRef.current
    if (!closeFn || closingRef.current) return
    closingRef.current = true
    cancelOpenRef.current?.()
    cancelCloseRef.current?.()
    cancelCloseRef.current = animateModalClose(
      backdropRef.current,
      panelRef.current,
      () => {
        cancelCloseRef.current = null
        closeFn()
      },
      sheetOnMobile,
    )
  }, [sheetOnMobile])

  useLayoutEffect(() => {
    closingRef.current = false
    cancelOpenRef.current = animateModalOpen(backdropRef.current, panelRef.current, {
      sheetOnMobile,
      staggerMs,
    })
    return () => {
      cancelOpenRef.current?.()
      cancelCloseRef.current?.()
      cancelCloseRef.current = null
    }
  }, [sheetOnMobile, staggerMs])

  const hasOnClose = Boolean(onClose)
  useBackHandler(hasOnClose, () => {
    requestClose()
    return true
  })

  useEffect(() => {
    if (!closeOnEscape || !hasOnClose) return
    return pushEscapeHandler(() => requestClose())
  }, [closeOnEscape, hasOnClose, requestClose])

  const content = (
    <div
      ref={backdropRef}
      data-no-rubber="true"
      onClick={(event) => {
        event.stopPropagation()
        if (event.target !== event.currentTarget || closingRef.current) return
        if (onBackdropAction) onBackdropAction()
        else if (closeOnBackdrop && hasOnClose) requestClose()
      }}
      className={`fixed inset-0 ${zIndexClass} bg-[#030812]/78 backdrop-blur-md flex ${
        sheetOnMobile ? 'items-end sm:items-center p-0 sm:p-4' : 'items-center justify-center p-3 sm:p-4'
      } justify-center overflow-y-auto ${backdropClassName}`}
    >
      <div
        role="dialog"
        aria-modal="true"
        ref={panelRef}
        onClick={(e) => e.stopPropagation()}
        style={panelStyle}
        className={`motion-panel relative ${panelClassName}`}
      >
        {typeof children === 'function' ? children(requestClose) : children}
      </div>
    </div>
  )

  if (portal && typeof document !== 'undefined') {
    return createPortal(content, document.body)
  }
  return content
}
