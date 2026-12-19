import { CheckCircle2, Compass, RotateCcw, Wind } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { gameSfx } from '../../utils/miniGameAudio'
import { drawCoverBackdrop, setupHiDpiCanvas, useBackdropImage, type MiniGameProps } from './types'

interface RouteChoice {
  id: 'valley' | 'saddle' | 'cliff'
  name: string
  elevation: number // meters
  terrain: string
  x: number // normalized 0..1
  y: number
  safe: boolean
  reason: string
}

// 3 candidate mid-mountain passages across the topographic contour map
const ROUTE_CHOICES: RouteChoice[] = [
  {
    id: 'cliff',
    name: 'A · 北坡密等高线',
    elevation: 960,
    terrain: '陡崖落石带',
    x: 0.5,
    y: 0.22,
    safe: false,
    reason: '北坡等高线高度密集重叠（陡崖滑坡高危区），坡度超限无法通行！',
  },
  {
    id: 'saddle',
    name: 'B · 中部高地鞍部',
    elevation: 620,
    terrain: '缓坡分水鞍部',
    x: 0.5,
    y: 0.48,
    safe: true,
    reason: '★ 完美选线！中部等高线稀疏且处于两峰之间的高地鞍部，坡度平缓且远离积水河谷！',
  },
  {
    id: 'valley',
    name: 'C · 南侧 V 形谷底',
    elevation: 210,
    terrain: '积水旧河槽',
    x: 0.5,
    y: 0.67,
    safe: false,
    reason: '南侧等高线凸向高处呈 V 形山谷，暴雨夜正是山洪汇流积水旧河槽！',
  },
]

/**
 * Terra Peaks — Geography Visual Mini-Game:
 * Stage 1: Glowing Topographic Contour Radar & Live Elevation Cross-Section Profile!
 *          Pick the safe alpine pass (avoiding dense cliff contours and flooded V-valley).
 * Stage 2: Ocean Current & Coastal Climate Calibrator (Warm Current -> Humid Forest, Cold Current -> Arid Coast).
 */
