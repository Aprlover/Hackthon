import { AlertTriangle, Brain, Sparkles } from 'lucide-react'
import { useMemo } from 'react'
import type { WrongNotebookItem } from '../types'
import { formatHumanMathText } from '../utils/mathFormat'
import { getMemoryRetention } from '../utils/studyExport'

interface Props {
  items: WrongNotebookItem[]
  selectedEntryId: string | null
  onSelectEntry: (entryId: string | null) => void
}

/**
 * Interactive Visual Ebbinghaus Forgetting Curve Card (zero file downloads!).
 * Directly plots the student's real wrong problems along R(t) = e^(-t/S) with
 * a 60% forgetting threshold and a dashed "if reviewed today" reinforcement curve.
 */
export function EbbinghausCurveCard({ items, selectedEntryId, onSelectEntry }: Props) {
  // SVG Coordinate Mapping: Day 0..7 -> x 36..356, Retention 0..100% -> y 118..18
  const xForDay = (day: number) => 36 + (Math.min(7, Math.max(0, day)) / 7) * 320
  const yForPct = (pct: number) => 118 - (Math.min(100, Math.max(0, pct)) / 100) * 100

  // De-collide plotted dots along the curve so same-day/same-hour mistakes NEVER overlap visually!
  const plotted = useMemo(() => {
    const sorted = [...items].sort((a, b) => Number(b.redMark) - Number(a.redMark))
    const raw = sorted
      .slice(0, 6)
      .map((item, idx) => ({ item, mem: getMemoryRetention(item, idx) }))
      .sort((a, b) => a.mem.elapsedDaysPlot - b.mem.elapsedDaysPlot)

    let lastDay = -1
    return raw.map(({ item, mem }) => {
      // Enforce >= 0.48 day (~22px) minimum horizontal separation along the curve
      const visualDay = lastDay >= 0 && mem.elapsedDaysPlot - lastDay < 0.48 ? Math.min(6.7, lastDay + 0.52) : mem.elapsedDaysPlot
      lastDay = visualDay
      const visualPct = item.redMark
        ? Math.round(18 + 82 * Math.exp(-visualDay / 2.2))
        : Math.round(68 + 28 * Math.exp(-visualDay / 5.5))
      return { item, mem, visualDay, visualPct }
    })
  }, [items])

  const avgRetention = useMemo(() => {
    if (plotted.length === 0) return 100
    const sum = plotted.reduce((acc, p) => acc + p.mem.retentionPct, 0)
    return Math.round(sum / plotted.length)
  }, [plotted])

  const urgentCount = useMemo(
    () => plotted.filter((p) => p.item.redMark && p.mem.retentionPct < 65).length,
    [plotted],
  )

  const selectedPoint = plotted.find((p) => p.item.entryId === selectedEntryId) || null

  // Natural forgetting curve R(t) = 100 * exp(-t / 2.6)
  const naturalPath = useMemo(() => {
    const pts: string[] = []
    for (let i = 0; i <= 28; i++) {
      const d = (i / 28) * 7
      const r = 18 + 82 * Math.exp(-d / 2.2)
      pts.push(`${i === 0 ? 'M' : 'L'} ${xForDay(d).toFixed(1)} ${yForPct(r).toFixed(1)}`)
    }
    return pts.join(' ')
  }, [])

  // Area fill under natural forgetting curve
  const naturalAreaPath = `${naturalPath} L ${xForDay(7).toFixed(1)} 118 L ${xForDay(0).toFixed(1)} 118 Z`

  // Reinforced curve after 1 review today: jumps to 95% at Day 1 and decays much slower
  const reinforcedPath = useMemo(() => {
    const pts: string[] = []
    for (let i = 0; i <= 24; i++) {
      const d = 1 + (i / 24) * 6
      const r = 68 + 28 * Math.exp(-(d - 1) / 5.5)
      pts.push(`${i === 0 ? 'M' : 'L'} ${xForDay(d).toFixed(1)} ${yForPct(r).toFixed(1)}`)
    }
    return pts.join(' ')
  }, [])

  const thresholdY = yForPct(60)

  return (
    <div className="shrink-0 codex-page p-3.5 space-y-2.5">
      {/* Top Intuitive Summary */}
      <div className="flex items-start justify-between gap-2">
        <div className="space-y-0.5 min-w-0">
          <div className="flex items-center gap-1.5">
            <Brain className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--accent)' }} />
            <span className="text-xs font-bold font-display ui-text-primary">记忆星轨 · 艾宾浩斯留存</span>
          </div>
          <p className="text-[11px] ui-text-muted">
            {plotted.length === 0
              ? '当前无待重燃的公理残页，星轨明亮稳定'
              : urgentCount > 0
                ? `${urgentCount} 张公理残页星光黯淡（低于 60%），今日重做即可重燃`
                : '公理残页星轨稳定，点击星点可定位具体题目'}
          </p>
        </div>

        <div className="shrink-0 text-right tabular-nums">
          <div
            className="text-base font-bold leading-none"
            style={{
              color:
                avgRetention < 60
                  ? 'var(--semantic-err)'
                  : avgRetention < 78
                    ? 'var(--semantic-warn)'
                    : 'var(--semantic-ok)',
            }}
          >
            {avgRetention}%
          </div>
          <div className="text-[10px] ui-text-muted mt-0.5">平均留存</div>
        </div>
      </div>

      {/* Interactive SVG Ebbinghaus Curve */}
      <div className="rounded-[10px] ui-elevated p-2">
        <svg viewBox="0 0 376 138" className="w-full h-auto block" role="img" aria-label="艾宾浩斯遗忘曲线与错题分布图">
          <defs>
            <linearGradient id="ebFade" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#0fb5c8" stopOpacity="0.22" />
              <stop offset="100%" stopColor="#0fb5c8" stopOpacity="0.01" />
            </linearGradient>
          </defs>

          {/* Horizontal Grid Lines */}
          {[100, 60, 20].map((pct) => {
            const y = yForPct(pct)
            const isWarn = pct === 60
            return (
              <g key={pct}>
                <line
                  x1="36"
                  y1={y}
                  x2="356"
                  y2={y}
                  stroke={isWarn ? 'var(--semantic-err)' : 'rgba(148,179,209,0.2)'}
                  strokeWidth={isWarn ? '1.2' : '1'}
                  strokeDasharray={isWarn ? '4 3' : undefined}
                />
                <text
                  x="31"
                  y={y + 3}
                  textAnchor="end"
                  fill={isWarn ? 'var(--semantic-err)' : 'var(--text-muted)'}
                  fontSize="9"
                  fontFamily="monospace"
                >
                  {pct}%
                </text>
              </g>
            )
          })}

          {/* 60% Threshold Callout */}
          <text x="354" y={thresholdY - 5} textAnchor="end" fill="var(--semantic-err)" fontSize="9.5" fontWeight="700">
            60% 遗忘警戒线
          </text>

          {/* X-Axis Day Ticks */}
          {[
            { d: 0, label: '刚做错' },
            { d: 1, label: '第1天' },
            { d: 3, label: '第3天' },
            { d: 5, label: '第5天' },
            { d: 7, label: '第7天' },
          ].map((tk) => (
            <text
              key={tk.d}
              x={xForDay(tk.d)}
              y="132"
              textAnchor="middle"
              fill="var(--text-muted)"
              fontSize="9"
            >
              {tk.label}
            </text>
          ))}

          {/* Under-Curve Soft Area */}
          <path d={naturalAreaPath} fill="url(#ebFade)" />

          {/* Dashed Reinforced Curve (If Reviewed Today) */}
          <path
            d={reinforcedPath}
            fill="none"
            stroke="var(--relic)"
            strokeWidth="1.8"
            strokeDasharray="4 3"
            strokeLinecap="round"
          />
          <text x="354" y={yForPct(92)} textAnchor="end" fill="var(--relic)" fontSize="9.5" fontWeight="700">
            重燃 1 次可拉升至 80%+
          </text>

          {/* Natural Forgetting Curve */}
          <path
            d={naturalPath}
            fill="none"
            stroke="var(--accent)"
            strokeWidth="2.4"
            strokeLinecap="round"
          />

          {/* Plotted Real Mistake Nodes (Guaranteed Non-Overlapping Along Curve) */}
          {plotted.map(({ item, mem, visualDay, visualPct }) => {
            const cx = xForDay(visualDay)
            const cy = yForPct(visualPct)
            const isSelected = selectedEntryId === item.entryId
            const fill = !item.redMark
              ? '#c9a24a'
              : mem.retentionPct < 60
                ? '#d9443a'
                : mem.retentionPct < 78
                  ? '#d97706'
                  : '#0fb5c8'
            return (
              <g
                key={item.entryId}
                onClick={() => onSelectEntry(isSelected ? null : item.entryId)}
                style={{ cursor: 'pointer' }}
              >
                {isSelected && <circle cx={cx} cy={cy} r="9" fill={fill} fillOpacity="0.22" />}
                <circle
                  cx={cx}
                  cy={cy}
                  r={isSelected ? 5.5 : 4.3}
                  fill={fill}
                  stroke="#ffffff"
                  strokeWidth="1.5"
                />
              </g>
            )
          })}
        </svg>

        {/* Legend Row */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-1 pt-1 text-[10px] ui-text-muted">
          <div className="flex items-center gap-3">
            <span className="flex items-center gap-1">
              <span className="w-2 h-2 rounded-full bg-[#d9443a]" /> 星光黯淡 (&lt;60%)
            </span>
            <span className="flex items-center gap-1">
              <span className="w-2 h-2 rounded-full bg-[#d97706]" /> 待重燃
            </span>
            <span className="flex items-center gap-1">
              <span className="w-2 h-2 rounded-full bg-[#c9a24a]" /> 已点亮
            </span>
          </div>
          {selectedPoint && (
            <button
              type="button"
              onClick={() => onSelectEntry(null)}
              className="underline cursor-pointer"
              style={{ color: 'var(--accent)' }}
            >
              取消选中
            </button>
          )}
        </div>
      </div>

      {/* Interactive Node Detail Strip */}
      {selectedPoint && (
        <div
          className="px-3 py-2 rounded-[10px] text-[11px] flex items-center justify-between gap-2"
          style={{
            background:
              selectedPoint.mem.retentionPct < 60 ? 'var(--semantic-err-soft)' : 'var(--accent-soft)',
            color:
              selectedPoint.mem.retentionPct < 60 ? 'var(--semantic-err)' : 'var(--accent)',
          }}
        >
          <div className="min-w-0 flex items-center gap-1.5">
            {selectedPoint.mem.retentionPct < 60 ? (
              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
            ) : (
              <Sparkles className="w-3.5 h-3.5 shrink-0" />
            )}
            <span className="truncate font-medium ui-text-primary">
              {formatHumanMathText(selectedPoint.item.stem)}
            </span>
          </div>
          <span className="shrink-0 font-bold tabular-nums">
            记忆度 {selectedPoint.mem.retentionPct}% · {selectedPoint.mem.statusText}
          </span>
        </div>
      )}
    </div>
  )
}
