import type { WrongNotebookItem } from '../types'
import { getMemoryRetention } from '../utils/reviewMemory'

export function EbbinghausCurveCard({ items, selectedEntryId, onSelectEntry }: {
  items: WrongNotebookItem[]; selectedEntryId: string | null; onSelectEntry: (id: string) => void
}) {
  const current = items.find(q => q.entryId === selectedEntryId) ?? items[0]
  if (!current) return null
  const mem = getMemoryRetention(current)
  const points = Array.from({length:85}, (_,i) => (34+i*3.25)+','+(114-mem.forecast(i/12))).join(' ')
  return <section className="ui-surface rounded-2xl p-4 text-xs space-y-2">
    <div className="flex justify-between items-center"><strong className="text-sm">遗忘曲线 · 单题预测</strong><b style={{color:'var(--accent)'}}>当前估计 {mem.retentionPct}%</b></div>
    <div className="flex overflow-x-auto gap-2 pb-1">{items.map((q,i) =>
      <button key={q.entryId} aria-pressed={q===current} onClick={()=>onSelectEntry(q.entryId)}
        className={'shrink-0 px-3 py-2 rounded-lg '+(q===current ? 'ui-pill-active' : 'ui-elevated')}>第 {i+1} 题</button>)}</div>
    <svg viewBox="0 0 320 136" className="w-full ui-text-secondary" aria-label="未来七天不复习时的记忆度估计">
      {[100,60,0].map(n=><g key={n}><text x="1" y={118-n} fontSize="10" fill="currentColor">{n}%</text>
        <path d={'M34 '+(114-n)+'h273'} stroke={n===60?'var(--semantic-err)':'currentColor'} opacity={n === 60 ? 0.7 : 0.18} strokeDasharray="4 3"/></g>)}
      <polyline points={points} stroke="var(--accent)" fill="none" strokeWidth="2.5"/>
      <circle cx="34" cy={114-mem.retentionPct} r="4" fill="var(--accent)"/>
      {[0,1,3,5,7].map(n=><text key={n} x={34+39*n} y="132" textAnchor="middle" fontSize="10" fill="currentColor">{n?n+'天':'现在'}</text>)}
    </svg>
    <div className="font-medium">本机已复练 {mem.count} 次 · {mem.statusText}</div>
    <p className="ui-text-secondary leading-relaxed">按本机答题结果和间隔估算未来七天不复习时的变化。虚线为复练提醒线，百分比仅供参考。</p>
  </section>
}
