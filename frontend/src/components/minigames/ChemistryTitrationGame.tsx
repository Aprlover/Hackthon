import { CheckCircle2, Droplets, Minus, Plus, RotateCcw, Sparkles } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { gameSfx } from '../../utils/miniGameAudio'
import { drawCoverBackdrop, setupHiDpiCanvas, useBackdropImage, type MiniGameProps } from './types'

/**
 * Elementia Duchy — Chemistry Visual Mini-Game:
 * Stage 1: Interactive Crystal Burette & Conical Flask Acid-Base Titration
 *          (Live liquid wave sloshing, falling NaOH droplets, phenolphthalein smooth pink transition at pH 8.2..9.4)
 * Stage 2: Visual Atom-Conservation Equation Balancing (2Al + 6HCl -> 2AlCl3 + 3H2↑)
 *          with animated floating molecular spheres inside the alchemy chamber.
 */
export function ChemistryTitrationGame({ onComplete }: MiniGameProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const backdrop = useBackdropImage('/assets/minigames/elementia.jpg')

  const [stage, setStage] = useState<1 | 2>(1)
  const [stage1Done, setStage1Done] = useState(false)
  const [stage2Done, setStage2Done] = useState(false)

  // Stage 1 Titration State: 20.0 mL of 0.1M HCl titrated with 0.1M NaOH (equivalence point = 20.0 mL)
  const [naohMl, setNaohMl] = useState(0)
  const [pouring, setPouring] = useState(false)
  const [titrationMsg, setTitrationMsg] = useState('按住「滴加 NaOH」或点击「微滴 +0.5mL」，使酚酞试液刚好呈微粉红（pH 8.2 ~ 9.6）')
  const [titrationKind, setTitrationKind] = useState<'idle' | 'ok' | 'err'>('idle')

  // Stage 2 Equation Coefficients: a Al + b HCl -> c AlCl3 + d H2 (answer: 2, 6, 2, 3)
  const [coef, setCoef] = useState({ a: 1, b: 2, c: 1, d: 1 })
  const [balMsg, setBalMsg] = useState('调节系数使反应釜左右 Al / H / Cl 原子球数量完全守恒（最简整数比）')
  const [balKind, setBalKind] = useState<'idle' | 'ok' | 'err'>('idle')

  const naohRef = useRef(naohMl)
  const pouringRef = useRef(pouring)
  const stageRef = useRef(stage)
  const coefRef = useRef(coef)
  const dropletsRef = useRef<Array<{ y: number; vy: number }>>([])
  const bubblesRef = useRef<Array<{ x: number; y: number; r: number; vy: number; alpha: number }>>([])
  const splashRef = useRef(0)

  useEffect(() => {
    naohRef.current = naohMl
  }, [naohMl])
  useEffect(() => {
    pouringRef.current = pouring
  }, [pouring])
  useEffect(() => {
    stageRef.current = stage
  }, [stage])
  useEffect(() => {
    coefRef.current = coef
  }, [coef])

  // Realistic strong acid + strong base titration curve pH(v)
  const computePh = (v: number): number => {
    const vAcid = 20.0
    const conc = 0.1
    const totalV = vAcid + v
    const diff = (vAcid - v) * conc
    if (Math.abs(diff) < 0.002) return 7.0
    if (diff > 0) {
      const h = diff / totalV
      return Math.max(1.0, Math.min(6.9, -Math.log10(h)))
    }
    const oh = -diff / totalV
    return Math.min(13.0, Math.max(7.1, 14 + Math.log10(oh)))
  }

  const currentPh = computePh(naohMl)

  // Hold-to-pour interval
  useEffect(() => {
    if (!pouring || stage !== 1) return
    const timer = window.setInterval(() => {
      setNaohMl((prev) => {
        const next = Math.min(26, Number((prev + 0.35).toFixed(2)))
        if (next !== prev) {
          dropletsRef.current.push({ y: 0.34, vy: 0.55 })
          splashRef.current = Math.min(1, splashRef.current + 0.35)
          gameSfx.playBubble(380 + next * 14)
        }
        return next
      })
    }, 110)
    return () => window.clearInterval(timer)
  }, [pouring, stage])

  const addMicroDrop = (delta: number) => {
    setNaohMl((prev) => {
      const next = Math.min(26, Number((prev + delta).toFixed(2)))
      dropletsRef.current.push({ y: 0.34, vy: 0.5 })
      splashRef.current = 0.65
      gameSfx.playBubble(480 + next * 12)
      return next
    })
  }

  const verifyTitration = () => {
    const ph = computePh(naohMl)
    if (ph >= 8.0 && ph <= 10.6) {
      setStage1Done(true)
      setTitrationKind('ok')
      setTitrationMsg(`✓ 完美捕捉滴定终点！当前 NaOH=${naohMl.toFixed(1)}mL，pH=${ph.toFixed(2)}，酚酞呈微粉且 30s 不褪色。`)
      gameSfx.playStepClear()
      if (stage2Done) {
        gameSfx.playVictory()
        onComplete('精准完成酚酞滴定终点判定与 2Al+6HCl=2AlCl₃+3H₂↑ 原子守恒配平', 2, 2)
      }
    } else if (ph < 8.0) {
      setTitrationKind('err')
      setTitrationMsg(`尚未到达终点（pH=${ph.toFixed(2)} 仍呈酸性/无色），请继续滴加 NaOH 至 20mL 附近！`)
      gameSfx.playError()
    } else {
      setTitrationKind('err')
      setTitrationMsg(`滴过头啦（pH=${ph.toFixed(2)} 已深红强碱过量）！请点「重洗烧瓶」重新精准滴定。`)
      gameSfx.playError()
    }
  }

  const gcd = (x: number, y: number): number => (y === 0 ? x : gcd(y, x % y))
  const alL = coef.a
  const alR = coef.c
  const hL = coef.b
  const hR = 2 * coef.d
  const clL = coef.b
  const clR = 3 * coef.c
  const balanced = alL === alR && hL === hR && clL === clR

  const verifyBalance = () => {
    const g = gcd(gcd(coef.a, coef.b), gcd(coef.c, coef.d))
    if (!balanced) {
      setBalKind('err')
      setBalMsg(`原子未守恒：Al(${alL} vs ${alR})、H(${hL} vs ${hR})、Cl(${clL} vs ${clR})，观察反应釜左右微粒数继续微调。`)
      gameSfx.playError()
      return
    }
    if (g > 1) {
      setBalKind('err')
      setBalMsg(`原子已守恒，但系数可同除以 ${g} 化为最简整数比！`)
      gameSfx.playError()
      return
    }
    setStage2Done(true)
    setBalKind('ok')
    setBalMsg('★ 反应釜守恒锁死：2Al + 6HCl → 2AlCl₃ + 3H₂↑（左右 Al=2、H=6、Cl=6）！')
    gameSfx.playStepClear()
    if (stage1Done) {
      gameSfx.playVictory()
      onComplete('精准完成酚酞滴定终点判定与 2Al+6HCl=2AlCl₃+3H₂↑ 原子守恒配平', 2, 2)
    }
  }

  // Animated 60fps Alchemy Glassware & Molecular Canvas
  useEffect(() => {
    let raf = 0
    let lastTs = performance.now()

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
          drawCoverBackdrop(ctx, backdrop, W, H, '#170d26', '#090612', 0.25)

          if (stageRef.current === 1) {
            const v = naohRef.current
            const ph = computePh(v)
            const cx = W * 0.5

            // Glass Burette above Flask
            const burTop = H * 0.04
            const burBot = H * 0.34
            ctx.fillStyle = 'rgba(200, 225, 255, 0.14)'
            ctx.strokeStyle = 'rgba(196, 181, 253, 0.72)'
            ctx.lineWidth = 1.6
            ctx.beginPath()
            ctx.roundRect(cx - 10, burTop, 20, burBot - burTop - 12, 4)
            ctx.fill()
            ctx.stroke()

            // Remaining NaOH inside burette
            const remainRatio = Math.max(0.08, 1 - v / 28)
            const liqH = (burBot - burTop - 18) * remainRatio
            ctx.fillStyle = 'rgba(125, 211, 252, 0.55)'
            ctx.fillRect(cx - 7, burBot - 15 - liqH, 14, liqH)

            // Stopcock nozzle
            ctx.fillStyle = pouringRef.current ? '#38bdf8' : '#a855f7'
            ctx.beginPath()
            ctx.roundRect(cx - 14, burBot - 14, 28, 7, 3)
            ctx.fill()
            ctx.beginPath()
            ctx.moveTo(cx - 4, burBot - 7)
            ctx.lineTo(cx + 4, burBot - 7)
            ctx.lineTo(cx + 1.5, burBot + 4)
            ctx.lineTo(cx - 1.5, burBot + 4)
            ctx.closePath()
            ctx.fillStyle = 'rgba(226, 232, 240, 0.78)'
            ctx.fill()

            // Falling droplets
            dropletsRef.current = dropletsRef.current
              .map((d) => ({ y: d.y + d.vy * dt, vy: d.vy + 1.8 * dt }))
              .filter((d) => {
                if (d.y >= 0.72) {
                  for (let k = 0; k < 3; k++) {
                    bubblesRef.current.push({
                      x: cx + (Math.random() - 0.5) * 46,
                      y: H * 0.76,
                      r: 2 + Math.random() * 2.8,
                      vy: 22 + Math.random() * 26,
                      alpha: 0.9,
                    })
                  }
                  return false
                }
                return true
              })
            dropletsRef.current.forEach((d) => {
              const dy = d.y * H
              ctx.fillStyle = '#bae6fd'
              ctx.beginPath()
              ctx.ellipse(cx, dy, 3.2, 5.2, 0, 0, Math.PI * 2)
              ctx.fill()
            })

            // Conical Erlenmeyer Flask Geometry
            const neckTop = H * 0.44
            const neckBot = H * 0.56
            const baseY = H * 0.89
            const halfBase = Math.min(72, W * 0.21)

            // Phenolphthalein color interpolation based on live pH!
            let r = 186
            let g = 230
            let b = 253
            let a = 0.28
            if (ph >= 7.8 && ph <= 10.6) {
              const t = Math.min(1, (ph - 7.8) / 1.6)
              r = Math.round(186 + (244 - 186) * t)
              g = Math.round(230 + (114 - 230) * t)
              b = Math.round(253 + (182 - 253) * t)
              a = 0.34 + t * 0.36
            } else if (ph > 10.6) {
              r = 225
              g = 29
              b = 118
              a = 0.76
            }

            // Clip liquid inside flask silhouette
            ctx.save()
            ctx.beginPath()
            ctx.moveTo(cx - 16, neckTop)
            ctx.lineTo(cx - 16, neckBot)
            ctx.lineTo(cx - halfBase, baseY - 12)
            ctx.quadraticCurveTo(cx - halfBase - 3, baseY, cx - halfBase + 14, baseY)
            ctx.lineTo(cx + halfBase - 14, baseY)
            ctx.quadraticCurveTo(cx + halfBase + 3, baseY, cx + halfBase, baseY - 12)
            ctx.lineTo(cx + 16, neckBot)
            ctx.lineTo(cx + 16, neckTop)
            ctx.closePath()
            ctx.clip()

            splashRef.current = Math.max(0.12, splashRef.current - dt * 0.9)
            const fillRatio = 0.38 + (v / 26) * 0.24
            const surfaceY = baseY - (baseY - neckBot) * fillRatio
            const amp = 2.5 + splashRef.current * 5.5

            const liqGrad = ctx.createLinearGradient(cx, surfaceY, cx, baseY)
            liqGrad.addColorStop(0, `rgba(${r}, ${g}, ${b}, ${Math.min(0.92, a + 0.16)})`)
            liqGrad.addColorStop(1, `rgba(${Math.max(40, r - 45)}, ${Math.max(20, g - 45)}, ${Math.max(50, b - 25)}, ${Math.min(0.95, a + 0.25)})`)
            ctx.fillStyle = liqGrad
            ctx.beginPath()
            ctx.moveTo(cx - halfBase - 10, baseY + 10)
            for (let sx = cx - halfBase - 10; sx <= cx + halfBase + 10; sx += 6) {
              const wave = Math.sin(sx * 0.08 + now * 0.008) * amp
              ctx.lineTo(sx, surfaceY + wave)
            }
            ctx.lineTo(cx + halfBase + 10, baseY + 10)
            ctx.closePath()
            ctx.fill()

            // Rising bubbles inside flask
            bubblesRef.current = bubblesRef.current
              .map((bb) => ({ ...bb, y: bb.y - bb.vy * dt, alpha: bb.alpha - dt * 0.7 }))
              .filter((bb) => bb.alpha > 0 && bb.y > surfaceY)
            bubblesRef.current.forEach((bb) => {
              ctx.fillStyle = `rgba(255,255,255,${bb.alpha * 0.65})`
              ctx.beginPath()
              ctx.arc(bb.x, bb.y, bb.r, 0, Math.PI * 2)
              ctx.fill()
            })
            ctx.restore()

            // Crisp Glass Flask Outline & Specular Highlight
            ctx.strokeStyle = 'rgba(224, 231, 255, 0.82)'
            ctx.lineWidth = 2.2
            ctx.beginPath()
            ctx.moveTo(cx - 19, neckTop)
            ctx.lineTo(cx - 16, neckTop + 4)
            ctx.lineTo(cx - 16, neckBot)
            ctx.lineTo(cx - halfBase, baseY - 12)
            ctx.quadraticCurveTo(cx - halfBase - 3, baseY, cx - halfBase + 14, baseY)
            ctx.lineTo(cx + halfBase - 14, baseY)
            ctx.quadraticCurveTo(cx + halfBase + 3, baseY, cx + halfBase, baseY - 12)
            ctx.lineTo(cx + 16, neckBot)
            ctx.lineTo(cx + 16, neckTop + 4)
            ctx.lineTo(cx + 19, neckTop)
            ctx.stroke()

            // Glass sheen stripe
            ctx.strokeStyle = 'rgba(255,255,255,0.34)'
            ctx.lineWidth = 2
            ctx.beginPath()
            ctx.moveTo(cx - 22, neckBot + 16)
            ctx.lineTo(cx - halfBase + 16, baseY - 18)
            ctx.stroke()

            // Live pH Gauge HUD (Top-Left)
            ctx.fillStyle = 'rgba(10, 8, 22, 0.74)'
            ctx.beginPath()
            ctx.roundRect(10, 10, 128, 52, 10)
            ctx.fill()
            ctx.fillStyle = '#d8b4fe'
            ctx.font = '700 10px ui-monospace, monospace'
            ctx.textAlign = 'left'
            ctx.fillText(`NaOH 滴入: ${v.toFixed(1)} mL`, 18, 27)
            ctx.fillStyle = ph >= 8.0 && ph <= 10.6 ? '#f472b6' : ph > 10.6 ? '#fb7185' : '#7dd3fc'
            ctx.font = '800 14px ui-monospace, monospace'
            ctx.fillText(`pH ${ph.toFixed(2)}`, 18, 49)

            // Target Color Legend (Top-Right)
            ctx.fillStyle = 'rgba(10, 8, 22, 0.74)'
            ctx.beginPath()
            ctx.roundRect(W - 126, 10, 116, 46, 10)
            ctx.fill()
            ctx.fillStyle = '#e2e8f0'
            ctx.font = '600 9.5px system-ui'
            ctx.fillText('酚酞终点色带', W - 116, 25)
            const swGrad = ctx.createLinearGradient(W - 116, 0, W - 20, 0)
            swGrad.addColorStop(0, '#bae6fd')
            swGrad.addColorStop(0.55, '#f9a8d4')
            swGrad.addColorStop(1, '#e11d48')
            ctx.fillStyle = swGrad
            ctx.beginPath()
            ctx.roundRect(W - 116, 32, 96, 8, 4)
            ctx.fill()
            // Marker on spectrum
            const markerX = W - 116 + (Math.min(13, Math.max(1, ph)) - 1) / 12 * 96
            ctx.fillStyle = '#ffffff'
            ctx.fillRect(markerX - 1.5, 29, 3, 14)
          } else {
            // Stage 2: Floating Molecular Chamber Visualization (Left Reactants vs Right Products)
            const c = coefRef.current
            const midX = W * 0.5
            ctx.strokeStyle = 'rgba(192, 132, 252, 0.35)'
            ctx.setLineDash([5, 5])
            ctx.beginPath()
            ctx.moveTo(midX, 24)
            ctx.lineTo(midX, H - 20)
            ctx.stroke()
            ctx.setLineDash([])

            ctx.fillStyle = '#e9d5ff'
            ctx.font = '700 11px system-ui'
            ctx.textAlign = 'center'
            ctx.fillText('反应物侧 (Left)', W * 0.25, 24)
            ctx.fillText('生成物侧 (Right)', W * 0.75, 24)

            const drawAtomCluster = (
              list: Array<{ label: string; color: string; r: number }>,
              baseX: number,
              baseY: number,
              spreadX: number,
              spreadY: number,
              phaseOffset: number,
            ) => {
              list.forEach((atom, i) => {
                const cols = Math.min(4, Math.max(2, Math.ceil(Math.sqrt(list.length))))
                const col = i % cols
                const row = Math.floor(i / cols)
                const ax = baseX + (col - (cols - 1) / 2) * spreadX + Math.sin(now * 0.003 + i + phaseOffset) * 3
                const ay = baseY + row * spreadY + Math.cos(now * 0.0035 + i) * 3
                const ag = ctx.createRadialGradient(ax - 3, ay - 3, 1, ax, ay, atom.r)
                ag.addColorStop(0, '#ffffff')
                ag.addColorStop(0.4, atom.color)
                ag.addColorStop(1, 'rgba(15,23,42,0.8)')
                ctx.fillStyle = ag
                ctx.beginPath()
                ctx.arc(ax, ay, atom.r, 0, Math.PI * 2)
                ctx.fill()
                ctx.fillStyle = '#0f172a'
                ctx.font = '800 8.5px ui-monospace, monospace'
                ctx.textAlign = 'center'
                ctx.textBaseline = 'middle'
                ctx.fillText(atom.label, ax, ay + 0.5)
              })
              ctx.textBaseline = 'alphabetic'
            }

            const leftAtoms: Array<{ label: string; color: string; r: number }> = []
            for (let i = 0; i < c.a; i++) leftAtoms.push({ label: 'Al', color: '#c084fc', r: 12 })
            for (let i = 0; i < c.b; i++) leftAtoms.push({ label: 'H', color: '#38bdf8', r: 9 })
            for (let i = 0; i < c.b; i++) leftAtoms.push({ label: 'Cl', color: '#34d399', r: 10.5 })

            const rightAtoms: Array<{ label: string; color: string; r: number }> = []
            for (let i = 0; i < c.c; i++) rightAtoms.push({ label: 'Al', color: '#c084fc', r: 12 })
            for (let i = 0; i < c.d * 2; i++) rightAtoms.push({ label: 'H', color: '#38bdf8', r: 9 })
            for (let i = 0; i < c.c * 3; i++) rightAtoms.push({ label: 'Cl', color: '#34d399', r: 10.5 })

            drawAtomCluster(leftAtoms.slice(0, 20), W * 0.25, H * 0.26, 27, 27, 0)
            drawAtomCluster(rightAtoms.slice(0, 20), W * 0.75, H * 0.26, 27, 27, 1.8)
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
      {/* Stage Switch Pills */}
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
                  background: active ? 'rgba(147, 51, 234, 0.28)' : 'rgba(255,255,255,0.05)',
                  borderColor: done ? '#10b981' : active ? '#c084fc' : 'rgba(255,255,255,0.14)',
                  color: done ? '#6ee7b7' : active ? '#f3e8ff' : '#cbd5e1',
                }}
              >
                {done && <CheckCircle2 className="w-3 h-3" />}
                <span>{s === 1 ? '1. 烧瓶酸碱滴定' : '2. 原子守恒配平'}</span>
              </button>
            )
          })}
        </div>
        <span className="text-[11px] text-slate-400 tabular-nums">
          已完成 {(stage1Done ? 1 : 0) + (stage2Done ? 1 : 0)}/2
        </span>
      </div>

      {/* Interactive 4:3 Alchemy Stage */}
      <div className="relative w-full aspect-[4/3] rounded-[16px] overflow-hidden border border-purple-400/35 shadow-xl bg-[#090612] select-none">
        <canvas ref={canvasRef} className="w-full h-full block" />
      </div>

      {stage === 1 ? (
        <div className="rounded-[14px] bg-white/5 border border-white/10 p-3 space-y-2.5">
          <div
            className="px-2.5 py-1.5 rounded-[9px] text-[11px] leading-snug"
            style={{
              background:
                titrationKind === 'ok'
                  ? 'rgba(16,185,129,0.16)'
                  : titrationKind === 'err'
                    ? 'rgba(239,68,68,0.16)'
                    : 'rgba(255,255,255,0.05)',
              color: titrationKind === 'ok' ? '#6ee7b7' : titrationKind === 'err' ? '#fca5a5' : '#e2e8f0',
            }}
          >
            {titrationMsg}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onPointerDown={() => setPouring(true)}
              onPointerUp={() => setPouring(false)}
              onPointerLeave={() => setPouring(false)}
              onPointerCancel={() => setPouring(false)}
              className="flex-1 min-w-[120px] h-9 px-3 rounded-[10px] font-bold text-xs text-white flex items-center justify-center gap-1.5 cursor-pointer select-none touch-none active:scale-[0.98]"
              style={{ background: pouring ? '#7e22ce' : 'linear-gradient(135deg, #9333ea, #c026d3)' }}
            >
              <Droplets className="w-4 h-4" />
              {pouring ? '滴定中...' : '长按滴加 NaOH'}
            </button>
            <button
              type="button"
              onClick={() => addMicroDrop(0.5)}
              className="h-9 px-2.5 rounded-[10px] bg-purple-500/20 border border-purple-400/45 text-purple-200 font-bold text-xs cursor-pointer"
            >
              +0.5 mL
            </button>
            <button
              type="button"
              onClick={() => {
                setNaohMl(0)
                setTitrationKind('idle')
                setTitrationMsg('烧瓶已重新装入 20.0mL 待测酸液，请重新精准滴定。')
                gameSfx.playTap(440)
              }}
              className="h-9 px-2.5 rounded-[10px] bg-white/8 text-slate-300 text-xs flex items-center gap-1 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={verifyTitration}
              className="h-9 px-3.5 rounded-[10px] bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs flex items-center gap-1 cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5" />
              锁止终点 (pH {currentPh.toFixed(1)})
            </button>
          </div>
          {stage1Done && !stage2Done && (
            <button
              type="button"
              onClick={() => setStage(2)}
              className="w-full h-8 rounded-[9px] bg-purple-500/25 border border-purple-400/50 text-purple-100 text-xs font-bold cursor-pointer"
            >
              进入第 2 关：分子球棍原子守恒配平 →
            </button>
          )}
        </div>
      ) : (
        <div className="rounded-[14px] bg-white/5 border border-white/10 p-3 space-y-2.5">
          <div className="flex flex-wrap items-center justify-center gap-1.5 font-mono text-xs font-bold text-white">
            {(
              [
                { k: 'a' as const, formula: 'Al' },
                { k: 'b' as const, formula: 'HCl' },
                { k: 'c' as const, formula: 'AlCl₃' },
                { k: 'd' as const, formula: 'H₂↑' },
              ] as const
            ).map((item, idx) => (
              <div key={item.k} className="inline-flex items-center gap-1">
                {idx === 1 && <span className="text-slate-400">+</span>}
                {idx === 2 && <span className="text-purple-400">→</span>}
                {idx === 3 && <span className="text-slate-400">+</span>}
                <div className="inline-flex items-center rounded-[8px] border border-purple-400/45 bg-[#120b20] overflow-hidden">
                  <button
                    type="button"
                    onClick={() => {
                      setCoef((p) => ({ ...p, [item.k]: Math.max(1, p[item.k] - 1) }))
                      gameSfx.playTap(460)
                    }}
                    className="w-6 h-7 flex items-center justify-center hover:bg-white/10 cursor-pointer"
                  >
                    <Minus className="w-3 h-3" />
                  </button>
                  <span className="w-5 text-center text-purple-300 tabular-nums">{coef[item.k]}</span>
                  <button
                    type="button"
                    onClick={() => {
                      setCoef((p) => ({ ...p, [item.k]: Math.min(9, p[item.k] + 1) }))
                      gameSfx.playTap(580)
                    }}
                    className="w-6 h-7 flex items-center justify-center hover:bg-white/10 cursor-pointer"
                  >
                    <Plus className="w-3 h-3" />
                  </button>
                </div>
                <span>{item.formula}</span>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-3 gap-1.5 text-center text-[10.5px] font-mono">
            {[
              { name: 'Al', l: alL, r: alR, ok: alL === alR },
              { name: 'H', l: hL, r: hR, ok: hL === hR },
              { name: 'Cl', l: clL, r: clR, ok: clL === clR },
            ].map((row) => (
              <div
                key={row.name}
                className="rounded-[8px] py-1 border"
                style={{
                  borderColor: row.ok ? 'rgba(16,185,129,0.45)' : 'rgba(245,158,11,0.4)',
                  background: row.ok ? 'rgba(16,185,129,0.12)' : 'rgba(245,158,11,0.08)',
                  color: row.ok ? '#6ee7b7' : '#fcd34d',
                }}
              >
                {row.name}: {row.l} {row.ok ? '=' : '≠'} {row.r}
              </div>
            ))}
          </div>

          <div
            className="px-2.5 py-1.5 rounded-[9px] text-[11px]"
            style={{
              background:
                balKind === 'ok'
                  ? 'rgba(16,185,129,0.16)'
                  : balKind === 'err'
                    ? 'rgba(239,68,68,0.16)'
                    : 'rgba(255,255,255,0.05)',
              color: balKind === 'ok' ? '#6ee7b7' : balKind === 'err' ? '#fca5a5' : '#e2e8f0',
            }}
          >
            {balMsg}
          </div>

          <div className="flex justify-end">
            <button
              type="button"
              onClick={verifyBalance}
              className="h-9 px-4 rounded-[10px] font-bold text-xs text-white flex items-center gap-1.5 cursor-pointer"
              style={{ background: 'linear-gradient(135deg, #9333ea, #a855f7)' }}
            >
              <CheckCircle2 className="w-4 h-4" />
              核验原子守恒
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
