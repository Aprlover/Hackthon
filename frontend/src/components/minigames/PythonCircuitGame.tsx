import { CheckCircle2, Cpu, Play, RotateCcw, Terminal } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { gameSfx } from '../../utils/miniGameAudio'
import { drawCoverBackdrop, setupHiDpiCanvas, useBackdropImage, type MiniGameProps } from './types'

type Gate1Mode = 'or_zero' | 'if_not' | 'is_none'
type Gate2Mode = 'no_dec' | 'fake_ok' | 'honest_dec'
type Stage2Case = 'offline' | 'recover_on_2'

interface DataPacket {
  id: string
  label: string
  val: number | null
  color: string
  expectedPort: 0 | 1 | 2
  actualPort: 0 | 1 | 2
  progress: number
  delay: number
  scored: boolean
}

interface TraceRow {
  input: string
  evalStep: string
  output: string
  pass: boolean
}

// De-spoilered Python candidate implementations (student MUST read the actual code!)
const GATE1_OPTIONS: Array<{ id: Gate1Mode; title: string; code: string }> = [
  { id: 'or_zero', title: '方案 A · 逻辑或默认赋值', code: 'v = x or 0; route("ZERO" if v == 0 else "OK")' },
  { id: 'if_not', title: '方案 B · 布尔真值判空', code: 'if not x: route("PENDING") else: route("OK")' },
  { id: 'is_none', title: '方案 C · 身份运算符分流', code: 'if x is None: PENDING; elif x == 0: ZERO; else: OK' },
]

const GATE2_OPTIONS: Array<{ id: Gate2Mode; title: string; code: string }> = [
  { id: 'no_dec', title: '方案 A · 持续轮询', code: 'while retries > 0:\n  if ping(): return "CONNECTED"' },
  { id: 'fake_ok', title: '方案 B · 兜底返回', code: 'while retries > 0:\n  if ping(): return "CONNECTED"\n  retries -= 1\nreturn "CONNECTED"' },
  { id: 'honest_dec', title: '方案 C · 递减与状态回执', code: 'while retries > 0:\n  if ping(): return "CONNECTED"\n  retries -= 1\nreturn "TIMEOUT_UNVERIFIED"' },
]

