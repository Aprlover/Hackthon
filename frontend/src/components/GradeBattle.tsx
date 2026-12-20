import { useState } from 'react'
import { createPortal } from 'react-dom'
import { ArrowLeft, Lightbulb } from 'lucide-react'
import type { AnimationEvent, BattleMode } from '../types'
import { grades, makePractice } from '../utils/gradePractice'
import { useBackHandler } from '../utils/backNavigation'
import { AxiomBoard3D } from './AxiomBoard3D'
import { ExecutionFinisher } from './ExecutionFinisher'

interface Props {
  grade: number
  topic: string
  mode: BattleMode
  onWin: () => void
  onExit: () => void
}

export function GradeBattle({grade,topic,mode,onWin,onExit}: Props) {
  const [round, setRound] = useState(0)
  const [deck, setDeck] = useState(() => makePractice(topic))
  const [value,setValue] = useState('')
  const [mistakes,setMistakes] = useState(0)
  const [feedback,setFeedback] = useState('')
  const [event,setEvent] = useState<AnimationEvent | null>(null)
  const [combo,setCombo] = useState(0)
  const [best,setBest] = useState(0)
  const [showFinal,setShowFinal] = useState(false)
  const [nonce,setNonce] = useState(0)
  const q = deck[round]
  const solved = event?.type === 'white_advance_attack'
  const lost = mode === 'challenge' && mistakes >= 3
  const title = grades[grade-1] + ' · ' + topic
  useBackHandler(!showFinal, () => { onExit(); return true })

  function submit() {
    if (lost || !q) return
    if (solved) {
      setRound(round + 1)
      setFeedback('')
      setEvent(null)
      setValue('')
      if (round === deck.length - 1) {
        onWin()
        setShowFinal(true)
      }
      return
    }
    const answer = value.trim().replace('−','-')
    if (!/^-?\d+$/.test(answer)) {
      setFeedback('请填入整数。')
      return
    }
    const correct = Number(answer) === q.answer
    setNonce(n => n + 1)
    setEvent({ type: correct ? 'white_advance_attack' : 'black_counter', isCheckmate: correct && round === deck.length - 1 })
    setFeedback((correct ? '答对了！' : '再想一想。') + q.hint)
    setCombo(correct ? combo+1 : 0)
    if (correct) setBest(Math.max(best,combo+1))
    else {
      setMistakes(mistakes+1)
      setValue('')
    }
  }

  return createPortal(
    <section role="dialog" aria-modal="true" aria-label={title} className="force-dark fixed inset-0 z-[100] overflow-y-auto bg-[#071424] text-white safe-bottom">
      <div className="mx-auto max-w-xl space-y-3 px-3 pb-6" style={{paddingTop:'max(12px, env(safe-area-inset-top))'}}>
        <header className="flex items-center gap-3">
          <button aria-label="退出对局" className="p-2 rounded-xl border border-white/20" onClick={onExit}><ArrowLeft size={18}/></button>
          <h2 className="font-display flex-1">{title}</h2>
          <span className="text-sm text-cyan-200">{mode === 'challenge' ? '♥ ' + (3-mistakes) : '练习'} · {Math.min(deck.length,round+1)}/{deck.length}</span>
        </header>
        <div className="h-[calc(var(--vh,1vh)*43)] min-h-[230px]">
          <AxiomBoard3D fillHeight currentIndex={round} totalProblems={deck.length} mode={mode}
            problemRoles={['knight','rook','king']} activePieceRole={['knight','rook','king'][round] || 'king'}
            activePieceName={topic} animationEvent={event} eventNonce={nonce} speedMode="2x"
            hp={mode==='challenge'?3-mistakes:3} maxHp={3} combo={combo}
            urgencyRatio={0} focusMode={false} paused={showFinal}
            inGameDialogue={q && !lost ? { heroMood:solved?'smug':'calm',heroLine:solved?'星灯亮了！': '找出关键条件，再落子。',
              rivalMood:solved?'defeat':'smug',rivalLine:'你能解开这道谜题吗？',dialogueKey:String(nonce)+round } : null} />
        </div>
        {q && !lost ? (
          <form className="rounded-2xl bg-[#0d2134] border border-cyan-200/20 p-4 space-y-4" onSubmit={e => {e.preventDefault();submit()}}>
            <div className="flex justify-between items-center text-sm text-cyan-200">
              <span>阿克西姆城邦 · {topic}</span>
              <button type="button" className="flex gap-1" onClick={()=>setFeedback(q.hint)}><Lightbulb size={16}/> 提示</button>
            </div>
            <p className="font-display text-xl leading-relaxed">{q.question}</p>
            <div className="flex gap-2">
              {grade >= 7 && <button type="button" className="border border-white/20 rounded-xl px-3" disabled={solved}
                onClick={()=>setValue(value.startsWith('-')?value.slice(1):'-'+value)}>±</button>}
              <input className="bg-black/30 p-3 flex-1 min-w-0 rounded-xl border border-white/20" aria-label="答案" inputMode="numeric" placeholder="填入答案" value={value} disabled={solved} onChange={e=>setValue(e.target.value)}/>
              <button className="order-cta px-4 rounded-xl">{solved ? round===deck.length-1?'完成修复':'下一题':'落子'}</button>
            </div>
            <p role="status" className="text-sm text-amber-100">{feedback}</p>
          </form>
        ) : (
          <div className="p-5 rounded-2xl border border-amber-200/20 space-y-4">
            <h2 className="text-xl font-display text-amber-200">{lost?'再试一次':'本关已修复'}</h2>
            <p>{lost ? q.question + ' 答案为 ' + q.answer + '。' + q.hint : '已完成 ' + deck.length + ' 题 · 最高连击 ' + best}</p>
            <button className="order-cta px-4 py-3 rounded-xl" onClick={onExit}>返回地图</button>
            <button className="p-3" onClick={()=>{
              setDeck(makePractice(topic));setMistakes(0);setCombo(0);setBest(0);setEvent(null)
              setRound(0);setFeedback('');setValue('')
            }}>再练一组</button>
          </div>
        )}
      </div>
      {showFinal && <ExecutionFinisher episodeTitle={title} maxCombo={best} totalSolved={deck.length} totalProblems={deck.length}
        mistakes={mistakes} speedMode="1x" onDone={()=>setShowFinal(false)} />}
    </section>, document.body)
}