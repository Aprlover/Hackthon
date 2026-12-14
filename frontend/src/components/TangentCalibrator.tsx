import type { TangentData, TangentPreview } from '../types'

interface Props {
  data: TangentData
  preview: TangentPreview | null
}

export function TangentCalibrator({ data, preview }: Props) {
  const W = 380
  const H = 148
  const padX = 24
  const padY = 18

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

  // Candidate tangent line drawn from student's submitted derivative g(x0)
  const makeTangentSeg = (slope: number) => {
    const dx = (maxX - minX) * 0.34
    const x1 = data.x0 - dx
    const y1 = data.y0 - slope * dx
    const x2 = data.x0 + dx
    const y2 = data.y0 + slope * dx
    return { x1: sx(x1), y1: sy(y1), x2: sx(x2), y2: sy(y2) }
  }

  const stuSeg = preview ? makeTangentSeg(preview.studentSlope) : null
  const trueSeg = makeTangentSeg(data.trueSlope)
  const cx = sx(data.x0)
  const cy = sy(data.y0)

  return (
    <div className="rounded-xl border border-cyan-400/30 bg-slate-950/75 p-3 space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-1.5 font-medium text-cyan-300">
          <span className="inline-block w-2 h-2 rounded-full bg-cyan-400 animate-pulse" />
          变化塔 · 切线校准器（抽检点 x₀ = {data.x0}）
        </div>
        {preview ? (
          preview.aligned ? (
            <span className="px-2 py-0.5 rounded bg-emerald-500/20 border border-emerald-400/50 text-emerald-300 font-medium">
              ✓ 切线严丝合缝 · 齿轮咬合启动
            </span>
          ) : (
            <span className="px-2 py-0.5 rounded bg-rose-500/20 border border-rose-400/50 text-rose-300 font-medium">
              ✗ 切线偏斜 {preview.deltaAngleDeg}°（你的斜率 {preview.studentSlope}）· 传动卡死
            </span>
          )
        ) : (
          <span className="text-slate-400">提交导函数后实时驱动切线轨道</span>
        )}
      </div>

      <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-[136px] rounded-lg bg-[#070d1c] border border-slate-800">
        {/* Subtle coordinate grid */}
        <line x1={padX} y1={H - padY} x2={W - padX} y2={H - padY} stroke="rgba(148,163,184,0.18)" strokeWidth="1" />
        <line x1={cx} y1={padY} x2={cx} y2={H - padY} stroke="rgba(0,229,255,0.22)" strokeDasharray="3 3" strokeWidth="1" />

        {/* Function track y = f(x) */}
        <path d={pathD} fill="none" stroke="rgba(0,229,255,0.22)" strokeWidth="6" strokeLinecap="round" />
        <path d={pathD} fill="none" stroke="#38f0ff" strokeWidth="2.2" strokeLinecap="round" />

        {/* Faint ideal tangent only shown after alignment (never spoils answer before solving) */}
        {preview?.aligned && (
          <line
            x1={trueSeg.x1}
            y1={trueSeg.y1}
            x2={trueSeg.x2}
            y2={trueSeg.y2}
            stroke="#34d399"
            strokeWidth="3"
            strokeLinecap="round"
          />
        )}

        {/* Student candidate tangent line */}
        {stuSeg && !preview?.aligned && (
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
            r="11"
            fill="rgba(15,23,42,0.85)"
            stroke={preview ? (preview.aligned ? '#34d399' : '#ff3355') : '#facc15'}
            strokeWidth="2"
            strokeDasharray="4 2"
          />
          <circle r="3.5" fill={preview ? (preview.aligned ? '#34d399' : '#ff3355') : '#facc15'} />
        </g>

        <text x={Math.min(W - 95, cx + 14)} y={Math.max(22, cy - 10)} fill="#cbd5e1" fontSize="11">
          ({data.x0}, {data.y0})
        </text>
      </svg>
    </div>
  )
}
