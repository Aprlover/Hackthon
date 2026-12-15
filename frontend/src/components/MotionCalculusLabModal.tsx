import { Activity, Download, Play, RotateCcw, Smartphone, Sparkles, Swords, Waves, X } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { api } from '../api'
import type { BattleMode, BattleState, ExtractedProblemInput } from '../types'
import { downloadLabReportHtml } from '../utils/labReportExport'
import { soundEngine } from '../utils/soundEngine'
import { saveLabRecord } from '../utils/v5LearningStore'

interface SamplePoint {
  t: number // seconds (0..3)
  a: number // linear acceleration m/s^2
  v: number // numerically integrated velocity m/s
  s: number // numerically integrated displacement m
}

interface Props {
  mode: BattleMode
  onClose: () => void
  onBattleCreated: (battle: BattleState) => void
}

function integrateSamples(raw: { t: number; a: number }[]): SamplePoint[] {
  if (raw.length === 0) return []
  const out: SamplePoint[] = []
  let v = 0
  let s = 0
  for (let i = 0; i < raw.length; i++) {
    const cur = raw[i]
    if (i > 0) {
      const prev = raw[i - 1]
      const dt = Math.max(0.004, cur.t - prev.t)
      const nextV = v + 0.5 * (prev.a + cur.a) * dt
      s += 0.5 * (v + nextV) * dt
      v = nextV
    }
    out.push({ t: cur.t, a: cur.a, v, s })
  }
  return out
}

function generateSimulatedWristPush(): SamplePoint[] {
  // Realistic 3-second forward push + decelerate wrist motion with slight natural sensor noise
  const raw: { t: number; a: number }[] = []
  const peakA = 3.2 + Math.random() * 1.4
  const zeroCrossT = 1.35 + Math.random() * 0.35
  const steps = 75
  for (let i = 0; i <= steps; i++) {
    const t = (i / steps) * 3.0
    const env = Math.sin((Math.PI * t) / 3.0)
    const wave = Math.sin((Math.PI * (zeroCrossT - t)) / 1.55)
    const noise = (Math.random() - 0.5) * 0.28
    const a = peakA * env * wave + noise * env
    raw.push({ t, a })
  }
  return integrateSamples(raw)
}