export function GeographyContourGame({ onComplete }: MiniGameProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const backdrop = useBackdropImage('/assets/minigames/terra.jpg')

  const [stage, setStage] = useState<1 | 2>(1)
  const [stage1Done, setStage1Done] = useState(false)
  const [stage2Done, setStage2Done] = useState(false)

  // Stage 1 Route Selection
  const [pickedRoute, setPickedRoute] = useState<'valley' | 'saddle' | 'cliff' | null>(null)
  const [routeMsg, setRouteMsg] = useState('判读等高线疏密与弯曲方向，选出从「西营地 (480m)」至「东观测站 (560m)」的安全避险路线！')
  const [routeKind, setRouteKind] = useState<'idle' | 'ok' | 'err'>('idle')

  // Stage 2 Ocean Currents (Left coast = Arid Coastal Desert -> needs Cold Current; Right coast = Humid Harbor -> needs Warm Current)
  const [westCurrent, setWestCurrent] = useState<'warm' | 'cold'>('warm')
  const [eastCurrent, setEastCurrent] = useState<'warm' | 'cold'>('cold')
  const [currentMsg, setCurrentMsg] = useState('点击切换东/西两岸洋流性质（暖流增温增湿 / 寒流降温减湿），与沿岸气候带精准匹配！')
  const [currentKind, setCurrentKind] = useState<'idle' | 'ok' | 'err'>('idle')

  const stageRef = useRef(stage)
  const routeRef = useRef(pickedRoute)
  const westRef = useRef(westCurrent)
  const eastRef = useRef(eastCurrent)

  useEffect(() => {
    stageRef.current = stage
  }, [stage])
  useEffect(() => {
    routeRef.current = pickedRoute
  }, [pickedRoute])
  useEffect(() => {
    westRef.current = westCurrent
  }, [westCurrent])
  useEffect(() => {
    eastRef.current = eastCurrent
  }, [eastCurrent])

  const handleSelectRoute = (choice: RouteChoice) => {
    setPickedRoute(choice.id)
    if (choice.safe) {
      setStage1Done(true)
      setRouteKind('ok')
      setRouteMsg(choice.reason)
      gameSfx.playStepClear()
      if (stage2Done) {
        gameSfx.playVictory()
        onComplete('完成等高线高地鞍部安全选线与寒暖洋流沿岸气候双校准', 2, 2)
      }
    } else {
      setRouteKind('err')
      setRouteMsg(choice.reason)
      gameSfx.playError()
    }
  }

  const verifyCurrents = () => {
    if (westCurrent === 'cold' && eastCurrent === 'warm') {
      setStage2Done(true)
      setCurrentKind('ok')
      setCurrentMsg('★ 洋流气候匹配完美！寒流降温减湿塑造西岸荒漠，暖流增温增湿润泽东岸常绿林港！')
      gameSfx.playStepClear()
      if (stage1Done) {
        gameSfx.playVictory()
        onComplete('完成等高线高地鞍部安全选线与寒暖洋流沿岸气候双校准', 2, 2)
      }
    } else {
      setCurrentKind('err')
      setCurrentMsg('洋流与气候不匹配！提示：干旱荒漠带常对应「寒流」（降温减湿），温润森林港对应「暖流」（增温增湿）。')
      gameSfx.playError()
    }
  }

  useEffect(() => {
    let raf = 0

    const loop = (now: number) => {
      const canvas = canvasRef.current
      if (canvas) {
        const rect = canvas.getBoundingClientRect()
        const W = Math.max(300, rect.width)
        const H = Math.max(210, rect.height)
        const ctx = setupHiDpiCanvas(canvas, W, H)
        if (ctx) {
          drawCoverBackdrop(ctx, backdrop, W, H, '#071b1e', '#040e12', 0.34)

          if (stageRef.current === 1) {
            // Sweeping Teal Cartographer Radar Line
            const scanX = ((now * 0.06) % (W + 80)) - 40
            const scanGrad = ctx.createLinearGradient(scanX - 36, 0, scanX + 4, 0)
            scanGrad.addColorStop(0, 'rgba(45, 212, 191, 0)')
            scanGrad.addColorStop(1, 'rgba(45, 212, 191, 0.24)')
            ctx.fillStyle = scanGrad
            ctx.fillRect(scanX - 36, 0, 40, H * 0.78)

            // Draw Topographic Contour Rings (North Cliff Peak + South Deep V-Valley)
            // 1. North dense cliff contours around (0.5, 0.22)
            for (let k = 1; k <= 5; k++) {
              ctx.strokeStyle = k <= 2 ? 'rgba(251, 113, 133, 0.7)' : 'rgba(45, 212, 191, 0.5)'
              ctx.lineWidth = 1.4
              ctx.beginPath()
              ctx.ellipse(W * 0.5, H * 0.21, 16 + k * 7, 7 + k * 4.2, 0, 0, Math.PI * 2)
              ctx.stroke()
            }
            ctx.fillStyle = '#fda4af'
            ctx.font = '700 8.5px ui-monospace, monospace'
            ctx.textAlign = 'center'
            ctx.fillText('960m 陡崖', W * 0.5, H * 0.14)

            // 2. South V-shaped flooded river valley contours around (0.5, 0.72)
            for (let k = 0; k < 3; k++) {
              ctx.strokeStyle = 'rgba(56, 189, 248, 0.65)'
              ctx.lineWidth = 1.5
              ctx.beginPath()
              const baseY = H * (0.62 + k * 0.055)
              ctx.moveTo(W * 0.24, baseY + 14)
              ctx.quadraticCurveTo(W * 0.5, baseY - 14, W * 0.76, baseY + 14)
              ctx.stroke()
            }
            ctx.fillStyle = '#7dd3fc'
            ctx.fillText('210m 积水河槽', W * 0.5, H * 0.775)

            // Start & End Camps
            const sx = W * 0.15
            const sy = H * 0.48
            const ex = W * 0.85
            const ey = H * 0.48

            // Draw Candidate Route Paths
            ROUTE_CHOICES.forEach((c) => {
              const cx = c.x * W
              const cy = c.y * H
              const active = routeRef.current === c.id
              ctx.strokeStyle = active
                ? c.safe
                  ? '#34d399'
                  : '#fb7185'
                : 'rgba(148, 163, 184, 0.45)'
              ctx.lineWidth = active ? 3.2 : 1.8
              ctx.setLineDash(active ? [] : [5, 5])
              ctx.beginPath()
              ctx.moveTo(sx, sy)
              ctx.quadraticCurveTo(cx, cy, ex, ey)
              ctx.stroke()
              ctx.setLineDash([])

              // Waypoint badge
              ctx.fillStyle = active ? (c.safe ? '#065f46' : '#881337') : 'rgba(15, 23, 42, 0.88)'
              ctx.strokeStyle = active ? (c.safe ? '#34d399' : '#fb7185') : '#5eead4'
              ctx.lineWidth = 1.8
              ctx.beginPath()
              ctx.roundRect(cx - 32, cy - 11, 64, 22, 11)
              ctx.fill()
              ctx.stroke()
              ctx.fillStyle = '#f8fafc'
              ctx.font = '700 9px system-ui'
              ctx.textAlign = 'center'
              ctx.fillText(c.name.slice(0, 5), cx, cy + 3)
            })

            const drawCamp = (x: number, y: number, lbl: string) => {
              ctx.fillStyle = '#0d9488'
              ctx.strokeStyle = '#ffffff'
              ctx.lineWidth = 2
              ctx.beginPath()
              ctx.arc(x, y, 7, 0, Math.PI * 2)
              ctx.fill()
              ctx.stroke()
              ctx.fillStyle = '#ccfbf1'
              ctx.font = '700 9px system-ui'
              ctx.textAlign = 'center'
              ctx.fillText(lbl, x, y + 18)
            }
            drawCamp(sx, sy, '西营地 480m')
            drawCamp(ex, ey, '观测站 560m')

            // Bottom Real-Time Elevation Cross-Section Profile Bar!
            const profTop = H * 0.81
            ctx.fillStyle = 'rgba(5, 13, 20, 0.85)'
            ctx.fillRect(0, profTop, W, H - profTop)
            ctx.strokeStyle = 'rgba(45, 212, 191, 0.35)'
            ctx.lineWidth = 1
            ctx.beginPath()
            ctx.moveTo(0, profTop)
            ctx.lineTo(W, profTop)
            ctx.stroke()

            const selObj = ROUTE_CHOICES.find((r) => r.id === routeRef.current)
            ctx.fillStyle = '#99f6e4'
            ctx.font = '700 9px system-ui'
            ctx.textAlign = 'left'
            ctx.fillText(
              selObj
                ? `实时海拔剖面：480m → ${selObj.elevation}m（${selObj.terrain}）→ 560m`
                : '点击下方路线查看实时海拔剖面曲线',
              12,
              profTop + 14,
            )

            // Draw mini elevation profile sparkline
            const midElev = selObj ? selObj.elevation : 520
            const mapElevY = (m: number) => H - 6 - ((m - 150) / 900) * (H - profTop - 20)
            ctx.strokeStyle = selObj ? (selObj.safe ? '#34d399' : '#fb7185') : '#5eead4'
            ctx.lineWidth = 2.2
            ctx.beginPath()
            ctx.moveTo(16, mapElevY(480))
            ctx.quadraticCurveTo(W * 0.5, mapElevY(midElev), W - 16, mapElevY(560))
            ctx.stroke()
          } else {
            // Stage 2: Ocean Current Gyre Visualization between West Arid Coast & East Humid Coast
            // Central Continent Island Silhouette
            ctx.fillStyle = 'rgba(19, 44, 48, 0.9)'
            ctx.strokeStyle = 'rgba(45, 212, 191, 0.65)'
            ctx.lineWidth = 2
            ctx.beginPath()
            ctx.roundRect(W * 0.34, H * 0.22, W * 0.32, H * 0.56, 26)
            ctx.fill()
            ctx.stroke()

            ctx.textAlign = 'center'
            ctx.fillStyle = '#fde68a'
            ctx.font = '800 10px system-ui'
            ctx.fillText('西岸：干旱荒漠带', W * 0.5, H * 0.38)
            ctx.fillStyle = '#6ee7b7'
            ctx.fillText('东岸：温润常绿林', W * 0.5, H * 0.64)

            // Animated Current Flow Arrows on Left & Right Seas
            const drawCurrent = (x: number, kind: 'warm' | 'cold', dirUp: boolean) => {
              const col = kind === 'warm' ? '#fb7185' : '#38bdf8'
              const offset = ((now * 0.04) % 28) * (dirUp ? -1 : 1)
              ctx.strokeStyle = col
              ctx.lineWidth = 4
              ctx.beginPath()
              ctx.moveTo(x, H * 0.18)
              ctx.lineTo(x, H * 0.82)
              ctx.stroke()

              // Moving chevrons
              for (let k = 0; k < 4; k++) {
                const cy = H * 0.24 + k * (H * 0.16) + offset * 0.4
                ctx.beginPath()
                ctx.moveTo(x - 8, cy + (dirUp ? 7 : -7))
                ctx.lineTo(x, cy)
                ctx.lineTo(x + 8, cy + (dirUp ? 7 : -7))
                ctx.stroke()
              }

              ctx.fillStyle = col
              ctx.font = '800 10.5px system-ui'
              ctx.fillText(kind === 'warm' ? '暖流 ↑' : '寒流 ↓', x, H * 0.13)
            }
            drawCurrent(W * 0.18, westRef.current, westRef.current === 'warm')
            drawCurrent(W * 0.82, eastRef.current, eastRef.current === 'warm')
          }
        }
      }
      raf = requestAnimationFrame(loop)
    }

    raf = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(raf)
  }, [backdrop])

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          {([1, 2] as const).map((s) => {
            const done = s === 1 ? stage1Done : stage2Done
            const active = stage === s
            return (
              <button
                key={s}
                type="button"
                onClick={() => {
                  setStage(s)
                  gameSfx.playTap(560)
                }}
                className="h-7 px-2.5 rounded-full text-[11px] font-bold border flex items-center gap-1 cursor-pointer transition"
                style={{
                  background: active ? 'rgba(13, 148, 136, 0.3)' : 'rgba(255,255,255,0.05)',
                  borderColor: done ? '#10b981' : active ? '#2dd4bf' : 'rgba(255,255,255,0.14)',
                  color: done ? '#6ee7b7' : active ? '#ccfbf1' : '#cbd5e1',
                }}
              >
                {done && <CheckCircle2 className="w-3 h-3" />}
                <span>{s === 1 ? '1. 等高线安全选线' : '2. 寒暖洋流校准'}</span>
              </button>
            )
          })}
        </div>
        <span className="text-[11px] text-slate-400 tabular-nums">
          已完成 {(stage1Done ? 1 : 0) + (stage2Done ? 1 : 0)}/2
        </span>
      </div>

      <div className="relative w-full aspect-[4/3] rounded-[16px] overflow-hidden border border-teal-400/35 shadow-xl bg-[#040e12] select-none">
        <canvas ref={canvasRef} className="w-full h-full block" />
      </div>

      {stage === 1 ? (
        <div className="rounded-[14px] bg-white/5 border border-white/10 p-3 space-y-2.5">
          <div className="grid grid-cols-3 gap-1.5">
            {ROUTE_CHOICES.map((c) => {
              const active = pickedRoute === c.id
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => handleSelectRoute(c)}
                  className="px-2 py-2 rounded-[10px] border text-center transition cursor-pointer"
                  style={{
                    background: active
                      ? c.safe
                        ? 'rgba(16,185,129,0.22)'
                        : 'rgba(239,68,68,0.2)'
                      : 'rgba(255,255,255,0.04)',
                    borderColor: active ? (c.safe ? '#34d399' : '#fb7185') : 'rgba(255,255,255,0.12)',
                  }}
                >
                  <div className="text-[11px] font-bold text-white">{c.name.slice(0, 5)}</div>
                  <div className="text-[9.5px] text-teal-200/80 mt-0.5">{c.elevation}m</div>
                </button>
              )
            })}
          </div>
          <div
            className="px-2.5 py-1.5 rounded-[9px] text-[11px]"
            style={{
              background:
                routeKind === 'ok'
                  ? 'rgba(16,185,129,0.16)'
                  : routeKind === 'err'
                    ? 'rgba(239,68,68,0.16)'
                    : 'rgba(255,255,255,0.05)',
              color: routeKind === 'ok' ? '#6ee7b7' : routeKind === 'err' ? '#fca5a5' : '#cbd5e1',
            }}
          >
            {routeMsg}
          </div>
          {stage1Done && !stage2Done && (
            <button
              type="button"
              onClick={() => setStage(2)}
              className="w-full h-8 rounded-[9px] bg-teal-400 text-slate-950 font-bold text-xs cursor-pointer"
            >
              进入第 2 关：寒暖洋流校准 →
            </button>
          )}
        </div>
      ) : (
        <div className="rounded-[14px] bg-white/5 border border-white/10 p-3 space-y-2.5">
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => {
                setWestCurrent((v) => (v === 'warm' ? 'cold' : 'warm'))
                gameSfx.playTap(520)
              }}
              className="p-2.5 rounded-[11px] border text-left cursor-pointer transition"
              style={{
                background: westCurrent === 'cold' ? 'rgba(56,189,248,0.18)' : 'rgba(251,113,133,0.18)',
                borderColor: westCurrent === 'cold' ? '#38bdf8' : '#fb7185',
              }}
            >
              <div className="text-[10.5px] text-slate-300 flex items-center gap-1">
                <Wind className="w-3 h-3" /> 西岸（干旱荒漠）
              </div>
              <div className="text-xs font-bold text-white mt-0.5">
                当前：{westCurrent === 'cold' ? '寒流（降温减湿）' : '暖流（增温增湿）'}
              </div>
            </button>
            <button
              type="button"
              onClick={() => {
                setEastCurrent((v) => (v === 'warm' ? 'cold' : 'warm'))
                gameSfx.playTap(600)
              }}
              className="p-2.5 rounded-[11px] border text-left cursor-pointer transition"
              style={{
                background: eastCurrent === 'warm' ? 'rgba(251,113,133,0.18)' : 'rgba(56,189,248,0.18)',
                borderColor: eastCurrent === 'warm' ? '#fb7185' : '#38bdf8',
              }}
            >
              <div className="text-[10.5px] text-slate-300 flex items-center gap-1">
                <Compass className="w-3 h-3" /> 东岸（温润常绿林）
              </div>
              <div className="text-xs font-bold text-white mt-0.5">
                当前：{eastCurrent === 'warm' ? '暖流（增温增湿）' : '寒流（降温减湿）'}
              </div>
            </button>
          </div>
          <div
            className="px-2.5 py-1.5 rounded-[9px] text-[11px]"
            style={{
              background:
                currentKind === 'ok'
                  ? 'rgba(16,185,129,0.16)'
                  : currentKind === 'err'
                    ? 'rgba(239,68,68,0.16)'
                    : 'rgba(255,255,255,0.05)',
              color: currentKind === 'ok' ? '#6ee7b7' : currentKind === 'err' ? '#fca5a5' : '#cbd5e1',
            }}
          >
            {currentMsg}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setWestCurrent('warm')
                setEastCurrent('cold')
                setCurrentKind('idle')
                gameSfx.playTap(420)
              }}
              className="h-9 px-3 rounded-[10px] bg-white/8 text-slate-300 text-xs flex items-center gap-1 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={verifyCurrents}
              className="flex-1 h-9 rounded-[10px] font-bold text-xs text-slate-950 cursor-pointer"
              style={{ background: 'linear-gradient(135deg, #2dd4bf, #38bdf8)' }}
            >
              核验洋流气候匹配
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
