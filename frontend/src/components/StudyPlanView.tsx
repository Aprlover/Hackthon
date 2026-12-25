import {
  BellRing,
  BookMarked,
  Calendar,
  CalendarPlus,
  Check,
  Edit3,
  FileText,
  Flame,
  Play,
  Plus,
  Sparkles,
  Target,
  Trash2,
  X,
} from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { api } from '../api'
import { AXIOMVERSE_DOMAINS } from '../data/axiomverseDomains'
import { ORIGINAL_TEXTBOOK_CARDS } from '../data/v4DemoStore'
import type {
  BattleMode,
  BattleState,
  ProblemType,
  ProfileSummary,
  WrongNotebookItem,
} from '../types'
import { recordAchievementEvent } from '../utils/achievementStore'
import {
  addExamGoal,
  buildTodayMustDoQueue,
  computeExamCountdown,
  deleteExamGoal,
  getCheckInSummary,
  loadExamGoals,
  performDailyCheckIn,
  updateExamGoal,
  type ExamGoalItem,
  type TodayMustDoItem,
} from '../utils/examGoalStore'
import { gameSfx } from '../utils/miniGameAudio'
import { exportStudyRemindersIcs, loadReminderSettings } from '../utils/reminderStore'
import {
  deleteArchivedNote,
  loadArchivedNotes,
  loadStudyPlan,
  saveStudyPlan,
  type ArchivedNoteRecord,
  type MiniGameWorldId,
  type StudyPlanConfig,
} from '../utils/v5LearningStore'
import { MathLatex } from './MathLatex'
import { RichMathText } from './RichMathText'

interface Props {
  profile: ProfileSummary | null
  wrongNotebook: WrongNotebookItem[]
  mode: BattleMode
  versionNonce?: number
  onOpenTextbookTopic: (topic: ProblemType) => void
  onOpenDisciplineArcade?: (worldId: MiniGameWorldId) => void
  onOpenCoursewareStudio?: () => void
  onOpenReminderCenter?: () => void
  onStartBattle: (battle: BattleState) => void
  onDataChanged?: () => void
}

