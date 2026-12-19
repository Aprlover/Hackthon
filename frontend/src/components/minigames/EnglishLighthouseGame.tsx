import { Anchor, CheckCircle2, RotateCcw, Sparkles } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { gameSfx } from '../../utils/miniGameAudio'
import { drawCoverBackdrop, setupHiDpiCanvas, useBackdropImage, type MiniGameProps } from './types'

interface RootChallenge {
  meaning: string
  slots: [string, string, string] // prefix, root, suffix
  pool: string[]
  word: string
}

const ROOT_CHALLENGES: RootChallenge[] = [
  {
    meaning: '「跨海运输 / 交通系统」 (穿过 + 运载 + 名词后缀)',
    slots: ['trans-', 'port', '-ation'],
    pool: ['trans-', 'contra-', 'port', 'dict', '-ation', '-less'],
    word: 'transportation',
  },
  {
    meaning: '「逻辑矛盾 / 反驳」 (相反 + 说 + 名词后缀)',
    slots: ['contra-', 'dict', '-ion'],
    pool: ['pre-', 'contra-', 'dict', 'spect', '-ion', '-able'],
    word: 'contradiction',
  },
]

interface SyntaxPlank {
  id: string
  text: string
  role: string
  slotIndex: number // 0..3 correct order
}

const SYNTAX_PLANKS: SyntaxPlank[] = [
  { id: 's', text: 'The beacon', role: '主语 S', slotIndex: 0 },
  { id: 'attr', text: 'that guides ships', role: '定语从句', slotIndex: 1 },
  { id: 'v', text: 'pierced', role: '谓语 V', slotIndex: 2 },
  { id: 'o', text: 'the midnight fog.', role: '宾语 O', slotIndex: 3 },
]

const SHUFFLED_PLANKS: SyntaxPlank[] = [SYNTAX_PLANKS[2], SYNTAX_PLANKS[0], SYNTAX_PLANKS[3], SYNTAX_PLANKS[1]]

/**
 * Babel Harbor — English Visual Mini-Game:
 * Stage 1: Twin Lighthouse Root/Affix Signal Beam Decoder
 * Stage 2: Long-Sentence Syntax Bridge Builder — assemble S / Attributive Clause / V / O
 *          across the moonlit strait so the glowing cargo vessel sails safely between lighthouses!
 */
