import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  Download,
  Play,
  Printer,
  Video,
} from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { api } from '../api'
import { DEFAULT_MICRO_LECTURES, ORIGINAL_TEXTBOOK_CARDS } from '../data/v4DemoStore'
import type {
  BattleMode,
  BattleState,
  MicroLectureItem,
  ProblemType,
  WrongNotebookItem,
} from '../types'
import { exportStudyGuideMarkdown, openPrintableA4Guide } from '../utils/studyExport'
import { CalculusDiagramSvg } from './CalculusDiagramSvg'
import { CourseQaDrawer } from './CourseQaDrawer'
import { MathLatex } from './MathLatex'
import { MicroLecturePlayer } from './MicroLecturePlayer'

interface Props {
  topic: ProblemType
  onTopicChange: (next: ProblemType) => void
  mode?: BattleMode
  wrongNotebook?: WrongNotebookItem[]
  onStartBattle?: (battle: BattleState) => void
  onCloseAction?: () => void
  compact?: boolean
}

/**
 * Reusable Original Micro-Textbook & Dual-Channel Micro-Lecture body.
 * Embedded natively inside the "资料" tab AND reused inside BattleArena first-aid modal.
 */
export function MicroTextbookContent({
  topic,
  onTopicChange,
  mode = 'challenge',
  wrongNotebook = [],
  onStartBattle,
  onCloseAction,
  compact = false,
}: Props) {
  const [lectures, setLectures] = useState<MicroLectureItem[]>([])
  const [starting, setStarting] = useState(false)
  const [toast, setToast] = useState<string | null>(null)

  const canonicalTopic: ProblemType = topic

  const activeCard = useMemo(
    () => ORIGINAL_TEXTBOOK_CARDS.find((c) => c.topic === canonicalTopic) || ORIGINAL_TEXTBOOK_CARDS[0],
    [canonicalTopic],
  )

  useEffect(() => {
    let mounted = true
    const builtinForTopic = DEFAULT_MICRO_LECTURES.filter((l) => l.topic === canonicalTopic)
    api
      .getMicroLectures(canonicalTopic)
      .then((published) => {
        if (!mounted) return
        // Show teacher-published backend videos first, plus built-in original chapter chalkboard lectures
        const seen = new Set(published.map((p) => p.videoId))
        setLectures([...published, ...builtinForTopic.filter((b) => !seen.has(b.videoId))])
      })
      .catch(() => {
        if (mounted) setLectures(builtinForTopic)
      })
    return () => {
      mounted = false
    }
  }, [canonicalTopic])

  const handlePracticeTopic = async (targetTopic: ProblemType, customGoal?: string) => {
    if (!onStartBattle) return
    const targetCard = ORIGINAL_TEXTBOOK_CARDS.find((c) => c.topic === targetTopic) || activeCard
    setStarting(true)
    try {
      const battle = await api.startGoalAdventure({
        goalText: customGoal || targetCard.goalText,
        selectedTypes: [targetTopic],
        availableMinutes: 15,
        mode,
      })
      onStartBattle(battle)
    } catch (e) {
      setToast(e instanceof Error ? e.message : '启动本章专项棋局失败')
    } finally {
      setStarting(false)
    }
  }

  const handlePracticeChapter = () => handlePracticeTopic(activeCard.topic, activeCard.goalText)

  const [selectedLecIdx, setSelectedLecIdx] = useState(0)

  useEffect(() => {
    setSelectedLecIdx(0)
  }, [canonicalTopic])

  const handlePrintGuide = () => {
    const ok = openPrintableA4Guide(wrongNotebook)
    if (!ok) {
      setToast('浏览器拦截了打印窗口，已自动改为下载 Markdown 讲义。')
      exportStudyGuideMarkdown(wrongNotebook)
    }
  }

  return (
    <div className="flex flex-col min-h-0 flex-1 gap-2.5">
      {/* 4-Chapter Pill Switcher (Clean native swipe strip, ZERO visible scrollbar!) */}
      <div className="shrink-0 flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
        {ORIGINAL_TEXTBOOK_CARDS.map((card) => {
          const active = card.topic === canonicalTopic
          return (
            <button
              key={card.id}
              type="button"
              onClick={() => onTopicChange(card.topic)}
              className={`px-3 py-1.5 rounded-[9px] text-xs font-semibold whitespace-nowrap cursor-pointer transition ${
                active
                  ? 'shadow-xs'
                  : 'ui-elevated ui-text-secondary hover:ui-text-primary'
              }`}
              style={active ? { background: 'var(--accent)', color: 'var(--accent-fg)' } : undefined}
            >
              {card.chapterNo} · {card.title.split('与')[0]}
            </button>
          )
        })}
      </div>

      {/* Source-Cited Zero-Hallucination Course Q&A Assistant */}
      {!compact && (
        <CourseQaDrawer
          onJumpToTopic={onTopicChange}
          onPracticeTopic={onStartBattle ? (t) => void handlePracticeTopic(t) : undefined}
        />
      )}

      {/* Scrollable Textbook + Micro-Lecture Body */}
      <div data-no-rubber="true" className={`flex-1 min-h-0 overflow-y-auto no-scrollbar space-y-3 ${compact ? '' : 'pb-1'}`}>
        {toast && (
          <div
            className="px-3 py-2 rounded-[10px] text-xs font-medium"
            style={{ background: 'var(--semantic-warn-soft)', color: 'var(--semantic-warn)' }}
          >
            {toast}
          </div>
        )}

        {/* Core Theorem Bento Card */}
        <div className="rounded-[14px] ui-surface p-3.5 md:p-4 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="text-[11px] font-semibold uppercase tracking-wider" style={{ color: 'var(--accent)' }}>
                第 {activeCard.chapterNo} 章 · {activeCard.theoremName}
              </div>
              <h3 className="text-sm md:text-base font-bold ui-text-primary mt-0.5">{activeCard.title}</h3>
            </div>
            <span
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[6px] text-[10px] font-medium"
              style={{ background: 'var(--semantic-ok-soft)', color: 'var(--semantic-ok)' }}
            >
              <CheckCircle2 className="w-3 h-3" />
              原创知识卡
            </span>
          </div>

          <div className="px-3.5 py-2.5 rounded-[11px] formula-stage overflow-x-auto overflow-y-hidden ui-text-primary text-sm md:text-base">
            <MathLatex latex={activeCard.formulaLatex} displayMode />
          </div>

          {/* 3B1B Precision Geometric Diagram */}
          <div className="space-y-1.5">
            <CalculusDiagramSvg topic={activeCard.topic} variant="card" />
            <p className="text-[11px] ui-text-muted leading-relaxed">{activeCard.diagramCaption}</p>
          </div>

          <p className="text-xs ui-text-secondary leading-relaxed">
            <span className="font-semibold ui-text-primary">几何 / 物理直觉：</span>
            {activeCard.intuition}
          </p>

          <div className="space-y-1 pt-0.5">
            <div className="text-xs font-semibold ui-text-primary">标准三步破题法</div>
            <ol className="space-y-1 text-xs ui-text-secondary list-decimal list-inside leading-relaxed">
              {activeCard.steps.map((s, idx) => (
                <li key={idx}>{s}</li>
              ))}
            </ol>
          </div>
        </div>

        {/* Full Step-by-Step Worked Example Card (Single authoritative KaTeX stem, zero duplication!) */}
        <div className="rounded-[14px] ui-surface p-3.5 md:p-4 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="text-xs font-bold ui-text-primary flex items-center gap-1.5">
              <BookOpen className="w-3.5 h-3.5" style={{ color: 'var(--accent)' }} />
              经典例题精讲
            </div>
            <span
              className="px-2 py-0.5 rounded-[6px] text-[10px] font-semibold shrink-0"
              style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}
            >
              手把手示范
            </span>
          </div>
          <div className="px-3.5 py-2.5 rounded-[11px] formula-stage overflow-x-auto overflow-y-hidden no-scrollbar ui-text-primary text-sm">
            <MathLatex latex={activeCard.workedExample.questionLatex} displayMode />
          </div>
          <div className="space-y-2">
            {activeCard.workedExample.steps.map((st, idx) => (
              <div key={idx} className="p-2.5 rounded-[10px] ui-elevated space-y-1">
                <div className="text-[11px] font-semibold ui-text-secondary">{st.label}</div>
                <div className="overflow-x-auto overflow-y-hidden ui-text-primary text-xs md:text-sm">
                  <MathLatex latex={st.latex} displayMode />
                </div>
              </div>
            ))}
          </div>
          <div
            className="px-3 py-2 rounded-[10px] overflow-x-auto overflow-y-hidden text-xs md:text-sm"
            style={{ background: 'var(--semantic-ok-soft)', color: 'var(--semantic-ok)' }}
          >
            <div className="text-[11px] font-semibold mb-1">最终结论（SymPy 核验一致）</div>
            <div className="ui-text-primary">
              <MathLatex latex={activeCard.workedExample.answerLatex} displayMode />
            </div>
          </div>
        </div>

        {/* Red Trap vs Black Fix Comparison */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
          <div className="rounded-[12px] p-3 space-y-1.5" style={{ background: 'var(--semantic-err-soft)' }}>
            <div className="text-xs font-semibold flex items-center gap-1.5" style={{ color: 'var(--semantic-err)' }}>
              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
              {activeCard.redTrapTitle}
            </div>
            <div className="px-2.5 py-2 rounded-[8px] ui-surface overflow-x-auto overflow-y-hidden ui-text-primary text-xs">
              <MathLatex latex={activeCard.redTrapLatex} displayMode />
            </div>
          </div>

          <div className="rounded-[12px] p-3 space-y-1.5" style={{ background: 'var(--semantic-ok-soft)' }}>
            <div className="text-xs font-semibold flex items-center gap-1.5" style={{ color: 'var(--semantic-ok)' }}>
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
              {activeCard.blackFixTitle}
            </div>
            <div className="px-2.5 py-2 rounded-[8px] ui-surface overflow-x-auto overflow-y-hidden ui-text-primary text-xs">
              <MathLatex latex={activeCard.blackFixLatex} displayMode />
            </div>
          </div>
        </div>

        {/* Paired Dual-Channel Micro-Lecture Player */}
        {lectures.length > 0 && (
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <div className="text-xs font-semibold ui-text-primary flex items-center gap-1.5">
                <Video className="w-3.5 h-3.5" style={{ color: 'var(--accent)' }} />
                本章配套微课
              </div>
              <span className="text-[11px] ui-text-muted">支持倍速与语音讲解</span>
            </div>
            {lectures.length > 1 && (
              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                {lectures.map((lec, idx) => (
                  <button
                    key={lec.videoId}
                    type="button"
                    onClick={() => setSelectedLecIdx(idx)}
                    className={`px-2.5 py-1 rounded-[8px] text-[11px] font-medium whitespace-nowrap cursor-pointer transition ${
                      idx === selectedLecIdx ? 'ui-pill-active' : 'ui-elevated ui-text-secondary hover:ui-text-primary'
                    }`}
                  >
                    {lec.title}
                  </button>
                ))}
              </div>
            )}
            <MicroLecturePlayer lecture={lectures[selectedLecIdx] || lectures[0]} />
          </div>
        )}
      </div>

      {/* Compact Footer Action Row */}
      <div className="shrink-0 pt-2 border-t border-[var(--border-subtle)] flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={handlePrintGuide}
            className="h-8 px-2.5 rounded-[8px] ui-surface-interactive text-xs font-medium ui-text-primary flex items-center gap-1.5 cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5 ui-text-secondary" />
            A4 讲义
          </button>
          <button
            type="button"
            onClick={() => {
              exportStudyGuideMarkdown(wrongNotebook)
              setToast('已下载个人错题微讲义 (.md)')
            }}
            className="h-8 px-2.5 rounded-[8px] ui-elevated text-xs font-medium ui-text-secondary hover:ui-text-primary flex items-center gap-1 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            MD
          </button>
        </div>

        {onStartBattle ? (
          <button
            type="button"
            disabled={starting}
            onClick={handlePracticeChapter}
            className="h-8 px-3.5 rounded-[9px] ui-btn-accent text-xs font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-45"
          >
            <Play className="w-3.5 h-3.5" />
            {starting ? '备题中...' : '用本章真题开一局'}
          </button>
        ) : onCloseAction ? (
          <button
            type="button"
            onClick={onCloseAction}
            className="h-8 px-4 rounded-[9px] ui-pill-active text-xs font-semibold cursor-pointer"
          >
            返回当前棋局
          </button>
        ) : null}
      </div>
    </div>
  )
}
