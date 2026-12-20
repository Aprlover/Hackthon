import { fadeOverlayIn } from '../utils/animeMotion'
import { useBackHandler } from '../utils/backNavigation'
import { useEffect, useRef, useState } from 'react'
import type { SpeedMode } from '../types'
import { soundEngine } from '../utils/soundEngine'

export interface FinisherProblemSummary {
  index: number
  topicLabel: string
  pieceName?: string
}

interface Props {
  totalSolved: number
  totalProblems: number
  maxCombo: number
  episodeTitle: string
  problemSummaries?: FinisherProblemSummary[]
  speedMode: SpeedMode
  onDone: () => void
}

type BeatId = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7

interface Shard {
  cx: number
  cy: number
  pts: Array<[number, number]>
  vx: number
  vy: number
  rot: number
  vrot: number
  tint: string
  border: string
}

interface GlyphParticle {
  char: string
  x: number
  y: number
  vy: number
  vx: number
  size: number
  phase: number
  color: string
}

interface DebrisTri {
  x: number
  y: number
  vx: number
  vy: number
  size: number
  rot: number
  vrot: number
  fill: string
  stroke: string
}

interface Feather {
  x: number
  y: number
  vx: number
  vy: number
  size: number
  rot: number
  swayPhase: number
  gold: boolean
}

// Timeline boundaries in seconds (at 1x speed)
const T_SHATTER_END = 0.72
const T_CODEX_END = 2.08
const T_SUMMON_END = 3.45
const T_EYES_END = 4.20
const T_IMPACT_END = 4.86
const T_SHOCK_END = 5.62
const T_POP_END = 6.48
const T_STATS_SHOW = 6.95

function getBeatForTime(t: number): BeatId {
  if (t < T_SHATTER_END) return 0
  if (t < T_CODEX_END) return 1
  if (t < T_SUMMON_END) return 2
  if (t < T_EYES_END) return 3
  if (t < T_IMPACT_END) return 4
  if (t < T_SHOCK_END) return 5
  if (t < T_POP_END) return 6
  return 7
}

function easeOutCubic(x: number): number {
  const c = Math.max(0, Math.min(1, x))
  return 1 - Math.pow(1 - c, 3)
}

function easeOutQuart(x: number): number {
  const c = Math.max(0, Math.min(1, x))
  return 1 - Math.pow(1 - c, 4)
}

function easeInExpo(x: number): number {
  const c = Math.max(0, Math.min(1, x))
  return c === 0 ? 0 : Math.pow(2, 10 * c - 10)
}

/** Draw a razor-sharp concave 4-pointed anime star flare */
function drawFourPointStar(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  innerRatio: number,
  rotation = 0,
) {
  ctx.save()
  ctx.translate(cx, cy)
  ctx.rotate(rotation)
  ctx.beginPath()
  const irx = rx * innerRatio
  const iry = ry * innerRatio
  ctx.moveTo(0, -ry)
  ctx.quadraticCurveTo(irx, -iry, rx, 0)
  ctx.quadraticCurveTo(irx, iry, 0, ry)
  ctx.quadraticCurveTo(-irx, iry, -rx, 0)
  ctx.quadraticCurveTo(-irx, -iry, 0, -ry)
  ctx.closePath()
  ctx.fill()
  ctx.restore()
}

/** Draw a stylized iconic White-Gold Chess King Crown silhouette (for meteor drop & hitstop) */
function drawCrownSilhouette(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  scaleX: number,
  scaleY: number,
  fill: string,
  stroke: string,
  lineWidth = 4,
) {
  ctx.save()
  ctx.translate(cx, cy)
  ctx.scale(scaleX, scaleY)

  ctx.beginPath()
  // Crown base band
  ctx.moveTo(-64, 48)
  ctx.lineTo(64, 48)
  ctx.lineTo(74, 24)
  // Crown arches & 3 peaks
  ctx.lineTo(92, -32)
  ctx.lineTo(44, -6)
  ctx.lineTo(0, -56)
  ctx.lineTo(-44, -6)
  ctx.lineTo(-92, -32)
  ctx.lineTo(-74, 24)
  ctx.closePath()

  ctx.fillStyle = fill
  ctx.fill()
  if (lineWidth > 0) {
    ctx.strokeStyle = stroke
    ctx.lineWidth = lineWidth
    ctx.lineJoin = 'round'
    ctx.stroke()
  }

  // Royal cross finial atop crown
  ctx.fillStyle = fill
  ctx.fillRect(-8, -94, 16, 42)
  ctx.fillRect(-24, -80, 48, 14)
  if (lineWidth > 0) {
    ctx.strokeRect(-8, -94, 16, 42)
    ctx.strokeRect(-24, -80, 48, 14)
  }

  // Base rim ornament line
  ctx.beginPath()
  ctx.moveTo(-68, 34)
  ctx.lineTo(68, 34)
  ctx.strokeStyle = stroke
  ctx.lineWidth = Math.max(2, lineWidth * 0.7)
  ctx.stroke()

  ctx.restore()
}

/** Build deterministic polygonal shards covering viewport for Beat 0 screen-shatter */
function createShatterShards(w: number, h: number): Shard[] {
  const shards: Shard[] = []
  const cols = 5
  const rows = 4
  const cw = w / cols
  const ch = h / rows
  const cxAll = w * 0.5
  const cyAll = h * 0.5

  // Jittered grid vertices
  const grid: Array<Array<[number, number]>> = []
  for (let r = 0; r <= rows; r++) {
    const row: Array<[number, number]> = []
    for (let c = 0; c <= cols; c++) {
      const edgeX = c === 0 || c === cols
      const edgeY = r === 0 || r === rows
      const jx = edgeX ? 0 : (Math.sin(r * 13.7 + c * 7.3) * 0.34) * cw
      const jy = edgeY ? 0 : (Math.cos(r * 9.1 + c * 17.5) * 0.34) * ch
      row.push([c * cw + jx, r * ch + jy])
    }
    grid.push(row)
  }

  const tints = [
    'rgba(10, 20, 42, 0.92)',
    'rgba(16, 29, 58, 0.90)',
    'rgba(8, 15, 34, 0.94)',
    'rgba(22, 36, 68, 0.88)',
  ]

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const p0 = grid[r][c]
      const p1 = grid[r][c + 1]
      const p2 = grid[r + 1][c + 1]
      const p3 = grid[r + 1][c]
      const tris: Array<Array<[number, number]>> =
        (r + c) % 2 === 0
          ? [
              [p0, p1, p2],
              [p0, p2, p3],
            ]
          : [
              [p0, p1, p3],
              [p1, p2, p3],
            ]

      tris.forEach((tri, idx) => {
        const cx = (tri[0][0] + tri[1][0] + tri[2][0]) / 3
        const cy = (tri[0][1] + tri[1][1] + tri[2][1]) / 3
        const dx = cx - cxAll
        const dy = cy - cyAll
        const dist = Math.hypot(dx, dy) || 1
        const speed = 420 + (dist / Math.max(w, h)) * 980 + ((r * 7 + c * 11 + idx * 5) % 4) * 95
        shards.push({
          cx,
          cy,
          pts: tri.map(([px, py]) => [px - cx, py - cy]),
          vx: (dx / dist) * speed,
          vy: (dy / dist) * speed - 90,
          rot: 0,
          vrot: ((r + c + idx) % 2 === 0 ? 1 : -1) * (1.8 + ((r * 3 + c) % 5) * 0.55),
          tint: tints[(r + c + idx) % tints.length],
          border: (r + c + idx) % 3 === 0 ? '#22d3ee' : '#fde047',
        })
      })
    }
  }
  return shards
}

function createGlyphParticles(w: number, h: number): GlyphParticle[] {
  const syms = ['∫', 'd/dx', '∑', 'lim', '∞', '∂', 'Q.E.D.', 'π', 'Δ', 'f′(x)']
  const out: GlyphParticle[] = []
  for (let i = 0; i < 24; i++) {
    out.push({
      char: syms[i % syms.length],
      x: (0.1 + ((i * 37) % 80) / 100) * w,
      y: h * (0.45 + ((i * 23) % 55) / 100),
      vy: -(95 + (i % 5) * 48),
      vx: ((i % 2 === 0 ? 1 : -1) * (16 + (i % 4) * 14)),
      size: 16 + (i % 4) * 7,
      phase: i * 0.9,
      color: i % 3 === 0 ? '#fde047' : '#67e8f9',
    })
  }
  return out
}

function createDebrisTris(): DebrisTri[] {
  const out: DebrisTri[] = []
  for (let i = 0; i < 34; i++) {
    const angle = (i / 34) * Math.PI * 2 + (i % 3) * 0.14
    const speed = 260 + (i % 7) * 145
    const isVoid = i < 10
    out.push({
      x: 0,
      y: 0,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed * 0.72 - 140,
      size: isVoid ? 24 + (i % 4) * 14 : 9 + (i % 5) * 6,
      rot: i * 0.6,
      vrot: (i % 2 === 0 ? 1 : -1) * (3.5 + (i % 5) * 1.4),
      fill: isVoid ? '#05070e' : i % 3 === 0 ? '#fde047' : '#38bdf8',
      stroke: isVoid ? '#38bdf8' : '#ffffff',
    })
  }
  return out
}

function createFeathers(w: number, h: number): Feather[] {
  const out: Feather[] = []
  for (let i = 0; i < 22; i++) {
    out.push({
      x: ((i * 47) % 100) / 100 * w,
      y: ((i * 31) % 100) / 100 * h,
      vx: 14 + (i % 4) * 10,
      vy: -(18 + (i % 5) * 11),
      size: 4 + (i % 4) * 3.5,
      rot: (i * 0.7) % (Math.PI * 2),
      swayPhase: i * 1.2,
      gold: i % 2 === 0,
    })
  }
  return out
}

const VIDEO_CG_SRC = '/assets/finisher_execution_720p.mp4'
const VIDEO_HUD_TRIGGER_SEC = 9.05