function toLocalDateStr(d = new Date()): string {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

export function StudyPlanView({
  profile,
  wrongNotebook,
  mode,
  versionNonce = 0,
  onOpenTextbookTopic,
  onOpenDisciplineArcade,
  onOpenCoursewareStudio,
  onOpenReminderCenter,
  onStartBattle,
  onDataChanged,
}: Props) {
  const [plan, setPlan] = useState<StudyPlanConfig>(() => loadStudyPlan())
  const [goals, setGoals] = useState<ExamGoalItem[]>(() => loadExamGoals())
  const [checkIn, setCheckIn] = useState(() => getCheckInSummary())
  const [notes, setNotes] = useState<ArchivedNoteRecord[]>(() => loadArchivedNotes())
  const [showAddGoal, setShowAddGoal] = useState(false)
  const [editingGoalId, setEditingGoalId] = useState<string | null>(null)
  const [launchingKey, setLaunchingKey] = useState<string | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const [toast, setToast] = useState<string | null>(null)

  // New / Edit Exam Goal Form State
  const [newWorldId, setNewWorldId] = useState<string>('axiom')
  const [customSubj, setCustomSubj] = useState('')
  const [newExamName, setNewExamName] = useState('')
  const [newDate, setNewDate] = useState(() => toLocalDateStr(new Date(Date.now() + 14 * 86400000)))
  const [newTime, setNewTime] = useState('09:00')
  const [newTargetScore, setNewTargetScore] = useState('90+ / A')
  const [newDailyMin, setNewDailyMin] = useState(45)
  const [newWeakText, setNewWeakText] = useState('')

  // Refresh local caches whenever courseware is archived or caches are cleared!
  useEffect(() => {
    if (versionNonce === 0) return
    setPlan(loadStudyPlan())
    setGoals(loadExamGoals())
    setCheckIn(getCheckInSummary())
    setNotes(loadArchivedNotes())
  }, [versionNonce])

  const showNotice = (msg: string) => {
    setToast(msg)
    window.setTimeout(() => setToast((cur) => (cur === msg ? null : cur)), 2800)
  }

  const redCountByTopic = useMemo(() => {
    const map: Partial<Record<ProblemType, number>> = {}
    wrongNotebook.forEach((w) => {
      if (w.redMark) map[w.problemType] = (map[w.problemType] || 0) + 1
    })
    return map
  }, [wrongNotebook])

  const solvedByTopic = profile?.specimenCabinet || {}

  const mustDoList = useMemo(
    () => buildTodayMustDoQueue(goals, wrongNotebook, undefined, notes),
    [goals, wrongNotebook, notes],
  )

  const nearest = useMemo(() => {
    if (goals.length === 0) return null
    const enriched = goals.map((g) => ({ goal: g, info: computeExamCountdown(g.examDateTime) }))
    const upcoming = enriched.filter((x) => !x.info.isPast).sort((a, b) => a.info.totalMsLeft - b.info.totalMsLeft)
    return upcoming[0] || enriched[0]
  }, [goals])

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

  const handleDailyCheckIn = () => {
    const res = performDailyCheckIn()
    setCheckIn(res)
    recordAchievementEvent('checkin_streak', res.currentStreak, 'set')
    gameSfx.playStepClear()
    showNotice(
      res.isNewToday
        ? `🔥 今日备考打卡成功！当前已连续坚持 ${res.currentStreak} 天！`
        : `今天已完成打卡（连续 ${res.currentStreak} 天），继续保持好节奏！`,
    )
    onDataChanged?.()
  }

  const handleEditGoal = (g: ExamGoalItem) => {
    const [datePart, timePart] = (g.examDateTime || '').split('T')
    setEditingGoalId(g.id)
    const isBuiltIn = AXIOMVERSE_DOMAINS.some((d) => d.worldId === g.worldId)
    setNewWorldId(isBuiltIn ? g.worldId : 'custom')
    setCustomSubj(isBuiltIn ? '' : g.subject)
    setNewExamName(g.examName)
    setNewDate(datePart || toLocalDateStr(new Date(Date.now() + 14 * 86400000)))
    setNewTime(timePart?.slice(0, 5) || '09:00')
    setNewTargetScore(g.targetScore)
    setNewDailyMin(g.dailyMinutes)
    setNewWeakText(g.weakPoints.join(', '))
    setShowAddGoal(true)
  }

  const handleAddGoalSubmit = () => {
    const dom = AXIOMVERSE_DOMAINS.find((d) => d.worldId === newWorldId)
    const subject = newWorldId === 'custom' ? customSubj.trim() || '自定义学科' : dom?.subject || '数学'
    const name = newExamName.trim() || `${subject}阶段测验 / 期末考试`
    const weakPoints = newWeakText
      .split(/[,，、;\s]+/)
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 6)

    const next = editingGoalId
      ? updateExamGoal(editingGoalId, {
          worldId: newWorldId,
          subject,
          examName: name.slice(0, 34),
          examDateTime: `${newDate}T${newTime || '09:00'}`,
          targetScore: newTargetScore.trim() || '90+ / A',
          dailyMinutes: newDailyMin,
          weakPoints,
        })
      : addExamGoal({
          worldId: newWorldId,
          subject,
          examName: name.slice(0, 34),
          examDateTime: `${newDate}T${newTime || '09:00'}`,
          targetScore: newTargetScore.trim() || '90+ / A',
          dailyMinutes: newDailyMin,
          weakPoints,
        })
    const wasEdit = Boolean(editingGoalId)
    setGoals(next)
    setShowAddGoal(false)
    setEditingGoalId(null)
    setNewExamName('')
    setNewWeakText('')
    const distinctSubjects = new Set(next.map((g) => g.subject)).size
    recordAchievementEvent('exam_goals_count', Math.max(1, distinctSubjects), 'set')
    gameSfx.playStepClear()
    showNotice(
      wasEdit
        ? `✅ 已更新「${subject} · ${name}」备考时间与目标配置！`
        : `✅ 已添加「${subject} · ${name}」备考目标并自动生成三阶段复习策略！`,
    )
    onDataChanged?.()
  }

  const handleDeleteGoal = (id: string) => {
    const next = deleteExamGoal(id)
    setGoals(next)
    onDataChanged?.()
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
      setErr(e instanceof Error ? e.message : '启动复习棋局失败（如后端离线，可先使用微教材与跨学科实验）')
    } finally {
      setLaunchingKey(null)
    }
  }

  const handleRunMustDo = (item: TodayMustDoItem) => {
    if (item.actionKind === 'ebbinghaus_battle' || item.actionKind === 'math_chapter') {
      void handleStartTopicReview(item.topic || 'derivative', item.title)
    } else if (item.actionKind === 'discipline_arcade' && item.worldId && onOpenDisciplineArcade) {
      onOpenDisciplineArcade(item.worldId as MiniGameWorldId)
    } else if (item.actionKind === 'courseware_review' && onOpenCoursewareStudio) {
      onOpenCoursewareStudio()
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
    <div data-no-rubber="true" className="flex-1 min-h-0 overflow-y-auto no-scrollbar space-y-3 pb-2">
      {toast && (
        <div
          className="px-3 py-2 rounded-[10px] text-xs font-semibold"
          style={{ background: 'var(--semantic-ok-soft)', color: 'var(--semantic-ok)' }}
        >
          {toast}
        </div>
      )}

      {err && (
        <div
          className="px-3 py-2 rounded-[10px] text-xs font-medium"
          style={{ background: 'var(--semantic-err-soft)', color: 'var(--semantic-err)' }}
        >
          {err}
        </div>
      )}

      {/* Nearest Exam Countdown Hero + 3-Phase Strategy + Daily Check-In Streak */}
      <div className="ui-hero-surface rounded-[16px] p-4 space-y-3">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold" style={{ color: 'var(--accent)' }}>
              <Target className="w-3.5 h-3.5" />
              多学科备考与冲刺引擎
            </div>
            <div className="text-sm font-bold ui-text-primary mt-0.5 truncate">
              {nearest ? `${nearest.goal.subject} · ${nearest.goal.examName}` : '尚未设置考试目标'}
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={handleDailyCheckIn}
              className="h-8 px-2.5 rounded-[9px] text-[11px] font-bold flex items-center gap-1 cursor-pointer transition active:scale-95"
              style={
                checkIn.checkedToday
                  ? { background: 'var(--semantic-ok-soft)', color: 'var(--semantic-ok)' }
                  : { background: 'var(--accent)', color: 'var(--accent-fg)' }
              }
            >
              <Flame className="w-3.5 h-3.5" />
              <span>{checkIn.checkedToday ? `已打卡 ${checkIn.currentStreak}天` : '今日打卡'}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setEditingGoalId(null)
                setNewExamName('')
                setNewWeakText('')
                setShowAddGoal((v) => !v)
              }}
              className="h-8 px-2.5 rounded-[9px] ui-elevated text-[11px] font-bold ui-text-primary flex items-center gap-1 cursor-pointer border border-[var(--border-subtle)]"
            >
              <Plus className="w-3.5 h-3.5" style={{ color: 'var(--accent)' }} />
              <span>加目标</span>
            </button>
          </div>
        </div>

        {nearest && (
          <>
            <div className="grid grid-cols-3 gap-2 text-center tabular-nums">
              <div className="rounded-[10px] ui-elevated p-2">
                <div className="text-[10px] ui-text-muted">最近倒计时</div>
                <div className="text-base font-bold" style={{ color: nearest.info.phaseColor }}>
                  {nearest.info.isPast ? '已开考' : `${nearest.info.daysLeft}天${nearest.info.hoursLeft}时`}
                </div>
              </div>
              <div className="rounded-[10px] ui-elevated p-2">
                <div className="text-[10px] ui-text-muted">当前备考阶段</div>
                <div className="text-xs font-bold mt-1" style={{ color: nearest.info.phaseColor }}>
                  {nearest.info.phaseLabel}
                </div>
              </div>
              <div className="rounded-[10px] ui-elevated p-2">
                <div className="text-[10px] ui-text-muted">连续打卡</div>
                <div className="text-base font-bold" style={{ color: 'var(--semantic-ok)' }}>
                  {checkIn.currentStreak} 天
                </div>
              </div>
            </div>

            <div
              className="rounded-[10px] px-3 py-2 text-[11px] leading-relaxed border"
              style={{
                background: `${nearest.info.phaseColor}14`,
                borderColor: `${nearest.info.phaseColor}44`,
              }}
            >
              <strong style={{ color: nearest.info.phaseColor }}>{nearest.info.phaseLabel}策略：</strong>
              <span className="ui-text-primary">{nearest.info.phaseTip}</span>
            </div>
          </>
        )}

        {/* Quick Reminder & Calendar Sync Strip */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-[var(--border-subtle)]">
          <button
            type="button"
            onClick={() => onOpenReminderCenter?.()}
            className="h-7 px-2.5 rounded-[8px] ui-elevated text-[11px] font-semibold ui-text-primary flex items-center gap-1 cursor-pointer"
          >
            <BellRing className="w-3.5 h-3.5" style={{ color: 'var(--accent)' }} />
            学习通知与提醒设置
          </button>
          <button
            type="button"
            onClick={() => {
              const fn = exportStudyRemindersIcs(goals, loadReminderSettings().dailyTime)
              recordAchievementEvent('reminder_armed', 1, 'set')
              showNotice(`✅ 已导出含提前15分钟闹钟的日历文件：${fn}`)
            }}
            className="h-7 px-2.5 rounded-[8px] ui-elevated text-[11px] font-semibold ui-text-secondary hover:ui-text-primary flex items-center gap-1 cursor-pointer"
          >
            <CalendarPlus className="w-3.5 h-3.5" style={{ color: 'var(--accent)' }} />
            一键导出 .ics 考试日历
          </button>
        </div>

        {/* Add Multi-Subject Exam Goal Form */}
        {showAddGoal && (
          <div className="pt-3 border-t border-[var(--border-subtle)] space-y-2.5 text-xs">
            <div className="flex items-center justify-between">
              <span className="font-bold ui-text-primary">
                {editingGoalId ? '编辑考试目标与时间' : '新增考试目标与精确时间'}
              </span>
              <button
                type="button"
                onClick={() => {
                  setShowAddGoal(false)
                  setEditingGoalId(null)
                }}
                className="p-1 ui-text-muted hover:ui-text-primary cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
              {AXIOMVERSE_DOMAINS.map((d) => (
                <button
                  key={d.worldId}
                  type="button"
                  onClick={() => setNewWorldId(d.worldId)}
                  className={`px-2.5 py-1 rounded-full text-[11px] font-semibold whitespace-nowrap cursor-pointer border ${
                    newWorldId === d.worldId
                      ? 'text-white border-transparent'
                      : 'ui-text-secondary border-[var(--border-subtle)]'
                  }`}
                  style={newWorldId === d.worldId ? { background: d.accent } : { background: 'var(--bg-elevated)' }}
                >
                  {d.subject}
                </button>
              ))}
              <button
                type="button"
                onClick={() => setNewWorldId('custom')}
                className={`px-2.5 py-1 rounded-full text-[11px] font-semibold whitespace-nowrap cursor-pointer border ${
                  newWorldId === 'custom'
                    ? 'text-white border-transparent'
                    : 'ui-text-secondary border-[var(--border-subtle)]'
                }`}
                style={newWorldId === 'custom' ? { background: 'var(--relic)' } : { background: 'var(--bg-elevated)' }}
              >
                + 其他学科
              </button>
            </div>

            {newWorldId === 'custom' && (
              <input
                type="text"
                value={customSubj}
                onChange={(e) => setCustomSubj(e.target.value)}
                placeholder="输入自定义学科名，如：线性代数 / 概率论 / 经济学"
                className="w-full px-2.5 py-1.5 rounded-[8px] ui-input text-xs"
              />
            )}

            <input
              type="text"
              value={newExamName}
              onChange={(e) => setNewExamName(e.target.value)}
              placeholder="考试名称，如：分析化学期末实验考核 / 大学物理期中"
              className="w-full px-2.5 py-1.5 rounded-[8px] ui-input text-xs"
            />

            <div className="grid grid-cols-2 gap-2">
              <label className="space-y-1">
                <span className="text-[10.5px] ui-text-muted">考试日期</span>
                <input
                  type="date"
                  value={newDate}
                  onChange={(e) => setNewDate(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-[8px] ui-input text-xs"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[10.5px] ui-text-muted">开考时间</span>
                <input
                  type="time"
                  value={newTime}
                  onChange={(e) => setNewTime(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-[8px] ui-input text-xs"
                />
              </label>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <label className="space-y-1">
                <span className="text-[10.5px] ui-text-muted">目标成绩 / 等级</span>
                <input
                  type="text"
                  value={newTargetScore}
                  onChange={(e) => setNewTargetScore(e.target.value)}
                  placeholder="如：92分 / 满绩4.0"
                  className="w-full px-2.5 py-1.5 rounded-[8px] ui-input text-xs"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[10.5px] ui-text-muted">每日投入（分钟）</span>
                <input
                  type="number"
                  min={10}
                  max={240}
                  value={newDailyMin}
                  onChange={(e) => setNewDailyMin(Math.max(10, Number(e.target.value) || 30))}
                  className="w-full px-2.5 py-1.5 rounded-[8px] ui-input text-xs font-mono"
                />
              </label>
            </div>

            <input
              type="text"
              value={newWeakText}
              onChange={(e) => setNewWeakText(e.target.value)}
              placeholder="薄弱考点（逗号分隔），如：酸碱滴定误差, 弯月面读数"
              className="w-full px-2.5 py-1.5 rounded-[8px] ui-input text-xs"
            />

            <button
              type="button"
              onClick={handleAddGoalSubmit}
              className="w-full h-9 rounded-[10px] ui-btn-accent font-bold text-xs cursor-pointer"
            >
              {editingGoalId ? '保存修改后的备考目标' : '提交目标并加入备考倒计时'}
            </button>
          </div>
        )}
      </div>

      {/* Multi-Subject Exam Goals List */}
      {goals.length > 0 && (
        <div className="space-y-2">
          <div className="flex items-center justify-between px-0.5 text-xs">
            <span className="font-semibold ui-text-secondary flex items-center gap-1.5">
              <Calendar className="w-3.5 h-3.5" style={{ color: 'var(--accent)' }} />
              已提交考试倒计时（{goals.length} 门）
            </span>
            <span className="text-[10.5px] ui-text-muted">按开考时间自动排序</span>
          </div>
          <div className="space-y-2">
            {goals.map((g) => {
              const cd = computeExamCountdown(g.examDateTime)
              return (
                <div key={g.id} className="ui-surface rounded-[14px] p-3 flex items-start justify-between gap-2 text-xs">
                  <div className="min-w-0 space-y-1">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span
                        className="px-1.5 py-0.5 rounded text-[10px] font-bold text-white shrink-0"
                        style={{ background: cd.phaseColor }}
                      >
                        {g.subject} · {cd.phaseLabel}
                      </span>
                      <span className="font-bold ui-text-primary truncate">{g.examName}</span>
                    </div>
                    <div className="text-[11px] ui-text-secondary tabular-nums">
                      时间：{g.examDateTime.replace('T', ' ')} · 目标 <strong>{g.targetScore}</strong> · 日均 {g.dailyMinutes} 分钟
                    </div>
                    {g.weakPoints.length > 0 && (
                      <div className="flex flex-wrap gap-1">
                        {g.weakPoints.map((wp) => (
                          <span
                            key={wp}
                            className="px-1.5 py-0.2 rounded text-[10px] ui-elevated ui-text-muted"
                          >
                            薄弱：{wp}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                  <div className="flex flex-col items-end gap-1.5 shrink-0">
                    <span className="text-xs font-black tabular-nums" style={{ color: cd.phaseColor }}>
                      {cd.isPast ? '已到期' : `剩 ${cd.daysLeft} 天`}
                    </span>
                    <div className="flex items-center gap-0.5">
                      <button
                        type="button"
                        onClick={() => handleEditGoal(g)}
                        className="p-1 rounded ui-text-muted hover:ui-text-primary cursor-pointer"
                        aria-label="编辑考试目标"
                        title="编辑时间与目标"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteGoal(g.id)}
                        className="p-1 rounded ui-text-muted hover:text-rose-500 cursor-pointer"
                        aria-label="删除考试目标"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      )}

      {/* Dynamic "Today's Must-Do Review Queue" */}
      {mustDoList.length > 0 && (
        <div className="space-y-2">
          <div className="flex items-center justify-between px-0.5 text-xs">
            <span className="font-semibold ui-text-secondary flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5" style={{ color: 'var(--relic)' }} />
              今日必做复习清单（融合遗忘曲线 + 实验 + 课件）
            </span>
          </div>
          <div className="space-y-2">
            {mustDoList.map((item) => {
              const badgeStyle =
                item.priority === 'urgent'
                  ? { background: 'var(--semantic-err-soft)', color: 'var(--semantic-err)' }
                  : item.priority === 'high'
                    ? { background: 'var(--semantic-warn-soft)', color: 'var(--semantic-warn)' }
                    : { background: 'var(--accent-soft)', color: 'var(--accent)' }
              return (
                <div
                  key={item.id}
                  className="ui-surface rounded-[14px] p-3 flex items-center justify-between gap-2.5 text-xs"
                >
                  <div className="min-w-0 space-y-0.5">
                    <span className="inline-block px-1.5 py-0.2 rounded text-[10px] font-bold" style={badgeStyle}>
                      {item.badge}
                    </span>
                    <div className="font-bold ui-text-primary leading-snug">{item.title}</div>
                    <div className="text-[10.5px] ui-text-muted line-clamp-1">{item.subtitle}</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleRunMustDo(item)}
                    className="h-8 px-3 rounded-[9px] ui-btn-accent text-[11px] font-bold shrink-0 cursor-pointer"
                  >
                    {item.actionLabel}
                  </button>
                </div>
              )
            })}
          </div>
        </div>
      )}

      {/* 7-Chapter Calculus Progress Checklist */}
      <div className="space-y-2 pt-1">
        <div className="flex items-center justify-between px-0.5 text-xs">
          <span className="font-semibold ui-text-secondary">
            高等数学 7 章进度（{completedCount}/{ORIGINAL_TEXTBOOK_CARDS.length}）
          </span>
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
                        ? { background: 'var(--accent)', color: 'var(--accent-fg)' }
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

      {/* Archived Courseware & Personal Blackboard Notes */}
      <div className="space-y-2 pt-1">
        <div className="flex items-center justify-between px-0.5 text-xs">
          <span className="font-semibold ui-text-secondary flex items-center gap-1.5">
            <FileText className="w-3.5 h-3.5" style={{ color: 'var(--accent)' }} />
            已归档课件大白话 & 笔记卡（{notes.length}）
          </span>
          {onOpenCoursewareStudio && (
            <button
              type="button"
              onClick={onOpenCoursewareStudio}
              className="text-[11px] font-semibold cursor-pointer hover:underline"
              style={{ color: 'var(--accent)' }}
            >
              + 上传新课件总结
            </button>
          )}
        </div>

        {notes.length === 0 ? (
          <div className="ui-surface rounded-[14px] p-4 text-center text-xs ui-text-muted leading-relaxed">
            上传 PPTX / PDF / DOCX 课件或拍自有板书提炼大白话知识卡后，会自动持久归档到这里并接入课程问答检索。
          </div>
        ) : (
          <div className="space-y-2">
            {notes.map((note) => (
              <div key={note.id} className="ui-surface rounded-[14px] p-3.5 space-y-2 text-xs">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-bold ui-text-primary truncate">{note.title}</div>
                    <div className="text-[10px] ui-text-muted mt-0.5">
                      归档于 {note.createdAt} · {note.keyPoints.length} 条要点
                      {note.suggestedProblems.length > 0 ? ` · ${note.suggestedProblems.length} 道验算题` : ''}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setNotes(deleteArchivedNote(note.id))}
                    className="p-1 rounded-[7px] ui-text-muted hover:text-rose-500 cursor-pointer shrink-0"
                    title="删除该归档卡"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="space-y-1.5">
                  {note.keyPoints.slice(0, 3).map((kp, i) => (
                    <div key={i} className="px-2.5 py-2 rounded-[9px] ui-elevated space-y-1">
                      <div className="font-semibold ui-text-primary text-[11px]"><RichMathText text={kp.heading} /></div>
                      {kp.formulaLatex && (
                        <div className="overflow-x-auto no-scrollbar ui-text-primary">
                          <MathLatex latex={kp.formulaLatex} />
                        </div>
                      )}
                      <div className="text-[11px] ui-text-secondary leading-snug whitespace-pre-line"><RichMathText text={kp.summary} /></div>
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
