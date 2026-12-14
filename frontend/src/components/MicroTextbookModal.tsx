import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  Download,
  Play,
  Printer,
  Video,
  X,
} from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { api } from '../api'
import { ORIGINAL_TEXTBOOK_CARDS } from '../data/v4DemoStore'
import type {
  BattleMode,
  BattleState,
  MicroLectureItem,
  ProblemType,
  VerifyQueueItem,
  WrongNotebookItem,
} from '../types'
import { exportStudyGuideMarkdown, openPrintableA4Guide } from '../utils/studyExport'
import { MathLatex } from './MathLatex'
import { MicroLecturePlayer } from './MicroLecturePlayer'

interface Props {
  initialTopic?: ProblemType
  mode?: BattleMode
  wrongNotebook?: WrongNotebookItem[]
  onClose: () => void
  onStartBattle?: (battle: BattleState) => void
}

export function MicroTextbookModal({
  initialTopic = 'derivative',
  mode = 'challenge',
  wrongNotebook = [],
  onClose,
  onStartBattle,
}: Props) {
  const [activeTopic, setActiveTopic] = useState<ProblemType>(initialTopic)
  const [lectures, setLectures] = useState<MicroLectureItem[]>([])
  const [verifyMap, setVerifyMap] = useState<Record<string, VerifyQueueItem>>({})
  const [starting, setStarting] = useState(false)
  const [toast, setToast] = useState<string | null>(null)

  const activeCard = useMemo(
    () => ORIGINAL_TEXTBOOK_CARDS.find((c) => c.topic === activeTopic) || ORIGINAL_TEXTBOOK_CARDS[0],
    [activeTopic],
  )

  useEffect(() => {
    let mounted = true
    api.getMicroLectures(activeTopic).then((list) => {
      if (mounted) setLectures(list)
    })
    api.getVerifyQueue().then((queue) => {
      if (!mounted) return
      const map: Record<string, VerifyQueueItem> = {}
      queue.forEach((q) => {
        map[q.entryId] = q
      })
      setVerifyMap(map)
    })
    return () => {
      mounted = false
    }
  }, [activeTopic])

  const handlePracticeChapter = async () => {
    if (!onStartBattle) return
    setStarting(true)
    try {
      const battle = await api.startGoalAdventure({
        goalText: activeCard.goalText,
        selectedTypes: [activeCard.topic],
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

  const handlePrintGuide = () => {
    const ok = openPrintableA4Guide(wrongNotebook, verifyMap)
    if (!ok) {
      setToast('浏览器拦截了打印窗口，已自动改为下载 Markdown 讲义。')
      exportStudyGuideMarkdown(wrongNotebook, verifyMap)
    }
  }

  const content = (
    <div
      data-no-rubber="true"
      className="fixed inset-0 z-[85] bg-black/65 backdrop-blur-xs flex items-end md:items-center justify-center p-0 md:p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full md:max-w-3xl max-h-[90dvh] ui-surface rounded-t-2xl md:rounded-2xl flex flex-col overflow-hidden shadow-2xl safe-bottom"
      >
        {/* Top Modal Header */}
        <div className="shrink-0 px-4 py-3.5 md:px-5 border-b border-[var(--border-subtle)] flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <BookOpen className="w-4 h-4 shrink-0" style={{ color: 'var(--accent)' }} />
              <h2 className="text-sm md:text-base font-bold ui-text-primary truncate">原创微教材与双通道微课</h2>
            </div>
            <p className="text-[11px] ui-text-muted mt-0.5 truncate">
              100% 原创编写 · 零盗版教材扫描 · 与 SymPy 验算及个人错题讲义联动
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-[9px] ui-elevated flex items-center justify-center ui-text-secondary hover:ui-text-primary cursor-pointer shrink-0"
            title="关闭微教材"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* 4-Chapter Pill Switcher */}
        <div className="shrink-0 px-4 py-2.5 md:px-5 border-b border-[var(--border-subtle)] flex items-center gap-1.5 overflow-x-auto">
          {ORIGINAL_TEXTBOOK_CARDS.map((card) => {
            const active = card.topic === activeTopic
            return (
              <button
                key={card.id}
                type="button"
                onClick={() => setActiveTopic(card.topic)}
                className={`px-3 py-1.5 rounded-[9px] text-xs font-medium whitespace-nowrap cursor-pointer transition ${
                  active ? 'ui-pill-active' : 'ui-elevated ui-text-secondary hover:ui-text-primary'
                }`}
              >
                {card.chapterNo} · {card.title.split('与')[0]}
              </button>
            )
          })}
        </div>

        {/* Scrollable Textbook & Micro-Lecture Body */}
        <div className="flex-1 overflow-y-auto p-4 md:p-5 space-y-4">
          {toast && (
            <div
              className="px-3 py-2 rounded-[10px] text-xs font-medium"
              style={{ background: 'var(--semantic-warn-soft)', color: 'var(--semantic-warn)' }}
            >
              {toast}
            </div>
          )}

          {/* Core Theorem Bento Card */}
          <div className="rounded-[14px] ui-elevated p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="text-[11px] font-semibold uppercase tracking-wider" style={{ color: 'var(--accent)' }}>
                  第 {activeCard.chapterNo} 章 · {activeCard.theoremName}
                </div>
                <h3 className="text-base md:text-lg font-bold ui-text-primary mt-0.5">{activeCard.title}</h3>
              </div>
              <span
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[6px] text-[11px] font-medium"
                style={{ background: 'var(--semantic-ok-soft)', color: 'var(--semantic-ok)' }}
              >
                <CheckCircle2 className="w-3 h-3" />
                原创知识卡
              </span>
            </div>

            <div className="px-3.5 py-3 rounded-[10px] ui-surface overflow-x-auto ui-text-primary text-sm md:text-base">
              <MathLatex latex={activeCard.formulaLatex} displayMode />
            </div>

            <p className="text-xs md:text-[13px] ui-text-secondary leading-relaxed">
              <span className="font-semibold ui-text-primary">几何 / 物理直觉：</span>
              {activeCard.intuition}
            </p>

            <div className="space-y-1.5 pt-1">
              <div className="text-xs font-semibold ui-text-primary">标准三步破题法</div>
              <ol className="space-y-1 text-xs ui-text-secondary list-decimal list-inside leading-relaxed">
                {activeCard.steps.map((s, idx) => (
                  <li key={idx}>{s}</li>
                ))}
              </ol>
            </div>
          </div>

          {/* Red Trap vs Black Fix Side-by-Side Comparison */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            <div
              className="rounded-[12px] p-3.5 space-y-2"
              style={{ background: 'var(--semantic-err-soft)' }}
            >
              <div className="text-xs font-semibold flex items-center gap-1.5" style={{ color: 'var(--semantic-err)' }}>
                <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                {activeCard.redTrapTitle}
              </div>
              <div className="px-2.5 py-2 rounded-[8px] ui-surface overflow-x-auto ui-text-primary text-xs">
                <MathLatex latex={activeCard.redTrapLatex} displayMode />
              </div>
            </div>

            <div
              className="rounded-[12px] p-3.5 space-y-2"
              style={{ background: 'var(--semantic-ok-soft)' }}
            >
              <div className="text-xs font-semibold flex items-center gap-1.5" style={{ color: 'var(--semantic-ok)' }}>
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                {activeCard.blackFixTitle}
              </div>
              <div className="px-2.5 py-2 rounded-[8px] ui-surface overflow-x-auto ui-text-primary text-xs">
                <MathLatex latex={activeCard.blackFixLatex} displayMode />
              </div>
            </div>
          </div>

          {/* Paired Dual-Channel Micro-Lecture Player */}
          {lectures.length > 0 && (
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <div className="text-xs font-semibold ui-text-primary flex items-center gap-1.5">
                  <Video className="w-3.5 h-3.5" style={{ color: 'var(--accent)' }} />
                  本章配套微课（动态板书 / 教师视频）
                </div>
                <span className="text-[11px] ui-text-muted">支持倍速与语音讲解</span>
              </div>
              <MicroLecturePlayer lecture={lectures[0]} />
            </div>
          )}
        </div>

        {/* Footer Action Bar */}
        <div className="shrink-0 px-4 py-3 md:px-5 border-t border-[var(--border-subtle)] flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={handlePrintGuide}
              className="h-9 px-3 rounded-[9px] ui-surface-interactive text-xs font-medium ui-text-primary flex items-center gap-1.5 cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5 ui-text-secondary" />
              导出 A4 打印讲义
            </button>
            <button
              type="button"
              onClick={() => {
                exportStudyGuideMarkdown(wrongNotebook, verifyMap)
                setToast('已下载个人错题微讲义 (.md)')
              }}
              className="h-9 px-3 rounded-[9px] ui-elevated text-xs font-medium ui-text-secondary hover:ui-text-primary flex items-center gap-1.5 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              Markdown
            </button>
          </div>

          {onStartBattle ? (
            <button
              type="button"
              disabled={starting}
              onClick={handlePracticeChapter}
              className="h-9 px-4 rounded-[9px] ui-btn-accent text-xs font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-45"
            >
              <Play className="w-3.5 h-3.5" />
              {starting ? 'SymPy 备题中...' : '用本章真题开一局'}
            </button>
          ) : (
            <button
              type="button"
              onClick={onClose}
              className="h-9 px-4 rounded-[9px] ui-pill-active text-xs font-semibold cursor-pointer"
            >
              返回当前棋局
            </button>
          )}
        </div>
      </div>
    </div>
  )

  return typeof document !== 'undefined' ? createPortal(content, document.body) : content
}
