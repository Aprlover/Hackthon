/**
 * Centralized Anime.js v5 Motion Choreography for Axiom Codex (数理棋局 · 万象裂陆).
 * Provides physical spring modals, staggered detail reveals, SVG astrolabe line drawing
 * (preserving dashed stroke patterns!), diamond crest rotations, and smooth tab / problem
 * transitions while respecting prefers-reduced-motion.
 */

import { animate, spring, stagger, svg } from 'animejs'

type AnimHandle = { revert?: () => void; pause?: () => void }

export function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

/**
 * Animates SVG geometry paths while faithfully preserving pre-existing `stroke-dasharray`
 * patterns (e.g. eroded crimson dashed map paths & dashed gold astrolabe rings).
 * Solid paths use Anime.js `svg.createDrawable`; dashed paths use strokeDashoffset + opacity reveal.
 */
function animateSvgGeometryList(
  elements: NodeListOf<SVGGeometryElement>,
  opts: { duration: number; staggerMs: number; startDelay: number; ease: string },
): AnimHandle[] {
  const handles: AnimHandle[] = []
  const solidEls: SVGGeometryElement[] = []
  const dashedEls: SVGGeometryElement[] = []

  elements.forEach((el) => {
    // Capture original stroke-dasharray once on first mount so React StrictMode
    // double-invocation never mistakes createDrawable's temporary "0 1010" for a dashed stroke!
    if (el.dataset.origDash === undefined) {
      el.dataset.origDash = el.getAttribute('stroke-dasharray') || ''
    }
    const origDash = el.dataset.origDash.trim()
    if (origDash !== '' && origDash !== 'none') {
      el.setAttribute('stroke-dasharray', origDash)
      dashedEls.push(el)
    } else {
      el.removeAttribute('stroke-dasharray')
      el.removeAttribute('stroke-dashoffset')
      solidEls.push(el)
    }
  })

  if (solidEls.length > 0) {
    try {
      const drawables = svg.createDrawable(solidEls)
      const anim = animate(drawables, {
        draw: ['0 0', '0 1'],
        duration: opts.duration,
        delay: stagger(opts.staggerMs, { start: opts.startDelay }),
        ease: opts.ease,
        onComplete: () => {
          solidEls.forEach((el) => {
            el.removeAttribute('stroke-dasharray')
            el.removeAttribute('stroke-dashoffset')
          })
        },
      })
      handles.push({
        pause: () => {
          anim.pause()
          solidEls.forEach((el) => {
            el.removeAttribute('stroke-dasharray')
            el.removeAttribute('stroke-dashoffset')
          })
        },
      })
    } catch {
      // Gracefully skip SVG draw if a browser SVG element has zero length
    }
  }

  if (dashedEls.length > 0) {
    try {
      handles.push(
        animate(dashedEls, {
          opacity: [0, 1],
          strokeDashoffset: [22, 0],
          duration: opts.duration,
          delay: stagger(opts.staggerMs, { start: opts.startDelay + 30 }),
          ease: opts.ease,
          onComplete: () => {
            dashedEls.forEach((el) => {
              el.style.strokeDashoffset = ''
              el.style.opacity = ''
            })
          },
        }),
      )
    } catch {
      // ignore SVG fallback
    }
  }

  return handles
}

export interface ModalOpenOptions {
  /** Mobile bottom-sheet style slide-up vs centered scale spring */
  sheetOnMobile?: boolean
  /** Custom stagger delay in ms for `[data-anime-stagger]` children */
  staggerMs?: number
}

/**
 * Orchestrates an Anime.js modal open sequence:
 * 1) Backdrop opacity fade
 * 2) Panel physical spring settle (bottom-sheet slide-up on narrow viewports, scale+lift on desktop)
 * 3) Rotated 45° diamond crest elastic settle (`[data-anime-crest]`)
 * 4) SVG astrolabe path line-drawing (`[data-anime-draw]`, preserving dashed rings)
 * 5) Staggered reveal of detail sections (`[data-anime-stagger]`)
 */
