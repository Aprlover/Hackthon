import { useState } from 'react'
import { ArrowRight, BookOpenCheck, Clock3, RotateCcw } from 'lucide-react'
import { api } from '../api'
import type { BattleState } from '../types'
import { lessons, progress, readEvidence, recommend, reportFor, trainingPlan, type Skill } from '../utils/mastery'

type Start = (battle: BattleState) => void

export function QuickTrial({ onStart }: { onStart: Start }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function launch() {
    setBusy(true)
    setError('')
    try {
      const sample = trainingPlan('chain').problems[0]
      const game = await api.startCustomBattle({
        title: '高数体验 · 链式法则', mode: 'practice', sourceType: 'goal_adventure', sortByDifficulty: false,
        goalText: '独立求导，观察系统如何定位漏乘内层导数。',
        problems: [{ ...sample, stem: '求导数：y = sin(x²)', exprSympy: 'sin(x**2)' }],
      })
      onStart({ ...game, playCutscene: false })
    } catch {
      setError('体验题需要连接判题服务，请检查网络后重试。')
    } finally {
      setBusy(false)
    }
  }
  return <div className="shrink-0">
    <button type="button" disabled={busy} onClick={launch}
      className="w-full min-h-8 text-xs font-semibold rounded-lg px-2.5 py-1.5 cursor-pointer whitespace-nowrap"
      style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}>
      {busy ? '准备中…' : '高数快体验'}
    </button>
    {error && <p role="alert" className="text-[11px] leading-snug mt-1 text-amber-400">{error}</p>}
  </div>
}

export function MasteryPanel({ battle, onStart }: { battle?: BattleState; onStart: Start }) {
  const [waiting, setWaiting] = useState(false)
  const [error, setError] = useState('')
  const [chosen, setChosen] = useState<Skill>()
  const history = readEvidence()
  const report = battle && reportFor(battle)
  const focus = chosen ?? report?.focus ?? recommend(history)
  const evidence = progress(focus, history)
  const [title, advice] = lessons[focus]
  const skills = Array.from(new Set([...(report?.rows ?? history).map(x => x.skill), focus]))
  const mistakes = report?.rows.filter(r => r.firstWrong).length ?? 0
  const independent = report?.rows.filter(r => r.clean).length ?? 0

  async function train() {
    setWaiting(true)
    setError('')
    try {
      const next = await api.startCustomBattle(trainingPlan(focus))
      onStart({ ...next, practiceFocus: focus, playCutscene: false })
    } catch (e) {
      setError(e instanceof Error ? e.message : '无法准备训练，请稍后重试。')
    } finally { setWaiting(false) }
  }

  return <section className="ui-elevated p-3 rounded-2xl border border-[var(--border-subtle)] text-xs space-y-3">
    <div className="flex items-center justify-between gap-2">
      <strong className="ui-text-primary flex gap-1.5 items-center">
        <BookOpenCheck size={16} style={{ color: 'var(--accent)' }} />
        {battle ? '本局学习报告' : '我的高数练习'}
      </strong>
      <span className="ui-text-muted">{report ? '共 ' + report.rows.length + ' 题' : '保存在本机'}</span>
    </div>
    {report && <div className="grid grid-cols-3 gap-2 text-center">
      {([['独立答对', independent], ['首答有误', mistakes], ['完成订正', report.rows.filter(r => r.firstWrong && r.solved).length]] as const)
        .map(([label, value]) => <div key={label} className="rounded-lg py-2" style={{ background: 'var(--accent-soft)' }}>
          <div className="text-lg font-bold tabular-nums" style={{ color: 'var(--accent)' }}>{value}</div>
          <span className="ui-text-secondary">{label}</span>
        </div>)}
    </div>}
    {skills.length > 1 && <div className="flex gap-1.5 overflow-x-auto pb-1">
      {skills.map(k => <button key={k} type="button" aria-pressed={k === focus} disabled={waiting}
        onClick={() => setChosen(k)} className="shrink-0 px-2 py-1 rounded-lg ui-text-secondary"
        style={k === focus ? { background: 'var(--accent-soft)', color: 'var(--accent)' } : {}}>{lessons[k][0]}</button>)}
    </div>}
    <div className="space-y-1.5">
      <div className="flex items-center justify-between">
        <strong className="ui-text-primary text-sm">{title}</strong>
        <span className="font-semibold" style={{ color: 'var(--accent)' }}>{evidence.stage}</span>
      </div>
      <p className="ui-text-secondary leading-relaxed">
        {evidence.count > 0 && <>最近 {evidence.count} 题首错 {evidence.misses} 次，独立答对 {evidence.clean} 次。</>}{advice}
      </p>
      {evidence.transfer && evidence.stage !== '间隔复测通过' && <p className="flex gap-1 items-center ui-text-secondary">
        <Clock3 size={13}/>{evidence.due ? '已到复测时间，换一道新题巩固。' : '迁移题已通过，24 小时后再独立做一道新题。'}
      </p>}
    </div>
    <button type="button" onClick={train} disabled={waiting} className="order-cta flex gap-2 items-center justify-center min-h-10 rounded-xl w-full font-bold disabled:opacity-60">
      {waiting ? '正在准备变式…' : evidence.due ? '开始间隔复测' : '开始三题变式训练'}
      {waiting ? <RotateCcw className="animate-spin" size={14}/> : <ArrowRight size={15}/>}
    </button>
    {error && <p role="alert" className="ui-text-secondary">{error}</p>}
    <details className="text-[11px] leading-relaxed ui-text-muted">
      <summary className="cursor-pointer">掌握度如何计算 · AI 使用说明</summary>
      仅统计本机最近 200 题，每项最多看最近 20 题。首答正确且未用帮助、未超时才算独立。连续独立答对不同题并通过第三题才记迁移。24 小时后再独立通过不同题记为间隔复测通过。训练仅发送技能、错次与独立答对次数给模型辅助选题，未连接模型时按规则练习，仍需联网验算。仅供复习参考。
    </details>
  </section>
}
