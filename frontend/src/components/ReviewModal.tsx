import { useEffect, useState } from 'react'
import { api } from '../api'
import type { WrongNotebookItem } from '../types'
import { buildProblemPreviewLatex, normalizeHumanInputToSympy, sympyToHumanLatex } from '../utils/mathFormat'
import { recordReview, getMemoryRetention } from '../utils/reviewMemory'
import { AnimatedModal } from './AnimatedModal'
import { MathLatex } from './MathLatex'

// Older servers omit formula metadata. Share in-flight requests for the same worksheet.
const pending = new Map<string, ReturnType<typeof api.getBattle>>()
function originalBattle(id: string) {
  const task = pending.get(id) ?? api.getBattle(id).finally(() => pending.delete(id))
  pending.set(id, task)
  return task
}

const labels = { derivative: '求下列函数的一阶导数', higher_derivative: '计算高阶导数',
  extrema: '求函数的极值点（填写横坐标）', inflection: '求函数的拐点（填写横坐标）',
  definite_integral: '计算定积分', indefinite_integral: '求不定积分', limit: '计算极限' }

export function ReviewPrompt({ item }: { item: WrongNotebookItem }) {
  const [tex, setTex] = useState(item.exprLatex)
  useEffect(() => {
    if (item.exprLatex) return
    let live = true
    originalBattle(item.battleId).then(b => {
      const p = b.problems.find(p => 'wn-' + p.problemId === item.entryId)
      if (live && p) setTex(p.standardAnswer.exprLatex || buildProblemPreviewLatex(p.problemType, p.exprSympy, p.variable, p.lowerBound, p.upperBound))
    }).catch(() => {})
    return () => { live = false }
  }, [item.entryId, item.battleId, item.exprLatex])
  return <span className="block min-w-0 text-left">
    <span className="block text-sm font-medium mb-2">{tex ? labels[item.problemType] : item.stem}</span>
    {tex && <span className="block rounded-xl formula-stage overflow-x-auto text-center text-base px-3 py-1">
      <MathLatex displayMode latex={tex}/>
    </span>}
  </span>
}

export function ReviewModal({item, close, refresh}: {item: WrongNotebookItem; close: () => void; refresh: () => void}) {
  const [answer, setAnswer] = useState('')
  const [shown, setShown] = useState(false)
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState(false)
  const [manual, setManual] = useState(false)
  const helpKey = 'review-help-' + item.entryId
  const assisted = () => Number(sessionStorage.getItem(helpKey)) > Date.now()
  const peek = () => {
    if (!done) sessionStorage.setItem(helpKey, String(Date.now() + 15*60000))
    setShown(true)
  }
  async function submit(self?: boolean) {
    if (busy || done || !answer.trim()) return
    setBusy(true)
    try {
      const help = assisted()
      if (!item.reviewReady && self === undefined) {
        setManual(true)
        setShown(true)
        setMessage('当前服务器暂不支持自动复判。请核对答案后自评，仅记录本机估算。')
        return
      }
      const correct = self ?? (await api.reviewMistake(item, normalizeHumanInputToSympy(answer), help)).correct
      recordReview(item, correct ? help ? 'help' : 'correct' : 'wrong')
      setDone(true)
      setShown(correct || shown)
      setMessage((correct ? help ? '订正正确，建议稍后独立重做。' : '回答正确！' : '还没答对，可以再试一次。') + ' ' + getMemoryRetention(item).statusText)
      refresh()
    } catch (err) { setMessage(err instanceof Error ? err.message : '无法提交，请稍后再试') }
    finally { setBusy(false) }
  }
  const btn = 'rounded-xl px-4 py-3 font-semibold ui-elevated disabled:opacity-50'
  return <AnimatedModal onClose={close} closeOnEscape={!busy} closeOnBackdrop={!busy} panelClassName="w-full max-w-lg">
    <section className="ui-surface ui-text-primary rounded-2xl p-5 space-y-4 max-h-[85vh] overflow-y-auto text-sm">
      <header className="flex justify-between items-center"><strong>原题复练</strong><button disabled={busy} onClick={close} className="p-2">关闭</button></header>
      <ReviewPrompt item={item}/>
      {['extrema','inflection'].includes(item.problemType) && <p>多个值用英文逗号分隔，没有时填 none。</p>}
      <form className="space-y-3" onSubmit={e => {e.preventDefault(); if (!manual) void submit()}}>
        <input className="w-full rounded-xl ui-elevated px-3 py-3 text-base" placeholder="输入你的答案" maxLength={300}
          value={answer} disabled={busy || done || manual} onChange={e => setAnswer(e.target.value)}/>
        {answer && !done && <div className="overflow-x-auto text-base"><MathLatex latex={sympyToHumanLatex(normalizeHumanInputToSympy(answer))}/></div>}
        {!done && !manual && <button className={btn+' w-full'} style={{background:'var(--accent)',color:'var(--bg-base)'}} disabled={busy || !answer.trim()}>{busy ? '正在核对…' : item.reviewReady ? '提交复练' : '提交并自行核对'}</button>}
      </form>
      <p role="status">{message}</p>
      {shown ? <div className="rounded-xl ui-elevated p-3 space-y-2"><strong>标准答案</strong>
        <div className="overflow-x-auto text-base"><MathLatex displayMode latex={item.standardLatex || sympyToHumanLatex(item.standardDisplay)}/></div>
        {item.teacherComment && <p>教师批注 · {item.teacherComment}</p>}</div>
        : <button className={btn} disabled={busy} onClick={peek}>查看答案{!done && '（计为借助提示）'}</button>}
      {shown && !done && !manual && <p className="ui-text-secondary">查看后 15 分钟内按借助提示记录，答对仍需独立复练。</p>}
      {manual && !done && <div className="flex gap-3"><button disabled={busy} className={btn} onClick={()=>submit(false)}>还没答对</button><button disabled={busy} className={btn} onClick={()=>submit(true)}>答对了</button></div>}
      {done && <button className={btn} onClick={()=>{ setDone(false); setAnswer(''); setShown(false); setMessage(''); setManual(false) }}>再做一次</button>}
    </section>
  </AnimatedModal>
}
