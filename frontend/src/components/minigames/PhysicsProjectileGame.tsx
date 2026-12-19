import { CheckCircle2, EyeOff, Flame, Play, RotateCcw } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { recordAchievementEvent } from '../../utils/achievementStore'
import { gameSfx } from '../../utils/miniGameAudio'
import { drawCoverBackdrop, setupHiDpiCanvas, useBackdropImage, type MiniGameProps } from './types'

interface LevelSpec {
  id: number
  title: string
  hint: string
  g: number
  launchX: number
  launchY: number
  targetX: number
  targetY: number
  targetR: number
  noPreviewLine?: boolean
  wall?: { x: number; topY: number; width: number }
}

const WORLD_W = 320
const WORLD_H = 220

const LEVELS: LevelSpec[] = [
  {
    id: 1,
    title: '第 1 关 · 标准斜抛校准',
    hint: '拖动发射器或调滑块设定仰角 θ 与初速 v₀，让熵火能量球击中右侧信标塔。',
    g: 9.8,
    launchX: 0.14,
    launchY: 0.78,
    targetX: 0.82,
    targetY: 0.72,
    targetR: 0.055,
  },
  {
    id: 2,
    title: '第 2 关 · 越障机械能守恒',
    hint: '中央玄武岩柱阻挡低抛路线，需合理分配水平与竖直分速度使抛物线越过障碍落入高台反应芯。',
    g: 9.8,
    launchX: 0.13,
    launchY: 0.8,
    targetX: 0.84,
    targetY: 0.56,
    targetR: 0.052,
    wall: { x: 0.49, topY: 0.46, width: 0.065 },
  },
  {
    id: 3,
    title: '第 3 关 · 无虚线盲算精准狙击',
    hint: '已关闭轨迹预测虚线！根据屏幕给出的 Δx、Δy 与 g=9.8 m/s²，利用抛体方程计算 (θ, v₀) 一击命中！',
    g: 9.8,
    launchX: 0.15,
    launchY: 0.8,
    targetX: 0.775, // Δx = 0.625 * 320 = 200 m!
    targetY: 0.8, // Δy = 0 m -> R = v0^2 sin(2θ) / g = 200m (e.g., θ=45°, v0≈44.3 m/s!)
    targetR: 0.048,
    noPreviewLine: true,
  },
]

interface ProjectileState {
  active: boolean
  t: number
  x: number
  y: number
  vx: number
  vy: number
  ekRatio: number
  epRatio: number
  trail: Array<{ x: number; y: number }>
  sparks: Array<{ x: number; y: number; vx: number; vy: number; life: number; color: string }>
}

/**
 * Entropy Highlands — Physics Projectile Energy Mini-Game
 * - Eliminated per-frame `setHudEnergy` React state inside `rAF` (all E_k / E_p gauges drawn cleanly on Canvas!)
 * - Added Level 3: No-Preview-Line Analytic Calculation Challenge (Δx = 200m, Δy = 0m)
 */
