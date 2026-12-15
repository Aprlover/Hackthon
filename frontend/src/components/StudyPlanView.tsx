import {
  BookMarked,
  Calendar,
  Check,
  FileText,
  Play,
  Sparkles,
  Trash2,
} from 'lucide-react'
import { useMemo, useState } from 'react'
import { api } from '../api'
import { ORIGINAL_TEXTBOOK_CARDS } from '../data/v4DemoStore'
import type {
  BattleMode,
  BattleState,
  ProblemType,
  ProfileSummary,
  WrongNotebookItem,
} from '../types'
import {
  type ArchivedNoteRecord,
  deleteArchivedNote,
  loadArchivedNotes,
  loadStudyPlan,
  saveStudyPlan,
  type StudyPlanConfig,
} from '../utils/v5LearningStore'
import { MathLatex } from './MathLatex'

interface Props {
  profile: ProfileSummary | null
  wrongNotebook: WrongNotebookItem[]
  mode: BattleMode
  onOpenTextbookTopic: (topic: ProblemType) => void
  onStartBattle: (battle: BattleState) => void
}

export function StudyPlanView({
  profile,
  wrongNotebook,
  mode,
  onOpenTextbookTopic,
  onStartBattle,
}: Props) {
  const [plan, setPlan] = useState<StudyPlanConfig>(() => loadStudyPlan())
  const [notes, setNotes] = useState<ArchivedNoteRecord[]>(() => loadArchivedNotes())
  const [editingPlan, setEditingPlan] = useState(false)
  const [launchingKey, setLaunchingKey] = useState<string | null>(null)
  const [err, setErr] = useState<string | null>(null)

  const daysLeft = useMemo(() => {
    const target = Date.parse(`${plan.examDate}T23:59:59`)
    if (Number.isNaN(target)) return 14
    return Math.max(0, Math.ceil((target - Date.now()) / (1000 * 60 * 60 * 24)))
  }, [plan.examDate])

  const redCountByTopic = useMemo(() => {
    const map: Partial<Record<ProblemType, number>> = {}
    wrongNotebook.forEach((w) => {
      if (w.redMark) map[w.problemType] = (map[w.problemType] || 0) + 1
    })
    return map
  }, [wrongNotebook])

  const solvedByTopic = profile?.specimenCabinet || {}

  const updatePlan = (patch: Partial<StudyPlanConfig>) => {
    const next = saveStudyPlan({ ...plan, ...patch })
    setPlan(next)
  }

  const toggleChapterDone = (topic: ProblemType) => {
    const exists = plan.checkedChapters.includes(topic)
    updatePlan({
      checkedChapters: exists
        ? plan.checkedChapters.filter((t) => t !== topic)
        : [...plan.checkedChapters, topic],
    })
  }

  const handleStartTopicReview = async (topic: ProblemType, goalText: string) => {
    setLaunchingKey(topic)
    setErr(null)
    try {
      const battle = await api.startGoalAdventure({
        goalText,
        selectedTypes: [topic],
        availableMinutes: 15,
        mode,
      })
      onStartBattle(battle)
    } catch (e) {
      setErr(e instanceof Error ? e.message : '启动复习棋局失败')
    } finally {
      setLaunchingKey(null)
    }
  }

  const handleStartNoteBattle = async (note: ArchivedNoteRecord) => {
    if (note.suggestedProblems.length === 0) return
    setLaunchingKey(note.id)
    setErr(null)
    try {
      const battle = await api.startCustomBattle({
        title: `笔记复盘 · ${note.title.slice(0, 16)}`,
        sourceType: 'goal_adventure',
        mode,
        sortByDifficulty: true,
        goalText: note.title,
        problems: note.suggestedProblems,
      })
      onStartBattle(battle)
    } catch (e) {
      setErr(e instanceof Error ? e.message : '用笔记题启动棋局失败')
    } finally {
      setLaunchingKey(null)
    }
  }

  const completedCount = ORIGINAL_TEXTBOOK_CARDS.filter(
    (c) => plan.checkedChapters.includes(c.topic) || ((solvedByTopic[c.topic] || 0) >= 2 && !(redCountByTopic[c.topic] || 0)),
  ).length

  return (
    <div data-no-rubber="true" className="flex-1 min-h-0 overflow-y-auto no-scrollbar space-y-3 pb-1">
      {err && (
        <div
          className="px-3 py-2 rounded-[10px] text-xs font-medium"
          style={{ background: 'var(--semantic-err-soft)', color: 'var(--semantic-err)' }}
        >
          {err}
        </div>
      )}

      {/* Exam Countdown & Daily Target Header Card */}
      <div className="ui-hero-surface rounded-[16px] p-4 space-y-3">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold" style={{ color: 'var(--accent)' }}>
              <Calendar className="w-3.5 h-3.5" />
              课程复习计划 · 进度打卡
            </div>
            <div className="text-sm font-bold ui-text-primary mt-0.5 truncate">{plan.examName}</div>
          </div>
          <button
            type="button"
            onClick={() => setEditingPlan((v) => !v)}
            className="px-2.5 py-1 rounded-[8px] ui-elevated text-[11px] font-medium ui-text-secondary hover:ui-text-primary cursor-pointer shrink-0"
          >
            {editingPlan ? '完成' : '设置目标'}
          </button>
        </div>

        <div className="grid grid-cols-3 gap-2 text-center tabular-nums">
          <div className="rounded-[10px] ui-elevated p-2">
            <div className="text-[10px] ui-text-muted">距考试</div>
            <div className="text-base font-bold" style={{ color: 'var(--accent)' }}>
              {daysLeft} 天
            </div>
          </div>
          <div className="rounded-[10px] ui-elevated p-2">
            <div className="text-[10px] ui-text-muted">每日目标</div>
            <div className="text-base font-bold ui-text-primary">{plan.dailyGoal} 题</div>
          </div>
          <div className="rounded-[10px] ui-elevated p-2">
            <div className="text-[10px] ui-text-muted">章节进度</div>
            <div className="text-base font-bold" style={{ color: 'var(--semantic-ok)' }}>
              {completedCount}/{ORIGINAL_TEXTBOOK_CARDS.length}
            </div>
          </div>
        </div>

        {editingPlan && (
          <div className="pt-2 border-t border-[var(--border-subtle)] space-y-2 text-xs">
            <input
              type="text"
              value={plan.examName}
              onChange={(e) => updatePlan({ examName: e.target.value })}
              placeholder="目标测验名称"
              className="w-full px-2.5 py-1.5 rounded-[8px] ui-input text-[16px] md:text-xs"
            />
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="flex items-center gap-1.5 ui-text-secondary">
                <span>目标日期</span>
                <input
                  type="date"
                  value={plan.examDate}
                  onChange={(e) => updatePlan({ examDate: e.target.value })}
                  className="px-2 py-1 rounded-[7px] ui-input text-xs"
                />
              </label>
              <div className="flex items-center gap-1">
                <span className="ui-text-muted text-[11px]">每日</span>
                {[3, 5, 8].map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => updatePlan({ dailyGoal: n })}
                    className={`px-2 py-1 rounded-[7px] text-[11px] font-semibold cursor-pointer tabular-nums ${
                      plan.dailyGoal === n ? 'ui-pill-active' : 'ui-elevated ui-text-secondary'
                    }`}
                  >
                    {n}题
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* 7-Chapter Course Progress & Smart Priority Checklist */}
      <div className="space-y-2">
        <div className="flex items-center justify-between px-0.5 text-xs">
          <span className="font-semibold ui-text-secondary">7 章课程进度与优先复习队列</span>
          <span className="text-[11px] ui-text-muted">红印优先巩固</span>
        </div>

        <div className="space-y-2">
          {ORIGINAL_TEXTBOOK_CARDS.map((card) => {
            const reds = redCountByTopic[card.topic] || 0
            const solved = solvedByTopic[card.topic] || 0
            const manualDone = plan.checkedChapters.includes(card.topic)
            const status = reds > 0 ? 'urgent' : manualDone || solved >= 2 ? 'done' : 'todo'
            return (
              <div key={card.id} className="ui-surface rounded-[14px] p-3 flex items-center justify-between gap-2.5 text-xs">
                <div className="flex items-start gap-2.5 min-w-0 flex-1">
                  <button
                    type="button"
                    onClick={() => toggleChapterDone(card.topic)}
                    aria-label={`标记第 ${card.chapterNo} 章完成状态`}
                    className="w-5 h-5 mt-0.5 rounded-[6px] border flex items-center justify-center shrink-0 cursor-pointer transition"
                    style={
                      manualDone || status === 'done'
                        ? { background: 'var(--semantic-ok)', borderColor: 'var(--semantic-ok)', color: '#ffffff' }
                        : { borderColor: 'var(--border-strong)', background: 'var(--bg-elevated)' }
                    }
                  >
                    {(manualDone || status === 'done') && <Check className="w-3.5 h-3.5" strokeWidth={2.5} />}
                  </button>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="font-semibold ui-text-primary truncate">
                        {card.chapterNo} · {card.title}
                      </span>
                      {reds > 0 && (
                        <span
                          className="px-1.5 py-0.2 rounded-[5px] text-[10px] font-semibold tabular-nums shrink-0"
                          style={{ background: 'var(--semantic-err-soft)', color: 'var(--semantic-err)' }}
                        >
                          {reds} 红印待清
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] ui-text-muted mt-0.5 tabular-nums">
                      已攻克 {solved} 题 · {reds > 0 ? '建议今日优先巩固' : status === 'done' ? '阶段已达标' : '待展开专项'}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => onOpenTextbookTopic(card.topic)}
                    className="h-7 px-2 rounded-[7px] ui-elevated text-[11px] ui-text-secondary hover:ui-text-primary cursor-pointer"
                    title="打开本章微教材"
                  >
                    <BookMarked className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={launchingKey === card.topic}
                    onClick={() => void handleStartTopicReview(card.topic, card.goalText)}
                    className="h-7 px-2.5 rounded-[7px] text-[11px] font-semibold cursor-pointer flex items-center gap-1 disabled:opacity-45"
                    style={
                      reds > 0
                        ? { background: 'var(--accent)', color: '#ffffff' }
                        : { background: 'var(--accent-soft)', color: 'var(--accent)' }
                    }
                  >
                    <Play className="w-3 h-3" />
                    {launchingKey === card.topic ? '备题' : '巩固'}
                  </button>
                </div>
              </div>
            )
          })}
        </div>
      </div>

      {/* Archived Personal Blackboard / Notes Knowledge Cards */}
      <div className="space-y-2 pt-1">
        <div className="flex items-center justify-between px-0.5 text-xs">
          <span className="font-semibold ui-text-secondary flex items-center gap-1.5">
            <FileText className="w-3.5 h-3.5" style={{ color: 'var(--accent)' }} />
            已归档课堂笔记卡（{notes.length}）
          </span>
          <span className="text-[11px] ui-text-muted">已接入课程问答检索</span>
        </div>

        {notes.length === 0 ? (
          <div className="ui-surface rounded-[14px] p-4 text-center text-xs ui-text-muted leading-relaxed">
            在首页「上传作业照片 → 拍自有笔记/板书」提炼知识卡后，会自动持久归档到这里，不再阅后即焚。
          </div>
        ) : (
          <div className="space-y-2">
            {notes.map((note) => (
              <div key={note.id} className="ui-surface rounded-[14px] p-3.5 space-y-2 text-xs">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-bold ui-text-primary truncate">{note.title}</div>
                    <div className="text-[10px] ui-text-muted mt-0.5">
                      归档于 {note.createdAt} · {note.keyPoints.length} 条要点 · {note.suggestedProblems.length} 道验算题
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setNotes(deleteArchivedNote(note.id))}
                    className="p-1 rounded-[7px] ui-text-muted hover:text-rose-500 cursor-pointer shrink-0"
                    title="删除该笔记卡"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="space-y-1.5">
                  {note.keyPoints.slice(0, 3).map((kp, i) => (
                    <div key={i} className="px-2.5 py-2 rounded-[9px] ui-elevated space-y-1">
                      <div className="font-semibold ui-text-primary text-[11px]">{kp.heading}</div>
                      {kp.formulaLatex && (
                        <div className="overflow-x-auto no-scrollbar ui-text-primary">
                          <MathLatex latex={kp.formulaLatex} />
                        </div>
                      )}
                      <div className="text-[11px] ui-text-secondary leading-snug">{kp.summary}</div>
                    </div>
                  ))}
                </div>

                {note.suggestedProblems.length > 0 && (
                  <div className="flex items-center justify-between gap-2 pt-1">
                    <span className="text-[10px] ui-text-muted truncate">{note.notice}</span>
                    <button
                      type="button"
                      disabled={launchingKey === note.id}
                      onClick={() => void handleStartNoteBattle(note)}
                      className="h-7 px-2.5 rounded-[7px] ui-btn-accent text-[11px] font-semibold flex items-center gap-1 cursor-pointer shrink-0 disabled:opacity-45"
                    >
                      <Sparkles className="w-3 h-3" />
                      {launchingKey === note.id ? '开局中' : '重刷笔记题'}
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