export function animateModalOpen(
  backdrop: HTMLElement | null,
  panel: HTMLElement | null,
  options: ModalOpenOptions = {},
): () => void {
  const handles: AnimHandle[] = []
  if (!panel) return () => undefined

  const reduced = prefersReducedMotion()
  const isMobile = typeof window !== 'undefined' && window.innerWidth < 640
  const useSheet = Boolean(options.sheetOnMobile && isMobile)
  const staggerMs = options.staggerMs ?? 42

  if (reduced) {
    if (backdrop) backdrop.style.opacity = '1'
    panel.style.opacity = '1'
    panel.style.transform = ''
    return () => undefined
  }

  if (backdrop) {
    handles.push(
      animate(backdrop, {
        opacity: [0, 1],
        duration: 240,
        ease: 'outQuad',
      }),
    )
  }

  // Separate the quick fade from spring overshoot. Never keep a transform
  // on the settled panel: it would trap fixed-position content.
  panel.style.transformOrigin = useSheet ? '50% 100%' : '50% 45%'
  handles.push(
    animate(panel, { opacity: [0, 1], duration: 170, ease: 'outQuad' }),
    animate(panel, {
      translateY: useSheet ? [Math.min(panel.offsetHeight * .32, 136), 0] : [26, 0],
      scale: useSheet ? [1, 1] : [.955, 1],
      ease: spring({ bounce: useSheet ? .16 : .21, duration: useSheet ? 480 : 420 }),
      onComplete: () => { panel.style.transform = '' },
    }),
  )

  const crests = panel.querySelectorAll<HTMLElement>('[data-anime-crest]')
  if (crests.length > 0) {
    // Tailwind v4 `rotate-45` sets the standalone CSS `rotate: 45deg` property;
    // animating `transform` rotate from -28deg -> 0deg adds a clean physical twist that settles at exact 45deg!
    handles.push(
      animate(crests, {
        scale: [0.62, 1],
        rotate: [-28, 0],
        opacity: [0, 1],
        delay: 70,
        ease: spring({ bounce: 0.34, duration: 520 }),
        onComplete: () => {
          crests.forEach((c) => {
            c.style.transform = ''
          })
        },
      }),
    )
  }

  const drawPaths = panel.querySelectorAll<SVGGeometryElement>('[data-anime-draw]')
  if (drawPaths.length > 0) {
    handles.push(
      ...animateSvgGeometryList(drawPaths, {
        duration: 780,
        staggerMs: 75,
        startDelay: 80,
        ease: 'outQuart',
      }),
    )
  }

  const tagged = panel.querySelectorAll<HTMLElement>('[data-anime-stagger]')
  // Older panels without explicit cues still reveal header, body and actions.
  const staggerItems = tagged.length ? tagged : panel.querySelectorAll<HTMLElement>(
    ':scope > div:not(.absolute):not(.fixed):not(:only-child)',
  )
  if (staggerItems.length > 0) {
    handles.push(
      animate(staggerItems, {
        opacity: [0, 1],
        translateY: [10, 0],
        duration: 275,
        delay: stagger(Math.min(staggerMs, 160 / Math.max(1, staggerItems.length - 1)), { start: 55 }),
        ease: 'outCubic',
        onComplete: () => {
          staggerItems.forEach((el) => {
            el.style.transform = ''
            el.style.opacity = ''
          })
        },
      }),
    )
  }

  return () => {
    handles.forEach((h) => {
      try {
        h.pause?.()
      } catch {
        // ignore cleanup errors
      }
    })
  }
}

/**
 * Snappy physical modal close animation before calling `onDone()`.
 * Returns a cancellation function that MUST be called on component unmount to prevent
 * stale close timers from dismissing a newly mounted modal.
 */
export function animateModalClose(
  backdrop: HTMLElement | null,
  panel: HTMLElement | null,
  onDone: () => void,
  sheetOnMobile = true,
): () => void {
  if (!panel || prefersReducedMotion()) {
    onDone()
    return () => undefined
  }

  const isMobile = typeof window !== 'undefined' && window.innerWidth < 640
  const useSheet = Boolean(sheetOnMobile && isMobile)
  let finished = false
  const handles: AnimHandle[] = []

  const finishOnce = () => {
    if (finished) return
    finished = true
    onDone()
  }

  // Failsafe timeout so modal NEVER gets stuck open if animation frame throttles
  const failsafe = window.setTimeout(finishOnce, 240)

  if (backdrop) {
    // Keep the backdrop hit-testable during exit to prevent click-through.
    panel.style.pointerEvents = 'none'
    handles.push(
      animate(backdrop, {
        opacity: 0,
        duration: 190,
        ease: 'inQuad',
      }),
    )
  }

  handles.push(
    animate(panel, {
      opacity: 0,
      translateY: useSheet ? 76 : 14,
      scale: useSheet ? 1 : .965,
      duration: 175,
      ease: 'inQuad',
      onComplete: () => {
        window.clearTimeout(failsafe)
        finishOnce()
      },
    }),
  )

  return () => {
    finished = true
    window.clearTimeout(failsafe)
    handles.forEach((h) => {
      try {
        h.pause?.()
      } catch {
        // ignore
      }
    })
  }
}

