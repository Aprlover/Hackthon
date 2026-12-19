import { CheckCircle2, Cpu, Play, RotateCcw } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { gameSfx } from '../../utils/miniGameAudio'
import { drawCoverBackdrop, setupHiDpiCanvas, useBackdropImage, type MiniGameProps } from './types'

type Gate1Mode = 'or_zero' | 'if_not' | 'is_none'
type Gate2Mode = 'no_dec' | 'fake_ok' | 'honest_dec'

interface DataPacket {
  id: string
  label: string
  val: number | null
  color: string
  expectedPort: 0 | 1 | 2 // 0: PENDING, 1: SAFE_ZERO, 2: OK_VAL
  actualPort: 0 | 1 | 2
  progress: number // 0..1
  delay: number
  scored: boolean
}

const GATE1_OPTIONS: Array<{ id: Gate1Mode; title: string; code: string }> = [
  { id: 'or_zero', title: 'or 0 兜底（旧漏洞）', code: 'v = x or 0  # None 会伪装成 0' },
  { id: 'if_not', title: 'if not x 拦截（误杀 0）', code: 'if not x: PENDING  # 0 也被当成空' },
  { id: 'is_none', title: 'is None 精准分流', code: 'if x is None: PENDING; elif x==0: ZERO' },
]

const GATE2_OPTIONS: Array<{ id: Gate2Mode; title: string; code: string }> = [
  { id: 'no_dec', title: '忘记 retries -= 1', code: 'while retries > 0: ping()  # 死循环熔断!' },
  { id: 'fake_ok', title: '超时后伪造成功', code: 'retries -= 1 ... return "CONNECTED"' },
  { id: 'honest_dec', title: '递减并诚实超时', code: 'retries -= 1 ... return "TIMEOUT_UNVERIFIED"' },
]

/**
 * Matrix Gorge — Python Logic-Circuit Visual Mini-Game:
 * Live neon circuit traces with animated luminous data packets flowing from emitter
 * through the player's configured Python gate switches into 3 destination ports!
 */