export function EnglishLighthouseGame({ onComplete }: MiniGameProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const backdrop = useBackdropImage('/assets/minigames/babel.jpg')

  const [stage, setStage] = useState<1 | 2>(1)
  const [stage1Done, setStage1Done] = useState(false)
  const [stage2Done, setStage2Done] = useState(false)

  // Stage 1: Word Root Assembler
  const [wordIdx, setWordIdx] = useState(0)
  const [pickedRoots, setPickedRoots] = useState<string[]>([])
  const [rootMsg, setRootMsg] = useState('按「前缀 → 词根 → 后缀」顺序点选词块，点亮双灯塔跨海探照光束！')
  const [rootKind, setRootKind] = useState<'idle' | 'ok' | 'err'>('idle')

  // Stage 2: Syntax Bridge Slots
  const [bridgeSlots, setBridgeSlots] = useState<Array<SyntaxPlank | null>>([null, null, null, null])
  const [bridgeMsg, setBridgeMsg] = useState('按英文长难句结构「主语 → 定语从句 → 谓语 → 宾语」铺设跨海桥板，护送货轮通航！')
  const [bridgeKind, setBridgeKind] = useState<'idle' | 'ok' | 'err'>('idle')
  const [shipSailing, setShipSailing] = useState(false)

  const stageRef = useRef(stage)
  const beamStrengthRef = useRef(0.35)
  const slotsRef = useRef(bridgeSlots)
  const shipXRef = useRef(0.14)
  const shipSailingRef = useRef(shipSailing)

  useEffect(() => {
    stageRef.current = stage
  }, [stage])
  useEffect(() => {
    slotsRef.current = bridgeSlots
  }, [bridgeSlots])
  useEffect(() => {
    shipSailingRef.current = shipSailing
  }, [shipSailing])

  const currentRoot = ROOT_CHALLENGES[wordIdx]

  const handlePickRoot = (piece: string) => {
    if (pickedRoots.length >= 3) return
    const next = [...pickedRoots, piece]
    setPickedRoots(next)
    gameSfx.playTap(520 + next.length * 90)

    if (next.length === 3) {
      const exact = next.every((val, idx) => val === currentRoot.slots[idx])
      if (exact) {
        beamStrengthRef.current = 1
        if (wordIdx === 0) {
          gameSfx.playStepClear()
          setRootKind('ok')
          setRootMsg(`✓ 光束接通！「${currentRoot.word}」校准成功，准备破译第 2 组词根密码！`)
          window.setTimeout(() => {
            setWordIdx(1)
            setPickedRoots([])
            setRootKind('idle')
            setRootMsg('第 2/2 组：拼出「逻辑矛盾 / 反驳」，双灯塔将满功率锁亮！')
          }, 950)
        } else {
          setStage1Done(true)
          setRootKind('ok')
          setRootMsg(`★ 双灯塔词根暗号全通（transportation / contradiction）！请切至第 2 关架通句法桥！`)
          gameSfx.playStepClear()
          if (stage2Done) {
            gameSfx.playVictory()
            onComplete('点亮巴别双灯塔词根光束并完成定语从句长难句架桥通航', 2, 2)
          }
        }
      } else {
        setRootKind('err')
        setRootMsg(`拼装序列「${next.join(' + ')}」词义不符，请按「前缀 + 词根 + 后缀」重试！`)
        gameSfx.playError()
        window.setTimeout(() => setPickedRoots([]), 700)
      }
    }
  }

  const handlePlacePlank = (plank: SyntaxPlank) => {
    if (bridgeSlots.some((s) => s?.id === plank.id)) return
    const emptyIdx = bridgeSlots.findIndex((s) => s === null)
    if (emptyIdx === -1) return
    const next = [...bridgeSlots]
    next[emptyIdx] = plank
    setBridgeSlots(next)
    gameSfx.playTap(500 + emptyIdx * 85)

    if (next.every((s) => s !== null)) {
      const ok = next.every((s, idx) => s && s.slotIndex === idx)
      if (ok) {
        setStage2Done(true)
        setShipSailing(true)
        shipXRef.current = 0.14
        setBridgeKind('ok')
        setBridgeMsg('★ 句法骨架严丝合缝！“The beacon [that guides ships] pierced the midnight fog.” 货轮顺利通航！')
        gameSfx.playStepClear()
        if (stage1Done) {
          gameSfx.playVictory()
          onComplete('点亮巴别双灯塔词根光束并完成定语从句长难句架桥通航', 2, 2)
        }
      } else {
        setBridgeKind('err')
        setBridgeMsg('桥板语序错位导致海桥晃动！提示：定语从句紧跟所修饰的主语 The beacon 之后，再接谓语动词。')
        gameSfx.playError()
      }
    }
  }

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
          drawCoverBackdrop(ctx, backdrop, W, H, '#081427', '#050b16', 0.2)

          // Animated sweeping golden lighthouse beams from left (0.13, 0.34) & right (0.89, 0.44)
          const sweep = Math.sin(now * 0.0014) * 0.16
          const power = beamStrengthRef.current
          beamStrengthRef.current = Math.max(0.38, beamStrengthRef.current - dt * 0.25)

          const drawBeam = (ox: number, oy: number, dir: 1 | -1, angle: number) => {
            ctx.save()
            ctx.translate(ox, oy)
            ctx.rotate(angle)
            const len = W * 0.65
            const g = ctx.createLinearGradient(0, 0, dir * len, 0)
            g.addColorStop(0, `rgba(254, 240, 138, ${0.42 * power})`)
            g.addColorStop(1, 'rgba(254, 240, 138, 0)')
            ctx.fillStyle = g
            ctx.beginPath()
            ctx.moveTo(0, -4)
            ctx.lineTo(dir * len, -44)
            ctx.lineTo(dir * len, 44)
            ctx.lineTo(0, 4)
            ctx.closePath()
            ctx.fill()
            ctx.restore()
          }
          drawBeam(W * 0.13, H * 0.34, 1, 0.06 + sweep)
          drawBeam(W * 0.89, H * 0.45, -1, -0.05 - sweep)

          // Subtle shimmering sea ripples
          for (let i = 0; i < 6; i++) {
            const ry = H * (0.69 + i * 0.048)
            const rx = ((now * 0.025 * (i % 2 === 0 ? 1 : -1) + i * 90) % (W + 80)) - 40
            ctx.strokeStyle = 'rgba(186, 230, 253, 0.22)'
            ctx.lineWidth = 1.4
            ctx.beginPath()
            ctx.moveTo(rx, ry)
            ctx.lineTo(rx + 46, ry)
            ctx.stroke()
          }

          if (stageRef.current === 1) {
            // Luminous Signal Morse Arc connecting the two lighthouses
            const filledCount = pickedRoots.length
            ctx.strokeStyle = filledCount === 3 ? '#fde047' : 'rgba(56, 189, 248, 0.55)'
            ctx.lineWidth = filledCount === 3 ? 3 : 2
            ctx.setLineDash([6, 6])
            ctx.beginPath()
            ctx.moveTo(W * 0.16, H * 0.35)
            ctx.quadraticCurveTo(W * 0.5, H * 0.14, W * 0.86, H * 0.45)
            ctx.stroke()
            ctx.setLineDash([])

            // 3 Floating Lantern Word-Slots across the open night sky
            const labels = ['前缀 Prefix', '词根 Root', '后缀 Suffix']
            const xs = [W * 0.26, W * 0.5, W * 0.74]
            xs.forEach((sx, i) => {
              const sy = H * 0.46
              const val = pickedRoots[i]
              ctx.fillStyle = val ? 'rgba(14, 116, 144, 0.88)' : 'rgba(9, 17, 34, 0.78)'
              ctx.strokeStyle = val ? '#fde047' : 'rgba(125, 211, 252, 0.55)'
              ctx.lineWidth = 2
              ctx.beginPath()
              ctx.roundRect(sx - 42, sy - 22, 84, 44, 11)
              ctx.fill()
              ctx.stroke()

              ctx.textAlign = 'center'
              ctx.fillStyle = '#94a3b8'
              ctx.font = '600 8.5px system-ui'
              ctx.fillText(labels[i], sx, sy - 7)
              ctx.fillStyle = val ? '#fef08a' : '#64748b'
              ctx.font = '800 12px ui-monospace, monospace'
              ctx.fillText(val || '???', sx, sy + 11)
            })
          } else {
            // Stage 2: Illuminated Syntax Bridge Planks over the Ocean Strait!
            const bridgeY = H * 0.57
            const startX = W * 0.14
            const spanW = (W * 0.72) / 4
            const slotLabels = ['主语 S', '定语从句', '谓语 V', '宾语 O']

            // Bridge piers rising from the sea
            for (let p = 0; p <= 4; p++) {
              const px = startX + p * spanW
              ctx.fillStyle = 'rgba(30, 41, 59, 0.9)'
              ctx.strokeStyle = 'rgba(125, 211, 252, 0.45)'
              ctx.lineWidth = 1.5
              ctx.fillRect(px - 4, bridgeY, 8, H * 0.22)
              ctx.strokeRect(px - 4, bridgeY, 8, H * 0.22)
            }

            slotsRef.current.forEach((plank, idx) => {
              const bx = startX + idx * spanW + 3
              const bw = spanW - 6
              ctx.fillStyle = plank ? 'rgba(14, 116, 144, 0.9)' : 'rgba(15, 23, 42, 0.65)'
              ctx.strokeStyle = plank ? '#38bdf8' : 'rgba(148, 163, 184, 0.45)'
              ctx.lineWidth = 1.8
              ctx.beginPath()
              ctx.roundRect(bx, bridgeY - 26, bw, 30, 7)
              ctx.fill()
              ctx.stroke()

              ctx.textAlign = 'center'
              ctx.fillStyle = plank ? '#fef08a' : '#94a3b8'
              ctx.font = '700 8.5px system-ui'
              ctx.fillText(slotLabels[idx], bx + bw / 2, bridgeY - 14)
              ctx.fillStyle = plank ? '#ffffff' : '#64748b'
              ctx.font = '700 9px ui-monospace, monospace'
              ctx.fillText(plank ? plank.text.slice(0, 12) : '待铺设', bx + bw / 2, bridgeY - 2)
            })

            // Animated Sailing Cargo Ship crossing once syntax bridge is locked!
            if (shipSailingRef.current) {
              shipXRef.current = Math.min(0.86, shipXRef.current + dt * 0.2)
            }
            const sx = shipXRef.current * W
            const sy = H * 0.78 + Math.sin(now * 0.004) * 2.5
            ctx.fillStyle = '#0f172a'
            ctx.strokeStyle = '#fde047'
            ctx.lineWidth = 1.5
            ctx.beginPath()
            ctx.moveTo(sx - 20, sy)
            ctx.lineTo(sx + 22, sy)
            ctx.lineTo(sx + 14, sy + 10)
            ctx.lineTo(sx - 15, sy + 10)
            ctx.closePath()
            ctx.fill()
            ctx.stroke()
            // Warm Cabin Sail Glow
            ctx.fillStyle = '#fef08a'
            ctx.fillRect(sx - 6, sy - 8, 12, 8)
          }
        }
      }
      raf = requestAnimationFrame(loop)
    }

    raf = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(raf)
  }, [backdrop, pickedRoots])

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
                  background: active ? 'rgba(2, 132, 199, 0.28)' : 'rgba(255,255,255,0.05)',
                  borderColor: done ? '#10b981' : active ? '#38bdf8' : 'rgba(255,255,255,0.14)',
                  color: done ? '#6ee7b7' : active ? '#e0f2fe' : '#cbd5e1',
                }}
              >
                {done && <CheckCircle2 className="w-3 h-3" />}
                <span>{s === 1 ? '1. 灯塔词根破译' : '2. 长难句架桥'}</span>
              </button>
            )
          })}
        </div>
        <span className="text-[11px] text-slate-400 tabular-nums">
          已完成 {(stage1Done ? 1 : 0) + (stage2Done ? 1 : 0)}/2
        </span>
      </div>

      <div className="relative w-full aspect-[4/3] rounded-[16px] overflow-hidden border border-sky-400/35 shadow-xl bg-[#050b16] select-none">
        <canvas ref={canvasRef} className="w-full h-full block" />
      </div>

      {stage === 1 ? (
        <div className="rounded-[14px] bg-white/5 border border-white/10 p-3 space-y-2.5">
          <div className="text-xs font-bold text-amber-200 flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5 text-amber-300 shrink-0" />
            <span>目标释义：{currentRoot.meaning}</span>
          </div>
          <div className="grid grid-cols-3 gap-1.5">
            {currentRoot.pool.map((piece) => {
              const used = pickedRoots.includes(piece)
              return (
                <button
                  key={piece}
                  type="button"
                  disabled={used}
                  onClick={() => handlePickRoot(piece)}
                  className="h-9 rounded-[10px] border font-mono text-xs font-bold transition cursor-pointer disabled:opacity-35"
                  style={{
                    background: used ? 'rgba(255,255,255,0.04)' : 'rgba(14, 165, 233, 0.16)',
                    borderColor: used ? 'rgba(255,255,255,0.08)' : 'rgba(56, 189, 248, 0.5)',
                    color: '#e0f2fe',
                  }}
                >
                  {piece}
                </button>
              )
            })}
          </div>
          <div
            className="px-2.5 py-1.5 rounded-[9px] text-[11px]"
            style={{
              background:
                rootKind === 'ok'
                  ? 'rgba(16,185,129,0.16)'
                  : rootKind === 'err'
                    ? 'rgba(239,68,68,0.16)'
                    : 'rgba(255,255,255,0.05)',
              color: rootKind === 'ok' ? '#6ee7b7' : rootKind === 'err' ? '#fca5a5' : '#cbd5e1',
            }}
          >
            {rootMsg}
          </div>
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => {
                setPickedRoots([])
                gameSfx.playTap(420)
              }}
              className="h-8 px-3 rounded-[9px] bg-white/8 text-slate-300 text-xs flex items-center gap-1 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" /> 重选词块
            </button>
            {stage1Done && !stage2Done && (
              <button
                type="button"
                onClick={() => setStage(2)}
                className="h-8 px-3.5 rounded-[9px] bg-sky-500 text-slate-950 font-bold text-xs cursor-pointer"
              >
                进入第 2 关：长难句架桥 →
              </button>
            )}
          </div>
        </div>
      ) : (
        <div className="rounded-[14px] bg-white/5 border border-white/10 p-3 space-y-2.5">
          <div className="text-[11px] text-sky-200 flex items-center gap-1.5">
            <Anchor className="w-3.5 h-3.5 text-sky-400 shrink-0" />
            <span>依次点选 4 块句法木板（目标中文：指引船只的灯塔刺破了午夜迷雾）</span>
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            {SHUFFLED_PLANKS.map((plank) => {
              const placed = bridgeSlots.some((s) => s?.id === plank.id)
              return (
                <button
                  key={plank.id}
                  type="button"
                  disabled={placed}
                  onClick={() => handlePlacePlank(plank)}
                  className="px-2.5 py-2 rounded-[10px] border text-left transition cursor-pointer disabled:opacity-35"
                  style={{
                    background: placed ? 'rgba(255,255,255,0.04)' : 'rgba(2, 132, 199, 0.18)',
                    borderColor: placed ? 'rgba(255,255,255,0.08)' : 'rgba(56, 189, 248, 0.55)',
                  }}
                >
                  <div className="font-mono text-xs font-bold text-white">{plank.text}</div>
                  <div className="text-[10px] text-sky-300 mt-0.5">{plank.role}</div>
                </button>
              )
            })}
          </div>
          <div
            className="px-2.5 py-1.5 rounded-[9px] text-[11px]"
            style={{
              background:
                bridgeKind === 'ok'
                  ? 'rgba(16,185,129,0.16)'
                  : bridgeKind === 'err'
                    ? 'rgba(239,68,68,0.16)'
                    : 'rgba(255,255,255,0.05)',
              color: bridgeKind === 'ok' ? '#6ee7b7' : bridgeKind === 'err' ? '#fca5a5' : '#cbd5e1',
            }}
          >
            {bridgeMsg}
          </div>
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => {
                setBridgeSlots([null, null, null, null])
                setShipSailing(false)
                shipXRef.current = 0.14
                setBridgeKind('idle')
                setBridgeMsg('桥板已撤回，请按「主语 → 定语从句 → 谓语 → 宾语」重新架桥！')
                gameSfx.playTap(420)
              }}
              className="h-8 px-3 rounded-[9px] bg-white/8 text-slate-300 text-xs flex items-center gap-1 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" /> 清空重铺
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