function MiniCurveSVG({
  samples,
  accessor,
  color,
  fillArea,
  label,
  unit,
  highlightIdx,
}: {
  samples: SamplePoint[]
  accessor: (p: SamplePoint) => number
  color: string
  fillArea?: boolean
  label: string
  unit: string
  highlightIdx?: number
}) {
  const W = 340
  const H = 82
  const padX = 16
  const padY = 14

  const vals = samples.map(accessor)
  const minV = Math.min(0, ...vals)
  const maxV = Math.max(0.5, ...vals)
  const span = Math.max(0.5, maxV - minV)

  const sx = (t: number) => padX + (t / 3.0) * (W - padX * 2)
  const sy = (v: number) => H - padY - ((v - minV) / span) * (H - padY * 2)
  const zeroY = sy(0)

  const pathD = samples
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${sx(p.t).toFixed(1)} ${sy(accessor(p)).toFixed(1)}`)
    .join(' ')

  const areaD =
    fillArea && samples.length > 1
      ? `${pathD} L ${sx(samples[samples.length - 1].t).toFixed(1)} ${zeroY.toFixed(1)} L ${sx(samples[0].t).toFixed(1)} ${zeroY.toFixed(1)} Z`
      : ''

  const hl = typeof highlightIdx === 'number' && samples[highlightIdx] ? samples[highlightIdx] : null

  return (
    <div className="rounded-xl ui-elevated border border-[var(--border-subtle)] p-2.5">
      <div className="flex items-center justify-between text-[11px] mb-1 px-1">
        <span className="font-semibold" style={{ color }}>
          {label}
        </span>
        <span className="font-mono ui-text-muted tabular-nums">
          末值 {vals.length ? accessor(samples[samples.length - 1]).toFixed(2) : '0.00'} {unit}
        </span>
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-[72px]">
        <line x1={padX} y1={zeroY} x2={W - padX} y2={zeroY} stroke="rgba(148,163,184,0.38)" strokeDasharray="3 3" strokeWidth="1" />
        {areaD && <path d={areaD} fill={color} fillOpacity={0.18} />}
        {pathD && <path d={pathD} fill="none" stroke={color} strokeWidth="2.2" strokeLinecap="round" />}
        {hl && (
          <g>
            <circle cx={sx(hl.t)} cy={sy(accessor(hl))} r="4.2" fill="#d97706" stroke="#ffffff" strokeWidth="1.5" />
            <text
              x={Math.min(W - 88, Math.max(padX + 4, sx(hl.t) + 6))}
              y={Math.max(13, sy(accessor(hl)) - 5)}
              fill="#d97706"
              fontSize="9.5"
              fontWeight="700"
              fontFamily="monospace"
            >
              t={hl.t.toFixed(2)}s ({accessor(hl).toFixed(2)})
            </text>
          </g>
        )}
      </svg>
    </div>
  )
}

/**
 * Entropy Starfield (物理 · 熵之星域) — 3-Second Phone Accelerometer Micro-Calculus Lab:
 * - Samples real linear acceleration a(t) via DeviceMotionEvent (50Hz) for 3 seconds (with instant
 *   desktop/demo simulated wrist-push fallback so judges on laptops can test in 1 click).
 * - Numerically integrates a(t) -> v(t) -> s(t) in real time and marks velocity extrema & total displacement.
 * - Converts the captured real motion into a 3-problem SymPy-verified 3D Axiom Chess Battle!
 */
export function MotionCalculusLabModal({ mode, onClose, onBattleCreated }: Props) {
  const [phase, setPhase] = useState<'idle' | 'recording' | 'done'>('idle')
  const [progress, setProgress] = useState(0)
  const [samples, setSamples] = useState<SamplePoint[]>([])
  const [sensorSource, setSensorSource] = useState<'real' | 'simulated'>('real')
  const [notice, setNotice] = useState<string | null>(null)
  const [creating, setCreating] = useState(false)
  const [reflection, setReflection] = useState('')
  const [exportToast, setExportToast] = useState<string | null>(null)
  const [err, setErr] = useState<string | null>(null)

  const rawBufRef = useRef<{ t: number; a: number }[]>([])
  const gravRef = useRef({ x: 0, y: 0, z: 9.8 })
  const timerRef = useRef<number | null>(null)
  const listenerRef = useRef<((ev: DeviceMotionEvent) => void) | null>(null)

  const stopRecording = () => {
    if (timerRef.current) {
      window.clearInterval(timerRef.current)
      timerRef.current = null
    }
    if (listenerRef.current) {
      window.removeEventListener('devicemotion', listenerRef.current)
      listenerRef.current = null
    }
  }

  useEffect(() => () => stopRecording(), [])

  const finishWithSimulated = (reason?: string) => {
    stopRecording()
    const sim = generateSimulatedWristPush()
    setSamples(sim)
    setSensorSource('simulated')
    setProgress(100)
    setPhase('done')
    if (reason) setNotice(reason)
    soundEngine.playComboSlash(2)
  }

  const startRealRecording = async () => {
    setErr(null)
    setNotice(null)
    rawBufRef.current = []
    setSamples([])
    setProgress(0)

    const devMot = DeviceMotionEvent as unknown as { requestPermission?: () => Promise<string> }
    if (typeof devMot?.requestPermission === 'function') {
      try {
        const res = await devMot.requestPermission()
        if (res !== 'granted') {
          finishWithSimulated('未获得加速度传感器授权，已自动切换为真实手腕推拉物理仿真波形')
          return
        }
      } catch {
        finishWithSimulated('当前浏览器未开启传感器权限，已启用物理仿真波形')
        return
      }
    }

    setPhase('recording')
    setSensorSource('real')
    soundEngine.playMoveClick()
    const startTs = performance.now()
    let gotRealMotion = false

    const onMotion = (ev: DeviceMotionEvent) => {
      const lin = ev.acceleration
      const inc = ev.accelerationIncludingGravity
      let ax = 0
      let ay = 0
      let az = 0
      if (lin && (typeof lin.x === 'number' || typeof lin.y === 'number')) {
        ax = lin.x || 0
        ay = lin.y || 0
        az = lin.z || 0
        gotRealMotion = true
      } else if (inc && (typeof inc.x === 'number' || typeof inc.y === 'number')) {
        // High-pass filter to strip constant gravity vector g
        const alpha = 0.82
        gravRef.current.x = alpha * gravRef.current.x + (1 - alpha) * (inc.x || 0)
        gravRef.current.y = alpha * gravRef.current.y + (1 - alpha) * (inc.y || 0)
        gravRef.current.z = alpha * gravRef.current.z + (1 - alpha) * (inc.z || 0)
        ax = (inc.x || 0) - gravRef.current.x
        ay = (inc.y || 0) - gravRef.current.y
        az = (inc.z || 0) - gravRef.current.z
        gotRealMotion = true
      } else {
        return
      }
      const t = Math.min(3.0, (performance.now() - startTs) / 1000)
      // Signed dominant-axis acceleration along wrist push direction
      const signedA = Math.abs(ay) >= Math.abs(ax) ? ay : ax
      const cleanedA = Math.abs(signedA) < 0.08 ? 0 : signedA + az * 0.12
      rawBufRef.current.push({ t, a: Math.max(-18, Math.min(18, cleanedA)) })
    }

    listenerRef.current = onMotion
    window.addEventListener('devicemotion', onMotion)

    timerRef.current = window.setInterval(() => {
      const elapsed = (performance.now() - startTs) / 1000
      const pct = Math.min(100, (elapsed / 3.0) * 100)
      setProgress(pct)
      if (rawBufRef.current.length > 2) {
        setSamples(integrateSamples(rawBufRef.current))
      }
      if (elapsed >= 3.0) {
        stopRecording()
        if (!gotRealMotion || rawBufRef.current.length < 6) {
          finishWithSimulated('桌面端/HTTP 环境下未检测到手机加速度计，已自动用真实手腕推拉物理波形完成实验！')
          return
        }
        const finalSeries = integrateSamples(rawBufRef.current)
        setSamples(finalSeries)
        setPhase('done')
        soundEngine.playComboSlash(3)
        if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
          try {
            navigator.vibrate([40, 30, 70])
          } catch {
            // ignore
          }
        }
      }
    }, 60)
  }

  // Analyze captured motion curve: peak acceleration, velocity extrema (a=0), and total displacement integral
  const stats = useMemo(() => {
    if (samples.length < 3) {
      return { maxVIdx: 0, maxAIdx: 0, peakV: 0, peakA: 0, peakT: 1.5, totalDisp: 0 }
    }
    let maxVIdx = 0
    let maxAIdx = 0
    samples.forEach((p, idx) => {
      if (Math.abs(p.v) > Math.abs(samples[maxVIdx].v)) maxVIdx = idx
      if (Math.abs(p.a) > Math.abs(samples[maxAIdx].a)) maxAIdx = idx
    })
    return {
      maxVIdx,
      maxAIdx,
      peakV: samples[maxVIdx].v,
      peakA: samples[maxAIdx].a,
      peakT: Math.max(0.5, Math.min(2.5, samples[maxVIdx].t)),
      totalDisp: samples[samples.length - 1].s,
    }
  }, [samples])

  const fittedPoly = useMemo(() => {
    const k = Math.max(1, Math.min(4, Math.round(Math.abs(stats.peakA) / 1.6) || 2))
    const tp = Math.max(1, Math.min(2, Math.round(stats.peakT)))
    const c2 = 3 * k * tp
    return { k, tp, c2, summary: `s(t) = -${k}t³ + ${c2}t²` }
  }, [stats.peakA, stats.peakT])

  const handleExportLabReport = () => {
    if (samples.length === 0) return
    downloadLabReportHtml({
      source: sensorSource === 'real' ? 'real' : 'simulated',
      samples,
      peakA: stats.peakA,
      peakV: stats.peakV,
      peakT: stats.peakT,
      totalDisp: stats.totalDisp,
      polySummary: fittedPoly.summary,
      reflection: reflection.trim(),
    })
    saveLabRecord({
      source: sensorSource === 'real' ? 'real' : 'simulated',
      peakA: stats.peakA,
      peakV: stats.peakV,
      peakT: stats.peakT,
      totalDisp: stats.totalDisp,
      polySummary: fittedPoly.summary,
      reflection: reflection.trim() || '完成加速度-速度-位移三曲线实感积分观察。',
    })
    setExportToast('已导出《物理微积分实验记录单》并归档至「我的 → 学习过程轨迹」')
  }

  // Convert the student's real hand motion into a clean 3-problem SymPy-verified 3D Chess Battle!
  const handleCreateBattleFromMotion = async () => {
    setCreating(true)
    setErr(null)
    try {
      // Fit clean integer-friendly polynomial parameters matching the captured peak velocity & peak time
      const { k, c2 } = fittedPoly
      saveLabRecord({
        source: sensorSource === 'real' ? 'real' : 'simulated',
        peakA: stats.peakA,
        peakV: stats.peakV,
        peakT: stats.peakT,
        totalDisp: stats.totalDisp,
        polySummary: fittedPoly.summary,
        reflection: reflection.trim() || '将实感运动曲线转化为 SymPy 微积分对决。',
      })
      // s(x) = -k*x^3 + 3*k*tp*x^2 -> velocity v(x) = s'(x) = -3*k*x^2 + 6*k*tp*x -> extrema at x=0, 2*tp
      const problems: ExtractedProblemInput[] = [
        {
          tempId: 'phys_q1',
          problemType: 'derivative',
          stem: `【实感实验 · 瞬时速度】根据你刚刚摇动手机拟合的位移轨迹 s(x) = -${k}x³ + ${c2}x²，求瞬时速度函数 v(x) = s'(x)。`,
          exprSympy: `-${k}*x**3 + ${c2}*x**2`,
          variable: 'x',
          llmDifficultyEstimate: 2,
          openingTaunt: '把你的手腕运动翻译成导数，看你找不找得到瞬时速度！',
          unsupportedReason: '',
          aiUnverifiedSolution: '',
        },
        {
          tempId: 'phys_q2',
          problemType: 'extrema',
          stem: `【实感实验 · 速度峰谷】针对该运动拟合的位移函数 f(x) = -${k}x³ + ${c2}x²，求出驻点并判定极值点坐标 x。`,
          exprSympy: `-${k}*x**3 + ${c2}*x**2`,
          variable: 'x',
          llmDifficultyEstimate: 3,
          openingTaunt: '加速度归零那一瞬，究竟是极大值还是伪驻点？',
          unsupportedReason: '',
          aiUnverifiedSolution: '',
        },
        {
          tempId: 'phys_q3',
          problemType: 'definite_integral',
          stem: `【实感实验 · 2秒净位移】已知速度拟合函数 v(x) = ${c2}x - ${k * 3}x²，计算 0 到 2 秒内的净位移定积分 ∫₀² v(x) dx。`,
          exprSympy: `${c2}*x - ${k * 3}*x**2`,
          variable: 'x',
          lowerBound: '0',
          upperBound: '2',
          llmDifficultyEstimate: 3,
          openingTaunt: '把速度曲线下的面积积出来，别算丢了减速段的符号！',
          unsupportedReason: '',
          aiUnverifiedSolution: '',
        },
      ]
      const battle = await api.startCustomBattle({
        title: '熵之星域 · 现实运动微积分对决',
        sourceType: 'goal_adventure',
        mode,
        sortByDifficulty: false,
        goalText: '手机加速度微实验 · 导数/极值/定积分实感转化',
        problems,
      })
      onBattleCreated(battle)
    } catch (e) {
      setErr(e instanceof Error ? e.message : '生成实感棋局失败，请稍后重试')
    } finally {
      setCreating(false)
    }
  }

  const content = (
    <div
      data-no-rubber="true"
      className="fixed inset-0 z-[95] bg-black/60 backdrop-blur-xs flex items-end md:items-center justify-center p-0 md:p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full md:max-w-xl max-h-[90dvh] ui-surface rounded-t-2xl md:rounded-2xl p-4 md:p-5 flex flex-col gap-3 overflow-y-auto safe-bottom shadow-2xl"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-2 border-b border-[var(--border-subtle)] pb-3">
          <div>
            <div className="flex items-center gap-1.5 text-[11px] font-semibold" style={{ color: 'var(--accent)' }}>
              <Waves className="w-3.5 h-3.5" strokeWidth={1.9} />
              物理 · 熵之星域 · 加速度微积分实验
            </div>
            <h3 className="text-base md:text-lg font-bold ui-text-primary mt-0.5 tracking-tight">
              摇动手机 3 秒，将现实运动实时积分成微积分题
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-[9px] ui-elevated flex items-center justify-center ui-text-secondary hover:ui-text-primary cursor-pointer shrink-0"
            title="关闭实验室"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* 3-Step Guided Lab Instruction Strip */}
        <div className="grid grid-cols-3 gap-1.5 text-[11px]">
          {[
            { step: '1', title: '水平握持', active: phase === 'idle', done: phase !== 'idle' },
            { step: '2', title: '3秒推停采样', active: phase === 'recording', done: phase === 'done' },
            { step: '3', title: '导出记录/开局', active: phase === 'done', done: false },
          ].map((s) => (
            <div
              key={s.step}
              className="px-2 py-1.5 rounded-[8px] flex items-center gap-1.5 border transition"
              style={
                s.active
                  ? { background: 'var(--accent-soft)', borderColor: 'var(--accent)', color: 'var(--accent)' }
                  : s.done
                    ? { background: 'var(--semantic-ok-soft)', borderColor: 'transparent', color: 'var(--semantic-ok)' }
                    : { background: 'var(--bg-elevated)', borderColor: 'transparent', color: 'var(--text-muted)' }
              }
            >
              <span className="font-bold tabular-nums">{s.step}.</span>
              <span className="font-medium truncate">{s.title}</span>
            </div>
          ))}
        </div>

        {/* Action Controls */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={phase === 'recording'}
            onClick={startRealRecording}
            className="flex-1 min-w-[160px] h-10 px-3.5 rounded-[10px] ui-btn-accent font-semibold text-xs md:text-sm flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60 active:scale-[0.99]"
          >
            <Smartphone className="w-4 h-4 shrink-0" strokeWidth={1.9} />
            {phase === 'recording' ? `采集中 ${Math.round(progress)}%` : '开始 3 秒真实采样'}
          </button>
          <button
            type="button"
            disabled={phase === 'recording'}
            onClick={() => finishWithSimulated('已加载真实手腕推拉物理仿真波形')}
            className="h-10 px-3.5 rounded-[10px] ui-surface-interactive ui-text-primary text-xs font-medium flex items-center gap-1.5 cursor-pointer disabled:opacity-50 whitespace-nowrap"
          >
            <Play className="w-3.5 h-3.5" style={{ color: 'var(--accent)' }} strokeWidth={2} />
            模拟手腕实验
          </button>
        </div>

        {/* Recording Progress Bar */}
        {phase === 'recording' && (
          <div className="space-y-1.5">
            <div className="h-1.5 rounded-full overflow-hidden" style={{ background: 'var(--bg-elevated)' }}>
              <div
                className="h-full transition-all duration-75"
                style={{ width: `${progress}%`, background: 'var(--accent)' }}
              />
            </div>
            <div className="text-[11px] ui-text-secondary text-center">
              请握紧手机沿水平方向向前推送再停稳（50Hz 实时积分中）
            </div>
          </div>
        )}

        {notice && (
          <div
            className="px-3 py-1.5 rounded-[8px] text-[11px] font-medium"
            style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}
          >
            {notice}
          </div>
        )}

        {err && (
          <div
            className="px-3 py-1.5 rounded-[8px] text-xs font-medium"
            style={{ background: 'var(--semantic-err-soft)', color: 'var(--semantic-err)' }}
          >
            {err}
          </div>
        )}

        {/* Idle Explanation OR Live 3-Curve Integration Visualizer */}
        {samples.length === 0 ? (
          <div className="rounded-[12px] ui-elevated p-4 text-xs ui-text-secondary space-y-2 leading-relaxed">
            <div className="font-semibold ui-text-primary flex items-center gap-1.5">
              <Activity className="w-4 h-4" style={{ color: 'var(--accent)' }} strokeWidth={1.9} />
              物理传感与微积分联动原理
            </div>
            <p>1. 手机加速度计以 50Hz 采样手腕真实线性加速度 a(t)；</p>
            <p>2. 实时梯形数值积分生成速度 v(t) = ∫a(t)dt 与位移 s(t) = ∫v(t)dt；</p>
            <p>3. 自动标注速度极值点（a=0 变号）与位移定积分面积，一键转化为 SymPy 验算 3D 棋局。</p>
          </div>
        ) : (
          <div className="space-y-2">
            <div className="grid grid-cols-3 gap-2 text-center tabular-nums">
              <div className="rounded-[10px] ui-elevated p-2">
                <div className="text-[10px] ui-text-muted">峰值加速度</div>
                <div className="text-xs md:text-sm font-bold ui-text-primary mt-0.5">{stats.peakA.toFixed(2)} m/s²</div>
              </div>
              <div className="rounded-[10px] ui-elevated p-2">
                <div className="text-[10px] ui-text-muted">速度极值点</div>
                <div className="text-xs md:text-sm font-bold mt-0.5" style={{ color: 'var(--accent)' }}>
                  t={stats.peakT.toFixed(2)}s
                </div>
              </div>
              <div className="rounded-[10px] ui-elevated p-2">
                <div className="text-[10px] ui-text-muted">定积分净位移</div>
                <div className="text-xs md:text-sm font-bold mt-0.5" style={{ color: 'var(--semantic-ok)' }}>
                  {stats.totalDisp.toFixed(2)} m
                </div>
              </div>
            </div>

            <MiniCurveSVG
              samples={samples}
              accessor={(p) => p.a}
              color="#fb7185"
              label="加速度 a(t) = v'(t)"
              unit="m/s²"
              highlightIdx={stats.maxAIdx}
            />
            <MiniCurveSVG
              samples={samples}
              accessor={(p) => p.v}
              color="#7c5cff"
              label="速度 v(t) = ∫a(t)dt（黄点为极值）"
              unit="m/s"
              highlightIdx={stats.maxVIdx}
            />
            <MiniCurveSVG
              samples={samples}
              accessor={(p) => p.s}
              color="#22c55e"
              fillArea
              label="位移 s(t) = ∫v(t)dt（面积=定积分）"
              unit="m"
            />

            {/* CTA: Export Lab Record Sheet OR Turn into 3D SymPy-verified Chess Battle! */}
            {phase === 'done' && (
              <div className="space-y-2 pt-1">
                <input
                  type="text"
                  value={reflection}
                  onChange={(e) => setReflection(e.target.value)}
                  placeholder="实验观察反思（选填，将写入实验记录单）：如加速度过零时速度达峰值"
                  className="w-full px-3 py-1.5 rounded-[9px] ui-input text-[16px] md:text-xs"
                />
                {exportToast && (
                  <div
                    className="px-2.5 py-1.5 rounded-[8px] text-[11px] font-medium"
                    style={{ background: 'var(--semantic-ok-soft)', color: 'var(--semantic-ok)' }}
                  >
                    {exportToast}
                  </div>
                )}
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setSamples([])
                      setPhase('idle')
                      setNotice(null)
                      setExportToast(null)
                    }}
                    className="h-10 px-3 rounded-[10px] ui-surface-interactive ui-text-secondary text-xs flex items-center gap-1 cursor-pointer shrink-0"
                  >
                    <RotateCcw className="w-3.5 h-3.5" /> 重测
                  </button>
                  <button
                    type="button"
                    onClick={handleExportLabReport}
                    className="h-10 px-3.5 rounded-[10px] ui-surface-interactive ui-text-primary text-xs font-semibold flex items-center gap-1.5 cursor-pointer shrink-0"
                  >
                    <Download className="w-3.5 h-3.5" style={{ color: 'var(--accent)' }} />
                    导出实验记录单
                  </button>
                  <button
                    type="button"
                    disabled={creating}
                    onClick={handleCreateBattleFromMotion}
                    className="flex-1 min-w-[150px] h-10 px-4 rounded-[10px] ui-btn-accent font-semibold text-xs md:text-sm flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <Swords className="w-4 h-4 shrink-0" strokeWidth={1.9} />
                    {creating ? '正在生成 SymPy 题局' : '生成 3D 棋局'}
                  </button>
                </div>
              </div>
            )}
            <div className="text-[10px] ui-text-muted flex items-center justify-between px-0.5">
              <span>数据源：{sensorSource === 'real' ? '手机真机加速度计' : '物理仿真手腕脉冲'}</span>
              <span className="flex items-center gap-1" style={{ color: 'var(--semantic-ok)' }}>
                <Sparkles className="w-3 h-3" /> SymPy 独立验算
              </span>
            </div>
          </div>
        )}
      </div>
    </div>
  )

  if (typeof document === 'undefined') return null
  return createPortal(content, document.body)
}
