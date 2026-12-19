import { CheckCircle2, Dna, Sparkles } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { gameSfx } from '../../utils/miniGameAudio'
import { drawCoverBackdrop, setupHiDpiCanvas, useBackdropImage, type MiniGameProps } from './types'

type Base = 'A' | 'T' | 'C' | 'G'

const TEMPLATE_STRAND: Base[] = ['A', 'C', 'G', 'T', 'A', 'G']
const COMPLEMENT_MAP: Record<Base, Base> = { A: 'T', T: 'A', C: 'G', G: 'C' }
const BASE_COLOR: Record<Base, string> = {
  A: '#34d399',
  T: '#fbbf24',
  C: '#38bdf8',
  G: '#c084fc',
}

/**
 * Eden Wetlands — Biology Visual Mini-Game:
 * Stage 1: 3D-Projected Bioluminescent Rotating DNA Double Helix Base-Pair Repair (A-T / C-G)
 * Stage 2: Wetland Ecosystem Lotka-Volterra Population Oscilloscope Equilibrium Tuner
 */
export function BiologyHelixGame({ onComplete }: MiniGameProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const backdrop = useBackdropImage('/assets/minigames/eden.jpg')

  const [stage, setStage] = useState<1 | 2>(1)
  const [stage1Done, setStage1Done] = useState(false)
  const [stage2Done, setStage2Done] = useState(false)

  // Stage 1 DNA Repair State
  const [repairedCount, setRepairedCount] = useState(0)
  const [dnaMsg, setDnaMsg] = useState('按碱基互补配对原则（A↔T、C↔G），逐个补全荧光双螺旋断裂碱基！')
  const [dnaKind, setDnaKind] = useState<'idle' | 'ok' | 'err'>('idle')

  // Stage 2 Ecosystem Sliders (Optimal stability window: producer 55..75, predator 40..62)
  const [producer, setProducer] = useState(28)
  const [predator, setPredator] = useState(82)
  const [ecoMsg, setEcoMsg] = useState('调节「水草生产者」与「捕食者比例」，让三条生态波共同进入中央稳态绿带并锁定！')
  const [ecoKind, setEcoKind] = useState<'idle' | 'ok' | 'err'>('idle')

  const stageRef = useRef(stage)
  const repairedRef = useRef(repairedCount)
  const producerRef = useRef(producer)
  const predatorRef = useRef(predator)
  const pulseRef = useRef(0)

  useEffect(() => {
    stageRef.current = stage
  }, [stage])
  useEffect(() => {
    repairedRef.current = repairedCount
  }, [repairedCount])
  useEffect(() => {
    producerRef.current = producer
  }, [producer])
  useEffect(() => {
    predatorRef.current = predator
  }, [predator])

  const handlePickBase = (base: Base) => {
    if (repairedCount >= TEMPLATE_STRAND.length) return
    const targetTemplate = TEMPLATE_STRAND[repairedCount]
    const expected = COMPLEMENT_MAP[targetTemplate]
    if (base === expected) {
      const next = repairedCount + 1
      setRepairedCount(next)
      pulseRef.current = 1
      gameSfx.playBubble(500 + next * 75)
      if (next >= TEMPLATE_STRAND.length) {
        setStage1Done(true)
        setDnaKind('ok')
        setDnaMsg('★ 6/6 组碱基氢键全线复原！荧光双螺旋重现完整编码！')
        gameSfx.playStepClear()
        if (stage2Done) {
          gameSfx.playVictory()
          onComplete('完成 DNA 双螺旋 6 组碱基配对修复与伊甸湿地生态种群稳态校准', 2, 2)
        }
      } else {
        setDnaKind('ok')
        setDnaMsg(`✓ ${targetTemplate}—${base} 配对成功！继续修复第 ${next + 1}/6 位碱基（模板：${TEMPLATE_STRAND[next]}）。`)
      }
    } else {
      setDnaKind('err')
      setDnaMsg(`氢键错配！模板碱基为 ${targetTemplate}，应与 ${expected} 配对（A↔T、C↔G）。`)
      gameSfx.playError()
    }
  }

  const isEcoBalanced = producer >= 52 && producer <= 76 && predator >= 38 && predator <= 64

  const lockEcosystem = () => {
    if (isEcoBalanced) {
      setStage2Done(true)
      setEcoKind('ok')
      setEcoMsg('★ 生态金字塔达成动态稳态！生产者、植食鹿群与捕食者周期波动完美收敛于绿带！')
      gameSfx.playStepClear()
      if (stage1Done) {
        gameSfx.playVictory()
        onComplete('完成 DNA 双螺旋 6 组碱基配对修复与伊甸湿地生态种群稳态校准', 2, 2)
      }
    } else {
      setEcoKind('err')
      setEcoMsg(
        producer < 52
          ? '生产者能量基底过低，营养级发生萎缩！请提高「水草生产者」至 55~75%。'
          : predator > 64
            ? '捕食者比例过高导致猎物种群崩塌！请适度调低「捕食者比例」至 40~60%。'
            : '种群波动超出稳态绿带，微调两滑块让三条曲线保持在中央绿色安全带内！',
      )
      gameSfx.playError()
    }
  }

  useEffect(() => {
    let raf = 0
    let lastTs = performance.now()
    const fireflies = Array.from({ length: 18 }, () => ({
      x: Math.random(),
      y: Math.random(),
      phase: Math.random() * Math.PI * 2,
    }))

    const loop = (now: number) => {
      const dt = Math.min(0.04, (now - lastTs) / 1000)
      lastTs = now
      pulseRef.current = Math.max(0, pulseRef.current - dt * 1.4)
      const canvas = canvasRef.current
      if (canvas) {
        const rect = canvas.getBoundingClientRect()
        const W = Math.max(300, rect.width)
        const H = Math.max(210, rect.height)
        const ctx = setupHiDpiCanvas(canvas, W, H)
        if (ctx) {
          drawCoverBackdrop(ctx, backdrop, W, H, '#051a14', '#030d0b', 0.25)

          // Bioluminescent drifting fireflies
          fireflies.forEach((f) => {
            const glow = 0.35 + 0.55 * Math.sin(now * 0.003 + f.phase)
            ctx.fillStyle = `rgba(110, 231, 183, ${glow})`
            ctx.beginPath()
            ctx.arc(f.x * W + Math.sin(now * 0.001 + f.phase) * 8, f.y * H + Math.cos(now * 0.0012 + f.phase) * 6, 2, 0, Math.PI * 2)
            ctx.fill()
          })

          if (stageRef.current === 1) {
            // 3D-Projected Rotating Luminous Horizontal DNA Double Helix!
            const count = TEMPLATE_STRAND.length
            const startX = W * 0.14
            const stepX = (W * 0.72) / (count - 1)
            const midY = H * 0.5
            const ampY = H * 0.25
            const speed = now * 0.0022

            // Draw Smooth Glowing Backbone Strands First
            const drawBackbone = (phaseOffset: number, col: string) => {
              ctx.strokeStyle = col
              ctx.lineWidth = 3.5
              ctx.beginPath()
              for (let x = startX - 18; x <= startX + stepX * (count - 1) + 18; x += 4) {
                const norm = (x - startX) / stepX
                const angle = norm * 0.95 + speed + phaseOffset
                const y = midY + Math.sin(angle) * ampY
                if (x === startX - 18) ctx.moveTo(x, y)
                else ctx.lineTo(x, y)
              }
              ctx.stroke()
            }
            drawBackbone(0, 'rgba(52, 211, 153, 0.85)')
            drawBackbone(Math.PI, 'rgba(56, 189, 248, 0.85)')

            // Draw 6 Interactive Base-Pair Rungs
            TEMPLATE_STRAND.forEach((tmpl, idx) => {
              const rx = startX + idx * stepX
              const angle = idx * 0.95 + speed
              const yTop = midY + Math.sin(angle) * ampY
              const yBot = midY + Math.sin(angle + Math.PI) * ampY
              const repaired = idx < repairedRef.current
              const isCurrent = idx === repairedRef.current

              // Hydrogen bond connector
              if (repaired) {
                ctx.strokeStyle = '#6ee7b7'
                ctx.lineWidth = 3
                ctx.beginPath()
                ctx.moveTo(rx, yTop)
                ctx.lineTo(rx, yBot)
                ctx.stroke()
              } else {
                ctx.setLineDash([4, 4])
                ctx.strokeStyle = isCurrent ? '#fde047' : 'rgba(148, 163, 184, 0.45)'
                ctx.lineWidth = isCurrent ? 2.5 : 1.5
                ctx.beginPath()
                ctx.moveTo(rx, yTop)
                ctx.lineTo(rx, yBot)
                ctx.stroke()
                ctx.setLineDash([])
              }

              // Template nucleotide sphere
              const drawNuc = (x: number, y: number, label: string, color: string, ring: boolean) => {
                if (ring) {
                  ctx.strokeStyle = '#fde047'
                  ctx.lineWidth = 2
                  ctx.beginPath()
                  ctx.arc(x, y, 16 + Math.sin(now * 0.008) * 2, 0, Math.PI * 2)
                  ctx.stroke()
                }
                ctx.fillStyle = color
                ctx.beginPath()
                ctx.arc(x, y, 11.5, 0, Math.PI * 2)
                ctx.fill()
                ctx.fillStyle = '#04120e'
                ctx.font = '900 10.5px ui-monospace, monospace'
                ctx.textAlign = 'center'
                ctx.textBaseline = 'middle'
                ctx.fillText(label, x, y + 0.5)
                ctx.textBaseline = 'alphabetic'
              }

              drawNuc(rx, yTop, tmpl, BASE_COLOR[tmpl], false)
              const comp = COMPLEMENT_MAP[tmpl]
              drawNuc(
                rx,
                yBot,
                repaired ? comp : '?',
                repaired ? BASE_COLOR[comp] : isCurrent ? '#fef08a' : '#334155',
                isCurrent,
              )
            })

            if (pulseRef.current > 0.05) {
              ctx.fillStyle = `rgba(110, 231, 183, ${pulseRef.current * 0.16})`
              ctx.fillRect(0, 0, W, H)
            }
          } else {
            // Stage 2: Bioluminescent Ecological Population Wave Oscilloscope
            const padX = 24
            const padY = 26
            const gw = W - padX * 2
            const gh = H - padY * 2

            // Safe Equilibrium Green Band
            const bandTop = padY + gh * 0.28
            const bandH = gh * 0.44
            ctx.fillStyle = 'rgba(16, 185, 129, 0.16)'
            ctx.strokeStyle = 'rgba(52, 211, 153, 0.55)'
            ctx.setLineDash([5, 4])
            ctx.fillRect(padX, bandTop, gw, bandH)
            ctx.strokeRect(padX, bandTop, gw, bandH)
            ctx.setLineDash([])

            ctx.fillStyle = '#6ee7b7'
            ctx.font = '700 9.5px system-ui'
            ctx.textAlign = 'right'
            ctx.fillText('生态动态稳态绿带', padX + gw - 6, bandTop + 14)

            const prod = producerRef.current
            const pred = predatorRef.current
            const instability =
              Math.abs(prod - 64) * 0.012 + Math.abs(pred - 50) * 0.014

            const drawSpeciesWave = (color: string, baseLevel: number, ampScale: number, phase: number) => {
              ctx.strokeStyle = color
              ctx.lineWidth = 2.6
              ctx.beginPath()
              for (let i = 0; i <= 80; i++) {
                const u = i / 80
                const x = padX + u * gw
                const damping = instability < 0.22 ? Math.exp(-u * 0.6) : 1 + u * instability * 0.7
                const wave = Math.sin(u * Math.PI * 5 - now * 0.004 + phase) * ampScale * (0.1 + instability * 0.36) * damping
                const y = padY + gh * (1 - Math.max(0.06, Math.min(0.94, baseLevel + wave)))
                if (i === 0) ctx.moveTo(x, y)
                else ctx.lineTo(x, y)
              }
              ctx.stroke()
            }

            drawSpeciesWave('#34d399', prod / 100, 0.45, 0)
            drawSpeciesWave('#38bdf8', Math.max(0.12, Math.min(0.88, (prod * 0.9 - pred * 0.35 + 32) / 100)), 0.55, 1.4)
            drawSpeciesWave('#fbbf24', pred / 100, 0.5, 2.8)

            // Legend Top-Left
            ctx.fillStyle = 'rgba(4, 14, 12, 0.75)'
            ctx.beginPath()
            ctx.roundRect(12, 10, 186, 24, 7)
            ctx.fill()
            ctx.textAlign = 'left'
            ctx.font = '700 9.5px system-ui'
            ctx.fillStyle = '#34d399'
            ctx.fillText('● 水草', 20, 25)
            ctx.fillStyle = '#38bdf8'
            ctx.fillText('● 湿地鹿', 72, 25)
            ctx.fillStyle = '#fbbf24'
            ctx.fillText('● 捕食狼', 132, 25)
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
                  background: active ? 'rgba(5, 150, 105, 0.3)' : 'rgba(255,255,255,0.05)',
                  borderColor: done ? '#10b981' : active ? '#34d399' : 'rgba(255,255,255,0.14)',
                  color: done ? '#6ee7b7' : active ? '#d1fae5' : '#cbd5e1',
                }}
              >
                {done && <CheckCircle2 className="w-3 h-3" />}
                <span>{s === 1 ? '1. 荧光双螺旋修复' : '2. 生态稳态天平'}</span>
              </button>
            )
          })}
        </div>
        <span className="text-[11px] text-slate-400 tabular-nums">
          已完成 {(stage1Done ? 1 : 0) + (stage2Done ? 1 : 0)}/2
        </span>
      </div>

      <div className="relative w-full aspect-[4/3] rounded-[16px] overflow-hidden border border-emerald-400/35 shadow-xl bg-[#030d0b] select-none">
        <canvas ref={canvasRef} className="w-full h-full block" />
      </div>

      {stage === 1 ? (
        <div className="rounded-[14px] bg-white/5 border border-white/10 p-3 space-y-2.5">
          <div className="flex items-center justify-between text-[11px] text-emerald-200">
            <span className="flex items-center gap-1 font-semibold">
              <Dna className="w-3.5 h-3.5" />
              {repairedCount < TEMPLATE_STRAND.length
                ? `当前待配对模板碱基：${TEMPLATE_STRAND[repairedCount]}（第 ${repairedCount + 1}/6 位）`
                : '全部 6 组双螺旋氢键已修复完成！'}
            </span>
            <span className="font-mono font-bold">{repairedCount}/6</span>
          </div>

          <div className="grid grid-cols-4 gap-2">
            {(['A', 'T', 'C', 'G'] as Base[]).map((b) => (
              <button
                key={b}
                type="button"
                disabled={repairedCount >= TEMPLATE_STRAND.length}
                onClick={() => handlePickBase(b)}
                className="h-10 rounded-[11px] font-mono text-sm font-black border transition cursor-pointer active:scale-95 disabled:opacity-40"
                style={{
                  background: `${BASE_COLOR[b]}22`,
                  borderColor: `${BASE_COLOR[b]}88`,
                  color: BASE_COLOR[b],
                }}
              >
                {b}
              </button>
            ))}
          </div>

          <div
            className="px-2.5 py-1.5 rounded-[9px] text-[11px]"
            style={{
              background:
                dnaKind === 'ok'
                  ? 'rgba(16,185,129,0.16)'
                  : dnaKind === 'err'
                    ? 'rgba(239,68,68,0.16)'
                    : 'rgba(255,255,255,0.05)',
              color: dnaKind === 'ok' ? '#6ee7b7' : dnaKind === 'err' ? '#fca5a5' : '#cbd5e1',
            }}
          >
            {dnaMsg}
          </div>

          {stage1Done && !stage2Done && (
            <button
              type="button"
              onClick={() => setStage(2)}
              className="w-full h-8 rounded-[9px] bg-emerald-500 text-slate-950 font-bold text-xs cursor-pointer"
            >
              进入第 2 关：湿地种群稳态天平 →
            </button>
          )}
        </div>
      ) : (
        <div className="rounded-[14px] bg-white/5 border border-white/10 p-3 space-y-2.5">
          <div className="grid grid-cols-2 gap-3">
            <label className="space-y-1">
              <div className="flex justify-between text-[11px]">
                <span className="text-emerald-300">水草生产者</span>
                <span className="font-mono font-bold text-white tabular-nums">{producer}%</span>
              </div>
              <input
                type="range"
                min={15}
                max={90}
                value={producer}
                onChange={(e) => setProducer(Number(e.target.value))}
                className="w-full accent-emerald-400 cursor-pointer"
              />
            </label>
            <label className="space-y-1">
              <div className="flex justify-between text-[11px]">
                <span className="text-amber-300">捕食者比例</span>
                <span className="font-mono font-bold text-white tabular-nums">{predator}%</span>
              </div>
              <input
                type="range"
                min={15}
                max={90}
                value={predator}
                onChange={(e) => setPredator(Number(e.target.value))}
                className="w-full accent-amber-400 cursor-pointer"
              />
            </label>
          </div>

          <div
            className="px-2.5 py-1.5 rounded-[9px] text-[11px]"
            style={{
              background:
                ecoKind === 'ok'
                  ? 'rgba(16,185,129,0.16)'
                  : ecoKind === 'err'
                    ? 'rgba(239,68,68,0.16)'
                    : 'rgba(255,255,255,0.05)',
              color: ecoKind === 'ok' ? '#6ee7b7' : ecoKind === 'err' ? '#fca5a5' : '#cbd5e1',
            }}
          >
            {ecoMsg}
          </div>

          <button
            type="button"
            onClick={lockEcosystem}
            className="w-full h-9 rounded-[10px] font-bold text-xs text-slate-950 flex items-center justify-center gap-1.5 cursor-pointer"
            style={{ background: 'linear-gradient(135deg, #10b981, #34d399)' }}
          >
            <Sparkles className="w-4 h-4" />
            锁定生态稳态参数
          </button>
        </div>
      )}
    </div>
  )
}
