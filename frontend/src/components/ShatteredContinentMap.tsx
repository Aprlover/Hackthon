import { BookOpen, Compass, Minus, Plus, RotateCcw, Sparkles, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { AXIOMVERSE_DOMAINS, type AxiomverseDomain } from '../data/axiomverseDomains'
import { UNCHARTED_FRONTIER_SPOTS, type UnchartedFrontierSpot } from '../data/storyScripts'
import { useBackHandler } from '../utils/backNavigation'
import type { CustomFrontierDraft } from '../utils/v5LearningStore'
import { AnimatedModal } from './AnimatedModal'

interface Props {
  focusedWorldId: string
  onFocusWorld: (worldId: string) => void
  /** Selected study discipline worldIds (unselected nations are shrouded in drifting mist) */
  selectedWorldIds: string[]
  /** Per-world restoration percentage 0..100 */
  restorationByWorld?: Record<string, number>
  /** Whether the 9 shards have reunited into a healed continent & unlocked the Uncharted Frontier */
  continentUnified: boolean
  /** Local preview pins placed by the player in the Uncharted Frontier */
  frontierDrafts?: CustomFrontierDraft[]
  /** Open the "Nine Realms Reunion · Parallel Xis" finale sequence */
  onOpenReunionFinale: () => void
  /** Open the Uncharted Frontier UGC map upload modal */
  onOpenFrontierSpot: (spot: UnchartedFrontierSpot) => void
  /** Called once the initial 0.9s codex book-cover intro finishes (or is tapped to skip) */
  onIntroComplete?: () => void
  fullBleed?: boolean
}

type NationVisualState = 'unified' | 'restoring' | 'eroded'

const CHAPTER_CN = ['一', '二', '三', '四', '五', '六', '七', '八', '九']

/** Organic tectonic rift paths aligned to the actual ravines in continent_map_shattered.jpg (0..100 viewBox) */
const TECTONIC_RIFT_PATHS = [
  // Central Axiom -> North-West (Entropy) & North (Terra) canyon
  'M 42 40 L 38 35 L 44 29 L 47 24',
  // Central Axiom -> North-East (Chronos) ravine
  'M 57 40 L 63 35 L 67 31 L 72 28',
  // Central Axiom -> West (Matrix) canyon
  'M 36 47 L 31 46 L 26 49',
  // Central Axiom -> East (Elementia) canyon
  'M 64 47 L 70 46 L 74 49',
  // Central Axiom -> South (Ark / Eden / Babel) central obsidian fissure
  'M 49 56 L 47 63 L 50 69 L 48 76 L 51 82',
  // West branch to Eden wetlands
  'M 47 63 L 39 65 L 32 68',
  // East branch to Babel harbor
  'M 50 69 L 58 68 L 64 69',
  // Ark broken bay bridge gap
  'M 45 86 L 52 87 L 60 85',
]

let _codexIntroPlayed = false

function getNationState(domain: AxiomverseDomain, pct: number, unified: boolean): NationVisualState {
  if (unified || pct >= 100) return 'unified'
  if (domain.status === 'playable' || domain.status === 'lab' || pct > 0) return 'restoring'
  return 'eroded'
}

export function ShatteredContinentMap({
  focusedWorldId,
  onFocusWorld,
  selectedWorldIds,
  restorationByWorld = {},
  continentUnified,
  frontierDrafts = [],
  onOpenReunionFinale,
  onOpenFrontierSpot,
  onIntroComplete,
  fullBleed = true,
}: Props) {
  const stageRef = useRef<HTMLDivElement | null>(null)

  const getBaseTy = (stage?: HTMLElement | null) => {
    const width = stage?.clientWidth || (typeof window !== 'undefined' ? window.innerWidth : 390)
    return width < 768 ? -26 : 0
  }

  // Pan & pinch-zoom transform state (centered in the clear window between top HUD & bottom chapter card)
  const [view, setView] = useState(() => ({ scale: 1.0, tx: 0, ty: getBaseTy(null) }))
  const [dragging, setDragging] = useState(false)
  const [showIntro, setShowIntro] = useState(() => {
    if (_codexIntroPlayed || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return false
    try { return !localStorage.getItem('axiom_intro_seen_v2') } catch { return true }
  })

  const [showBackEasterEgg, setShowBackEasterEgg] = useState(false)

  const pointersRef = useRef<Map<number, { x: number; y: number }>>(new Map())
  const gestureRef = useRef<{
    mode: 'none' | 'pan' | 'pinch'
    startX: number
    startY: number
    startTx: number
    startTy: number
    startScale: number
    startDist: number
    moved: boolean
  }>({
    mode: 'none',
    startX: 0,
    startY: 0,
    startTx: 0,
    startTy: getBaseTy(null),
    startScale: 1,
    startDist: 1,
    moved: false,
  })

  const onIntroCompleteRef = useRef(onIntroComplete)
  onIntroCompleteRef.current = onIntroComplete

  useBackHandler(showIntro, () => {
    setShowIntro(false)
    return true
  })

  useEffect(() => {
    if (!showIntro) {
      onIntroCompleteRef.current?.()
      return
    }
    _codexIntroPlayed = true
    try { localStorage.setItem('axiom_intro_seen_v2', '1') } catch { /* session only */ }
    const timer = window.setTimeout(() => setShowIntro(false), 1050)
    return () => window.clearTimeout(timer)
  }, [showIntro])

  const clampView = (scale: number, tx: number, ty: number, elastic = false) => {
    const s = Math.max(0.95, Math.min(2.35, scale))
    const stage = stageRef.current
    const plane = stage?.querySelector<HTMLElement>('.atlas-plane')
    const width = stage?.clientWidth || 390
    const height = stage?.clientHeight || 760
    // The art is vertically centered inside the stage with a centered transform origin.
    const w = plane?.clientWidth || width
    const h = plane?.clientHeight || height
    const baseTy = getBaseTy(stage)
    const xLimit = Math.max(0, (w * s - width) / 2)
    const overflowY = Math.max(0, (h * s - height) / 2)
    const top = Math.min(baseTy, baseTy - overflowY - (width < 768 ? 96 : 24))
    const bottom = Math.max(baseTy, baseTy + overflowY + (width < 768 ? 56 : 24))
    const constrain = (value: number, min: number, max: number, stretch: number) => {
      const edge = Math.max(min, Math.min(max, value))
      const excess = value - edge
      return elastic ? edge + stretch * excess / (2 * stretch + Math.abs(excess)) : edge
    }
    return {
      scale: s,
      tx: constrain(tx, -xLimit, xLimit, Math.min(76, width * .18)),
      ty: constrain(ty, top, bottom, Math.min(96, height * .14)),
    }
  }

  useEffect(() => {
    const stage = stageRef.current
    if (!stage) return
    const observer = new ResizeObserver(() => {
      if (!pointersRef.current.size) setView(v => clampView(v.scale, v.tx, v.ty))
    })
    observer.observe(stage)
    return () => observer.disconnect()
  }, [])

  const resetOverview = () => {
    setDragging(false)
    setView({ scale: 1.0, tx: 0, ty: getBaseTy(stageRef.current) })
  }

  const focusNation = (domain: AxiomverseDomain) => {
    onFocusWorld(domain.worldId)
    const plane = stageRef.current?.querySelector<HTMLElement>('.atlas-plane')
    const stageW = plane?.clientWidth || 390
    const stageH = plane?.clientHeight || 760
    const targetScale = Math.max(view.scale, 1.24)
    // Shift smoothly so selected nation sits nicely in the upper-middle clear window above bottom drawer
    const dxPct = (50 - domain.continentPos.x) / 100
    const dyPct = (46 - domain.continentPos.y) / 100
    setDragging(false)
    setView(clampView(targetScale, dxPct * stageW * targetScale * 0.85, dyPct * stageH * targetScale * 0.72 + getBaseTy(stageRef.current)))
  }

  const adjustZoom = (delta: number) => {
    setDragging(false)
    setView((prev) => clampView(prev.scale + delta, prev.tx, prev.ty))
  }

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    // Allow interactive buttons inside overlay to handle taps naturally
    if ((e.target as HTMLElement).closest('button')) return
    e.currentTarget.setPointerCapture(e.pointerId)
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
    const pts = Array.from(pointersRef.current.values())
    if (pts.length === 1) {
      gestureRef.current = {
        mode: 'pan',
        startX: pts[0].x,
        startY: pts[0].y,
        startTx: view.tx,
        startTy: view.ty,
        startScale: view.scale,
        startDist: 1,
        moved: false,
      }
      setDragging(true)
    } else if (pts.length >= 2) {
      const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y) || 1
      gestureRef.current = {
        mode: 'pinch',
        startX: (pts[0].x + pts[1].x) / 2,
        startY: (pts[0].y + pts[1].y) / 2,
        startTx: view.tx,
        startTy: view.ty,
        startScale: view.scale,
        startDist: dist,
        moved: true,
      }
      setDragging(true)
    }
  }

  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!pointersRef.current.has(e.pointerId)) return
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
    const pts = Array.from(pointersRef.current.values())
    const g = gestureRef.current
    if (pts.length === 1 && g.mode === 'pan') {
      const dx = pts[0].x - g.startX
      const dy = pts[0].y - g.startY
      if (Math.hypot(dx, dy) > 4) g.moved = true
      setView(clampView(g.startScale, g.startTx + dx, g.startTy + dy, true))
    } else if (pts.length >= 2 && g.mode === 'pinch') {
      const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y) || 1
      const midX = (pts[0].x + pts[1].x) / 2
      const midY = (pts[0].y + pts[1].y) / 2
      const nextScale = g.startScale * (dist / g.startDist)
      setView(clampView(nextScale, g.startTx + (midX - g.startX), g.startTy + (midY - g.startY), true))
    }
  }

  const onPointerUpOrCancel = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!pointersRef.current.delete(e.pointerId)) return
    if (pointersRef.current.size === 1) {
      const [point] = pointersRef.current.values()
      gestureRef.current = {
        mode: 'pan', startX: point.x, startY: point.y, startTx: view.tx, startTy: view.ty,
        startScale: view.scale, startDist: 1, moved: true,
      }
    } else if (pointersRef.current.size === 0) {
      setView(v => clampView(v.scale, v.tx, v.ty))
      gestureRef.current.mode = 'none'
      setDragging(false)
    }
  }

  const onWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    const delta = e.deltaY < 0 ? 0.16 : -0.16
    setDragging(false)
    setView((prev) => clampView(prev.scale + delta, prev.tx, prev.ty))
  }

  const focus = AXIOMVERSE_DOMAINS.find(d => d.worldId === focusedWorldId)
  const axiomPct = restorationByWorld.axiom ?? 0

  return (
    <div
      ref={stageRef}
      data-no-rubber="true"
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUpOrCancel}
      onPointerCancel={onPointerUpOrCancel}
      onLostPointerCapture={onPointerUpOrCancel}
      onWheel={onWheel}
      className={
        fullBleed
          ? 'relative flex-1 min-h-[380px] w-full max-w-full rounded-none md:rounded-[20px] overflow-hidden md:border md:border-[var(--border-subtle)] atlas-base bg-[#071018] select-none touch-none cursor-grab active:cursor-grabbing'
          : 'relative flex-1 min-h-[360px] w-full max-w-full rounded-[20px] overflow-hidden border border-[var(--border-subtle)] atlas-base bg-[#071018] select-none touch-none cursor-grab active:cursor-grabbing'
      }
    >
      <div className="atlas-sea" aria-hidden="true" />
      {focus && view.scale <= 1 && !dragging && (
        <div className="atlas-margins" aria-hidden="true" key={focus.worldId}>
          <div>
            <div className="atlas-seal">
              <img alt="" src={`/assets/islands/${focus.worldId}.webp`} />
            </div>
            <strong className="font-display">{focus.name}</strong>
            <small>{focus.enTitle}</small>
          </div>
          <div>
            <small>{focus.dispatchCode} · {focus.subject}</small>
            <strong className="font-display">{focus.testimonyTitle}</strong>
            <p>{focus.tagline}</p>
          </div>
        </div>
      )}
      {/* Subtle Top-Left World Lore Status Pill */}
      <div
        className={`atlas-status pointer-events-none absolute left-3 z-20 flex items-center gap-1.5 px-2.5 py-1 rounded-full border backdrop-blur-md max-w-[46%] sm:max-w-none ${
          fullBleed ? 'atlas-top-hud-bleed' : 'top-3'
        }`}
        style={{
          background: 'rgba(6, 12, 22, 0.78)',
          borderColor: continentUnified ? 'rgba(230, 195, 106, 0.45)' : 'rgba(63, 224, 238, 0.28)',
        }}
      >
        <span
          className="w-1.5 h-1.5 rounded-full animate-pulse shrink-0"
          style={{ background: continentUnified ? '#e6c36a' : '#3fe0ee' }}
        />
        <span className="text-[10px] font-semibold tracking-wider text-slate-100 truncate">
          {continentUnified ? '九陆重聚 · 远境已显' : '渡界台待核实'}
          <span className="hidden min-[430px]:inline">
            {continentUnified ? '形' : ' · 万象裂陆'}
          </span>
        </span>
      </div>

      {/* Top-Right Map Controls: Reunion Finale Cinema + Panoramic Reset + Back-of-Codex Easter Egg */}
      <div
        className={`atlas-tools absolute right-3 z-20 flex items-center gap-1 sm:gap-1.5 ${
          fullBleed ? 'atlas-top-hud-bleed' : 'top-3'
        }`}
      >
        <button
          type="button"
          onClick={onOpenReunionFinale}
          className="px-2.5 py-1 rounded-full border text-[10px] font-bold font-display flex items-center gap-1 backdrop-blur-md cursor-pointer transition active:scale-95"
          style={{
            background: continentUnified
              ? 'rgba(230, 195, 106, 0.22)'
              : axiomPct >= 50
                ? 'linear-gradient(135deg, rgba(15,181,200,0.85), rgba(201,162,74,0.85))'
                : 'rgba(6, 12, 22, 0.82)',
            borderColor: continentUnified || axiomPct >= 50 ? 'rgba(230, 195, 106, 0.75)' : 'rgba(230, 195, 106, 0.35)',
            color: continentUnified || axiomPct >= 50 ? '#fef3c7' : '#e6c36a',
            boxShadow: !continentUnified && axiomPct >= 50 ? '0 0 14px rgba(230,195,106,0.4)' : 'none',
          }}
          title="查看「群汐共鸣 · 九陆拼合」终章并解锁未知远境"
        >
          <Sparkles className="w-3 h-3" />
          <span>{continentUnified ? '重温合陆' : '见证合陆'}</span>
        </button>

        <button
          type="button"
          onClick={resetOverview}
          className="px-2 py-1 rounded-full bg-[#060c16]/82 hover:bg-[#0f1d30] border border-white/15 text-[10px] font-semibold text-slate-200 flex items-center gap-1 backdrop-blur-md cursor-pointer transition active:scale-95"
          title="重置大陆全景视图"
        >
          <RotateCcw className="w-3 h-3" />
          <span>全景</span>
        </button>

        <button
          type="button"
          onClick={() => setShowBackEasterEgg(true)}
          className="w-6 h-6 rounded-full bg-[#060c16]/82 hover:bg-[#0f1d30] border border-white/15 text-slate-200 flex items-center justify-center backdrop-blur-md cursor-pointer transition active:scale-95"
          title="翻转《公理典籍》背面（制作人彩蛋）"
          aria-label="翻转典籍背面"
        >
          <BookOpen className="w-3 h-3 text-[#e6c36a]" />
        </button>
      </div>

      {/* Compact Right-Side Pinch/Zoom Helpers (Desktop & 1-Hand Mobile Convenience) */}
      <div className="atlas-tools absolute right-3 top-1/2 -translate-y-1/2 z-20 flex flex-col gap-1">
        <button
          type="button"
          onClick={() => adjustZoom(0.28)}
          aria-label="放大地图"
          className="w-7 h-7 rounded-full bg-[#060c16]/75 hover:bg-[#0f1d30] border border-white/15 text-slate-200 flex items-center justify-center backdrop-blur-md cursor-pointer active:scale-90 transition"
        >
          <Plus className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={() => adjustZoom(-0.28)}
          aria-label="缩小地图"
          className="w-7 h-7 rounded-full bg-[#060c16]/75 hover:bg-[#0f1d30] border border-white/15 text-slate-200 flex items-center justify-center backdrop-blur-md cursor-pointer active:scale-90 transition"
        >
          <Minus className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* =====================================================================
          INTERACTIVE TRANSFORMED 9:16 SHATTERED CONTINENT LAYER
          All pins, rifts & uncharted frontiers live inside this exact 9:16 box
          so landmarks stay 100% pixel-locked at any screen aspect or zoom!
         ===================================================================== */}
      <div className="absolute inset-0 flex items-center justify-center overflow-hidden">
        <div
          className="atlas-plane relative w-full max-w-[490px] aspect-[9/16] shrink-0 origin-center will-change-transform"
          style={{
            transform: `translate3d(${view.tx}px, ${view.ty}px, 0) scale(${view.scale})`,
            transition: dragging ? 'none' : 'transform 440ms cubic-bezier(.22, 1.28, .38, 1)',
          }}
        >
          {/* Base Hand-Painted Grounded Tectonic Rift Continent Artwork */}
          <img
            src="/assets/continent_map_shattered.jpg"
            alt="万象裂陆全屏手绘大地图"
            draggable={false}
            className="atlas-art w-full h-full object-cover select-none pointer-events-none transition-all duration-1000"
            style={{
              filter: continentUnified
                ? 'saturate(1.14) brightness(1.06) contrast(1.02)'
                : 'saturate(0.9) brightness(0.93) contrast(1.06)',
            }}
          />

          {/* Subtle Atmospheric Top/Bottom Vignette so floating chrome stays legible */}
          <div
            className="atlas-edge pointer-events-none absolute inset-0"
            style={{
              background:
                'linear-gradient(180deg, rgba(5,10,18,0.52) 0%, transparent 16%, transparent 76%, rgba(5,10,18,0.68) 100%)',
            }}
          />

          {/* SVG Tectonic Rift Fissures (Molten Crimson when Shattered -> Kintsugi Gold/Cyan when Unified!) */}
          <svg
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
            className="pointer-events-none absolute inset-0 w-full h-full"
            aria-hidden="true"
          >
            <defs>
              <filter id="riftGlow" x="-20%" y="-20%" width="140%" height="140%">
                <feGaussianBlur stdDeviation="0.55" result="blur" />
                <feMerge>
                  <feMergeNode in="blur" />
                  <feMergeNode in="SourceGraphic" />
                </feMerge>
              </filter>
            </defs>

            {TECTONIC_RIFT_PATHS.map((d, idx) => (
              <g key={idx}>
                {/* Wide rift aura */}
                <path
                  d={d}
                  fill="none"
                  stroke={continentUnified ? '#e6c36a' : '#ff5a4e'}
                  strokeOpacity={continentUnified ? 0.55 : 0.38}
                  strokeWidth={continentUnified ? 1.15 : 1.35}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  filter="url(#riftGlow)"
                  className={continentUnified ? 'transition-all duration-1000' : 'animate-corrupt-flicker'}
                />
                {/* Crisp core seam */}
                <path
                  d={d}
                  fill="none"
                  stroke={continentUnified ? '#fef08a' : '#ff8a80'}
                  strokeOpacity={continentUnified ? 0.92 : 0.72}
                  strokeWidth={continentUnified ? 0.42 : 0.35}
                  strokeDasharray={continentUnified ? undefined : '1.4 1.6'}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </g>
            ))}

            {/* Dotted Uncharted Frontier Coastline Rings when Fog Parts */}
            {continentUnified && (
              <g stroke="#3fe0ee" strokeOpacity="0.45" fill="none" strokeDasharray="1.5 1.8" strokeWidth="0.35">
                <path d="M 4 20 Q 18 8 34 11" />
                <path d="M 68 10 Q 84 9 96 22" />
                <path d="M 4 82 Q 16 93 32 91" />
                <path d="M 68 92 Q 86 92 96 80" />
              </g>
            )}
          </svg>

          {/* Outer Drifting Cartographer Fog-of-War (Dense before reunion, sweeps back after reunion!) */}
          <div
            className="atlas-haze pointer-events-none absolute inset-0 transition-all duration-1000 ease-out"
            style={{
              opacity: continentUnified ? 0.22 : 0.68,
              transform: continentUnified ? 'scale(1.18)' : 'scale(1)',
              background:
                'radial-gradient(62% 52% at 50% 48%, transparent 58%, rgba(203, 217, 232, 0.38) 84%, rgba(15, 23, 38, 0.72) 100%)',
            }}
          />

          {/* Localized Swirling Mist Clouds over Unselected Disciplines (Soft Fog-of-War) */}
          {AXIOMVERSE_DOMAINS.map((domain, idx) => {
            const isShrouded = !selectedWorldIds.includes(domain.worldId)
            if (!isShrouded) return null
            return (
              <div
                key={`mist-${domain.worldId}`}
                aria-hidden="true"
                className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 transition-opacity duration-700"
                style={{
                  left: `${domain.continentPos.x}%`,
                  top: `${domain.continentPos.y}%`,
                  width: '30%',
                  height: '18%',
                  zIndex: 12,
                }}
              >
                <div
                  className="absolute inset-0 rounded-full blur-md animate-pulse"
                  style={{
                    animationDuration: `${4.6 + (idx % 3) * 1.1}s`,
                    background:
                      'radial-gradient(ellipse at 50% 50%, rgba(186, 204, 224, 0.56) 0%, rgba(100, 122, 148, 0.36) 44%, rgba(15, 23, 42, 0) 76%)',
                  }}
                />
                <div
                  className="absolute -inset-2 rounded-full blur-lg"
                  style={{
                    background:
                      'radial-gradient(ellipse at 38% 58%, rgba(226, 236, 248, 0.38) 0%, rgba(148, 163, 184, 0.2) 52%, transparent 80%)',
                  }}
                />
              </div>
            )
          })}

          {/* 9 Interactive Nation Landmarks */}
          {AXIOMVERSE_DOMAINS.map((domain, idx) => {
            const pct = restorationByWorld[domain.worldId] ?? 0
            const isShrouded = !selectedWorldIds.includes(domain.worldId)
            const st = getNationState(domain, pct, continentUnified)
            const isFocused = focusedWorldId === domain.worldId
            const dotColor = isShrouded
              ? '#94a3b8'
              : st === 'unified'
                ? '#e6c36a'
                : st === 'restoring'
                  ? '#3fe0ee'
                  : '#ff5a4e'
            const shortName = domain.name.slice(0, 2)

            return (
              <button
                key={domain.worldId}
                type="button"
                onClick={(e) => {
                  e.stopPropagation()
                  focusNation(domain)
                }}
                style={{
                  left: `${domain.continentPos.x}%`,
                  top: `${domain.continentPos.y}%`,
                  zIndex: isFocused ? 25 : isShrouded ? 14 : 16,
                  opacity: isShrouded && !isFocused ? 0.78 : 1,
                }}
                aria-label={`${domain.subject} · ${domain.name}${isShrouded ? '（迷雾笼罩）' : ''}`}
                className="absolute -translate-x-1/2 -translate-y-1/2 group cursor-pointer focus:outline-none transition-opacity"
              >
                <div className="relative flex flex-col items-center">
                  {/* Focused Order-Cyan / Relic-Gold / Mist Reticle Ring */}
                  {isFocused && (
                    <span
                      className="absolute -top-2.5 w-11 h-11 rounded-full border border-dashed animate-spin pointer-events-none"
                      style={{
                        borderColor: isShrouded ? '#cbd5e1' : st === 'unified' ? '#e6c36a' : '#3fe0ee',
                        animationDuration: '12s',
                        boxShadow: `0 0 18px ${dotColor}66`,
                      }}
                    />
                  )}

                  {/* Compass Diamond Node */}
                  <span
                    className={`atlas-compass relative w-5 h-5 rotate-45 rounded-[5px] flex items-center justify-center transition-transform group-hover:scale-110 group-active:scale-95 ${
                      isFocused && !isShrouded ? 'scale-115 animate-order-pulse' : isFocused ? 'scale-110' : ''
                    }`}
                    style={{
                      background: isShrouded
                        ? 'linear-gradient(135deg, #273449, #0f172a)'
                        : st === 'unified'
                          ? 'linear-gradient(135deg, #2d2410, #161108)'
                          : st === 'restoring'
                            ? 'linear-gradient(135deg, #0d3a44, #071920)'
                            : 'linear-gradient(135deg, #221114, #0c070a)',
                      border: `1.6px ${isShrouded ? 'dashed' : 'solid'} ${dotColor}`,
                      boxShadow: isShrouded ? '0 0 10px rgba(148,163,184,0.45)' : `0 0 12px ${dotColor}99`,
                    }}
                  >
                    <span
                      className="-rotate-45 text-[8.5px] font-black font-display leading-none"
                      style={{ color: dotColor }}
                    >
                      {isShrouded ? '雾' : st === 'unified' ? '★' : CHAPTER_CN[idx]}
                    </span>
                  </span>

                  {/* Crisp High-Contrast Nation Nameplate */}
                  <div
                    data-active={isFocused} className="atlas-pin mt-1 px-2 py-[2px] rounded-full whitespace-nowrap flex items-center gap-1 border shadow-[0_3px_10px_rgba(0,0,0,0.7)] transition-all"
                    style={
                      isFocused
                        ? isShrouded
                          ? {
                              background: 'linear-gradient(135deg, #334155 0%, #1e293b 100%)',
                              borderColor: 'rgba(226,232,240,0.85)',
                              color: '#f8fafc',
                            }
                          : {
                              background:
                                st === 'unified'
                                  ? 'linear-gradient(135deg, #b8902f 0%, #8f6b18 100%)'
                                  : 'linear-gradient(135deg, #12c4d6 0%, #0a8a9c 100%)',
                              borderColor: 'rgba(255,255,255,0.88)',
                              color: '#ffffff',
                            }
                        : isShrouded
                          ? {
                              background: 'rgba(15, 23, 42, 0.78)',
                              borderColor: 'rgba(148, 163, 184, 0.5)',
                              color: '#cbd5e1',
                            }
                          : {
                              background: 'rgba(7, 13, 24, 0.88)',
                              borderColor: `${dotColor}80`,
                              color: '#f1f5f9',
                            }
                    }
                  >
                    <span
                      className="w-1.5 h-1.5 rounded-full shrink-0"
                      style={{ background: isFocused ? '#ffffff' : dotColor }}
                    />
                    <span className="text-[9.5px] font-bold font-display leading-tight">
                      {isFocused ? `${domain.subject} · ${domain.name}` : `${domain.subject}·${shortName}`}
                    </span>
                    {isShrouded ? (
                      <span className="px-1 py-[0.5px] rounded bg-slate-400/20 text-slate-300 text-[8px] font-bold leading-none">
                        迷雾
                      </span>
                    ) : !isFocused && domain.worldId === 'entropy' ? (
                      <span className="px-1 py-[0.5px] rounded bg-orange-400/25 text-amber-200 text-[8px] font-bold leading-none">
                        双模
                      </span>
                    ) : !isFocused && domain.worldId !== 'axiom' ? (
                      <span className="px-1 py-[0.5px] rounded bg-cyan-400/20 text-[#7be9f5] text-[8px] font-bold leading-none">
                        游戏
                      </span>
                    ) : null}
                  </div>
                </div>
              </button>
            )
          })}

          {/* Outer Uncharted Frontier Anchors (Custom "Other" subjects shine immediately!) */}
          {UNCHARTED_FRONTIER_SPOTS.map((spot) => {
            const draft = frontierDrafts.find((d) => d.spotId === spot.id)
            return (
              <button
                key={spot.id}
                type="button"
                onClick={(e) => {
                  e.stopPropagation()
                  onOpenFrontierSpot(spot)
                }}
                style={{
                  left: `${spot.x}%`,
                  top: `${spot.y}%`,
                  zIndex: draft ? 22 : 18,
                  opacity: draft || continentUnified ? 1 : 0.62,
                }}
                className="absolute -translate-x-1/2 -translate-y-1/2 cursor-pointer group focus:outline-none transition-opacity"
                title={spot.hint}
              >
                <div
                  className="px-2 py-0.5 rounded-full border border-dashed backdrop-blur-sm flex items-center gap-1 whitespace-nowrap shadow-md transition-transform group-hover:scale-105 group-active:scale-95"
                  style={
                    draft
                      ? {
                          background: 'rgba(10, 44, 52, 0.88)',
                          borderColor: '#3fe0ee',
                          color: '#e0fbff',
                        }
                      : continentUnified
                        ? {
                            background: 'rgba(10, 18, 32, 0.84)',
                            borderColor: 'rgba(230, 195, 106, 0.72)',
                            color: '#fef3c7',
                          }
                        : {
                            background: 'rgba(10, 16, 26, 0.65)',
                            borderColor: 'rgba(148, 163, 184, 0.45)',
                            color: '#cbd5e1',
                          }
                  }
                >
                  <Compass
                    className={`w-2.5 h-2.5 shrink-0 ${continentUnified ? 'text-[#e6c36a]' : 'text-slate-400'}`}
                  />
                  <span className="text-[9px] font-bold font-display">
                    {draft ? `${draft.subjectName}·${draft.regionName}` : continentUnified ? `? ${spot.name}` : '未知迷雾'}
                  </span>
                </div>
              </button>
            )
          })}
        </div>
      </div>

      {/* =====================================================================
          2.9s 3D Hardcover 《万象公理典》 Book-Opening & Page-Flip Ceremony (Portaled to body for true fullscreen!)
         ===================================================================== */}
      {showIntro &&
        (() => {
          const introNode = (
            <button type="button" className="codex-opening force-dark" aria-label="跳过开场" onClick={() => setShowIntro(false)}>
              <span className="codex-book-stage">
                <span className="codex-book-cover" />
              </span>
              <span className="font-display">万象裂陆</span>
            </button>
          )
          return typeof document !== 'undefined' ? createPortal(introNode, document.body) : introNode
        })()}

      {/* =====================================================================
          PDF Page 7 Easter Egg: 「第一张测试桌」(Back of the Codex Map)
         ===================================================================== */}
      {showBackEasterEgg && (
        <AnimatedModal
          onClose={() => setShowBackEasterEgg(false)}
          zIndexClass="z-[90]"
          sheetOnMobile={false}
          staggerMs={44}
          panelClassName="force-dark w-full max-w-sm rounded-[22px] overflow-hidden border border-[#e6c36a]/45 bg-[#0b111d] text-slate-100 shadow-2xl"
        >
          {(requestClose) => (
            <>
              <div className="relative h-44 overflow-hidden">
                <img
                  src="/assets/codex_cover_diorama.jpg"
                  alt="第一张测试桌"
                  className="w-full h-full object-cover brightness-90"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#0b111d] via-transparent to-black/35" />
                <button
                  type="button"
                  onClick={requestClose}
                  className="absolute top-3 right-3 w-7 h-7 rounded-full bg-black/65 text-slate-200 flex items-center justify-center cursor-pointer"
                  aria-label="关闭彩蛋"
                >
                  <X className="w-4 h-4" />
                </button>
                <div className="absolute bottom-2.5 left-4">
                  <span className="text-[10px] tracking-[0.26em] text-[#e6c36a] font-bold uppercase">
                    CREATORS&apos; EASTER EGG
                  </span>
                  <h3 className="text-base font-bold font-display text-white">典籍背面 · 《第一张测试桌》</h3>
                </div>
              </div>

              <div className="p-4 space-y-2.5 text-xs leading-relaxed text-slate-300">
                <p data-anime-stagger>
                  翻开古老地图的背面，能看见最早的手绘裂陆草图、三把并排的椅子、一只磨损的白色国际象棋子，以及被反复涂改过的桥头线路。
                </p>
                <div
                  data-anime-stagger
                  className="rounded-[12px] p-3 bg-white/5 border border-white/10 space-y-1 text-[11px]"
                >
                  <div className="font-bold text-[#e6c36a]">制作组署名 · 浙理 AI 校园黑客大赛</div>
                  <div className="text-slate-300">前端与世界观交互 · 后端与符号引擎 · 剧情与测试策划</div>
                  <div className="text-slate-400 italic pt-1">
                    「知识不是用来把所有空格涂成绿色的。真正的理解让我们知道什么可以确认、什么还需等待。」
                  </div>
                </div>
              </div>
            </>
          )}
        </AnimatedModal>
      )}
    </div>
  )
}