/**
 * Smooth entrance choreography when switching main tabs or sub-tabs.
 */
export function animateTabEntrance(container: HTMLElement | null): () => void {
  if (!container || prefersReducedMotion()) return () => undefined
  const anim = animate(container, {
    opacity: [0, 1],
    translateY: [10, 0],
    duration: 280,
    ease: 'outCubic',
    onComplete: () => {
      // Clear inline transform after settle so `position: fixed` toasts inside tabs stay viewport-anchored
      container.style.transform = ''
    },
  })
  return () => {
    try {
      anim.pause()
      container.style.transform = ''
    } catch {
      // ignore
    }
  }
}

/**
 * Animates DomainMapCanvas (Level 2 ruin climb): draws connecting astrolabe paths
 * (keeping eroded crimson dashed links dashed!) & pops diamond nodes.
 */
export function animateDomainMapEntrance(container: HTMLElement | null): () => void {
  if (!container || prefersReducedMotion()) return () => undefined
  const handles: AnimHandle[] = []

  const pathEls = container.querySelectorAll<SVGGeometryElement>('[data-map-path]')
  if (pathEls.length > 0) {
    handles.push(
      ...animateSvgGeometryList(pathEls, {
        duration: 720,
        staggerMs: 70,
        startDelay: 40,
        ease: 'outCubic',
      }),
    )
  }

  const nodeEls = container.querySelectorAll<HTMLElement>('[data-map-node]')
  if (nodeEls.length > 0) {
    handles.push(
      animate(nodeEls, {
        opacity: [0, 1],
        scale: [0.72, 1],
        delay: stagger(55, { start: 60 }),
        ease: spring({ bounce: 0.3, duration: 520 }),
        onComplete: () => {
          nodeEls.forEach((el) => {
            el.style.transform = ''
            el.style.opacity = ''
          })
        },
      }),
    )
  }

  return () => {
    handles.forEach((h) => {
      try {
        h.pause?.()
      } catch {
        // ignore
      }
    })
  }
}

/**
 * Crisp transition for a newly displayed math problem or continent backdrop switch.
 */
export function animateProblemCardTransition(el: HTMLElement | null): () => void {
  if (!el || prefersReducedMotion()) return () => undefined
  const anim = animate(el, {
    opacity: [0, 1],
    translateY: [10, 0],
    scale: [0.985, 1],
    duration: 320,
    ease: 'outExpo',
    onComplete: () => {
      el.style.transform = ''
    },
  })
  return () => {
    try {
      anim.pause()
      el.style.transform = ''
    } catch {
      // ignore
    }
  }
}

/**
 * Tactile feedback animation for answer verification banners (elastic pop on OK, crisp nudge on error).
 */
export function animateFeedbackPop(el: HTMLElement | null, kind: 'ok' | 'err' | 'warn'): () => void {
  if (!el || prefersReducedMotion()) return () => undefined
  const anim =
    kind === 'err'
      ? animate(el, {
          translateX: [-6, 6, -4, 4, 0],
          opacity: [0.6, 1],
          duration: 340,
          ease: 'outQuad',
          onComplete: () => {
            el.style.transform = ''
          },
        })
      : animate(el, {
          scale: [0.95, 1],
          opacity: [0, 1],
          ease: spring({ bounce: 0.32, duration: 420 }),
          onComplete: () => {
            el.style.transform = ''
          },
        })
  return () => {
    try {
      anim.pause()
      el.style.transform = ''
    } catch {
      // ignore
    }
  }
}

