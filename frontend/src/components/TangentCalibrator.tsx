import { Compass, RotateCcw, Smartphone, Sparkles } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import type { TangentData, TangentPreview } from '../types'
import { soundEngine } from '../utils/soundEngine'

interface Props {
  data: TangentData
  preview: TangentPreview | null
}

/**
 * Change Tower · Tangent Calibrator (v4.0 Real-World Gyroscope Upgrade):
 * - Mode 1 (Default): Submitting a derivative formula drives the tangent line & verifies exact slope at x0.
 * - Mode 2 (Real-World Tilt): Tap "📱 倾斜手机对齐切线" to tilt your real phone (DeviceOrientationEvent)
 *   or drag the desktop angle slider to align the tangent with the curve by physical intuition!
 *   Aligning within 4.5° triggers haptic vibration + emerald gear lock without spoiling the symbolic answer.
 */
export function TangentCalibrator({ data, preview }: Props) {
  const W = 380
  const H = 152
  const padX = 24
  const padY = 18

  const [tiltMode, setTiltMode] = useState(false)
  const [sensorActive, setSensorActive] = useState(false)
  const [sensorNotice, setSensorNotice] = useState<string | null>(null)
  const [tiltDeg, setTiltDeg] = useState(0)
  const [tiltLocked, setTiltLocked] = useState(false)
  const lockedOnceRef = useRef(false)

  // Reset tilt state when switching to a new problem
  useEffect(() => {
    setTiltLocked(false)
    lockedOnceRef.current = false
    setTiltDeg(0)
  }, [data.x0, data.y0, data.trueSlope])

  const xs = data.curvePoints.map((p) => p[0])
  const ys = data.curvePoints.map((p) => p[1])
  const minX = Math.min(...xs)
  const maxX = Math.max(...xs)
  const rawMinY = Math.min(...ys, data.y0)
  const rawMaxY = Math.max(...ys, data.y0)
  const ySpan = Math.max(1.2, rawMaxY - rawMinY)
  const minY = rawMinY - ySpan * 0.25
  const maxY = rawMaxY + ySpan * 0.25

  const sx = (x: number) => padX + ((x - minX) / (maxX - minX || 1)) * (W - padX * 2)
  const sy = (y: number) => H - padY - ((y - minY) / (maxY - minY || 1)) * (H - padY * 2)

  const pathD = data.curvePoints
    .map(([x, y], idx) => `${idx === 0 ? 'M' : 'L'} ${sx(x).toFixed(1)} ${sy(y).toFixed(1)}`)
    .join(' ')

  const makeTangentSeg = (slope: number) => {
    const dx = (maxX - minX) * 0.34
    const x1 = data.x0 - dx
    const y1 = data.y0 - slope * dx
    const x2 = data.x0 + dx
    const y2 = data.y0 + slope * dx
    return { x1: sx(x1), y1: sy(y1), x2: sx(x2), y2: sy(y2) }
  }

  const cx = sx(data.x0)
  const cy = sy(data.y0)
  const trueSeg = makeTangentSeg(data.trueSlope)
  const stuSeg = preview ? makeTangentSeg(preview.studentSlope) : null

  // Compute target visual angle on screen (in degrees, -80..80) so phone tilt aligns with the exact visible tangent!
  const trueVisualRad = Math.atan2(-(trueSeg.y2 - trueSeg.y1), trueSeg.x2 - trueSeg.x1)
  const targetVisualDeg = Math.max(-78, Math.min(78, (trueVisualRad * 180) / Math.PI))
  const deltaTiltDeg = Math.abs(tiltDeg - targetVisualDeg)
  const isTiltAligned = tiltMode && deltaTiltDeg <= 4.5

  // Convert current visual tiltDeg to a clean SVG segment centered at (cx, cy)
  const segLen = 96
  const tiltRad = (tiltDeg * Math.PI) / 180
  const tiltSeg = {
    x1: cx - Math.cos(tiltRad) * segLen,
    y1: cy + Math.sin(tiltRad) * segLen,
    x2: cx + Math.cos(tiltRad) * segLen,
    y2: cy - Math.sin(tiltRad) * segLen,
  }

  // Approximate mathematical slope corresponding to current visual tilt angle
  const scaleX = (W - padX * 2) / (maxX - minX || 1)
  const scaleY = (H - padY * 2) / (maxY - minY || 1)
  const tiltMathSlope = Math.tan(tiltRad) * (scaleX / (scaleY || 1))

  // Trigger haptic vibration + chime when user aligns the physical tilt!
  useEffect(() => {
    if (!tiltMode) return
    if (isTiltAligned && !lockedOnceRef.current) {
      lockedOnceRef.current = true
      setTiltLocked(true)
      soundEngine.playComboSlash(2)
      if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
        try {
          navigator.vibrate([35, 30, 65])
        } catch {
          // ignore unsupported vibration environments
        }
      }
    }
  }, [tiltMode, isTiltAligned])

  // Real smartphone gyroscope listener (DeviceOrientationEvent gamma left/right tilt)
  useEffect(() => {
    if (!tiltMode) {
      setSensorActive(false)
      return
    }
    let receivedEvent = false
    const onOrientation = (ev: DeviceOrientationEvent) => {
      if (typeof ev.gamma !== 'number' || Number.isNaN(ev.gamma)) return
      receivedEvent = true
      setSensorActive(true)
      // Map comfortable wrist roll (-55°..+55°) cleanly to (-78°..+78°) screen slope angle
      const mapped = Math.max(-78, Math.min(78, -(ev.gamma * 1.38)))
      setTiltDeg((prev) => prev * 0.65 + mapped * 0.35)
    }
    window.addEventListener('deviceorientation', onOrientation)
    const fallbackTimer = window.setTimeout(() => {
      if (!receivedEvent) {
        setSensorNotice('当前设备未检测到陀螺仪（桌面端/HTTP 浏览器可用下方模拟滑块体验）')
      }
    }, 900)
    return () => {
      window.removeEventListener('deviceorientation', onOrientation)
      window.clearTimeout(fallbackTimer)
    }
  }, [tiltMode])

  const handleToggleTiltMode = async () => {
    if (tiltMode) {
      setTiltMode(false)
      setSensorNotice(null)
      return
    }
    setSensorNotice(null)
    setTiltLocked(false)
    lockedOnceRef.current = false
    setTiltDeg(0)
    // iOS 13+ requires explicit user-gesture permission for DeviceOrientationEvent
    const devOri = DeviceOrientationEvent as unknown as { requestPermission?: () => Promise<string> }
    if (typeof devOri?.requestPermission === 'function') {
      try {
        const res = await devOri.requestPermission()
        if (res !== 'granted') {
          setSensorNotice('未授权陀螺仪，已启用下方倾角滑块模拟')
        }
      } catch {
        setSensorNotice('请使用下方倾角滑块体验切线物理校准')
      }
    }
    setTiltMode(true)
  }

  const effectiveAligned = Boolean(preview?.aligned || (tiltMode && tiltLocked))

  return (
    <div className="rounded-[12px] ui-elevated p-3 space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-1.5 font-semibold ui-text-primary tabular-nums">
          <span
            className="inline-block w-2 h-2 rounded-full"
            style={{ background: effectiveAligned ? 'var(--semantic-ok)' : 'var(--accent)' }}
          />
          切线校准器 · x₀ = {data.x0}
        </div>
        <button
          type="button"
          onClick={handleToggleTiltMode}
          className={`px-2.5 py-1 rounded-[8px] text-[11px] font-medium flex items-center gap-1.5 cursor-pointer transition whitespace-nowrap ${
            tiltMode ? 'ui-pill-active' : 'ui-surface-interactive ui-text-primary'
          }`}
        >
          <Smartphone className="w-3.5 h-3.5" strokeWidth={1.8} />
          {tiltMode ? '退出倾角校准' : '倾斜手机校准'}
        </button>
      </div>

      {/* Live Status Strip */}
      <div className="text-[11px] flex flex-wrap items-center justify-between gap-1.5 tabular-nums">
        {tiltMode ? (
          tiltLocked ? (
            <span
              className="px-2 py-0.5 rounded-[6px] font-medium flex items-center gap-1"
              style={{ background: 'var(--semantic-ok-soft)', color: 'var(--semantic-ok)' }}
            >
              <Sparkles className="w-3 h-3" />
              已咬合 · 瞬时斜率 f&apos;({data.x0}) ≈ {data.trueSlope}
            </span>
          ) : (
            <span className="ui-text-secondary flex items-center gap-1">
              <Compass className="w-3.5 h-3.5" style={{ color: 'var(--accent)' }} />
              {sensorActive ? '倾斜手机' : '拖动滑块或倾斜手机'}对齐切线（偏差 {deltaTiltDeg.toFixed(1)}°）
            </span>
          )
        ) : preview ? (
          preview.aligned ? (
            <span
              className="px-2 py-0.5 rounded-[6px] font-medium"
              style={{ background: 'var(--semantic-ok-soft)', color: 'var(--semantic-ok)' }}
            >
              切线对齐 · 齿轮咬合启动
            </span>
          ) : (
            <span
              className="px-2 py-0.5 rounded-[6px] font-medium"
              style={{ background: 'var(--semantic-err-soft)', color: 'var(--semantic-err)' }}
            >
              偏斜 {preview.deltaAngleDeg}°（斜率 {preview.studentSlope}）
            </span>
          )
        ) : (
          <span className="ui-text-muted">可用手机倾角感知斜率，或直接提交导函数</span>
        )}
      </div>

      <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-[138px] rounded-[10px] bg-[#0c0c10] border border-[var(--border-subtle)]">
        {/* Subtle coordinate grid */}
        <line x1={padX} y1={H - padY} x2={W - padX} y2={H - padY} stroke="rgba(148,163,184,0.18)" strokeWidth="1" />
        <line x1={cx} y1={padY} x2={cx} y2={H - padY} stroke="rgba(0,229,255,0.22)" strokeDasharray="3 3" strokeWidth="1" />

        {/* Function track y = f(x) */}
        <path d={pathD} fill="none" stroke="rgba(0,229,255,0.22)" strokeWidth="6" strokeLinecap="round" />
        <path d={pathD} fill="none" stroke="#38f0ff" strokeWidth="2.2" strokeLinecap="round" />

        {/* Verified aligned green tangent */}
        {(preview?.aligned || (tiltMode && tiltLocked)) && (
          <line
            x1={trueSeg.x1}
            y1={trueSeg.y1}
            x2={trueSeg.x2}
            y2={trueSeg.y2}
            stroke="#34d399"
            strokeWidth="3.2"
            strokeLinecap="round"
          />
        )}

        {/* Live physical tilt tangent line */}
        {tiltMode && !tiltLocked && (
          <line
            x1={tiltSeg.x1}
            y1={tiltSeg.y1}
            x2={tiltSeg.x2}
            y2={tiltSeg.y2}
            stroke={deltaTiltDeg <= 12 ? '#facc15' : '#38bdf8'}
            strokeWidth="2.8"
            strokeDasharray="6 3"
            strokeLinecap="round"
          />
        )}

        {/* Student submitted candidate tangent line (wrong answer) */}
        {!tiltMode && stuSeg && !preview?.aligned && (
          <line
            x1={stuSeg.x1}
            y1={stuSeg.y1}
            x2={stuSeg.x2}
            y2={stuSeg.y2}
            stroke="#ff3355"
            strokeWidth="2.8"
            strokeDasharray="6 3"
            strokeLinecap="round"
          />
        )}

        {/* Mechanical gear hub at (x0, f(x0)) */}
        <g transform={`translate(${cx}, ${cy})`}>
          <circle
            r={effectiveAligned ? 13 : 11}
            fill="rgba(15,23,42,0.85)"
            stroke={effectiveAligned ? '#34d399' : preview ? '#ff3355' : '#facc15'}
            strokeWidth="2.2"
            strokeDasharray="4 2"
          />
          <circle r="3.5" fill={effectiveAligned ? '#34d399' : preview ? '#ff3355' : '#facc15'} />
        </g>

        <text x={Math.min(W - 95, cx + 14)} y={Math.max(22, cy - 10)} fill="#cbd5e1" fontSize="11">
          ({data.x0}, {data.y0})
        </text>
        {tiltMode && (
          <text x={10} y={18} fill={tiltLocked ? '#34d399' : '#fde047'} fontSize="10" fontFamily="monospace">
            θ={tiltDeg.toFixed(1)}° | 斜率≈{tiltMathSlope.toFixed(2)}
          </text>
        )}
      </svg>

      {/* Real-time Gyroscope / Desktop Fallback Angle Slider Controls */}
      {tiltMode && (
        <div className="space-y-1.5 pt-0.5">
          <div className="flex items-center gap-2 text-[11px] ui-text-secondary tabular-nums">
            <span className="shrink-0 font-mono">-78°</span>
            <input
              type="range"
              min={-78}
              max={78}
              step={0.5}
              value={tiltDeg}
              onChange={(e) => {
                setTiltLocked(false)
                lockedOnceRef.current = false
                setTiltDeg(Number(e.target.value))
              }}
              aria-label="切线倾角校准滑块"
              className="flex-1 accent-[#0fb5c8] cursor-pointer"
            />
            <span className="shrink-0 font-mono">+78°</span>
            {tiltLocked && (
              <button
                type="button"
                onClick={() => {
                  setTiltLocked(false)
                  lockedOnceRef.current = false
                  setTiltDeg(0)
                }}
                className="px-2 py-0.5 rounded-[6px] ui-surface-interactive ui-text-primary flex items-center gap-1 cursor-pointer"
                title="重新校准"
              >
                <RotateCcw className="w-3 h-3" /> 重测
              </button>
            )}
          </div>
          {sensorNotice && <div className="text-[10px] ui-text-muted">{sensorNotice}</div>}
        </div>
      )}
    </div>
  )
}
