import { CheckCircle2, Flame, Play, RotateCcw } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { gameSfx } from '../../utils/miniGameAudio'
import { drawCoverBackdrop, setupHiDpiCanvas, useBackdropImage, type MiniGameProps } from './types'

interface LevelSpec {
  id: number
  title: string
  hint: string
  g: number
  launchX: number // normalized 0..1
  launchY: number
  targetX: number
  targetY: number
  targetR: number
  wall?: { x: number; topY: number; width: number } // normalized
}

const LEVELS: LevelSpec[] = [
  {
    id: 1,
    title: '关卡 1/2 · 标准斜抛校准',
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
    title: '关卡 2/2 · 越障高台能量守恒',
    hint: '中央玄武岩柱阻挡低抛路线，需提高仰角并控制初速，令抛物线越过岩柱落入高台反应芯。',
    g: 9.8,
    launchX: 0.13,
    launchY: 0.8,
    targetX: 0.84,
    targetY: 0.56,
    targetR: 0.052,
    wall: { x: 0.49, topY: 0.46, width: 0.065 },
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

export function PhysicsProjectileGame({ onComplete }: MiniGameProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const backdrop = useBackdropImage('/assets/minigames/entropy.jpg')

  const [levelIdx, setLevelIdx] = useState(0)
  const [clearedLevels, setClearedLevels] = useState<number[]>([])
  const [angleDeg, setAngleDeg] = useState(44)
  const [speed, setSpeed] = useState(56) // m/s scaled
  const [statusMsg, setStatusMsg] = useState('拖动画面瞄准或微调下方滑块，点击「发射脉冲」')
  const [statusKind, setStatusKind] = useState<'idle' | 'ok' | 'err'>('idle')
  const [hudEnergy, setHudEnergy] = useState({ ek: 100, ep: 0, hMax: 0 })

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

  // Physics scale: 1 normalized width unit = 320m virtual arena
  const WORLD_W = 320
  const WORLD_H = 220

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
    setStatusMsg('能量球已沿抛物线升空，实时监测 E_k + E_p 机械能守恒...')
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

          // Floating volcanic embers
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

          // Subtle coordinate measurement grid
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

          // Floor ledge
          const floorY = H * 0.87
          const floorGrad = ctx.createLinearGradient(0, floorY, 0, H)
          floorGrad.addColorStop(0, 'rgba(234, 88, 12, 0.45)')
          floorGrad.addColorStop(0.18, 'rgba(30, 18, 15, 0.92)')
          floorGrad.addColorStop(1, 'rgba(10, 7, 10, 0.98)')
          ctx.fillStyle = floorGrad
          ctx.fillRect(0, floorY, W, H - floorY)

          // Optional basalt barrier ridge (Level 2)
          if (lv.wall) {
            const wx = lv.wall.x * W
            const ww = lv.wall.width * W
            const wy = lv.wall.topY * H
            const wg = ctx.createLinearGradient(wx, wy, wx + ww, floorY)
            wg.addColorStop(0, '#4a2b20')
            wg.addColorStop(0.5, '#271713')
            wg.addColorStop(1, '#120a09')
            ctx.fillStyle = wg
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

          // Glowing Target Core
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

          // Launcher Cannon & Dashed Analytic Preview (first 38% of flight so player still estimates!)
          const lx = lv.launchX * W
          const ly = lv.launchY * H
          const rad = (angleRef.current * Math.PI) / 180
          const v0 = speedRef.current
          const barrelLen = 28

          // Dashed partial preview arc
          ctx.save()
          ctx.setLineDash([4, 5])
          ctx.strokeStyle = 'rgba(253, 186, 116, 0.72)'
          ctx.lineWidth = 2
          ctx.beginPath()
          const sx0 = lv.launchX * WORLD_W
          const sy0 = (1 - lv.launchY) * WORLD_H
          for (let i = 0; i <= 18; i++) {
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

          // Cannon base + rotating barrel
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
          const barrelGrad = ctx.createLinearGradient(0, -5, barrelLen, 5)
          barrelGrad.addColorStop(0, '#f97316')
          barrelGrad.addColorStop(1, '#fef08a')
          ctx.fillStyle = barrelGrad
          ctx.beginPath()
          ctx.roundRect(-4, -5, barrelLen, 10, 4)
          ctx.fill()
          ctx.restore()

          // Simulate active projectile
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

            setHudEnergy({
              ek: Math.round(p.ekRatio * 100),
              ep: Math.round(p.epRatio * 100),
              hMax: Math.max(0, Math.round(newY - sy0)),
            })

            const scX = toScreenX(p.x)
            const scY = toScreenY(p.y)

            // Check Target Hit
            const dist = Math.hypot(scX - tx, scY - ty)
            if (dist <= tr + 8) {
              p.active = false
              spawnBurst(p.x, p.y, '#3fe0ee', 32)
              gameSfx.playStepClear()
              setClearedLevels((prev) => {
                const next = prev.includes(lv.id) ? prev : [...prev, lv.id]
                if (next.length >= LEVELS.length) {
                  gameSfx.playVictory()
                  setStatusKind('ok')
                  setStatusMsg('★ 全部 2 关通关！斜抛轨迹与机械能守恒双校准完成！')
                  onComplete('完成熵火抛体 2 关能量校准（斜抛射程 + 越障机械能守恒）', 2, 2)
                } else {
                  setStatusKind('ok')
                  setStatusMsg('命中目标信标！点击下方「下一关」挑战越障高台能量守恒。')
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
              setStatusMsg('撞上玄武岩柱！请调高仰角 θ（如 55°~68°）让抛物线从上方越过。')
            } else if (scY >= floorY || scX > W + 15 || scX < -15) {
              p.active = false
              spawnBurst(p.x, Math.max(25, p.y), '#f97316', 18)
              gameSfx.playError()
              setStatusKind('err')
              setStatusMsg(
                scX < tx
                  ? '射程偏短，试试增大初速度 v₀ 或将仰角调向 45° 附近。'
                  : '飞过目标啦！稍微减小初速度 v₀ 或调大仰角即可精准落靶。',
              )
            }
          }

          // Render Flight Trail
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

          // Render Active Glowing Plasma Orb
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

          // Render Sparks
          p.sparks = p.sparks
            .map((s) => ({
              ...s,
              x: s.x + s.vx * dt,
              y: s.y + s.vy * dt,
              vy: s.vy - 36 * dt,
              life: s.life - dt * 1.8,
            }))
            .filter((s) => s.life > 0)
          p.sparks.forEach((s) => {
            ctx.globalAlpha = Math.max(0, s.life)
            ctx.fillStyle = s.color
            ctx.beginPath()
            ctx.arc(toScreenX(s.x), toScreenY(s.y), 2.5, 0, Math.PI * 2)
            ctx.fill()
          })
          ctx.globalAlpha = 1

          // Live Diegetic Formula HUD on Canvas Top-Left
          ctx.fillStyle = 'rgba(8, 12, 22, 0.68)'
          ctx.beginPath()
          ctx.roundRect(10, 10, 168, 42, 9)
          ctx.fill()
          ctx.fillStyle = '#fdba74'
          ctx.font = '700 10.5px ui-monospace, monospace'
          ctx.textAlign = 'left'
          ctx.fillText(`θ = ${angleRef.current}°   v₀ = ${speedRef.current} m/s`, 18, 26)
          ctx.fillStyle = '#cbd5e1'
          ctx.font = '500 10px ui-monospace, monospace'
          ctx.fillText(`g = ${lv.g} m/s² · 机械能 E 恒定`, 18, 42)
        }
      }
      raf = requestAnimationFrame(loop)
    }

    raf = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(raf)
  }, [backdrop, onComplete])

  // Direct touch/pointer drag on canvas to aim vector intuitively
  const updateAimFromPointer = (clientX: number, clientY: number) => {
    const canvas = canvasRef.current
    if (!canvas) return
    const rect = canvas.getBoundingClientRect()
    const lx = level.launchX * rect.width
    const ly = level.launchY * rect.height
    const dx = Math.max(12, clientX - rect.left - lx)
    const dy = Math.max(8, ly - (clientY - rect.top))
    const deg = Math.round(Math.max(15, Math.min(78, (Math.atan2(dy, dx) * 180) / Math.PI)))
    const dist = Math.hypot(dx, dy)
    const spd = Math.round(Math.max(30, Math.min(82, 26 + dist * 0.34)))
    setAngleDeg(deg)
    setSpeed(spd)
  }

  return (
    <div className="space-y-3">
      {/* Level Selector Pills */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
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
                <span>第 {lv.id} 关</span>
              </button>
            )
          })}
        </div>
        <span className="text-[11px] text-slate-400 tabular-nums">
          已完成 {clearedLevels.length}/{LEVELS.length}
        </span>
      </div>

      {/* Interactive 4:3 High-DPI Canvas Stage */}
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

        {/* Real-time Kinetic / Potential Conservation Bars */}
        <div className="pointer-events-none absolute top-2.5 right-2.5 bg-black/70 backdrop-blur-sm rounded-[10px] border border-white/12 px-2.5 py-1.5 w-[112px] space-y-1">
          <div className="flex items-center justify-between text-[9.5px] font-mono">
            <span className="text-orange-300">动能 E_k</span>
            <span className="text-white tabular-nums">{hudEnergy.ek}%</span>
          </div>
          <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
            <div className="h-full bg-orange-400 transition-all duration-75" style={{ width: `${hudEnergy.ek}%` }} />
          </div>
          <div className="flex items-center justify-between text-[9.5px] font-mono">
            <span className="text-cyan-300">势能 E_p</span>
            <span className="text-white tabular-nums">{hudEnergy.ep}%</span>
          </div>
          <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
            <div className="h-full bg-cyan-400 transition-all duration-75" style={{ width: `${hudEnergy.ep}%` }} />
          </div>
        </div>
      </div>

      {/* Tactile Precision Sliders & Action Bar */}
      <div className="rounded-[14px] bg-white/5 border border-white/10 p-3 space-y-2.5">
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
              min={30}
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
              setAngleDeg(levelIdx === 0 ? 44 : 62)
              setSpeed(levelIdx === 0 ? 56 : 64)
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

          {clearedLevels.includes(1) && levelIdx === 0 && (
            <button
              type="button"
              onClick={() => {
                setLevelIdx(1)
                setAngleDeg(60)
                setSpeed(62)
                projRef.current.trail = []
                setStatusKind('idle')
                setStatusMsg(LEVELS[1].hint)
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
