import { BookOpen, Play, Search, ShieldCheck, Sparkles, X } from 'lucide-react'
import { useState } from 'react'
import type { ProblemType } from '../types'
import {
  type CourseQaResult,
  QUICK_COURSE_QUESTIONS,
  queryCourseKnowledge,
} from '../utils/courseQaEngine'
import { MathLatex } from './MathLatex'

interface Props {
  onJumpToTopic: (topic: ProblemType) => void
  onPracticeTopic?: (topic: ProblemType) => void
}

export function CourseQaDrawer({ onJumpToTopic, onPracticeTopic }: Props) {
  const [query, setQuery] = useState('')
  const [result, setResult] = useState<CourseQaResult | null>(null)
  const [showChips, setShowChips] = useState(false)

  const runSearch = (q: string) => {
    const trimmed = q.trim()
    setQuery(trimmed)
    if (!trimmed) {
      setResult(null)
      return
    }
    setResult(queryCourseKnowledge(trimmed))
    setShowChips(false)
  }

  return (
    <div className="shrink-0 rounded-[13px] ui-surface p-2.5 space-y-2">
      {/* Compact Search Bar */}
      <form
        onSubmit={(e) => {
          e.preventDefault()
          runSearch(query)
        }}
        className="flex items-center gap-1.5"
      >
        <div className="relative flex-1 min-w-0">
          <Search className="w-3.5 h-3.5 ui-text-muted absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={query}
            onFocus={() => setShowChips(true)}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="问微积分课程助手：如“为什么 sin(x)-x 不能等价替换？”"
            className="w-full pl-8 pr-7 py-1.5 rounded-[9px] ui-input text-[16px] md:text-xs"
          />
          {query && (
            <button
              type="button"
              onClick={() => {
                setQuery('')
                setResult(null)
              }}
              aria-label="清空提问"
              className="absolute right-2 top-1/2 -translate-y-1/2 ui-text-muted hover:ui-text-primary cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
        <button
          type="submit"
          className="h-8 px-3 rounded-[9px] ui-btn-accent text-[11px] font-semibold shrink-0 cursor-pointer flex items-center gap-1"
        >
          <Sparkles className="w-3 h-3" />
          答疑
        </button>
      </form>

      {/* One-Tap High-Frequency Student Question Chips */}
      {(showChips || !result) && (
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
          {QUICK_COURSE_QUESTIONS.map((q) => (
            <button
              key={q}
              type="button"
              onClick={() => runSearch(q)}
              className="px-2.5 py-1 rounded-full ui-elevated text-[11px] ui-text-secondary hover:ui-text-primary whitespace-nowrap cursor-pointer transition shrink-0"
            >
              {q}
            </button>
          ))}
        </div>
      )}

      {/* Source-Cited Answer Card (Zero Hallucination) */}
      {result && (
        <div className="rounded-[11px] ui-elevated p-3 space-y-2 text-xs border border-[var(--border-subtle)]">
          <div className="flex items-start justify-between gap-2">
            <div className="font-bold ui-text-primary leading-snug">{result.title}</div>
            <button
              type="button"
              onClick={() => setResult(null)}
              className="ui-text-muted hover:ui-text-primary cursor-pointer shrink-0"
              aria-label="收起回答"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          <p className="ui-text-secondary leading-relaxed text-[12px]">{result.answerText}</p>

          {result.formulaLatex && (
            <div className="px-2.5 py-2 rounded-[8px] ui-surface overflow-x-auto overflow-y-hidden no-scrollbar ui-text-primary">
              <MathLatex latex={result.formulaLatex} displayMode />
            </div>
          )}

          {result.pitfallTip && (
            <div
              className="px-2.5 py-1.5 rounded-[8px] text-[11px] leading-relaxed"
              style={{ background: 'var(--semantic-warn-soft)', color: 'var(--semantic-warn)' }}
            >
              <strong>避坑提醒：</strong>
              <span className="ui-text-primary">{result.pitfallTip}</span>
            </div>
          )}

          {/* Clickable Source Citation Chips + Practice CTA */}
          {(result.citations.length > 0 || result.suggestedTopic) && (
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <div className="flex flex-wrap items-center gap-1.5">
                {result.citations.map((cit, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => {
                      if (cit.topic) onJumpToTopic(cit.topic)
                    }}
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-[6px] text-[10px] font-semibold ${
                      cit.topic ? 'cursor-pointer hover:opacity-85' : 'cursor-default'
                    }`}
                    style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}
                  >
                    <BookOpen className="w-3 h-3" />
                    引用：{cit.label}
                  </button>
                ))}
              </div>
              {result.suggestedTopic && onPracticeTopic && (
                <button
                  type="button"
                  onClick={() => onPracticeTopic(result.suggestedTopic!)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[7px] ui-btn-accent text-[11px] font-semibold cursor-pointer"
                >
                  <Play className="w-3 h-3" />
                  针对此点练 3 题
                </button>
              )}
            </div>
          )}

          <div className="flex items-center gap-1 text-[10px] ui-text-muted pt-1 border-t border-[var(--border-subtle)]">
            <ShieldCheck className="w-3 h-3 shrink-0" style={{ color: 'var(--semantic-ok)' }} />
            <span>{result.complianceNotice}</span>
          </div>
        </div>
      )}
    </div>
  )
}