/**
 * Primary Cinema CG Video Execution Finisher: 「公理天罚 · CHECKMATE+」
 * Plays the custom 9:16 2D lineless anime duel CG (with 90ms B&W hitstop, RGB impact frames,
 * vermilion pop-art 4-panel explosion & hair-wipe lookback) and overlays live dynamic stats
 * cleanly during the final lookback hold. Falls back automatically to CanvasFallbackFinisher
 * if a device cannot decode MP4.
 */
function CinemaVideoFinisher({
  totalSolved,
  totalProblems,
  maxCombo,
  episodeTitle,
  problemSummaries,
  speedMode,
  onDone,
  onFallback,
}: Props & { onFallback: () => void }) {
  const safeTotal = Math.max(1, totalProblems || totalSolved || 1)
  const safeSolved = Math.max(0, Math.min(safeTotal, totalSolved || safeTotal))
  const isAllClear = safeSolved >= safeTotal
  const visibleBadges = (problemSummaries || []).slice(0, 5)
  const extraBadgeCount = Math.max(0, (problemSummaries?.length || 0) - visibleBadges.length)
  const videoRef = useRef<HTMLVideoElement | null>(null)
  const [showHud, setShowHud] = useState(false)
  const [showStats, setShowStats] = useState(false)
  const [ended, setEnded] = useState(false)
  const [isMutedFallback, setIsMutedFallback] = useState(false)
  const hudTimerRef = useRef<number | null>(null)

  const onFallbackRef = useRef(onFallback)
  onFallbackRef.current = onFallback
  const initSpeedRef = useRef(speedMode)

  useEffect(() => {
    const v = videoRef.current
    if (!v) return
    v.playbackRate = speedMode === '2x' ? 1.5 : 1.0
  }, [speedMode])

  useEffect(() => {
    const v = videoRef.current
    if (!v) return
    v.playbackRate = initSpeedRef.current === '2x' ? 1.5 : 1.0
    v.muted = false
    const playPromise = v.play()
    if (playPromise && typeof playPromise.catch === 'function') {
      playPromise.catch(() => {
        // Browser autoplay policy blocked unmuted audio -> seamlessly retry muted with unmute pill
        v.muted = true
        setIsMutedFallback(true)
        v.play().catch(() => {
          onFallbackRef.current()
        })
      })
    }
    return () => {
      if (hudTimerRef.current !== null) window.clearTimeout(hudTimerRef.current)
    }
  }, [])

  const revealHud = () => {
    if (!showHud) {
      setShowHud(true)
      hudTimerRef.current = window.setTimeout(() => setShowStats(true), 220)
    }
  }

  return (
    <div
      onClick={() => {
        if (showStats || ended) onDone()
      }}
      ref={fadeOverlayIn}
      className="fixed inset-0 z-50 bg-[#03050c] flex items-center justify-center overflow-hidden select-none"
    >
      {/* Top-left subtle Unmute pill (only shown if browser forced muted autoplay) */}
      {isMutedFallback && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation()
            const v = videoRef.current
            if (v) {
              v.muted = false
              v.volume = 1
            }
            setIsMutedFallback(false)
          }}
          className="absolute top-3.5 left-3.5 sm:top-4 sm:left-4 z-50 px-3 py-1.5 rounded-full bg-black/75 hover:bg-black/95 border border-cyan-300/45 text-[11px] sm:text-xs font-semibold text-cyan-200 hover:text-white backdrop-blur-md cursor-pointer transition"
        >
          🔇 开启处决音效
        </button>
      )}

      {/* Top-right subtle Skip button */}
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation()
          onDone()
        }}
        className="absolute top-3.5 right-3.5 sm:top-4 sm:right-4 z-50 px-3 py-1.5 rounded-full bg-black/70 hover:bg-black/90 border border-white/25 text-[11px] sm:text-xs text-slate-200 hover:text-white backdrop-blur-md cursor-pointer transition"
      >
        跳过处决 ⏭
      </button>

      {/* Atmospheric ambient glow flanking 9:16 cinema column on wide desktop screens */}
      <div
        aria-hidden="true"
        className="pointer-events-none hidden sm:block absolute inset-0 bg-[radial-gradient(ellipse_at_center,rgba(34,211,238,0.16)_0%,rgba(6,11,24,0.92)_58%,#03050c_100%)]"
      />

      {/* Responsive 9:16 full-bleed mobile / centered cinema theater column on desktop */}
      <div className="relative w-full h-full sm:w-auto sm:h-full sm:aspect-[9/16] max-w-full overflow-hidden bg-black sm:shadow-[0_0_80px_rgba(34,211,238,0.22)]">
        <video
          ref={videoRef}
          src={VIDEO_CG_SRC}
          playsInline
          preload="auto"
          onTimeUpdate={(e) => {
            if (e.currentTarget.currentTime >= VIDEO_HUD_TRIGGER_SEC) {
              revealHud()
            }
          }}
          onEnded={() => {
            setEnded(true)
            revealHud()
          }}
          onError={() => onFallback()}
          className="w-full h-full object-cover"
        />

        {/* Live Dynamic Slanted RPG Finisher HUD (appears cleanly at 9.05s lookback smile) */}
        {showHud && (
          <div className="absolute inset-0 z-30 flex flex-col justify-between pointer-events-none safe-top safe-bottom">
            {/* Subtle readability bottom vignette concentrated in lower third so character CG stays unobstructed */}
            <div className="pointer-events-none absolute inset-x-0 bottom-0 h-[36%] bg-gradient-to-t from-black/95 via-black/62 to-transparent" />

            {/* Top Clean Closing Quote (Never crowds into ugly ellipsis) */}
            <div className="relative pt-12 sm:pt-7 px-4 flex justify-center">
              <div className="max-w-sm rounded-xl bg-black/58 border border-[#3fe0ee]/30 px-3.5 py-1.5 backdrop-blur-md text-center animate-dialogue-rise">
                <div className="text-[9.5px] tracking-[0.26em] text-[#e6c36a] font-bold uppercase">
                  AXIOM RESTORED
                </div>
                <div className="text-xs sm:text-sm font-display text-cyan-50 font-bold mt-0.5 truncate">
                  「公理归位，黑王谬误已彻底清算。」
                </div>
              </div>
            </div>

            {/* Bottom Compact Codex Settlement Dock (anchored in lower third — zero overlap over waist/book!) */}
            <div className="relative px-3.5 sm:px-5 pb-3.5 sm:pb-6 flex flex-col gap-2">
              {/* Row 1: Compact Order-Cyan / Relic-Gold Slanted Finisher Ribbon + Codex Fragment Reward */}
              <div className="flex items-end justify-between gap-2 animate-finisher-plate-slam">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5 ml-2 mb-1">
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 bg-gradient-to-r from-[#0fb5c8] to-[#0a8a9c] text-white text-[10px] font-black tracking-widest shadow-[2px_2px_0_#000000]">
                      斩杀 · {isAllClear ? `${safeTotal}题全破` : `${safeSolved}/${safeTotal}题`}
                    </span>
                    <span
                      className="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-bold border animate-dialogue-rise"
                      style={{
                        background: 'rgba(230,195,106,0.16)',
                        borderColor: 'rgba(230,195,106,0.55)',
                        color: '#f3e2b0',
                      }}
                    >
                      ✦ 公理残页 +1
                    </span>
                  </div>

                  <div className="relative flex items-center gap-2 bg-black/90 border-y border-l-4 border-[#3fe0ee] pl-2.5 pr-4 py-2 shadow-[5px_5px_0_rgba(230,195,106,0.45)]">
                    <svg
                      viewBox="0 0 64 64"
                      className="w-7 h-7 shrink-0 drop-shadow-[0_0_10px_rgba(63,224,238,0.85)]"
                    >
                      <path
                        d="M32 2 L38 26 L62 32 L38 38 L32 62 L26 38 L2 32 L26 26 Z"
                        fill="#3fe0ee"
                      />
                      <path
                        d="M32 10 L35.5 28.5 L54 32 L35.5 35.5 L32 54 L28.5 35.5 L10 32 L28.5 28.5 Z"
                        fill="#fef08a"
                      />
                    </svg>
                    <div className="min-w-0">
                      <div className="text-base sm:text-xl font-black italic font-display tracking-wider text-white leading-none">
                        公理天罚 · CHECKMATE+
                      </div>
                      <div className="text-[9px] font-semibold tracking-[0.18em] text-slate-300/85 mt-0.5 truncate">
                        {episodeTitle} · SYMPY VERIFIED
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Row 2: Adaptive N-Cell Problem Grid (5 questions -> 5 cells, 3 questions -> 3 cells) */}
              {visibleBadges.length > 0 && (
                <div
                  className="grid gap-1 animate-dialogue-rise"
                  style={{
                    gridTemplateColumns: `repeat(${Math.min(5, visibleBadges.length + (extraBadgeCount > 0 ? 1 : 0))}, minmax(0, 1fr))`,
                  }}
                >
                  {visibleBadges.map((b) => (
                    <div
                      key={b.index}
                      className="px-1.5 py-1 rounded bg-black/82 border border-[#3fe0ee]/35 text-center backdrop-blur-sm"
                    >
                      <div className="text-[9px] font-mono font-bold text-[#3fe0ee] leading-none">
                        #{b.index} ✓
                      </div>
                      <div className="text-[9.5px] font-semibold text-slate-100 truncate mt-0.5 leading-tight">
                        {b.topicLabel}
                      </div>
                    </div>
                  ))}
                  {extraBadgeCount > 0 && (
                    <div className="px-1.5 py-1 rounded bg-black/82 border border-[#e6c36a]/45 text-center backdrop-blur-sm flex flex-col justify-center">
                      <div className="text-[9px] font-mono font-bold text-[#e6c36a] leading-none">
                        +{extraBadgeCount}
                      </div>
                      <div className="text-[9px] text-amber-100 leading-tight mt-0.5">全破</div>
                    </div>
                  )}
                </div>
              )}

              {/* Row 3: Compact Dynamic Stat Strip + Continue CTA */}
              {showStats && (
                <div className="flex flex-col gap-1.5">
                  <div className="grid grid-cols-3 gap-1.5">
                    <div
                      className="bg-black/85 border-b-2 border-[#e6c36a] px-2 py-1.5 flex items-baseline justify-between gap-1 animate-finisher-stat-pop"
                      style={{ animationDelay: '0ms' }}
                    >
                      <span className="text-[9.5px] font-bold text-slate-300 whitespace-nowrap">
                        {isAllClear ? '全破' : '答对'}
                      </span>
                      <span className="text-sm sm:text-lg font-black font-mono text-[#e6c36a] tabular-nums whitespace-nowrap">
                        {safeSolved}/{safeTotal}题
                      </span>
                    </div>

                    <div
                      className="bg-black/85 border-b-2 border-[#3fe0ee] px-2 py-1.5 flex items-baseline justify-between gap-1 animate-finisher-stat-pop"
                      style={{ animationDelay: '90ms' }}
                    >
                      <span className="text-[9.5px] font-bold text-slate-300 whitespace-nowrap">连击</span>
                      <span className="text-sm sm:text-lg font-black font-mono text-[#3fe0ee] tabular-nums whitespace-nowrap">
                        x{maxCombo}
                      </span>
                    </div>

                    <div
                      className="bg-black/85 border-b-2 border-emerald-400 px-2 py-1.5 flex items-baseline justify-between gap-1 animate-finisher-stat-pop"
                      style={{ animationDelay: '180ms' }}
                    >
                      <span className="text-[9.5px] font-bold text-slate-300 whitespace-nowrap">验算</span>
                      <span className="text-sm sm:text-lg font-black font-mono text-emerald-300 tabular-nums whitespace-nowrap">
                        100%
                      </span>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={onDone}
                    className="pointer-events-auto self-end px-2 py-0.5 text-right cursor-pointer group"
                  >
                    <div className="text-xs font-black font-display tracking-widest text-white group-hover:text-[#3fe0ee] transition animate-pulse">
                      收卷继续 &gt;&gt;
                    </div>
                  </button>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

export function ExecutionFinisher(props: Props) {
  const [useCanvasFallback, setUseCanvasFallback] = useState(false)
  useBackHandler(true, () => {
    props.onDone()
    return true
  })
  if (!useCanvasFallback) {
    return <CinemaVideoFinisher {...props} onFallback={() => setUseCanvasFallback(true)} />
  }
  return <CanvasFallbackFinisher {...props} />
}

/**
 * Fallback 8-Beat HTML5 Canvas Execution Finisher (preserved for devices without MP4 decode)
 */
function CanvasFallbackFinisher({ totalSolved, totalProblems, maxCombo, episodeTitle, speedMode, onDone }: Props) {
  const safeTotal = Math.max(1, totalProblems || totalSolved || 1)
  const safeSolved = Math.max(0, Math.min(safeTotal, totalSolved || safeTotal))
  const [beat, setBeat] = useState<BeatId>(0)
  const [showStats, setShowStats] = useState(false)
  const [popPanelCount, setPopPanelCount] = useState(0)

  const stageRef = useRef<HTMLDivElement | null>(null)
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const mediaImgRef = useRef<HTMLImageElement | null>(null)
  const speedMulRef = useRef(speedMode === '2x' ? 2.0 : 1.0)
  speedMulRef.current = speedMode === '2x' ? 2.0 : 1.0

  // Preload all 4 high-craft cel-shaded finisher illustrations immediately
  useEffect(() => {
    const urls = [
      '/assets/finisher_codex.jpg',
      '/assets/finisher_summon.jpg',
      '/assets/finisher_eyes.jpg',
      '/assets/finisher_finale.jpg',
    ]
    urls.forEach((src) => {
      const img = new Image()
      img.src = src
    })
  }, [])

  // Master 60fps requestAnimationFrame timeline & Canvas VFX engine
  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    let width = window.innerWidth
    let height = window.innerHeight
    let dpr = Math.min(window.devicePixelRatio || 1, 2)

    let shards = createShatterShards(width, height)
    let glyphs = createGlyphParticles(width, height)
    const debris = createDebrisTris()
    let feathers = createFeathers(width, height)

    const resize = () => {
      width = window.innerWidth
      height = window.innerHeight
      dpr = Math.min(window.devicePixelRatio || 1, 2)
      canvas.width = Math.floor(width * dpr)
      canvas.height = Math.floor(height * dpr)
      canvas.style.width = `${width}px`
      canvas.style.height = `${height}px`
      shards = createShatterShards(width, height)
      glyphs = createGlyphParticles(width, height)
      feathers = createFeathers(width, height)
    }
    resize()
    window.addEventListener('resize', resize)

    let rafId = 0
    let lastTs = performance.now()
    let simTime = 0
    let currentBeat: BeatId = 0
    let statsTriggered = false
    let impactAudioFired = false
    let lastPopPanels = 0

    // Beat 0 audio immediately on mount
    soundEngine.playGlassShatter()

    const fireBeatAudio = (b: BeatId) => {
      if (b === 1) soundEngine.playCodexUnfurl()
      else if (b === 2) soundEngine.playOrbitCharge()
      else if (b === 3) soundEngine.playEyeGlint()
      else if (b === 6) soundEngine.playPopExplosion()
      else if (b === 7) soundEngine.playCheckmateBell()
    }

    const renderFrame = (now: number) => {
      const dtReal = Math.min((now - lastTs) / 1000, 0.05)
      lastTs = now
      simTime += dtReal * speedMulRef.current

      const nextBeat = getBeatForTime(simTime)
      if (nextBeat !== currentBeat) {
        currentBeat = nextBeat
        setBeat(nextBeat)
        fireBeatAudio(nextBeat)
      }

      if (!statsTriggered && simTime >= T_STATS_SHOW) {
        statsTriggered = true
        setShowStats(true)
      }

      // Trigger Beat 4 seismic crown slam right after the 90ms silent hitstop freeze!
      if (!impactAudioFired && simTime >= 4.49) {
        impactAudioFired = true
        soundEngine.playCrownImpact()
      }

      // Staggered top-left 4-panel manga inset reveals during Beat 6
      if (currentBeat === 6) {
        const localPop = simTime - T_SHOCK_END
        const count = Math.min(4, Math.floor(localPop / 0.11) + 1)
        if (count !== lastPopPanels) {
          lastPopPanels = count
          setPopPanelCount(count)
        }
      }

      // Apply camera shake directly on stageRef (zero React re-renders)
      let shakeX = 0
      let shakeY = 0
      if (simTime < 0.24) {
        const mag = (1 - simTime / 0.24) * 9
        shakeX = Math.sin(simTime * 170) * mag
        shakeY = Math.cos(simTime * 195) * mag
      } else if (simTime >= 3.55 && simTime < 4.18) {
        // Subtle high-frequency anticipation tremor on eyes
        shakeX = Math.sin(simTime * 210) * 1.6
        shakeY = Math.cos(simTime * 240) * 1.2
      } else if (simTime >= 4.49 && simTime < 5.42) {
        // Massive damped earthquake shake on crown slam & shockwave!
        const decay = Math.max(0, 1 - (simTime - 4.49) / 0.93)
        const mag = decay * decay * 22
        shakeX = Math.sin(simTime * 230) * mag
        shakeY = Math.cos(simTime * 270) * mag * 0.85
      } else if (simTime >= T_SHOCK_END && simTime < T_SHOCK_END + 0.36) {
        const decay = 1 - (simTime - T_SHOCK_END) / 0.36
        const mag = decay * 13
        shakeX = Math.cos(simTime * 200) * mag
        shakeY = Math.sin(simTime * 220) * mag
      }
      if (stageRef.current) {
        stageRef.current.style.transform =
          shakeX !== 0 || shakeY !== 0 ? `translate3d(${shakeX.toFixed(1)}px, ${shakeY.toFixed(1)}px, 0)` : ''
      }

      // Dynamic kinetic camera zoom/dolly on illustration image layer (Beats 1 & 2)
      if (mediaImgRef.current) {
        if (currentBeat === 1) {
          const p = Math.max(0, Math.min(1, (simTime - T_SHATTER_END) / (T_CODEX_END - T_SHATTER_END)))
          const sc = 1.16 - easeOutCubic(Math.min(1, p * 2.2)) * 0.1 + p * 0.08
          const rot = -2.2 * (1 - easeOutCubic(p))
          mediaImgRef.current.style.transform = `scale(${sc.toFixed(3)}) rotate(${rot.toFixed(2)}deg)`
        } else if (currentBeat === 2) {
          const p = Math.max(0, Math.min(1, (simTime - T_CODEX_END) / (T_SUMMON_END - T_CODEX_END)))
          // Squash/anticipation pull-back in final 0.22s before cut!
          const pull = p > 0.84 ? Math.sin(((p - 0.84) / 0.16) * Math.PI) * 0.055 : 0
          const sc = 1.03 + p * 0.13 - pull
          const rot = 2.6 - p * 4.0
          mediaImgRef.current.style.transform = `scale(${sc.toFixed(3)}) rotate(${rot.toFixed(2)}deg)`
        } else {
          mediaImgRef.current.style.transform = ''
        }
      }

      // Clear and prepare Canvas 2D
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      ctx.clearRect(0, 0, width, height)

      const cx = width * 0.5
      const cy = height * 0.5
      const minDim = Math.min(width, height)
      const isPortrait = height > width

      // =========================================================================
      // BEAT 0 (0.00 - 0.72s): Radial Glass Screen-Shatter into Starry Void
      // =========================================================================
      if (currentBeat === 0) {
        const crackPhase = Math.min(1, simTime / 0.14)
        const explodeT = Math.max(0, simTime - 0.14)
        const explodeP = Math.min(1, explodeT / (T_SHATTER_END - 0.14))

        // Deep cosmic indigo fracture void behind shards
        const bgGrad = ctx.createRadialGradient(cx, cy, 10, cx, cy, Math.max(width, height) * 0.75)
        bgGrad.addColorStop(0, '#0f1d3d')
        bgGrad.addColorStop(0.55, '#070b1a')
        bgGrad.addColorStop(1, '#02040a')
        ctx.fillStyle = bgGrad
        ctx.fillRect(0, 0, width, height)

        // Glowing fracture starlight behind exploding glass
        ctx.save()
        ctx.globalCompositeOperation = 'lighter'
        ctx.fillStyle = `rgba(34, 211, 238, ${(0.45 * (1 - explodeP * 0.5)).toFixed(2)})`
        drawFourPointStar(ctx, cx, cy, width * 0.42 * (0.4 + explodeP), height * 0.42 * (0.4 + explodeP), 0.12, explodeP * 0.3)
        ctx.restore()

        // Render flying beveled gold-cyan polygonal shards
        const alpha = 1 - Math.max(0, (explodeP - 0.62) / 0.38)
        shards.forEach((s) => {
          const t = explodeT
          const easeT = easeOutQuart(Math.min(1, t / 0.65)) * 0.65
          const x = s.cx + s.vx * easeT
          const y = s.cy + s.vy * easeT + 520 * t * t
          const scale = Math.max(0.15, 1 - explodeP * 0.52)
          ctx.save()
          ctx.globalAlpha = alpha
          ctx.translate(x, y)
          ctx.rotate(s.rot + s.vrot * t)
          ctx.scale(scale, scale)
          ctx.beginPath()
          s.pts.forEach(([px, py], i) => {
            if (i === 0) ctx.moveTo(px, py)
            else ctx.lineTo(px, py)
          })
          ctx.closePath()
          ctx.fillStyle = s.tint
          ctx.fill()
          ctx.strokeStyle = s.border
          ctx.lineWidth = 2.4
          ctx.stroke()
          ctx.restore()
        })

        // Initial razor spiderweb crack flash (0.00 - 0.22s)
        if (simTime < 0.24) {
          ctx.save()
          ctx.globalCompositeOperation = 'lighter'
          ctx.strokeStyle = `rgba(255, 255, 255, ${(1 - simTime / 0.24).toFixed(2)})`
          ctx.lineWidth = 3.2
          for (let i = 0; i < 10; i++) {
            const ang = (i / 10) * Math.PI * 2 + 0.2
            const len = Math.max(width, height) * 0.65 * crackPhase
            ctx.beginPath()
            ctx.moveTo(cx, cy)
            ctx.lineTo(cx + Math.cos(ang + 0.08) * len * 0.45, cy + Math.sin(ang + 0.08) * len * 0.45)
            ctx.lineTo(cx + Math.cos(ang) * len, cy + Math.sin(ang) * len)
            ctx.stroke()
          }
          ctx.restore()
        }
      }

      // =========================================================================
      // BEAT 1 (0.72 - 2.08s): Codex Unfurling — Volumetric Rays, Calculus Glyphs & Wind
      // =========================================================================
      else if (currentBeat === 1) {
        const localT = simTime - T_SHATTER_END
        const p = localT / (T_CODEX_END - T_SHATTER_END)

        // Upward volumetric cyan + molten-gold rays from book spine
        ctx.save()
        ctx.globalCompositeOperation = 'lighter'
        const originY = height * (isPortrait ? 0.72 : 0.76)
        for (let i = 0; i < 12; i++) {
          const spread = -1.25 + (i / 11) * 2.5
          const ang = -Math.PI / 2 + spread * 0.65 + Math.sin(localT * 3 + i) * 0.04
          const rayLen = Math.max(width, height) * (0.75 + (i % 3) * 0.18)
          const rayW = (18 + (i % 4) * 14) * (0.7 + 0.3 * Math.sin(localT * 8 + i))
          const grad = ctx.createLinearGradient(cx, originY, cx + Math.cos(ang) * rayLen, originY + Math.sin(ang) * rayLen)
          const isGold = i % 3 === 1
          grad.addColorStop(0, isGold ? 'rgba(253,224,71,0.42)' : 'rgba(103,232,249,0.44)')
          grad.addColorStop(0.5, isGold ? 'rgba(253,224,71,0.12)' : 'rgba(34,211,238,0.14)')
          grad.addColorStop(1, 'rgba(0,0,0,0)')
          ctx.fillStyle = grad
          ctx.beginPath()
          ctx.moveTo(cx, originY)
          ctx.lineTo(cx + Math.cos(ang - 0.04) * rayLen + rayW, originY + Math.sin(ang - 0.04) * rayLen)
          ctx.lineTo(cx + Math.cos(ang + 0.04) * rayLen - rayW, originY + Math.sin(ang + 0.04) * rayLen)
          ctx.closePath()
          ctx.fill()
        }

        // Flowing wind streak lines (matching her streaming hair & teal tie)
        ctx.lineWidth = 2
        for (let i = 0; i < 14; i++) {
          const y = ((i * 73) % 100) / 100 * height
          const xStart = ((localT * (900 + i * 70) + i * 210) % (width + 420)) - 210
          const len = 110 + (i % 4) * 55
          const wg = ctx.createLinearGradient(xStart, y, xStart + len, y - 16)
          wg.addColorStop(0, 'rgba(255,255,255,0)')
          wg.addColorStop(0.5, i % 3 === 0 ? 'rgba(253,224,71,0.42)' : 'rgba(165,243,252,0.48)')
          wg.addColorStop(1, 'rgba(255,255,255,0)')
          ctx.strokeStyle = wg
          ctx.beginPath()
          ctx.moveTo(xStart, y)
          ctx.quadraticCurveTo(xStart + len * 0.5, y - 18, xStart + len, y - 12)
          ctx.stroke()
        }

        // Rising luminous calculus glyphs
        ctx.textAlign = 'center'
        glyphs.forEach((g) => {
          const gy = ((g.y + g.vy * localT) % (height + 80) + (height + 80)) % (height + 80) - 40
          const gx = g.x + Math.sin(localT * 3.4 + g.phase) * 28
          ctx.font = `700 ${g.size}px "Times New Roman", Georgia, serif`
          ctx.fillStyle = g.color
          ctx.globalAlpha = 0.25 + 0.45 * Math.sin(p * Math.PI)
          ctx.fillText(g.char, gx, gy)
        })
        ctx.restore()
      }

      // =========================================================================
      // BEAT 2 (2.08 - 3.45s): Celestial White Chess Crown & Counter-Rotating Star-Orbits
      // =========================================================================
      else if (currentBeat === 2) {
        const localT = simTime - T_CODEX_END
        const p = Math.min(1, localT / (T_SUMMON_END - T_CODEX_END))
        const orbitCx = cx
        const orbitCy = height * (isPortrait ? 0.27 : 0.25)

        // Anticipation compression right at the end (Squash & Stretch before drop!)
        const compress = p > 0.78 ? 1 - easeInExpo((p - 0.78) / 0.22) * 0.34 : 1
        const baseR = minDim * (isPortrait ? 0.36 : 0.30) * (0.72 + easeOutCubic(Math.min(1, p * 1.4)) * 0.36) * compress

        ctx.save()
        ctx.globalCompositeOperation = 'lighter'

        // Ring 1: Outer geometric calculus dial-tick orbit (tilted ellipse)
        ctx.save()
        ctx.translate(orbitCx, orbitCy)
        ctx.rotate(-0.18 + localT * 0.35)
        ctx.scale(1.38, 0.46)
        ctx.strokeStyle = 'rgba(34, 211, 238, 0.72)'
        ctx.lineWidth = 2.6
        ctx.beginPath()
        ctx.arc(0, 0, baseR, 0, Math.PI * 2)
        ctx.stroke()

        // 36 precision dial ticks around outer star-orbit
        for (let i = 0; i < 36; i++) {
          const a = (i / 36) * Math.PI * 2 + localT * 1.3
          const major = i % 6 === 0
          const r0 = baseR * (major ? 0.86 : 0.93)
          const r1 = baseR * 1.04
          ctx.strokeStyle = major ? 'rgba(253, 224, 71, 0.95)' : 'rgba(103, 232, 249, 0.55)'
          ctx.lineWidth = major ? 3 : 1.5
          ctx.beginPath()
          ctx.moveTo(Math.cos(a) * r0, Math.sin(a) * r0)
          ctx.lineTo(Math.cos(a) * r1, Math.sin(a) * r1)
          ctx.stroke()
        }
        ctx.restore()

        // Ring 2: Counter-rotating molten-gold Kepler star-orbit + inscribed star polygon
        ctx.save()
        ctx.translate(orbitCx, orbitCy)
        ctx.rotate(0.28 - localT * 0.6)
        ctx.scale(1.18, 0.56)
        ctx.strokeStyle = 'rgba(253, 224, 71, 0.85)'
        ctx.lineWidth = 3
        ctx.beginPath()
        ctx.arc(0, 0, baseR * 0.84, 0, Math.PI * 2)
        ctx.stroke()

        // Sacred geometric 6-point hexagram chords
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.45)'
        ctx.lineWidth = 1.6
        for (let pass = 0; pass < 2; pass++) {
          ctx.beginPath()
          for (let k = 0; k < 3; k++) {
            const a = (k / 3) * Math.PI * 2 + pass * Math.PI / 3 + localT * 1.8
            const px = Math.cos(a) * baseR * 0.82
            const py = Math.sin(a) * baseR * 0.82
            if (k === 0) ctx.moveTo(px, py)
            else ctx.lineTo(px, py)
          }
          ctx.closePath()
          ctx.stroke()
        }
        ctx.restore()

        // Inward-rushing anticipation charge streaks (Slow In converging onto the crown!)
        for (let i = 0; i < 20; i++) {
          const ang = (i / 20) * Math.PI * 2 + localT * 0.5
          const cycle = (localT * 2.4 + i * 0.17) % 1
          const rOuter = minDim * (0.72 * (1 - easeInExpo(cycle)))
          const rInner = Math.max(8, rOuter - 52 * (1 - cycle * 0.5))
          ctx.strokeStyle = i % 2 === 0 ? 'rgba(34, 211, 238, 0.78)' : 'rgba(253, 224, 71, 0.82)'
          ctx.lineWidth = 2.4
          ctx.beginPath()
          ctx.moveTo(orbitCx + Math.cos(ang) * rOuter, orbitCy + Math.sin(ang) * rOuter)
          ctx.lineTo(orbitCx + Math.cos(ang) * rInner, orbitCy + Math.sin(ang) * rInner)
          ctx.stroke()
        }

        // Electric-cyan lightning arcs snapping around crown
        if (Math.sin(localT * 42) > -0.25) {
          for (let b = 0; b < 3; b++) {
            const a0 = localT * 4 + b * 2.1
            ctx.strokeStyle = b === 0 ? '#ffffff' : '#22d3ee'
            ctx.lineWidth = 2.4
            ctx.beginPath()
            let px = orbitCx + Math.cos(a0) * baseR * 0.45
            let py = orbitCy + Math.sin(a0) * baseR * 0.35
            ctx.moveTo(px, py)
            for (let s = 1; s <= 5; s++) {
              px += (Math.cos(a0 + s * 0.9) * 32)
              py += (Math.sin(a0 * 1.4 + s * 1.3) * 24)
              ctx.lineTo(px, py)
            }
            ctx.stroke()
          }
        }
        ctx.restore()
      }

      // =========================================================================
      // BEAT 3 (3.45 - 4.20s): Extreme Eye Cut-In + Razor-Sharp 4-Pointed Star Glint
      // =========================================================================
      else if (currentBeat === 3) {
        const localT = simTime - T_SUMMON_END
        const p = Math.max(0, Math.min(1, localT / (T_EYES_END - T_SUMMON_END)))

        // Position razor needle lens-flare glint dead-center on her right eye's pupil
        const eyeX = width * (isPortrait ? 0.805 : 0.765)
        const eyeY = height * (isPortrait ? 0.575 : 0.56)

        ctx.save()
        ctx.globalCompositeOperation = 'lighter'

        // Snappy pop-in then crisp shimmer + final pre-impact flash
        const burst = p < 0.24 ? easeOutQuart(p / 0.24) : 1 + Math.sin(localT * 30) * 0.08
        const hRay = width * (0.22 + burst * 0.24)
        const vRay = height * (0.14 + burst * 0.16)

        // Soft radiant golden pupil halo
        const glow = ctx.createRadialGradient(eyeX, eyeY, 1, eyeX, eyeY, minDim * 0.14)
        glow.addColorStop(0, 'rgba(255, 255, 255, 0.96)')
        glow.addColorStop(0.26, 'rgba(253, 224, 71, 0.55)')
        glow.addColorStop(0.65, 'rgba(34, 211, 238, 0.16)')
        glow.addColorStop(1, 'rgba(0, 0, 0, 0)')
        ctx.fillStyle = glow
        ctx.beginPath()
        ctx.arc(eyeX, eyeY, minDim * 0.14, 0, Math.PI * 2)
        ctx.fill()

        // True needle-thin anime lens-flare cross (horizontal & vertical tapered light blades, zero eye occlusion!)
        const drawNeedleBlade = (rx: number, ry: number, color: string) => {
          ctx.save()
          ctx.translate(eyeX, eyeY)
          const g = ctx.createRadialGradient(0, 0, 0, 0, 0, Math.max(rx, ry))
          g.addColorStop(0, color)
          g.addColorStop(0.55, color)
          g.addColorStop(1, 'rgba(255,255,255,0)')
          ctx.fillStyle = g
          ctx.beginPath()
          ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2)
          ctx.fill()
          ctx.restore()
        }

        drawNeedleBlade(hRay, 4.5, 'rgba(253, 224, 71, 0.9)')
        drawNeedleBlade(4.5, vRay, 'rgba(253, 224, 71, 0.9)')
        drawNeedleBlade(hRay * 0.88, 2.0, 'rgba(255, 255, 255, 0.98)')
        drawNeedleBlade(2.0, vRay * 0.88, 'rgba(255, 255, 255, 0.98)')

        // Final 75ms pure white pre-impact flash snap
        if (p > 0.88) {
          const fa = (p - 0.88) / 0.12
          ctx.globalCompositeOperation = 'source-over'
          ctx.fillStyle = `rgba(255, 255, 255, ${fa.toFixed(2)})`
          ctx.fillRect(0, 0, width, height)
        }
        ctx.restore()
      }

      // =========================================================================
      // BEAT 4 (4.20 - 4.86s): Colossal Crown Drop + 90ms Hitstop Vacuum + RGB Impact Frames
      // =========================================================================
      else if (currentBeat === 4) {
        const localT = simTime - T_EYES_END

        // Phase 4A (0.00 - 0.20s): Hyper-velocity diagonal meteor plunge of Colossal White Chess Crown
        if (localT < 0.20) {
          const dp = easeInExpo(localT / 0.20)
          ctx.fillStyle = '#03060f'
          ctx.fillRect(0, 0, width, height)

          // Steep diagonal speed-lines
          ctx.save()
          ctx.strokeStyle = 'rgba(103, 232, 249, 0.32)'
          ctx.lineWidth = 3
          for (let i = 0; i < 32; i++) {
            const sx = ((i * 97) % 140) / 100 * width
            const sy = -height * 0.2 + ((i * 53) % 100) / 100 * height
            ctx.beginPath()
            ctx.moveTo(sx + 160, sy - 420)
            ctx.lineTo(sx - 180, sy + 480)
            ctx.stroke()
          }
          ctx.restore()

          const startX = width * 0.72
          const startY = -height * 0.2
          const endX = cx
          const endY = height * 0.62
          const curX = startX + (endX - startX) * dp
          const curY = startY + (endY - startY) * dp

          // Blinding comet plasma trail behind falling crown
          ctx.save()
          ctx.globalCompositeOperation = 'lighter'
          const beam = ctx.createLinearGradient(startX, startY, curX, curY)
          beam.addColorStop(0, 'rgba(34, 211, 238, 0)')
          beam.addColorStop(0.55, 'rgba(34, 211, 238, 0.75)')
          beam.addColorStop(1, 'rgba(255, 255, 255, 0.98)')
          ctx.strokeStyle = beam
          ctx.lineWidth = minDim * 0.22
          ctx.lineCap = 'round'
          ctx.beginPath()
          ctx.moveTo(startX, startY)
          ctx.lineTo(curX, curY)
          ctx.stroke()

          // Breaking geometric orbit halo trailing crown
          ctx.translate(curX, curY)
          ctx.rotate(-0.34)
          ctx.strokeStyle = '#fde047'
          ctx.lineWidth = 5
          ctx.beginPath()
          ctx.ellipse(0, -minDim * 0.08, minDim * 0.24, minDim * 0.07, 0, 0, Math.PI * 2)
          ctx.stroke()
          ctx.restore()

          // Stretched Colossal Crown plummeting at terminal velocity (Squash & Stretch!)
          ctx.save()
          ctx.translate(curX, curY)
          ctx.rotate(-0.34)
          const cScale = (minDim / 390) * 1.15
          drawCrownSilhouette(ctx, 0, 0, cScale * 0.88, cScale * 1.42, '#ffffff', '#fde047', 5)
          ctx.restore()
        }

        // Phase 4B (0.20 - 0.29s): 90ms ABSOLUTE HITSTOP VACUUM (Inverted B&W Freeze Frame!)
        else if (localT < 0.29) {
          ctx.fillStyle = '#ffffff'
          ctx.fillRect(0, 0, width, height)

          // Stark jet-black radial impact spikes frozen dead in time
          ctx.fillStyle = '#050507'
          for (let i = 0; i < 28; i++) {
            const a0 = (i / 28) * Math.PI * 2
            const a1 = a0 + 0.085
            const rIn = minDim * 0.17
            const rOut = Math.max(width, height) * 0.95
            ctx.beginPath()
            ctx.moveTo(cx + Math.cos(a0) * rIn, cy + Math.sin(a0) * rIn)
            ctx.lineTo(cx + Math.cos(a0 - 0.02) * rOut, cy + Math.sin(a0 - 0.02) * rOut)
            ctx.lineTo(cx + Math.cos(a1 + 0.02) * rOut, cy + Math.sin(a1 + 0.02) * rOut)
            ctx.lineTo(cx + Math.cos(a1) * rIn, cy + Math.sin(a1) * rIn)
            ctx.closePath()
            ctx.fill()
          }

          // Squashed Colossal Black Silhouette Crown slamming flat on impact!
          const cScale = (minDim / 390) * 1.38
          drawCrownSilhouette(ctx, cx, cy, cScale * 1.36, cScale * 0.68, '#050507', '#ffffff', 4)

          // Razor white diagonal bisecting slash line
          ctx.strokeStyle = '#ffffff'
          ctx.lineWidth = 10
          ctx.beginPath()
          ctx.moveTo(-width * 0.1, height * 0.78)
          ctx.lineTo(width * 1.1, height * 0.22)
          ctx.stroke()
        }

        // Phase 4C (0.29 - 0.66s): RGB CHROMATIC ABERRATION SAKUGA IMPACT FRAMES (Douyin 00:05!)
        else {
          const frameIdx = Math.floor((localT - 0.29) / 0.055)
          const invert = frameIdx % 2 === 1
          ctx.fillStyle = invert ? '#050508' : '#020204'
          ctx.fillRect(0, 0, width, height)

          const focalX = width * (isPortrait ? 0.54 : 0.64)
          const focalY = height * (isPortrait ? 0.44 : 0.36)
          const maxR = Math.max(width, height) * 1.25

          const drawImpactLayer = (ox: number, oy: number, color: string, comp: GlobalCompositeOperation) => {
            ctx.save()
            ctx.globalCompositeOperation = comp
            ctx.translate(ox, oy)
            ctx.fillStyle = color

            // High-velocity radial speed-line wedges converging on target silhouette
            const rayCount = 34
            for (let i = 0; i < rayCount; i++) {
              const a = (i / rayCount) * Math.PI * 2 + frameIdx * 0.09
              const wAng = 0.045 + (i % 3) * 0.024
              const innerR = minDim * (0.14 + (i % 4) * 0.035)
              ctx.beginPath()
              ctx.moveTo(focalX + Math.cos(a) * innerR, focalY + Math.sin(a) * innerR)
              ctx.lineTo(focalX + Math.cos(a - wAng) * maxR, focalY + Math.sin(a - wAng) * maxR)
              ctx.lineTo(focalX + Math.cos(a + wAng) * maxR, focalY + Math.sin(a + wAng) * maxR)
              ctx.closePath()
              ctx.fill()
            }

            // Crushed white-hot target crown-star silhouette
            const s = minDim * (0.16 + (frameIdx % 2) * 0.03)
            ctx.beginPath()
            for (let k = 0; k < 10; k++) {
              const a = (k / 10) * Math.PI * 2 + frameIdx * 0.2
              const r = k % 2 === 0 ? s * 1.45 : s * 0.58
              const px = focalX + Math.cos(a) * r
              const py = focalY + Math.sin(a) * r
              if (k === 0) ctx.moveTo(px, py)
              else ctx.lineTo(px, py)
            }
            ctx.closePath()
            ctx.fill()

            // Violent diagonal bisecting slash ray
            ctx.strokeStyle = color
            ctx.lineWidth = 14
            ctx.beginPath()
            ctx.moveTo(focalX - maxR, focalY + maxR * 0.42)
            ctx.lineTo(focalX + maxR, focalY - maxR * 0.42)
            ctx.stroke()
            ctx.restore()
          }

          // Triple-channel RGB Chromatic Split (Red left, Cyan/Blue right, Pure White center!)
          const split = 11 - (localT - 0.29) * 14
          drawImpactLayer(-split, -2, 'rgba(255, 38, 0, 0.92)', 'lighter')
          drawImpactLayer(split, 2, 'rgba(0, 232, 255, 0.92)', 'lighter')
          drawImpactLayer(0, 0, invert ? '#fff7d6' : '#ffffff', 'lighter')
        }
      }

      // =========================================================================
      // BEAT 5 (4.86 - 5.62s): Molten-Gold Elliptical Shockwave & Enemy Void Shatter
      // =========================================================================
      else if (currentBeat === 5) {
        const localT = simTime - T_IMPACT_END
        const p = Math.min(1, localT / (T_SHOCK_END - T_IMPACT_END))
        const ease = easeOutQuart(p)

        // Dark charred arena floor void
        const bg = ctx.createRadialGradient(cx, height * 0.58, 12, cx, height * 0.58, Math.max(width, height) * 0.8)
        bg.addColorStop(0, '#2a1806')
        bg.addColorStop(0.45, '#0b0a12')
        bg.addColorStop(1, '#030408')
        ctx.fillStyle = bg
        ctx.fillRect(0, 0, width, height)

        // Molten gold cracked ground fissures
        ctx.save()
        ctx.strokeStyle = `rgba(253, 224, 71, ${(0.85 * (1 - p * 0.35)).toFixed(2)})`
        ctx.lineWidth = 3.2
        for (let i = 0; i < 8; i++) {
          const ang = (i / 8) * Math.PI * 2
          const len = minDim * (0.28 + ease * 0.52)
          ctx.beginPath()
          ctx.moveTo(cx, height * 0.58)
          ctx.lineTo(cx + Math.cos(ang) * len * 0.55, height * 0.58 + Math.sin(ang) * len * 0.22)
          ctx.lineTo(cx + Math.cos(ang + 0.14) * len, height * 0.58 + Math.sin(ang + 0.14) * len * 0.34)
          ctx.stroke()
        }
        ctx.restore()

        // Expanding Molten-Gold + Electric-Cyan horizontal perspective shockwave rings!
        ctx.save()
        ctx.globalCompositeOperation = 'lighter'
        const rx1 = minDim * (0.14 + ease * 0.85)
        const ry1 = rx1 * 0.31
        const ringGrad = ctx.createRadialGradient(cx, height * 0.58, rx1 * 0.35, cx, height * 0.58, rx1)
        ringGrad.addColorStop(0, 'rgba(255, 255, 255, 0)')
        ringGrad.addColorStop(0.55, 'rgba(253, 224, 71, 0.85)')
        ringGrad.addColorStop(0.8, 'rgba(255, 110, 26, 0.9)')
        ringGrad.addColorStop(1, 'rgba(0, 0, 0, 0)')
        ctx.save()
        ctx.translate(cx, height * 0.58)
        ctx.scale(1, 0.34)
        ctx.fillStyle = ringGrad
        ctx.beginPath()
        ctx.arc(0, 0, rx1, 0, Math.PI * 2)
        ctx.fill()
        ctx.restore()

        // Secondary sharp electric-cyan shockwave ring
        ctx.strokeStyle = `rgba(56, 189, 248, ${(0.95 * (1 - p * 0.6)).toFixed(2)})`
        ctx.lineWidth = Math.max(2, 10 * (1 - p))
        ctx.beginPath()
        ctx.ellipse(cx, height * 0.58, rx1 * 1.12, ry1 * 1.12, 0, 0, Math.PI * 2)
        ctx.stroke()

        // Seamless tapered vertical sky-pillar fading smoothly into the molten crater bloom
        const pillarTopW = minDim * (0.26 * (1 - p * 0.45))
        const pillarBotW = minDim * (0.14 * (1 - p * 0.4))
        const pg = ctx.createLinearGradient(cx - pillarTopW, 0, cx + pillarTopW, 0)
        pg.addColorStop(0, 'rgba(34,211,238,0)')
        pg.addColorStop(0.32, `rgba(56,189,248,${(0.34 * (1 - p * 0.5)).toFixed(2)})`)
        pg.addColorStop(0.5, `rgba(255,255,255,${(0.88 * (1 - p * 0.45)).toFixed(2)})`)
        pg.addColorStop(0.68, `rgba(253,224,71,${(0.34 * (1 - p * 0.5)).toFixed(2)})`)
        pg.addColorStop(1, 'rgba(34,211,238,0)')
        ctx.fillStyle = pg
        ctx.beginPath()
        ctx.moveTo(cx - pillarTopW, 0)
        ctx.lineTo(cx + pillarTopW, 0)
        ctx.lineTo(cx + pillarBotW, height * 0.58)
        ctx.lineTo(cx - pillarBotW, height * 0.58)
        ctx.closePath()
        ctx.fill()

        // White-hot molten crater core bloom (eliminates any flat seam!)
        const craterBloom = ctx.createRadialGradient(cx, height * 0.58, 4, cx, height * 0.58, minDim * 0.42)
        craterBloom.addColorStop(0, 'rgba(255, 255, 255, 0.96)')
        craterBloom.addColorStop(0.32, 'rgba(253, 224, 71, 0.72)')
        craterBloom.addColorStop(0.68, 'rgba(255, 90, 26, 0.25)')
        craterBloom.addColorStop(1, 'rgba(0, 0, 0, 0)')
        ctx.save()
        ctx.translate(cx, height * 0.58)
        ctx.scale(1.35, 0.45)
        ctx.fillStyle = craterBloom
        ctx.beginPath()
        ctx.arc(0, 0, minDim * 0.42, 0, Math.PI * 2)
        ctx.fill()
        ctx.restore()

        // High-speed kinetic radial shock streaks shooting out from crater
        ctx.strokeStyle = `rgba(254, 240, 138, ${(0.65 * (1 - p * 0.5)).toFixed(2)})`
        ctx.lineWidth = 2.2
        for (let i = 0; i < 16; i++) {
          const a = -Math.PI + (i / 15) * Math.PI
          const r0 = minDim * (0.08 + ease * 0.16)
          const r1 = minDim * (0.26 + ease * 0.58)
          ctx.beginPath()
          ctx.moveTo(cx + Math.cos(a) * r0, height * 0.58 + Math.sin(a) * r0 * 0.52)
          ctx.lineTo(cx + Math.cos(a) * r1, height * 0.58 + Math.sin(a) * r1 * 0.52)
          ctx.stroke()
        }
        ctx.restore()

        // Enemy Black King shattering into jagged black-void triangles + electric blue-white shards!
        const originX = width * (isPortrait ? 0.55 : 0.62)
        const originY = height * 0.52
        debris.forEach((d) => {
          const t = localT
          const x = originX + d.vx * easeOutCubic(Math.min(1, t / 0.72)) * 0.72
          const y = originY + d.vy * easeOutCubic(Math.min(1, t / 0.72)) * 0.72 + 390 * t * t
          ctx.save()
          ctx.translate(x, y)
          ctx.rotate(d.rot + d.vrot * t)
          ctx.beginPath()
          ctx.moveTo(0, -d.size)
          ctx.lineTo(d.size * 0.88, d.size * 0.75)
          ctx.lineTo(-d.size * 0.78, d.size * 0.52)
          ctx.closePath()
          ctx.fillStyle = d.fill
          ctx.fill()
          ctx.strokeStyle = d.stroke
          ctx.lineWidth = 2
          ctx.stroke()
          ctx.restore()
        })
      }

      // =========================================================================
      // BEAT 6 (5.62 - 6.48s): POP-ART MANGA CLIMAX EXPLOSION (Vermilion/Gold/Black Halftone!)
      // =========================================================================
      else if (currentBeat === 6) {
        const localT = simTime - T_SHOCK_END
        const p = Math.min(1, localT / (T_POP_END - T_SHOCK_END))
        const ease = easeOutQuart(p)

        // Blazing vermilion-orange to molten-yellow-white pop-art sky
        const vx = width * (isPortrait ? 0.62 : 0.69)
        const vy = height * (isPortrait ? 0.24 : 0.18)
        const maxR = Math.max(width, height) * 1.45

        const popGrad = ctx.createRadialGradient(vx, vy, 10, vx, vy, maxR * 0.85)
        popGrad.addColorStop(0, '#ffffff')
        popGrad.addColorStop(0.16, '#fef08a')
        popGrad.addColorStop(0.38, '#fb923c')
        popGrad.addColorStop(0.72, '#ea380c')
        popGrad.addColorStop(1, '#1a0704')
        ctx.fillStyle = popGrad
        ctx.fillRect(0, 0, width, height)

        // Dynamic radial sunburst pop-art wedges (black, cream, vivid orange, molten gold)
        const wedgeColors = ['#09090b', '#fff7ed', '#ff4d1a', '#facc15', '#18181b', '#fb923c']
        const numWedges = 28
        for (let i = 0; i < numWedges; i++) {
          const baseAng = (i / numWedges) * Math.PI * 2 + ease * 0.14
          const span = (0.045 + (i % 4) * 0.032) * (0.85 + 0.25 * ease)
          const rStart = minDim * (0.06 + (i % 3) * 0.07)
          ctx.fillStyle = wedgeColors[i % wedgeColors.length]
          ctx.beginPath()
          ctx.moveTo(vx + Math.cos(baseAng) * rStart, vy + Math.sin(baseAng) * rStart)
          ctx.lineTo(vx + Math.cos(baseAng - span * 0.5) * maxR, vy + Math.sin(baseAng - span * 0.5) * maxR)
          ctx.lineTo(vx + Math.cos(baseAng + span * 0.5) * maxR, vy + Math.sin(baseAng + span * 0.5) * maxR)
          ctx.closePath()
          ctx.fill()
        }

        // Bold Ben-Day halftone dot clusters radiating outward
        ctx.save()
        for (let ring = 0; ring < 5; ring++) {
          const r = minDim * (0.24 + ring * 0.17 + ease * 0.12)
          const dots = 22 + ring * 6
          for (let d = 0; d < dots; d++) {
            const a = (d / dots) * Math.PI * 2 + ring * 0.22
            const dx = vx + Math.cos(a) * r
            const dy = vy + Math.sin(a) * r
            const dotR = (3.5 + (d % 3) * 2.2) * (1 - ring * 0.12)
            ctx.fillStyle = (ring + d) % 3 === 0 ? '#09090b' : '#fff7ed'
            ctx.beginPath()
            ctx.arc(dx, dy, dotR, 0, Math.PI * 2)
            ctx.fill()
          }
        }
        ctx.restore()

        // Concentric graphic math gauge/dial arcs + tick marks (tribute to Douyin 00:06!)
        ctx.save()
        ctx.translate(vx, vy)
        ;[0.32, 0.56, 0.82].forEach((mult, idx) => {
          const r = minDim * mult * (0.82 + ease * 0.26)
          ctx.strokeStyle = idx === 1 ? '#09090b' : '#fff7ed'
          ctx.lineWidth = idx === 1 ? 5 : 2.5
          ctx.setLineDash(idx === 0 ? [18, 12] : idx === 1 ? [42, 18] : [8, 10])
          ctx.beginPath()
          ctx.arc(0, 0, r, localT * (idx % 2 === 0 ? 1.1 : -0.9), localT * (idx % 2 === 0 ? 1.1 : -0.9) + Math.PI * 1.45)
          ctx.stroke()
        })
        ctx.setLineDash([])
        ctx.restore()

        // Sharp 4-pointed jet-black & pure-white comic star flares + diamond fragments
        const stars: Array<[number, number, number, string]> = [
          [width * 0.78, height * 0.62, minDim * 0.22, '#09090b'],
          [width * 0.34, height * 0.68, minDim * 0.15, '#09090b'],
          [width * 0.82, height * 0.36, minDim * 0.12, '#ffffff'],
          [width * 0.22, height * 0.48, minDim * 0.10, '#facc15'],
          [width * 0.54, height * 0.78, minDim * 0.13, '#fff7ed'],
        ]
        stars.forEach(([sx, sy, sr, col], idx) => {
          const popScale = easeOutCubic(Math.min(1, localT * 4.5 - idx * 0.08))
          if (popScale <= 0) return
          ctx.fillStyle = col
          drawFourPointStar(ctx, sx, sy, sr * popScale, sr * 1.18 * popScale, 0.16, idx * 0.15 + ease * 0.12)
        })

        // Blazing white core over vanishing point
        const core = ctx.createRadialGradient(vx, vy, 4, vx, vy, minDim * 0.36)
        core.addColorStop(0, 'rgba(255, 255, 255, 1)')
        core.addColorStop(0.55, 'rgba(254, 240, 138, 0.75)')
        core.addColorStop(1, 'rgba(255, 255, 255, 0)')
        ctx.fillStyle = core
        ctx.beginPath()
        ctx.arc(vx, vy, minDim * 0.36, 0, Math.PI * 2)
        ctx.fill()

        // Smooth pre-finale white flash dissolve in last 90ms
        if (p > 0.87) {
          const fa = (p - 0.87) / 0.13
          ctx.fillStyle = `rgba(255, 255, 255, ${fa.toFixed(2)})`
          ctx.fillRect(0, 0, width, height)
        }
      }

      // =========================================================================
      // BEAT 7 (6.48s+): Living Afterglow — Delicate Luminous Stardust & Micro-Sparkles
      // =========================================================================
      else {
        const localT = simTime - T_POP_END
        ctx.save()
        ctx.globalCompositeOperation = 'lighter'

        // Delicate rising glowing stardust motes & tiny 4-point diamond sparkles (never crossing her face harshly)
        feathers.forEach((f, idx) => {
          const x = ((f.x + f.vx * localT + Math.sin(localT * 1.4 + f.swayPhase) * 18) % (width + 40) + (width + 40)) % (width + 40) - 20
          const y = ((f.y + f.vy * localT) % (height + 40) + (height + 40)) % (height + 40) - 20
          const twinkle = 0.35 + 0.55 * (0.5 + 0.5 * Math.sin(localT * 3.8 + f.swayPhase))
          const r = Math.max(2, f.size * 0.72)

          const mg = ctx.createRadialGradient(x, y, 0.5, x, y, r * 2.4)
          mg.addColorStop(0, `rgba(255, 255, 255, ${(twinkle * 0.9).toFixed(2)})`)
          mg.addColorStop(
            0.4,
            f.gold
              ? `rgba(253, 224, 71, ${(twinkle * 0.55).toFixed(2)})`
              : `rgba(103, 232, 249, ${(twinkle * 0.55).toFixed(2)})`,
          )
          mg.addColorStop(1, 'rgba(0, 0, 0, 0)')
          ctx.fillStyle = mg
          ctx.beginPath()
          ctx.arc(x, y, r * 2.4, 0, Math.PI * 2)
          ctx.fill()

          if (idx % 3 === 0) {
            ctx.fillStyle = f.gold
              ? `rgba(254, 240, 138, ${(twinkle * 0.75).toFixed(2)})`
              : `rgba(224, 242, 254, ${(twinkle * 0.75).toFixed(2)})`
            drawFourPointStar(ctx, x, y, r * 2.1, r * 2.1, 0.08, 0)
          }
        })
        ctx.restore()
      }

      rafId = window.requestAnimationFrame(renderFrame)
    }

    rafId = window.requestAnimationFrame(renderFrame)

    return () => {
      window.cancelAnimationFrame(rafId)
      window.removeEventListener('resize', resize)
    }
  }, [])

  return (
    <div
      onClick={() => {
        if (beat === 7 && showStats) onDone()
      }}
      ref={fadeOverlayIn}
      className="fixed inset-0 z-50 bg-[#03050c] flex items-center justify-center overflow-hidden select-none"
    >
      {/* Top-right subtle Skip button */}
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation()
          onDone()
        }}
        className="absolute top-3.5 right-3.5 sm:top-4 sm:right-4 z-50 px-3 py-1.5 rounded-full bg-black/70 hover:bg-black/90 border border-white/25 text-[11px] sm:text-xs text-slate-200 hover:text-white backdrop-blur-md cursor-pointer transition"
      >
        跳过处决 ⏭
      </button>

      {/* Master camera-shake stage */}
      <div ref={stageRef} className="relative w-full h-full overflow-hidden will-change-transform">
        {/* ===============================================================
            LAYER 1: 2D Cel-Shaded Character Illustrations (Beats 1, 2, 3, 7)
           =============================================================== */}
        {beat === 1 && (
          <div className="absolute inset-0 bg-[#050914] overflow-hidden">
            <img
              ref={mediaImgRef}
              src="/assets/finisher_codex.jpg"
              alt="少女展开《公理法典》"
              className="w-full h-full object-cover object-center will-change-transform"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-black/35" />
          </div>
        )}

        {beat === 2 && (
          <div className="absolute inset-0 bg-[#050a18] overflow-hidden">
            <img
              ref={mediaImgRef}
              src="/assets/finisher_summon.jpg"
              alt="召唤巨型白棋皇冠与几何星轨"
              className="w-full h-full object-cover object-[50%_28%] will-change-transform"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-cyan-950/25" />
          </div>
        )}

        {beat === 3 && (
          <div className="absolute inset-0 bg-black flex items-center justify-center overflow-hidden">
            {/* Cinema letterbox cut-in frame around her eyes */}
            <div className="relative w-full h-[44%] sm:h-[58%] overflow-hidden border-y-2 border-cyan-300/75 shadow-[0_0_50px_rgba(34,211,238,0.5)]">
              <img
                src="/assets/finisher_eyes.jpg"
                alt="极近眼神特写"
                className="w-full h-full object-cover object-center animate-finisher-eye-zoom"
              />
            </div>
            {/* Top & Bottom Elastic Cinema Letterbox Bars */}
            <div className="pointer-events-none absolute top-0 inset-x-0 h-[28%] sm:h-[21%] bg-black animate-finisher-letterbox-top" />
            <div className="pointer-events-none absolute bottom-0 inset-x-0 h-[28%] sm:h-[21%] bg-black animate-finisher-letterbox-bottom" />
          </div>
        )}

        {beat === 7 && (
          <div className="absolute inset-0 bg-[#040712] overflow-hidden">
            <img
              src="/assets/finisher_finale.jpg"
              alt="公理天罚·完胜回眸定格"
              className="w-full h-full object-cover object-[50%_22%] animate-finisher-finale"
            />
            {/* Dramatic readability vignette for slanted finisher HUD */}
            <div className="absolute inset-0 bg-gradient-to-t from-black/92 via-black/15 to-black/45" />
            {/* Instant pure-white arrival flash dissolving smoothly */}
            <div className="pointer-events-none absolute inset-0 bg-white animate-finisher-flash" />
          </div>
        )}

        {/* ===============================================================
            LAYER 2: Master 60fps HTML5 Canvas Sakuga VFX Layer (All Beats)
           =============================================================== */}
        <canvas
          ref={canvasRef}
          className="absolute inset-0 w-full h-full pointer-events-none z-20"
        />

        {/* ===============================================================
            LAYER 3: Beat-Specific Anime Subtitles, Manga Insets & Slanted HUD
           =============================================================== */}

        {/* Beat 1 Subtitle */}
        {beat === 1 && (
          <div className="absolute bottom-7 sm:bottom-9 inset-x-4 z-30 flex justify-center pointer-events-none">
            <div className="w-full max-w-xl rounded-xl bg-black/78 border-l-4 border-cyan-300 px-4 py-3 sm:px-5 sm:py-3.5 backdrop-blur-md shadow-[0_12px_32px_rgba(0,0,0,0.65)] animate-dialogue-rise">
              <div className="flex items-center justify-between text-[10px] sm:text-[11px] font-bold tracking-[0.22em] text-cyan-300 uppercase">
                <span>秩序修复者 · 《公理法典》展开</span>
                <span className="text-amber-300">FULL SCORE</span>
              </div>
              <div className="text-sm sm:text-xl font-black text-white mt-1 tracking-wide">
                「推导终结——全部命题共鸣，《公理法典》全卷展开！」
              </div>
            </div>
          </div>
        )}

        {/* Beat 2 Subtitle */}
        {beat === 2 && (
          <div className="absolute bottom-7 sm:bottom-9 inset-x-4 z-30 flex justify-center pointer-events-none">
            <div className="w-full max-w-xl rounded-xl bg-black/78 border-l-4 border-amber-300 px-4 py-3 sm:px-5 sm:py-3.5 backdrop-blur-md shadow-[0_12px_32px_rgba(0,0,0,0.65)] animate-dialogue-rise">
              <div className="flex items-center justify-between text-[10px] sm:text-[11px] font-bold tracking-[0.22em] text-amber-300 uppercase">
                <span>CELESTIAL CROWN · ORBIT LOCK</span>
                <span className="text-cyan-300">Q.E.D.</span>
              </div>
              <div className="text-sm sm:text-xl font-black text-white mt-1 tracking-wide">
                「几何星轨锁定——以公理之名，天穹坠冕！」
              </div>
            </div>
          </div>
        )}

        {/* Beat 3 Razor Eye Callout */}
        {beat === 3 && (
          <div className="absolute bottom-[11%] sm:bottom-[8%] inset-x-4 z-30 flex justify-center pointer-events-none">
            <div className="px-4 py-1 bg-black/85 border border-amber-300/80 -skew-x-12 shadow-[4px_4px_0_rgba(34,211,238,0.65)] animate-comic-pop">
              <span className="text-xs sm:text-base font-black tracking-[0.35em] text-amber-300">
                公 理 裁 决 · CHECKMATE!
              </span>
            </div>
          </div>
        )}

        {/* Beat 6 Top-Left 4-Panel Sequential Manga Inset Replay Strip (Douyin 00:06 tribute!) */}
        {beat === 6 && (
          <div className="absolute top-14 sm:top-5 left-3 sm:left-5 z-30 pointer-events-none">
            <div className="grid grid-cols-2 sm:flex items-center gap-1.5 sm:gap-2">
              {[
                { src: '/assets/finisher_codex.jpg', tag: '01 展典' },
                { src: '/assets/finisher_summon.jpg', tag: '02 坠冕' },
                { src: '/assets/finisher_eyes.jpg', tag: '03 锁定' },
                { src: '/assets/finisher_finale.jpg', tag: '04 斩杀' },
              ]
                .slice(0, popPanelCount)
                .map((panel, idx) => (
                  <div
                    key={panel.tag}
                    className="relative w-20 h-12 sm:w-28 sm:h-16 border-2 border-black bg-[#ff4d1a] shadow-[4px_4px_0_#09090b] overflow-hidden animate-comic-pop"
                    style={{ animationDelay: `${idx * 45}ms` }}
                  >
                    <img
                      src={panel.src}
                      alt={panel.tag}
                      className="w-full h-full object-cover object-top mix-blend-multiply contrast-150 brightness-110"
                    />
                    <div className="absolute inset-0 bg-gradient-to-tr from-[#ff4d1a]/35 via-transparent to-[#fde047]/35" />
                    <span className="absolute bottom-0.5 right-1 text-[9px] font-black text-white bg-black/80 px-1">
                      {panel.tag}
                    </span>
                  </div>
                ))}
            </div>
          </div>
        )}

        {/* Beat 7 Victory Closing Line + Iconic Slanted RPG Finisher HUD (Douyin 00:09 tribute!) */}
        {beat === 7 && (
          <div className="absolute inset-0 z-30 flex flex-col justify-between pointer-events-none safe-top safe-bottom">
            {/* Top Subtle Closing Quote */}
            <div className="pt-12 sm:pt-7 px-4 flex justify-center">
              <div className="max-w-lg rounded-xl bg-black/68 border border-cyan-300/35 px-4 py-2 sm:px-5 sm:py-2.5 backdrop-blur-md text-center animate-dialogue-rise">
                <div className="text-[10px] tracking-[0.3em] text-amber-300 font-bold uppercase">
                  AXIOM RESTORED · {episodeTitle}
                </div>
                <div className="text-xs sm:text-sm text-cyan-50 font-semibold mt-0.5">
                  「公理归位，铁笼谬误已彻底清算。」
                </div>
              </div>
            </div>

            {/* Bottom Slanted Finisher Plate + Angled Stat Bars + Continue Prompt */}
            <div className="px-4 sm:px-9 pb-6 sm:pb-8 flex flex-col gap-3.5 sm:gap-4">
              {/* Row 1: Slanted [斩杀] 4-Point Star Plate */}
              <div className="flex items-end justify-between gap-3">
                <div className="relative animate-finisher-plate-slam">
                  {/* Top orange-gold parallelogram tag */}
                  <div className="inline-flex items-center gap-1.5 px-3 py-0.5 bg-gradient-to-r from-[#ff5a1f] to-[#f59e0b] text-white text-[11px] sm:text-xs font-black tracking-widest shadow-[3px_3px_0_#000000] ml-4 mb-1">
                    <span>斩杀</span>
                    <span className="opacity-90">· {safeSolved >= safeTotal ? `${safeTotal}题全对` : `${safeSolved}/${safeTotal}题`}</span>
                  </div>

                  {/* Main skewed jet-black finisher ribbon with 4-point star emblem */}
                  <div className="relative flex items-center gap-2.5 sm:gap-3.5 bg-black/92 border-y-2 border-l-4 border-[#ff6b2b] pl-3 pr-7 sm:pl-4 sm:pr-12 py-2.5 sm:py-3 shadow-[8px_8px_0_rgba(34,211,238,0.45)]">
                    {/* Crisp SVG 4-point blazing star emblem */}
                    <svg
                      viewBox="0 0 64 64"
                      className="w-8 h-8 sm:w-11 sm:h-11 shrink-0 drop-shadow-[0_0_12px_rgba(255,107,43,0.9)]"
                    >
                      <path
                        d="M32 2 L38 26 L62 32 L38 38 L32 62 L26 38 L2 32 L26 26 Z"
                        fill="#ff6b2b"
                      />
                      <path
                        d="M32 10 L35.5 28.5 L54 32 L35.5 35.5 L32 54 L28.5 35.5 L10 32 L28.5 28.5 Z"
                        fill="#fef08a"
                      />
                    </svg>

                    <div>
                      <div className="text-xl sm:text-4xl font-black italic tracking-wider text-white leading-none drop-shadow-[0_2px_10px_rgba(34,211,238,0.45)]">
                        公理天罚 · CHECKMATE+
                      </div>
                      <div className="text-[10px] sm:text-xs font-bold tracking-[0.28em] text-slate-300/90 mt-1 uppercase">
                        FINISHING BLOW · SYMPY VERIFIED
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Row 2: Angled Stat Bars (Douyin 00:09 伤害/段数 style) + Click to Continue */}
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
                {showStats && (
                  <div className="grid grid-cols-3 sm:flex items-center gap-2 sm:gap-3">
                    <div
                      className="bg-black/88 border-b-[3px] border-[#ff6b2b] px-2.5 py-2 sm:px-4 sm:py-2.5 flex items-baseline justify-between gap-2 sm:gap-3 animate-finisher-stat-pop"
                      style={{ animationDelay: '0ms' }}
                    >
                      <div>
                        <div className="text-[10px] sm:text-xs font-bold text-slate-300 leading-tight">全对题数</div>
                        <div className="text-[8px] sm:text-[9px] tracking-widest text-slate-500 uppercase">SOLVED</div>
                      </div>
                      <div className="text-xl sm:text-3xl font-black font-mono text-amber-300 tabular-nums">
                        {safeSolved}/{safeTotal}题
                      </div>
                    </div>

                    <div
                      className="bg-black/88 border-b-[3px] border-cyan-400 px-2.5 py-2 sm:px-4 sm:py-2.5 flex items-baseline justify-between gap-2 sm:gap-3 animate-finisher-stat-pop"
                      style={{ animationDelay: '90ms' }}
                    >
                      <div>
                        <div className="text-[10px] sm:text-xs font-bold text-slate-300 leading-tight">最高连击</div>
                        <div className="text-[8px] sm:text-[9px] tracking-widest text-slate-500 uppercase">HITS</div>
                      </div>
                      <div className="text-xl sm:text-3xl font-black font-mono text-cyan-300 tabular-nums">
                        x{maxCombo}
                      </div>
                    </div>

                    <div
                      className="bg-black/88 border-b-[3px] border-emerald-400 px-2.5 py-2 sm:px-4 sm:py-2.5 flex items-baseline justify-between gap-2 sm:gap-3 animate-finisher-stat-pop"
                      style={{ animationDelay: '180ms' }}
                    >
                      <div>
                        <div className="text-[10px] sm:text-xs font-bold text-slate-300 leading-tight">验算精度</div>
                        <div className="text-[8px] sm:text-[9px] tracking-widest text-slate-500 uppercase">SYMPY</div>
                      </div>
                      <div className="text-lg sm:text-2xl font-black font-mono text-emerald-300 tabular-nums">
                        100%
                      </div>
                    </div>
                  </div>
                )}

                {showStats && (
                  <button
                    type="button"
                    onClick={onDone}
                    className="pointer-events-auto self-end px-3 py-1.5 text-right cursor-pointer group"
                  >
                    <div className="text-xs sm:text-sm font-black tracking-widest text-white group-hover:text-amber-300 transition animate-pulse">
                      点击继续 &gt;&gt;
                    </div>
                    <div className="text-[9px] tracking-[0.26em] text-slate-400 uppercase">
                      CLICK TO CONTINUE
                    </div>
                  </button>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