export function PhysicsProjectileGame({ onComplete }: MiniGameProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const backdrop = useBackdropImage('/assets/minigames/entropy.jpg')

  const [levelIdx, setLevelIdx] = useState(0)
  const [clearedLevels, setClearedLevels] = useState<number[]>([])
  const [angleDeg, setAngleDeg] = useState(44)
  const [speed, setSpeed] = useState(56)
  const [statusMsg, setStatusMsg] = useState(LEVELS[0].hint)
  const [statusKind, setStatusKind] = useState<'idle' | 'ok' | 'err'>('idle')

  const projRef = useRef<ProjectileState>({
    active: false,
    t: 0,
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    ekRatio: 1,
    epRatio: 0,
    trail: [],
    sparks: [],
  })
  const draggingRef = useRef(false)
  const angleRef = useRef(angleDeg)
  const speedRef = useRef(speed)
  const levelIdxRef = useRef(levelIdx)

  useEffect(() => {
    angleRef.current = angleDeg
  }, [angleDeg])
  useEffect(() => {
    speedRef.current = speed
  }, [speed])
  useEffect(() => {
    levelIdxRef.current = levelIdx
  }, [levelIdx])

  const level = LEVELS[levelIdx]
  const deltaX = Math.round((level.targetX - level.launchX) * WORLD_W)
  const deltaY = Math.round((level.launchY - level.targetY) * WORLD_H)

  const fireProjectile = () => {
    const lv = LEVELS[levelIdxRef.current]
    const rad = (angleRef.current * Math.PI) / 180
    const v0 = speedRef.current
    const startX = lv.launchX * WORLD_W
    const startY = (1 - lv.launchY) * WORLD_H
    projRef.current = {
      active: true,
      t: 0,
      x: startX,
      y: startY,
      vx: v0 * Math.cos(rad),
      vy: v0 * Math.sin(rad),
      ekRatio: 1,
      epRatio: 0,
      trail: [{ x: startX, y: startY }],
      sparks: [],
    }
    setStatusKind('idle')
    setStatusMsg('能量球已沿抛物线升空，右上角仪表实时监测动能 E_k 与势能 E_p 守恒转换...')
    gameSfx.playLaunch()
  }

  const spawnBurst = (wx: number, wy: number, color: string, count = 24) => {
    const arr: ProjectileState['sparks'] = []
    for (let i = 0; i < count; i++) {
      const a = (Math.PI * 2 * i) / count + Math.random() * 0.3
      const sp = 18 + Math.random() * 48
      arr.push({ x: wx, y: wy, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 1, color })
    }
    projRef.current.sparks = arr
  }

  useEffect(() => {
    let raf = 0
    let lastTs = performance.now()
    const embers = Array.from({ length: 18 }, () => ({
      x: Math.random(),
      y: Math.random(),
      vy: 0.02 + Math.random() * 0.04,
      r: 1 + Math.random() * 1.8,
    }))

    const loop = (now: number) => {
      const dt = Math.min(0.04, (now - lastTs) / 1000)
      lastTs = now
      const canvas = canvasRef.current
      if (canvas) {
        const rect = canvas.getBoundingClientRect()
        const W = Math.max(300, rect.width)
        const H = Math.max(210, rect.height)
        const ctx = setupHiDpiCanvas(canvas, W, H)
        if (ctx) {
          const lv = LEVELS[levelIdxRef.current]
          const toScreenX = (wx: number) => (wx / WORLD_W) * W
          const toScreenY = (wy: number) => H - (wy / WORLD_H) * H

          drawCoverBackdrop(ctx, backdrop, W, H, '#1b0d09', '#090609', 0.28)

          embers.forEach((em) => {
            em.y -= em.vy * dt
            if (em.y < -0.05) {
              em.y = 1.05
              em.x = Math.random()
            }
            ctx.fillStyle = 'rgba(255, 168, 76, 0.55)'
            ctx.beginPath()
            ctx.arc(em.x * W, em.y * H, em.r, 0, Math.PI * 2)
            ctx.fill()
          })

          // Coordinate measurement grid
          ctx.strokeStyle = 'rgba(255, 180, 110, 0.09)'
          ctx.lineWidth = 1
          for (let gx = 1; gx < 8; gx++) {
            ctx.beginPath()
            ctx.moveTo((W * gx) / 8, 0)
            ctx.lineTo((W * gx) / 8, H)
            ctx.stroke()
          }
          for (let gy = 1; gy < 5; gy++) {
            ctx.beginPath()
            ctx.moveTo(0, (H * gy) / 5)
            ctx.lineTo(W, (H * gy) / 5)
            ctx.stroke()
          }

          const floorY = H * 0.87
          const floorGrad = ctx.createLinearGradient(0, floorY, 0, H)
          floorGrad.addColorStop(0, 'rgba(234, 88, 12, 0.45)')
          floorGrad.addColorStop(0.18, 'rgba(30, 18, 15, 0.92)')
          floorGrad.addColorStop(1, 'rgba(10, 7, 10, 0.98)')
          ctx.fillStyle = floorGrad
          ctx.fillRect(0, floorY, W, H - floorY)

          // Barrier wall (Level 2)
          if (lv.wall) {
            const wx = lv.wall.x * W
            const ww = lv.wall.width * W
            const wy = lv.wall.topY * H
            ctx.fillStyle = '#2c1813'
            ctx.strokeStyle = 'rgba(251, 146, 60, 0.55)'
            ctx.lineWidth = 1.5
            ctx.beginPath()
            ctx.roundRect(wx - ww / 2, wy, ww, floorY - wy, [6, 6, 0, 0])
            ctx.fill()
            ctx.stroke()
            ctx.fillStyle = 'rgba(254, 215, 170, 0.72)'
            ctx.font = '600 9px system-ui'
            ctx.textAlign = 'center'
            ctx.fillText('玄武岩障', wx, wy - 6)
          }

          // Target Beacon Tower
          const tx = lv.targetX * W
          const ty = lv.targetY * H
          const tr = lv.targetR * Math.min(W, H) * 1.15
          const pulse = 0.5 + 0.5 * Math.sin(now * 0.006)
          ctx.fillStyle = '#1f161a'
          ctx.strokeStyle = 'rgba(251, 191, 36, 0.45)'
          ctx.lineWidth = 1.5
          ctx.fillRect(tx - 10, ty + tr * 0.6, 20, Math.max(8, floorY - (ty + tr * 0.6)))
          ctx.strokeRect(tx - 10, ty + tr * 0.6, 20, Math.max(8, floorY - (ty + tr * 0.6)))

          const tGlow = ctx.createRadialGradient(tx, ty, 2, tx, ty, tr * 1.8)
          tGlow.addColorStop(0, 'rgba(63, 224, 238, 0.95)')
          tGlow.addColorStop(0.45, 'rgba(14, 165, 233, 0.45)')
          tGlow.addColorStop(1, 'rgba(14, 165, 233, 0)')
          ctx.fillStyle = tGlow
          ctx.beginPath()
          ctx.arc(tx, ty, tr * (1.45 + pulse * 0.25), 0, Math.PI * 2)
          ctx.fill()

          ctx.strokeStyle = '#7be9f5'
          ctx.lineWidth = 2
          ctx.beginPath()
          ctx.arc(tx, ty, tr, 0, Math.PI * 2)
          ctx.stroke()
          ctx.fillStyle = '#e0fbff'
          ctx.beginPath()
          ctx.arc(tx, ty, tr * 0.38, 0, Math.PI * 2)
          ctx.fill()

          // Launcher Cannon & Conditional Partial Preview Arc (hidden in Level 3!)
          const lx = lv.launchX * W
          const ly = lv.launchY * H
          const rad = (angleRef.current * Math.PI) / 180
          const v0 = speedRef.current
          const sx0 = lv.launchX * WORLD_W
          const sy0 = (1 - lv.launchY) * WORLD_H

          if (!lv.noPreviewLine) {
            ctx.save()
            ctx.setLineDash([4, 5])
            ctx.strokeStyle = 'rgba(253, 186, 116, 0.68)'
            ctx.lineWidth = 2
            ctx.beginPath()
            for (let i = 0; i <= 15; i++) {
              const pt = i * 0.16
              const px = sx0 + v0 * Math.cos(rad) * pt
              const py = sy0 + v0 * Math.sin(rad) * pt - 0.5 * lv.g * pt * pt
              const cx = toScreenX(px)
              const cy = toScreenY(py)
              if (i === 0) ctx.moveTo(cx, cy)
              else ctx.lineTo(cx, cy)
            }
            ctx.stroke()
            ctx.restore()
          } else {
            // Dimension ruler for Level 3 blind-calculation challenge
            ctx.strokeStyle = 'rgba(56, 189, 248, 0.55)'
            ctx.setLineDash([3, 3])
            ctx.beginPath()
            ctx.moveTo(lx, floorY - 6)
            ctx.lineTo(tx, floorY - 6)
            ctx.stroke()
            ctx.setLineDash([])
            ctx.fillStyle = '#7dd3fc'
            ctx.font = '700 9.5px ui-monospace, monospace'
            ctx.textAlign = 'center'
            ctx.fillText(`Δx = ${Math.round((lv.targetX - lv.launchX) * WORLD_W)} m · Δy = ${Math.round((lv.launchY - lv.targetY) * WORLD_H)} m`, (lx + tx) / 2, floorY - 12)
          }

          // Cannon
          ctx.fillStyle = '#291a16'
          ctx.strokeStyle = '#fb923c'
          ctx.lineWidth = 2
          ctx.beginPath()
          ctx.arc(lx, ly + 8, 14, Math.PI, 0)
          ctx.fill()
          ctx.stroke()
          ctx.save()
          ctx.translate(lx, ly)
          ctx.rotate(-rad)
          const barrelGrad = ctx.createLinearGradient(0, -5, 28, 5)
          barrelGrad.addColorStop(0, '#f97316')
          barrelGrad.addColorStop(1, '#fef08a')
          ctx.fillStyle = barrelGrad
          ctx.beginPath()
          ctx.roundRect(-4, -5, 28, 10, 4)
          ctx.fill()
          ctx.restore()

          // Simulate Projectile (ZERO setState per frame!)
          const p = projRef.current
          if (p.active) {
            const simDt = dt * 2.1
            p.t += simDt
            const newX = sx0 + p.vx * p.t
            const newY = sy0 + p.vy * p.t - 0.5 * lv.g * p.t * p.t
            const curVy = p.vy - lv.g * p.t
            const v2 = p.vx * p.vx + curVy * curVy
            const eTotal = 0.5 * (p.vx * p.vx + p.vy * p.vy) + lv.g * sy0
            const ek = 0.5 * v2
            const ep = Math.max(0, lv.g * newY)
            p.ekRatio = Math.min(1, Math.max(0, ek / Math.max(1, eTotal)))
            p.epRatio = Math.min(1, Math.max(0, ep / Math.max(1, eTotal)))
            p.x = newX
            p.y = newY
            p.trail.push({ x: newX, y: newY })
            if (p.trail.length > 90) p.trail.shift()

            const scX = toScreenX(p.x)
            const scY = toScreenY(p.y)
            const dist = Math.hypot(scX - tx, scY - ty)
            if (dist <= tr + 8) {
              p.active = false
              spawnBurst(p.x, p.y, '#3fe0ee', 32)
              gameSfx.playStepClear()
              if (lv.noPreviewLine) {
                recordAchievementEvent('phys_blind_calc', 1, 'set')
              }
              setClearedLevels((prev) => {
                const next = prev.includes(lv.id) ? prev : [...prev, lv.id]
                if (next.length >= LEVELS.length) {
                  gameSfx.playVictory()
                  setStatusKind('ok')
                  setStatusMsg('★ 全部 3 关通关！含无辅助虚线盲算挑战，斜抛运动与机械能守恒完美校准！')
                  onComplete('完成熵火抛体 3 关能量校准（含无辅助虚线盲算挑战）', 3, 3)
                } else {
                  setStatusKind('ok')
                  setStatusMsg(`命中第 ${lv.id} 关目标信标！点击下方切换第 ${lv.id + 1} 关继续挑战。`)
                }
                return next
              })
            } else if (
              lv.wall &&
              scX >= lv.wall.x * W - (lv.wall.width * W) / 2 - 5 &&
              scX <= lv.wall.x * W + (lv.wall.width * W) / 2 + 5 &&
              scY >= lv.wall.topY * H - 4 &&
              scY <= floorY
            ) {
              p.active = false
              spawnBurst(p.x, p.y, '#fb923c', 22)
              gameSfx.playError()
              setStatusKind('err')
              setStatusMsg('撞上玄武岩障！抛物线在障碍位置高度不足，需提高竖直分速度 v₀·sinθ 以抬高弹道顶点。')
            } else if (scY >= floorY || scX > W + 15 || scX < -15) {
              p.active = false
              spawnBurst(p.x, Math.max(25, p.y), '#f97316', 18)
              gameSfx.playError()
              setStatusKind('err')
              setStatusMsg(
                scX < tx
                  ? '落点偏近！根据射程公式 R = v₀²·sin(2θ)/g，可增大初速度或调整仰角靠近最远射程角。'
                  : '飞过目标啦！请适当减小初速度 v₀ 或调整发射仰角。',
              )
            }
          }

          // Flight Trail
          if (p.trail.length > 1) {
            ctx.beginPath()
            p.trail.forEach((pt, idx) => {
              const cx = toScreenX(pt.x)
              const cy = toScreenY(pt.y)
              if (idx === 0) ctx.moveTo(cx, cy)
              else ctx.lineTo(cx, cy)
            })
            ctx.strokeStyle = 'rgba(251, 146, 60, 0.85)'
            ctx.lineWidth = 3
            ctx.stroke()
          }

          if (p.active) {
            const cx = toScreenX(p.x)
            const cy = toScreenY(p.y)
            const orbGlow = ctx.createRadialGradient(cx, cy, 1, cx, cy, 18)
            orbGlow.addColorStop(0, '#ffffff')
            orbGlow.addColorStop(0.35, '#fdba74')
            orbGlow.addColorStop(1, 'rgba(234, 88, 12, 0)')
            ctx.fillStyle = orbGlow
            ctx.beginPath()
            ctx.arc(cx, cy, 18, 0, Math.PI * 2)
            ctx.fill()
          }

          p.sparks = p.sparks
            .map((s) => ({ ...s, x: s.x + s.vx * dt, y: s.y + s.vy * dt, vy: s.vy - 36 * dt, life: s.life - dt * 1.8 }))
            .filter((s) => s.life > 0)
          p.sparks.forEach((s) => {
            ctx.globalAlpha = Math.max(0, s.life)
            ctx.fillStyle = s.color
            ctx.beginPath()
            ctx.arc(toScreenX(s.x), toScreenY(s.y), 2.5, 0, Math.PI * 2)
            ctx.fill()
          })
          ctx.globalAlpha = 1

          // Top-Left Formula HUD on Canvas
          ctx.fillStyle = 'rgba(8, 12, 22, 0.74)'
          ctx.beginPath()
          ctx.roundRect(10, 10, 174, 42, 9)
          ctx.fill()
          ctx.fillStyle = '#fdba74'
          ctx.font = '700 10px ui-monospace, monospace'
          ctx.textAlign = 'left'
          ctx.fillText(`θ = ${angleRef.current}°   v₀ = ${speedRef.current} m/s`, 18, 26)
          ctx.fillStyle = '#cbd5e1'
          ctx.font = '500 9.5px ui-monospace, monospace'
          ctx.fillText(lv.noPreviewLine ? '盲算模式 · 虚线已关闭' : `g = ${lv.g} m/s² · 机械能守恒`, 18, 42)

          // Top-Right Diegetic E_k / E_p Conservation Bars Drawn Directly on Canvas (Zero 60fps React Re-renders!)
          const ekPct = Math.round(p.ekRatio * 100)
          const epPct = Math.round(p.epRatio * 100)
          const bx = W - 122
          ctx.fillStyle = 'rgba(8, 12, 22, 0.76)'
          ctx.beginPath()
          ctx.roundRect(bx, 10, 112, 48, 9)
          ctx.fill()
          ctx.font = '700 9px ui-monospace, monospace'
          ctx.fillStyle = '#fdba74'
          ctx.textAlign = 'left'
          ctx.fillText(`动能 E_k ${ekPct}%`, bx + 8, 23)
          ctx.fillStyle = 'rgba(255,255,255,0.12)'
          ctx.fillRect(bx + 8, 26, 96, 4.5)
          ctx.fillStyle = '#fb923c'
          ctx.fillRect(bx + 8, 26, (96 * ekPct) / 100, 4.5)

          ctx.fillStyle = '#67e8f9'
          ctx.fillText(`势能 E_p ${epPct}%`, bx + 8, 42)
          ctx.fillStyle = 'rgba(255,255,255,0.12)'
          ctx.fillRect(bx + 8, 45, 96, 4.5)
          ctx.fillStyle = '#22d3ee'
          ctx.fillRect(bx + 8, 45, (96 * epPct) / 100, 4.5)
        }
      }
      raf = requestAnimationFrame(loop)
    }

    raf = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(raf)
  }, [backdrop, onComplete])

  const updateAimFromPointer = (clientX: number, clientY: number) => {
    const canvas = canvasRef.current
    if (!canvas) return
    const rect = canvas.getBoundingClientRect()
    const lx = level.launchX * rect.width
    const ly = level.launchY * rect.height
    const dx = Math.max(12, clientX - rect.left - lx)
    const dy = Math.max(8, ly - (clientY - rect.top))
    setAngleDeg(Math.round(Math.max(15, Math.min(78, (Math.atan2(dy, dx) * 180) / Math.PI))))
    setSpeed(Math.round(Math.max(28, Math.min(82, 26 + Math.hypot(dx, dy) * 0.34))))
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-1.5 flex-wrap">
          {LEVELS.map((lv, idx) => {
            const done = clearedLevels.includes(lv.id)
            const active = levelIdx === idx
            return (
              <button
                key={lv.id}
                type="button"
                onClick={() => {
                  setLevelIdx(idx)
                  projRef.current.active = false
                  projRef.current.trail = []
                  setStatusKind('idle')
                  setStatusMsg(lv.hint)
                  gameSfx.playTap(520)
                }}
                className="h-7 px-2.5 rounded-full text-[11px] font-bold border flex items-center gap-1 cursor-pointer transition"
                style={{
                  background: active ? 'rgba(234, 88, 12, 0.24)' : 'rgba(255,255,255,0.05)',
                  borderColor: done ? '#10b981' : active ? '#fb923c' : 'rgba(255,255,255,0.14)',
                  color: done ? '#6ee7b7' : active ? '#fed7aa' : '#cbd5e1',
                }}
              >
                {done && <CheckCircle2 className="w-3 h-3" />}
                {lv.noPreviewLine && <EyeOff className="w-3 h-3 text-amber-300" />}
                <span>第 {lv.id} 关{lv.noPreviewLine ? '·盲算' : ''}</span>
              </button>
            )
          })}
        </div>
        <span className="text-[11px] text-slate-400 tabular-nums">
          已完成 {clearedLevels.length}/{LEVELS.length}
        </span>
      </div>

      <div className="relative w-full aspect-[4/3] rounded-[16px] overflow-hidden border border-orange-400/35 shadow-xl bg-[#0a0709] touch-none select-none">
        <canvas
          ref={canvasRef}
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId)
            draggingRef.current = true
            updateAimFromPointer(e.clientX, e.clientY)
          }}
          onPointerMove={(e) => {
            if (draggingRef.current) updateAimFromPointer(e.clientX, e.clientY)
          }}
          onPointerUp={() => {
            draggingRef.current = false
          }}
          className="w-full h-full block cursor-crosshair"
        />
      </div>

      <div className="rounded-[14px] bg-white/5 border border-white/10 p-3 space-y-2.5">
        {level.noPreviewLine && (
          <div className="rounded-[9px] bg-cyan-500/12 border border-cyan-400/35 px-2.5 py-1.5 text-[11px] font-mono text-cyan-200">
            已知：水平距 Δx = {deltaX} m，高差 Δy = {deltaY} m，g = 9.8 m/s²（公式 R = v₀²·sin(2θ)/g）
          </div>
        )}

        <div className="grid grid-cols-2 gap-3">
          <label className="space-y-1">
            <div className="flex justify-between text-[11px]">
              <span className="text-slate-300">发射仰角 θ</span>
              <span className="font-mono font-bold text-orange-300 tabular-nums">{angleDeg}°</span>
            </div>
            <input
              type="range"
              min={15}
              max={78}
              value={angleDeg}
              onChange={(e) => setAngleDeg(Number(e.target.value))}
              className="w-full accent-orange-500 cursor-pointer"
            />
          </label>
          <label className="space-y-1">
            <div className="flex justify-between text-[11px]">
              <span className="text-slate-300">初速度 v₀</span>
              <span className="font-mono font-bold text-cyan-300 tabular-nums">{speed} m/s</span>
            </div>
            <input
              type="range"
              min={28}
              max={82}
              value={speed}
              onChange={(e) => setSpeed(Number(e.target.value))}
              className="w-full accent-cyan-400 cursor-pointer"
            />
          </label>
        </div>

        <div
          className="px-2.5 py-1.5 rounded-[9px] text-[11px] leading-snug"
          style={{
            background:
              statusKind === 'ok'
                ? 'rgba(16,185,129,0.16)'
                : statusKind === 'err'
                  ? 'rgba(239,68,68,0.16)'
                  : 'rgba(255,255,255,0.05)',
            color: statusKind === 'ok' ? '#6ee7b7' : statusKind === 'err' ? '#fca5a5' : '#cbd5e1',
          }}
        >
          {statusMsg}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              projRef.current.active = false
              projRef.current.trail = []
              setAngleDeg(45)
              setSpeed(50)
              gameSfx.playTap(420)
            }}
            className="h-9 px-3 rounded-[10px] bg-white/8 hover:bg-white/14 text-xs text-slate-200 flex items-center gap-1 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            重置
          </button>

          <button
            type="button"
            onClick={fireProjectile}
            className="flex-1 h-9 px-4 rounded-[10px] font-bold text-xs text-white flex items-center justify-center gap-1.5 cursor-pointer transition active:scale-[0.98]"
            style={{ background: 'linear-gradient(135deg, #ea580c, #f97316)' }}
          >
            <Flame className="w-4 h-4" />
            发射熵火脉冲
          </button>

          {clearedLevels.includes(level.id) && levelIdx < LEVELS.length - 1 && (
            <button
              type="button"
              onClick={() => {
                const nextIdx = levelIdx + 1
                setLevelIdx(nextIdx)
                projRef.current.trail = []
                setStatusKind('idle')
                setStatusMsg(LEVELS[nextIdx].hint)
                gameSfx.playTap(640)
              }}
              className="h-9 px-3.5 rounded-[10px] bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs flex items-center gap-1 cursor-pointer"
            >
              <Play className="w-3.5 h-3.5" />
              下一关
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