export function PythonCircuitGame({ onComplete }: MiniGameProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const backdrop = useBackdropImage('/assets/minigames/cybermatrix.jpg')

  const [stage, setStage] = useState<1 | 2>(1)
  const [stage1Done, setStage1Done] = useState(false)
  const [stage2Done, setStage2Done] = useState(false)

  const [gate1, setGate1] = useState<Gate1Mode>('or_zero')
  const [gate2, setGate2] = useState<Gate2Mode>('no_dec')
  const [stage2Case, setStage2Case] = useState<Stage2Case>('offline')
  const [running, setRunning] = useState(false)
  const [traceRows, setTraceRows] = useState<TraceRow[]>([])
  const [msg, setMsg] = useState('阅读下方三段 Python 代码，选出能正确分流 None / 0 / 4.2 的实现并运行多用例追踪！')
  const [msgKind, setMsgKind] = useState<'idle' | 'ok' | 'err'>('idle')

  const packetsRef = useRef<DataPacket[]>([])
  const stageRef = useRef(stage)
  const gate1Ref = useRef(gate1)
  const gate2Ref = useRef(gate2)
  const stage2CaseRef = useRef(stage2Case)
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
    stage2CaseRef.current = stage2Case
  }, [stage2Case])
  useEffect(() => {
    runningRef.current = running
  }, [running])

  const routeStage1 = (val: number | null, mode: Gate1Mode): 0 | 1 | 2 => {
    if (mode === 'or_zero') return val === null || val === 0 ? 1 : 2
    if (mode === 'if_not') return val === null || val === 0 ? 0 : 2
    return val === null ? 0 : val === 0 ? 1 : 2
  }

  const buildStage1Trace = (mode: Gate1Mode): TraceRow[] => {
    const portName = ['PENDING', 'SAFE_ZERO', 'OK_VAL']
    const cases: Array<{ label: string; val: number | null; expected: 0 | 1 | 2 }> = [
      { label: 'x = None', val: null, expected: 0 },
      { label: 'x = 0', val: 0, expected: 1 },
      { label: 'x = 4.2', val: 4.2, expected: 2 },
    ]
    return cases.map((c) => {
      const actual = routeStage1(c.val, mode)
      const evalStep =
        mode === 'or_zero'
          ? `x or 0 → ${c.val === null ? '0 (None 为假被替换)' : c.val}`
          : mode === 'if_not'
            ? `bool(x) → ${c.val ? 'True' : 'False'}`
            : `x is None → ${c.val === null ? 'True' : 'False'}`
      return {
        input: c.label,
        evalStep,
        output: portName[actual],
        pass: actual === c.expected,
      }
    })
  }

  const buildStage2Trace = (mode: Gate2Mode, scenario: Stage2Case): TraceRow[] => {
    if (scenario === 'recover_on_2') {
      return [
        { input: 'iter #1', evalStep: `retries=3, ping()=False${mode === 'no_dec' ? ' (未递减!)' : ' → retries=2'}`, output: '继续重试', pass: true },
        { input: 'iter #2', evalStep: `retries=${mode === 'no_dec' ? 3 : 2}, ping()=True`, output: 'CONNECTED', pass: true },
      ]
    }
    if (mode === 'no_dec') {
      return [
        { input: 'iter #1', evalStep: 'retries=3, ping()=False (retries 仍为 3)', output: '死循环风险', pass: false },
        { input: 'iter #2', evalStep: 'retries=3, ping()=False (永不收敛)', output: '熔断中止', pass: false },
      ]
    }
    const finalOut = mode === 'fake_ok' ? 'CONNECTED' : 'TIMEOUT_UNVERIFIED'
    return [
      { input: 'iter #1..3', evalStep: 'retries: 3 → 2 → 1 → 0 (均断网)', output: '退出循环', pass: true },
      { input: 'return', evalStep: '循环结束后返回值校验', output: finalOut, pass: mode === 'honest_dec' },
    ]
  }

  const runSignalTest = () => {
    gameSfx.playPulse(660)
    if (stage === 1) {
      const m = gate1
      setTraceRows(buildStage1Trace(m))
      packetsRef.current = [
        { id: 'p-none', label: 'None', val: null, color: '#fbbf24', expectedPort: 0, actualPort: routeStage1(null, m), progress: 0, delay: 0, scored: false },
        { id: 'p-zero', label: '0', val: 0, color: '#38bdf8', expectedPort: 1, actualPort: routeStage1(0, m), progress: 0, delay: 0.35, scored: false },
        { id: 'p-val', label: '4.2', val: 4.2, color: '#34d399', expectedPort: 2, actualPort: routeStage1(4.2, m), progress: 0, delay: 0.7, scored: false },
      ]
      setRunning(true)
      setMsgKind('idle')
      setMsg('多用例数据包 [None, 0, 4.2] 正在穿越你选择的 Python 逻辑闸门...')
    } else {
      setTraceRows(buildStage2Trace(gate2, stage2Case))
      loopAnimRef.current = { active: true, step: 0, timer: 0, sparks: 0 }
      setRunning(true)
      setMsgKind('idle')
      setMsg(
        stage2Case === 'offline'
          ? '用例 1（全程断网工况）：执行 while retries > 0（初始 retries=3）...'
          : '用例 2（第 2 次恢复连通工况）：执行 while retries > 0（初始 retries=3）...',
      )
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

            ctx.strokeStyle = 'rgba(56, 189, 248, 0.45)'
            ctx.lineWidth = 4
            ctx.beginPath()
            ctx.moveTo(emitX, emitY)
            ctx.lineTo(gateX, gateY)
            ctx.stroke()

            portYs.forEach((py, idx) => {
              ctx.strokeStyle = `${portMeta[idx].color}66`
              ctx.lineWidth = 3.5
              ctx.beginPath()
              ctx.moveTo(gateX, gateY)
              ctx.bezierCurveTo(gateX + (portX - gateX) * 0.45, gateY, gateX + (portX - gateX) * 0.45, py, portX, py)
              ctx.stroke()
            })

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
            ctx.fillText('3 CASES', emitX, emitY + 11)

            // Neutral chip outline (no color spoiler before test!)
            ctx.fillStyle = '#0a1f2c'
            ctx.strokeStyle = '#38bdf8'
            ctx.lineWidth = 2.2
            ctx.beginPath()
            ctx.roundRect(gateX - 42, gateY - 28, 84, 56, 12)
            ctx.fill()
            ctx.stroke()
            ctx.fillStyle = '#cffafe'
            ctx.font = '800 10px ui-monospace, monospace'
            ctx.fillText('PY GATE', gateX, gateY - 6)
            ctx.fillStyle = '#7dd3fc'
            ctx.font = '700 9.5px ui-monospace, monospace'
            ctx.fillText(
              gate1Ref.current === 'is_none' ? 'is None' : gate1Ref.current === 'if_not' ? 'if not x' : 'x or 0',
              gateX,
              gateY + 12,
            )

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
                  px = emitX + (gateX - emitX) * (t / 0.45)
                } else {
                  const u = (t - 0.45) / 0.55
                  const targetY = portYs[pkt.actualPort]
                  const inv = 1 - u
                  const c1x = gateX + (portX - gateX) * 0.45
                  px = inv * inv * inv * gateX + 3 * inv * inv * u * c1x + 3 * inv * u * u * c1x + u * u * u * portX
                  py = inv * inv * inv * gateY + 3 * inv * inv * u * gateY + 3 * inv * u * u * targetY + u * u * u * targetY
                }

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
                runningRef.current = false
                setRunning(false)
                const okAll = packetsRef.current.every((p) => p.actualPort === p.expectedPort)
                if (okAll) {
                  setStage1Done(true)
                  setMsgKind('ok')
                  setMsg('✓ 3/3 用例全部分流精准入港！is None 严格区分对象空缺与数值 0！')
                  gameSfx.playStepClear()
                  if (stage2Done) {
                    gameSfx.playVictory()
                    onComplete('通过 Python 变量追踪与多用例断言（is None 空值分流 + while 诚实超时）', 2, 2)
                  }
                } else {
                  setMsgKind('err')
                  setMsg(
                    gate1Ref.current === 'or_zero'
                      ? '用例失败：None 为假值，被 `x or 0` 替换成了真零值 0！查看下方变量追踪表排查原因。'
                      : '用例失败：数值 0 的布尔值为 False，被 `if not x` 误判成空缺！查看下方变量追踪表。',
                  )
                }
              }
            }
          } else {
            const cx = W * 0.42
            const cy = H * 0.52
            const r = Math.min(W, H) * 0.25
            const outX = W * 0.84
            const okY = H * 0.3
            const toY = H * 0.72
            const la = loopAnimRef.current
            const isOverload = la.sparks > 0

            ctx.strokeStyle = isOverload ? '#ef4444' : 'rgba(34, 211, 238, 0.65)'
            ctx.lineWidth = 5
            ctx.beginPath()
            ctx.arc(cx, cy, r, 0, Math.PI * 2)
            ctx.stroke()

            ctx.strokeStyle = 'rgba(148, 163, 184, 0.5)'
            ctx.lineWidth = 3
            ctx.beginPath()
            ctx.moveTo(cx + r, cy)
            ctx.lineTo(outX - 42, okY)
            ctx.moveTo(cx + r, cy)
            ctx.lineTo(outX - 42, toY)
            ctx.stroke()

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

            const drawOutBox = (x: number, y: number, title: string, col: string) => {
              ctx.fillStyle = '#081421'
              ctx.strokeStyle = col
              ctx.lineWidth = 2
              ctx.beginPath()
              ctx.roundRect(x - 42, y - 18, 84, 36, 9)
              ctx.fill()
              ctx.stroke()
              ctx.fillStyle = col
              ctx.font = '800 8.5px ui-monospace, monospace'
              ctx.fillText(title, x, y + 3)
            }
            drawOutBox(outX, okY, 'CONNECTED', '#38bdf8')
            drawOutBox(outX, toY, 'TIMEOUT', '#34d399')

            if (la.active) {
              la.timer += dt
              la.step = la.timer * 1.35
              const angle = la.step * Math.PI * 2 - Math.PI / 2
              let px = cx + Math.cos(angle) * r
              let py = cy + Math.sin(angle) * r

              if (stage2CaseRef.current === 'recover_on_2' && la.step >= 1.8) {
                const exitT = Math.min(1, (la.step - 1.8) * 1.8)
                px = cx + r + (outX - 42 - (cx + r)) * exitT
                py = cy + (okY - cy) * exitT
                if (exitT >= 1) {
                  la.active = false
                  runningRef.current = false
                  setRunning(false)
                  setMsgKind('ok')
                  setMsg('用例 2 通过：第 2 次重试连通后立即返回 CONNECTED！请切回「全程断网」用例验证异常兜底。')
                  gameSfx.playStepClear()
                }
              } else if (gate2Ref.current === 'no_dec' && la.step >= 3.2) {
                la.sparks = 1
                la.active = false
                runningRef.current = false
                setRunning(false)
                setMsgKind('err')
                setMsg('断网用例触发死循环熔断！循环体内未更新计数器 retries，条件永远为真！')
                gameSfx.playError()
              } else if (gate2Ref.current !== 'no_dec' && la.step >= 3.0) {
                const exitT = Math.min(1, (la.step - 3.0) * 1.4)
                const targetY = gate2Ref.current === 'honest_dec' ? toY : okY
                px = cx + r + (outX - 42 - (cx + r)) * exitT
                py = cy + (targetY - cy) * exitT
                if (exitT >= 1) {
                  la.active = false
                  runningRef.current = false
                  setRunning(false)
                  if (gate2Ref.current === 'honest_dec') {
                    setStage2Done(true)
                    setMsgKind('ok')
                    setMsg('★ 断网极限用例通过！retries 递减归零后诚实返回 TIMEOUT_UNVERIFIED！')
                    gameSfx.playStepClear()
                    if (stage1Done) {
                      gameSfx.playVictory()
                      onComplete('通过 Python 变量追踪与多用例断言（is None 空值分流 + while 诚实超时）', 2, 2)
                    }
                  } else {
                    setMsgKind('err')
                    setMsg('断言失败！全程断网重试耗尽后，程序竟然返回了 CONNECTED 虚假连通状态！')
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
                  setTraceRows([])
                  packetsRef.current = []
                  loopAnimRef.current = { active: false, step: 0, timer: 0, sparks: 0 }
                  setMsgKind('idle')
                  setMsg(
                    s === 1
                      ? '阅读三段 Python 代码，选出能区分 None 与 0 的分流方案并通电测试。'
                      : '对比三段 while 循环代码，用多工况测试用例检验终止边界与返回值诚实性。',
                  )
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
                <span>{s === 1 ? '1. 空值总线分流' : '2. 循环熔断断言'}</span>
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
        {stage === 2 && (
          <div className="flex items-center justify-between gap-2 text-[11px]">
            <span className="text-slate-300 font-semibold">多用例测试工况：</span>
            <div className="flex items-center gap-1.5">
              {[
                { id: 'offline' as const, label: '用例1：全程断网' },
                { id: 'recover_on_2' as const, label: '用例2：第2次连通' },
              ].map((sc) => (
                <button
                  key={sc.id}
                  type="button"
                  onClick={() => setStage2Case(sc.id)}
                  className={`px-2 py-0.5 rounded-[7px] text-[10.5px] font-bold cursor-pointer border ${
                    stage2Case === sc.id
                      ? 'bg-cyan-500/25 border-cyan-400 text-cyan-100'
                      : 'bg-white/5 border-white/12 text-slate-300'
                  }`}
                >
                  {sc.label}
                </button>
              ))}
            </div>
          </div>
        )}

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
                  <div className="text-[10px] font-mono text-cyan-200/85 whitespace-pre-wrap mt-0.5">{opt.code}</div>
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

        {/* Live Variable Trace Table */}
        {traceRows.length > 0 && (
          <div className="rounded-[10px] bg-black/45 border border-cyan-400/25 p-2 space-y-1 font-mono text-[10px]">
            <div className="text-cyan-300 font-bold flex items-center gap-1">
              <Terminal className="w-3 h-3" />
              实时变量追踪表（Variable Trace）
            </div>
            {traceRows.map((row, idx) => (
              <div key={idx} className="flex items-center justify-between gap-2 py-0.5 border-t border-white/8">
                <span className="text-slate-300 shrink-0">{row.input}</span>
                <span className="text-slate-400 truncate flex-1">{row.evalStep}</span>
                <span className={`font-bold shrink-0 ${row.pass ? 'text-emerald-400' : 'text-rose-400'}`}>
                  {row.pass ? '✓ ' : '✕ '}
                  {row.output}
                </span>
              </div>
            ))}
          </div>
        )}

        <div
          className="px-2.5 py-1.5 rounded-[9px] text-[11px]"
          style={{
            background: msgKind === 'ok' ? 'rgba(16,185,129,0.16)' : msgKind === 'err' ? 'rgba(239,68,68,0.16)' : 'rgba(255,255,255,0.05)',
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
              setTraceRows([])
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
            {running ? '执行追踪中...' : '运行多用例追踪检测'}
          </button>
          {stage1Done && stage === 1 && !stage2Done && (
            <button
              type="button"
              onClick={() => {
                setStage(2)
                setTraceRows([])
              }}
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