// Stable React 19 callback ref for standalone cinema layers; avoid moving
// canvases, viewports or nested fixed controls during the fade.
// Includes a hard failsafe timeout so mobile WebGL stalls NEVER freeze opacity mid-fade.
export function fadeOverlayIn(element: HTMLDivElement | null) {
  if (!element || prefersReducedMotion()) return
  const failsafe = window.setTimeout(() => {
    element.style.opacity = ''
  }, 340)
  const effect = animate(element, {
    opacity: [0, 1],
    duration: 220,
    ease: 'outCubic',
    onComplete: () => {
      window.clearTimeout(failsafe)
      element.style.opacity = ''
    },
  })
  return () => {
    window.clearTimeout(failsafe)
    effect.pause()
    element.style.opacity = ''
  }
}

/**
 * Orchestrates Anime.js v5 step-by-step choreography inside PhotoMathSolutionModal:
 * 1) Problem folio glide-in (`[data-solution-folio]`)
 * 2) Vertical timeline rail liquid draw (`[data-solution-rail]`)
 * 3) Staggered spring entrance of derivation steps (`[data-solution-step]`)
 * 4) Glowing Final Answer seal spring pop (`[data-solution-seal]`)
 */
export function animateSolutionChoreography(container: HTMLElement | null): () => void {
  if (!container) return () => undefined
  const reduced = prefersReducedMotion()
  const folio = container.querySelector<HTMLElement>('[data-solution-folio]')
  const rail = container.querySelector<HTMLElement>('[data-solution-rail]')
  const steps = Array.from(container.querySelectorAll<HTMLElement>('[data-solution-step]'))
  const seal = container.querySelector<HTMLElement>('[data-solution-seal]')

  const resetAll = () => {
    if (folio) { folio.style.opacity = ''; folio.style.transform = '' }
    if (rail) { rail.style.transform = '' }
    steps.forEach((s) => { s.style.opacity = ''; s.style.transform = '' })
    if (seal) { seal.style.opacity = ''; seal.style.transform = '' }
  }

  if (reduced) {
    resetAll()
    return () => undefined
  }

  const handles: AnimHandle[] = []
  const failsafe = window.setTimeout(resetAll, 1400)

  if (folio) {
    handles.push(
      animate(folio, {
        opacity: [0, 1],
        translateY: [14, 0],
        duration: 300,
        ease: 'outCubic',
        onComplete: () => { folio.style.transform = ''; folio.style.opacity = '' },
      }),
    )
  }

  if (rail) {
    rail.style.transformOrigin = '50% 0%'
    handles.push(
      animate(rail, {
        scaleY: [0, 1],
        duration: 480,
        delay: 70,
        ease: 'outQuart',
        onComplete: () => { rail.style.transform = '' },
      }),
    )
  }

  if (steps.length > 0) {
    handles.push(
      animate(steps, {
        opacity: [0, 1],
        translateY: [18, 0],
        delay: stagger(68, { start: 85 }),
        ease: spring({ bounce: 0.22, duration: 460 }),
        onComplete: () => {
          steps.forEach((s) => { s.style.transform = ''; s.style.opacity = '' })
        },
      }),
    )
  }

  if (seal) {
    const sealDelay = Math.min(460, 130 + steps.length * 62)
    handles.push(
      animate(seal, {
        opacity: [0, 1],
        scale: [0.95, 1],
        translateY: [14, 0],
        delay: sealDelay,
        ease: spring({ bounce: 0.28, duration: 500 }),
        onComplete: () => { seal.style.transform = ''; seal.style.opacity = '' },
      }),
    )
  }

  return () => {
    window.clearTimeout(failsafe)
    handles.forEach((h) => {
      try { h.pause?.() } catch { /* ignore */ }
    })
    resetAll()
  }
}

/**
 * Spring-pops a newly revealed step card when the student taps "揭晓下一步" in guided mode.
 */
export function animateSingleStepReveal(el: HTMLElement | null): () => void {
  if (!el || prefersReducedMotion()) return () => undefined
  const anim = animate(el, {
    opacity: [0, 1],
    translateY: [20, 0],
    scale: [0.97, 1],
    ease: spring({ bounce: 0.26, duration: 440 }),
    onComplete: () => {
      el.style.transform = ''
      el.style.opacity = ''
    },
  })
  return () => {
    try {
      anim.pause()
      el.style.transform = ''
      el.style.opacity = ''
    } catch { /* ignore */ }
  }
}
