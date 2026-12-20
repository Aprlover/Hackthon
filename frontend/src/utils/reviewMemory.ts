import type { WrongNotebookItem } from '../types'

const DAY = 86400000
const KEY = 'axiom_review_v1'
type Result = 'correct' | 'wrong' | 'help'
type Trace = { at: number; days: number; result: Result; count: number }
function read(): Record<string, Trace> {
  try { return JSON.parse(localStorage.getItem(KEY) || '{}') || {} } catch { return {} }
}
const id = (q: WrongNotebookItem) => [q.battleId, q.entryId, q.createdAt].join('|')

export function recordReview(q: WrongNotebookItem, result: Result, at = Date.now()) {
  const all = read()
  const prev = all[id(q)]
  const days = prev?.days ?? 1
  // Immediate repeats do not compound the interval.
  const spaced = !prev || at - prev.at >= DAY * Math.min(1, days / 2)
  all[id(q)] = { at, result, count: (prev?.count || 0) + 1,
    days: result === 'correct' ? Math.min(30, Math.max(1, days * (spaced ? 2 : 1)))
      : Math.max(.15, Math.min(result === 'wrong' ? .45 : .8, days * .55)) }
  localStorage.setItem(KEY, JSON.stringify(Object.fromEntries(
    Object.entries(all).sort((a,b) => b[1].at - a[1].at).slice(0,500))))
}

export function getMemoryRetention(q: WrongNotebookItem, _index = 0, now = Date.now()) {
  const history = read()[id(q)]
  const start = history?.at ?? Date.parse(q.createdAt)
  const elapsedDaysPlot = Number.isFinite(start) ? Math.max(0, (now - start) / DAY) : 0
  const scale = history?.days ?? (q.redMark ? 1 : 2)
  const initial = history ? { correct: 96, wrong: 45, help: 65 }[history.result] : q.redMark ? 72 : 85
  const forecast = (future: number) => Math.round(initial * Math.exp(-.45 * (elapsedDaysPlot + future) / scale))
  const retentionPct = forecast(0)
  const urgency = retentionPct < 60 ? 'danger' : retentionPct < 78 ? 'warn' : 'safe'
  return { retentionPct, elapsedDaysPlot, urgency, forecast, count: history?.count || 0,
    statusText: retentionPct < 60 ? '建议现在复练' : '建议 ' + Math.max(1, Math.ceil(24 * (Math.log(initial / 60) * scale / .45 - elapsedDaysPlot))) + ' 小时后复练' }
}