export function PythonCircuitGame({ onComplete }: MiniGameProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const backdrop = useBackdropImage('/assets/minigames/cybermatrix.jpg')

  const [stage, setStage] = useState<1 | 2>(1)
  const [stage1Done, setStage1Done] = useState(false)
  const [stage2Done, setStage2Done] = useState(false)

  const [gate1, setGate1] = useState<Gate1Mode>('or_zero')
  const [gate2, setGate2] = useState<Gate2Mode>('no_dec')
  const [running, setRunning] = useState(false)
  const [msg, setMsg] = useState('选择正确的 Python 分流逻辑闸门，点击「通电注入数据包」观察脉冲实时走向！')
  const [msgKind, setMsgKind] = useState<'idle' | 'ok' | 'err'>('idle')

  const packetsRef = useRef<DataPacket[]>([])
  const stageRef = useRef(stage)
  const gate1Ref = useRef(gate1)
  const gate2Ref = useRef(gate2)
  const runningRef = useRef(running)
  const loopAnimRef = useRef<{ active: boolean; step: number; timer: number; sparks: number }>({
    active: false,
    step: 0,
    timer: 0,
    sparks: 0,
  })

  useEffect(() => {
    stageRef.current = stage
  }, [stage])
  useEffect(() => {
    gate1Ref.current = gate1
  }, [gate1])
  useEffect(() => {
    gate2Ref.current = gate2
  }, [gate2])
  useEffect(() => {
    runningRef.current = running
  }, [running])

  const routeStage1 = (val: number | null, mode: Gate1Mode): 0 | 1 | 2 => {
    if (mode === 'or_zero') return val === null || val === 0 ? 1 : 2 // None wrongly routed to SAFE_ZERO!
    if (mode === 'if_not') return val === null || val === 0 ? 0 : 2 // 0 wrongly routed to PENDING!
    return val === null ? 0 : val === 0 ? 1 : 2
  }

  const runSignalTest = () => {
    gameSfx.playPulse(660)
    if (stage === 1) {
      const m = gate1
      packetsRef.current = [
        {
          id: 'p-none',
          label: 'None',
          val: null,
          color: '#fbbf24',
          expectedPort: 0,
          actualPort: routeStage1(null, m),
          progress: 0,
          delay: 0,
          scored: false,
        },
        {
          id: 'p-zero',
          label: '0',
          val: 0,
          color: '#38bdf8',
          expectedPort: 1,
          actualPort: routeStage1(0, m),
          progress: 0,
          delay: 0.35,
          scored: false,
        },
        {
          id: 'p-val',
          label: '4.2',
          val: 4.2,
          color: '#34d399',
          expectedPort: 2,
          actualPort: routeStage1(4.2, m),
          progress: 0,
          delay: 0.7,
          scored: false,
        },
      ]
      setRunning(true)
      setMsgKind('idle')
      setMsg('脉冲包 None / 0 / 4.2 正在穿越逻辑闸门...')
    } else {
      loopAnimRef.current = { active: true, step: 0, timer: 0, sparks: 0 }
      setRunning(true)
      setMsgKind('idle')
      setMsg('正在断网工况下执行 while retries > 0（初始 retries=3）...')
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
          drawCoverBackdrop(ctx, backdrop, W, H, '#06151c', '#040a11', 0.34)

          // Subtle Neon Circuit Grid
          ctx.strokeStyle = 'rgba(34, 211, 238, 0.08)'
          ctx.lineWidth = 1
          for (let x = 20; x < W; x += 28) {
            ctx.beginPath()
            ctx.moveTo(x, 0)
            ctx.lineTo(x, H)
            ctx.stroke()
          }
          for (let y = 20; y < H; y += 28) {
            ctx.beginPath()
            ctx.moveTo(0, y)
            ctx.lineTo(W, y)
            ctx.stroke()
          }

          if (stageRef.current === 1) {
            const emitX = W * 0.13
            const emitY = H * 0.5
            const gateX = W * 0.48
            const gateY = H * 0.5
            const portX = W * 0.84
            const portYs = [H * 0.22, H * 0.5, H * 0.78]
            const portMeta = [
              { title: 'PENDING', sub: '空缺 None', color: '#fbbf24' },
              { title: 'SAFE_ZERO', sub: '真零值 0', color: '#38bdf8' },
              { title: 'OK_VAL', sub: '常规数值', color: '#34d399' },
            ]

            // Main input trace
            ctx.strokeStyle = 'rgba(56, 189, 248, 0.45)'
            ctx.lineWidth = 4
            ctx.beginPath()
            ctx.moveTo(emitX, emitY)
            ctx.lineTo(gateX, gateY)
            ctx.stroke()

            // 3 Branch traces
            portYs.forEach((py, idx) => {
              ctx.strokeStyle = `${portMeta[idx].color}66`
              ctx.lineWidth = 3.5
              ctx.beginPath()
              ctx.moveTo(gateX, gateY)
              ctx.bezierCurveTo(gateX + (portX - gateX) * 0.45, gateY, gateX + (portX - gateX) * 0.45, py, portX, py)
              ctx.stroke()
            })

            // Emitter Hub
            ctx.fillStyle = '#082032'
            ctx.strokeStyle = '#38bdf8'
            ctx.lineWidth = 2
            ctx.beginPath()
            ctx.roundRect(emitX - 28, emitY - 24, 56, 48, 10)
            ctx.fill()
            ctx.stroke()
            ctx.fillStyle = '#e0f2fe'
            ctx.font = '700 9.5px ui-monospace, monospace'
            ctx.textAlign = 'center'
            ctx.fillText('INPUT', emitX, emitY - 3)
            ctx.fillStyle = '#7dd3fc'
            ctx.font = '600 8.5px ui-monospace, monospace'
            ctx.fillText('3 PACKETS', emitX, emitY + 11)

            // Central Python Gate Chip
            const gGlow = ctx.createRadialGradient(gateX, gateY, 4, gateX, gateY, 46)
            gGlow.addColorStop(0, 'rgba(6, 182, 212, 0.4)')
            gGlow.addColorStop(1, 'rgba(6, 182, 212, 0)')
            ctx.fillStyle = gGlow
            ctx.beginPath()
            ctx.arc(gateX, gateY, 46, 0, Math.PI * 2)
            ctx.fill()

            ctx.fillStyle = '#0a1f2c'
            ctx.strokeStyle = gate1Ref.current === 'is_none' ? '#22d3ee' : '#f59e0b'
            ctx.lineWidth = 2.2
            ctx.beginPath()
            ctx.roundRect(gateX - 42, gateY - 28, 84, 56, 12)
            ctx.fill()
            ctx.stroke()
            ctx.fillStyle = '#cffafe'
            ctx.font = '800 10px ui-monospace, monospace'
            ctx.fillText('PY GATE', gateX, gateY - 6)
            ctx.fillStyle = gate1Ref.current === 'is_none' ? '#67e8f9' : '#fcd34d'
            ctx.font = '700 9.5px ui-monospace, monospace'
            ctx.fillText(
              gate1Ref.current === 'is_none'
                ? 'is None'
                : gate1Ref.current === 'if_not'
                  ? 'if not x'
                  : 'x or 0',
              gateX,
              gateY + 12,
            )

            // 3 Destination Ports
            portYs.forEach((py, idx) => {
              const meta = portMeta[idx]
              ctx.fillStyle = '#081421'
              ctx.strokeStyle = meta.color
              ctx.lineWidth = 2
              ctx.beginPath()
              ctx.roundRect(portX - 36, py - 21, 72, 42, 10)
              ctx.fill()
              ctx.stroke()
              ctx.fillStyle = meta.color
              ctx.font = '800 9.5px ui-monospace, monospace'
              ctx.fillText(meta.title, portX, py - 2)
              ctx.fillStyle = '#cbd5e1'
              ctx.font = '500 8.5px system-ui'
              ctx.fillText(meta.sub, portX, py + 12)
            })

            // Update & Render Flowing Data Packets
            if (packetsRef.current.length > 0) {
              let allDone = true
              packetsRef.current.forEach((pkt) => {
                if (pkt.delay > 0) {
                  pkt.delay = Math.max(0, pkt.delay - dt)
                  allDone = false
                  return
                }
                if (pkt.progress < 1) {
                  pkt.progress = Math.min(1, pkt.progress + dt * 0.72)
                  allDone = false
                }
                const t = pkt.progress
                let px = emitX
                let py = emitY
                if (t < 0.45) {
                  const u = t / 0.45
                  px = emitX + (gateX - emitX) * u
                  py = emitY
                } else {
                  const u = (t - 0.45) / 0.55
                  const targetY = portYs[pkt.actualPort]
                  const inv = 1 - u
                  const c1x = gateX + (portX - gateX) * 0.45
                  px = inv * inv * inv * gateX + 3 * inv * inv * u * c1x + 3 * inv * u * u * c1x + u * u * u * portX
                  py = inv * inv * inv * gateY + 3 * inv * inv * u * gateY + 3 * inv * u * u * targetY + u * u * u * targetY
                }

                // Glowing Packet Orb
                const matched = pkt.actualPort === pkt.expectedPort
                const orbColor = t >= 0.98 && !matched ? '#ef4444' : pkt.color
                const og = ctx.createRadialGradient(px, py, 2, px, py, 16)
                og.addColorStop(0, '#ffffff')
                og.addColorStop(0.45, orbColor)
                og.addColorStop(1, 'rgba(0,0,0,0)')
                ctx.fillStyle = og
                ctx.beginPath()
                ctx.arc(px, py, 16, 0, Math.PI * 2)
                ctx.fill()

                ctx.fillStyle = '#06101b'
                ctx.font = '800 8.5px ui-monospace, monospace'
                ctx.fillText(pkt.label, px, py + 3)

                if (t >= 1 && !pkt.scored) {
                  pkt.scored = true
                  if (matched) gameSfx.playPulse(880)
                  else gameSfx.playError()
                }
              })

              if (allDone && runningRef.current) {
                setRunning(false)
                const okAll = packetsRef.current.every((p) => p.actualPort === p.expectedPort)
                if (okAll) {
                  setStage1Done(true)
                  setMsgKind('ok')
                  setMsg('✓ 3/3 数据包全部分流精准入港！is None 完美区分空缺与真零值 0！')
                  gameSfx.playStepClear()
                  if (stage2Done) {
                    gameSfx.playVictory()
                    onComplete('打通赛博总线 is None 精准分流与 while 诚实超时熔断双回路', 2, 2)
                  }
                } else {
                  setMsgKind('err')
                  setMsg(
                    gate1Ref.current === 'or_zero'
                      ? '警报！None 被 or 0 错误伪装成真零值 0 冲入了 SAFE_ZERO 港！'
                      : '警报！真零值 0 被 if not x 误杀冲入了 PENDING 港！请改用 is None 闸门。',
                  )
                }
              }
            }
          } else {
            // Stage 2: While Loop Ring & Honest Timeout Fuse Visualization
            const cx = W * 0.42
            const cy = H * 0.52
            const r = Math.min(W, H) * 0.25
            const outX = W * 0.84
            const okY = H * 0.3
            const toY = H * 0.72

            // Loop Ring Track
            const isOverload = loopAnimRef.current.sparks > 0
            ctx.strokeStyle = isOverload ? '#ef4444' : 'rgba(34, 211, 238, 0.65)'
            ctx.lineWidth = 5
            ctx.beginPath()
            ctx.arc(cx, cy, r, 0, Math.PI * 2)
            ctx.stroke()

            // Exit Lines
            ctx.strokeStyle = 'rgba(244, 63, 94, 0.45)'
            ctx.lineWidth = 3
            ctx.beginPath()
            ctx.moveTo(cx + r, cy)
            ctx.lineTo(outX - 42, okY)
            ctx.stroke()

            ctx.strokeStyle = 'rgba(52, 211, 153, 0.55)'
            ctx.lineWidth = 3
            ctx.beginPath()
            ctx.moveTo(cx + r, cy)
            ctx.lineTo(outX - 42, toY)
            ctx.stroke()

            // Center Counter Readout
            const la = loopAnimRef.current
            const remaining = gate2Ref.current === 'no_dec' ? 3 : Math.max(0, 3 - Math.floor(la.step))
            ctx.fillStyle = '#071722'
            ctx.strokeStyle = isOverload ? '#f87171' : '#22d3ee'
            ctx.lineWidth = 2
            ctx.beginPath()
            ctx.arc(cx, cy, r * 0.56, 0, Math.PI * 2)
            ctx.fill()
            ctx.stroke()
            ctx.fillStyle = '#94a3b8'
            ctx.font = '700 9px ui-monospace, monospace'
            ctx.textAlign = 'center'
            ctx.fillText('retries', cx, cy - 8)
            ctx.fillStyle = isOverload ? '#fca5a5' : '#67e8f9'
            ctx.font = '900 20px ui-monospace, monospace'
            ctx.fillText(`${remaining}`, cx, cy + 14)

            // Output Ports
            const drawOutBox = (x: number, y: number, title: string, sub: string, col: string) => {
              ctx.fillStyle = '#081421'
              ctx.strokeStyle = col
              ctx.lineWidth = 2
              ctx.beginPath()
              ctx.roundRect(x - 42, y - 20, 84, 40, 9)
              ctx.fill()
              ctx.stroke()
              ctx.fillStyle = col
              ctx.font = '800 8.5px ui-monospace, monospace'
              ctx.fillText(title, x, y - 2)
              ctx.fillStyle = '#cbd5e1'
              ctx.font = '500 8.5px system-ui'
              ctx.fillText(sub, x, y + 11)
            }
            drawOutBox(outX, okY, 'CONNECTED', '假绿灯放行', '#fb7185')
            drawOutBox(outX, toY, 'TIMEOUT', '诚实未核实', '#34d399')

            // Animate orbiting retry pulse
            if (la.active) {
              la.timer += dt
              la.step = la.timer * 1.35
              const angle = la.step * Math.PI * 2 - Math.PI / 2
              let px = cx + Math.cos(angle) * r
              let py = cy + Math.sin(angle) * r

              if (gate2Ref.current === 'no_dec' && la.step >= 3.2) {
                la.sparks = 1
                la.active = false
                setRunning(false)
                setMsgKind('err')
                setMsg('电路过载熔断！retries 始终为 3 导致 while 死循环卡死！')
                gameSfx.playError()
              } else if (gate2Ref.current !== 'no_dec' && la.step >= 3.0) {
                const exitT = Math.min(1, (la.step - 3.0) * 1.4)
                const targetY = gate2Ref.current === 'honest_dec' ? toY : okY
                px = cx + r + (outX - 42 - (cx + r)) * exitT
                py = cy + (targetY - cy) * exitT
                if (exitT >= 1) {
                  la.active = false
                  setRunning(false)
                  if (gate2Ref.current === 'honest_dec') {
                    setStage2Done(true)
                    setMsgKind('ok')
                    setMsg('★ 熔断校验完美通过！重试 3 次归零后诚实返回 TIMEOUT_UNVERIFIED！')
                    gameSfx.playStepClear()
                    if (stage1Done) {
                      gameSfx.playVictory()
                      onComplete('打通赛博总线 is None 精准分流与 while 诚实超时熔断双回路', 2, 2)
                    }
                  } else {
                    setMsgKind('err')
                    setMsg('高危逻辑缺陷！断网重试耗尽后却伪造了 CONNECTED 假绿灯！')
                    gameSfx.playError()
                  }
                }
              }

              const pg = ctx.createRadialGradient(px, py, 2, px, py, 14)
              pg.addColorStop(0, '#ffffff')
              pg.addColorStop(0.5, isOverload ? '#ef4444' : '#22d3ee')
              pg.addColorStop(1, 'rgba(0,0,0,0)')
              ctx.fillStyle = pg
              ctx.beginPath()
              ctx.arc(px, py, 14, 0, Math.PI * 2)
              ctx.fill()
            }
          }
        }
      }
      raf = requestAnimationFrame(loop)
    }

    raf = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(raf)
  }, [backdrop, onComplete, stage1Done, stage2Done])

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
                  setRunning(false)
                  packetsRef.current = []
                  loopAnimRef.current = { active: false, step: 0, timer: 0, sparks: 0 }
                  setMsgKind('idle')
                  setMsg(s === 1 ? '选择分支闸门后通电，令 None / 0 / 4.2 分别精准入港。' : '修复断网重试 while 循环，阻止死循环并拒绝假绿灯。')
                  gameSfx.playTap(580)
                }}
                className="h-7 px-2.5 rounded-full text-[11px] font-bold border flex items-center gap-1 cursor-pointer transition"
                style={{
                  background: active ? 'rgba(8, 145, 178, 0.28)' : 'rgba(255,255,255,0.05)',
                  borderColor: done ? '#10b981' : active ? '#22d3ee' : 'rgba(255,255,255,0.14)',
                  color: done ? '#6ee7b7' : active ? '#cffafe' : '#cbd5e1',
                }}
              >
                {done && <CheckCircle2 className="w-3 h-3" />}
                <span>{s === 1 ? '1. 空值总线分流' : '2. 循环熔断护盾'}</span>
              </button>
            )
          })}
        </div>
        <span className="text-[11px] text-slate-400 tabular-nums">
          已完成 {(stage1Done ? 1 : 0) + (stage2Done ? 1 : 0)}/2
        </span>
      </div>

      <div className="relative w-full aspect-[4/3] rounded-[16px] overflow-hidden border border-cyan-400/35 shadow-xl bg-[#040a11] select-none">
        <canvas ref={canvasRef} className="w-full h-full block" />
      </div>

      <div className="rounded-[14px] bg-white/5 border border-white/10 p-3 space-y-2.5">
        <div className="grid grid-cols-1 gap-1.5">
          {(stage === 1 ? GATE1_OPTIONS : GATE2_OPTIONS).map((opt) => {
            const active = stage === 1 ? gate1 === opt.id : gate2 === opt.id
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => {
                  if (stage === 1) setGate1(opt.id as Gate1Mode)
                  else setGate2(opt.id as Gate2Mode)
                  gameSfx.playTap(620)
                }}
                className="w-full text-left px-3 py-2 rounded-[10px] border transition cursor-pointer flex items-center justify-between gap-2"
                style={{
                  background: active ? 'rgba(6, 182, 212, 0.18)' : 'rgba(255,255,255,0.03)',
                  borderColor: active ? '#22d3ee' : 'rgba(255,255,255,0.1)',
                }}
              >
                <div className="min-w-0">
                  <div className="text-[11.5px] font-bold text-white flex items-center gap-1.5">
                    <Cpu className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                    <span>{opt.title}</span>
                  </div>
                  <div className="text-[10px] font-mono text-cyan-200/80 truncate mt-0.5">{opt.code}</div>
                </div>
                <span
                  className="w-3.5 h-3.5 rounded-full border shrink-0"
                  style={{
                    background: active ? '#22d3ee' : 'transparent',
                    borderColor: active ? '#22d3ee' : 'rgba(148,163,184,0.45)',
                  }}
                />
              </button>
            )
          })}
        </div>

        <div
          className="px-2.5 py-1.5 rounded-[9px] text-[11px]"
          style={{
            background:
              msgKind === 'ok'
                ? 'rgba(16,185,129,0.16)'
                : msgKind === 'err'
                  ? 'rgba(239,68,68,0.16)'
                  : 'rgba(255,255,255,0.05)',
            color: msgKind === 'ok' ? '#6ee7b7' : msgKind === 'err' ? '#fca5a5' : '#cbd5e1',
          }}
        >
          {msg}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setRunning(false)
              packetsRef.current = []
              loopAnimRef.current = { active: false, step: 0, timer: 0, sparks: 0 }
              gameSfx.playTap(440)
            }}
            className="h-9 px-3 rounded-[10px] bg-white/8 text-slate-300 text-xs flex items-center gap-1 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            disabled={running}
            onClick={runSignalTest}
            className="flex-1 h-9 px-4 rounded-[10px] font-bold text-xs text-slate-950 flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
            style={{ background: 'linear-gradient(135deg, #22d3ee, #38bdf8)' }}
          >
            <Play className="w-4 h-4" />
            {running ? '脉冲流检测中...' : '通电注入数据包'}
          </button>
          {stage1Done && stage === 1 && !stage2Done && (
            <button
              type="button"
              onClick={() => setStage(2)}
              className="h-9 px-3 rounded-[10px] bg-emerald-500 text-slate-950 font-bold text-xs cursor-pointer"
            >
              下一关 →
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
