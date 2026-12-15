import {
  ArrowUpRight,
  BookMarked,
  BookOpen,
  CalendarPlus,
  Camera,
  Check,
  CheckCircle2,
  Compass,
  Download,
  Globe2,
  GraduationCap,
  KeyRound,
  Layers,
  Lock,
  MessageSquarePlus,
  Moon,
  Play,
  Printer,
  SlidersHorizontal,
  Sun,
  X,
} from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { api } from '../api'
import type {
  BattleMode,
  BattleState,
  PresetSummary,
  ProblemType,
  ProfileSummary,
  VerifyQueueItem,
  WorldInfo,
  WrongNotebookItem,
} from '../types'
import {
  downloadEbbinghausIcs,
  exportStudyGuideMarkdown,
  getEbbinghausStage,
  openPrintableA4Guide,
} from '../utils/studyExport'
import { useAppTheme } from '../utils/theme'
import { HomeworkUploadModal } from './HomeworkUploadModal'
import { MicroTextbookModal } from './MicroTextbookModal'
import { MotionCalculusLabModal } from './MotionCalculusLabModal'
import { RubberBandViewport } from './RubberBandViewport'
import { TeacherDashboardModal } from './TeacherDashboardModal'

interface Props {
  worlds: WorldInfo[]
  presets: PresetSummary[]
  profile: ProfileSummary | null
  wrongNotebook: WrongNotebookItem[]
  apiHealth?: {
    visionConfigured: boolean
    visionModel: string
    imageGenConfigured?: boolean
    imageModel?: string
  } | null
  onStartBattle: (battle: BattleState) => void
  onRefreshData: () => void
}

type MobileHomeTab = 'adventure' | 'presets' | 'worlds'

const GOAL_TYPES: { id: ProblemType; label: string; shortLabel: string }[] = [
  { id: 'derivative', label: '导数与切线', shortLabel: '求导' },
  { id: 'extrema', label: '单调与极值', shortLabel: '极值' },
  { id: 'inflection', label: '凹凸与拐点', shortLabel: '拐点' },
  { id: 'definite_integral', label: '定积分计算', shortLabel: '定积分' },
]

export function WorldMapView({ worlds, presets, profile, wrongNotebook, apiHealth, onStartBattle, onRefreshData }: Props) {
  const { theme, toggleTheme } = useAppTheme()
  const [mobileTab, setMobileTab] = useState<MobileHomeTab>('adventure')
  const [showUpload, setShowUpload] = useState(false)
  const [showMotionLab, setShowMotionLab] = useState(false)
  const [showNotebook, setShowNotebook] = useState(false)
  const [showTextbook, setShowTextbook] = useState(false)
  const [textbookTopic, setTextbookTopic] = useState<ProblemType>('derivative')
  const [showTeacher, setShowTeacher] = useState(false)
  const [taskCodeInput, setTaskCodeInput] = useState('')
  const [joiningTask, setJoiningTask] = useState(false)
  const [verifyMap, setVerifyMap] = useState<Record<string, VerifyQueueItem>>({})
  const [askingVerifyId, setAskingVerifyId] = useState<string | null>(null)
  const [verifyQuestionDraft, setVerifyQuestionDraft] = useState('')
  const [notebookToast, setNotebookToast] = useState<string | null>(null)
  const [goalText, setGoalText] = useState('链式法则与极值判断')
  const [selectedTypes, setSelectedTypes] = useState<ProblemType[]>(['derivative', 'extrema'])
  const [minutes, setMinutes] = useState(15)
  const [mode, setMode] = useState<BattleMode>('challenge')
  const [loading, setLoading] = useState(false)
  const [err, setErr] = useState<string | null>(null)

  const refreshVerifyMap = useCallback(async () => {
    const queue = await api.getVerifyQueue()
    const map: Record<string, VerifyQueueItem> = {}
    queue.forEach((q) => {
      map[q.entryId] = q
    })
    setVerifyMap(map)
  }, [])

  useEffect(() => {
    void refreshVerifyMap()
  }, [refreshVerifyMap])

  const handleJoinTaskCode = async () => {
    const code = taskCodeInput.trim() || 'AXIOM-204'
    setJoiningTask(true)
    setErr(null)
    try {
      const battle = await api.startTeacherTask(code)
      onStartBattle(battle)
    } catch (e) {
      setErr(e instanceof Error ? e.message : '无法加入该挑战口令')
    } finally {
      setJoiningTask(false)
    }
  }

  const toggleType = (id: ProblemType) => {
    setSelectedTypes((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]))
  }

  const handleGoalStart = async () => {
    setLoading(true)
    setErr(null)
    try {
      const battle = await api.startGoalAdventure({
        goalText: goalText.trim() || '高数综合专项训练',
        selectedTypes,
        availableMinutes: minutes,
        mode,
      })
      onStartBattle(battle)
    } catch (e) {
      setErr(e instanceof Error ? e.message : '启动专项练习失败')
    } finally {
      setLoading(false)
    }
  }

  const handlePresetStart = async (presetId: string) => {
    setLoading(true)
    setErr(null)
    try {
      const battle = await api.startPreset(presetId, mode)
      onStartBattle(battle)
    } catch (e) {
      setErr(e instanceof Error ? e.message : '启动示范局失败')
    } finally {
      setLoading(false)
    }
  }

  const activeRedMarks = wrongNotebook.filter((w) => w.redMark)
  const solvedCount = profile?.totalProblemsSolved ?? 0
  const masteryPct = Math.min(100, Math.round((solvedCount / Math.max(12, solvedCount + activeRedMarks.length)) * 100))

  return (
    <RubberBandViewport>
      <div className="h-full md:h-auto max-w-[1080px] w-full mx-auto px-3.5 md:px-6 pt-2 md:py-6 flex flex-col md:block justify-between md:space-y-5 safe-top">
        {/* Top Minimalist Header (Linear / Refined SaaS style: monochrome icons, crisp spacing, Dark/Light switch) */}
        <header className="shrink-0 flex items-center justify-between gap-2 pb-2 md:pb-4 border-b border-[var(--border-subtle)]">
          <div className="flex items-center gap-2 min-w-0">
            <div
              className="w-7 h-7 md:w-8 md:h-8 rounded-[9px] md:rounded-[10px] flex items-center justify-center shrink-0"
              style={{ background: 'var(--accent)', color: '#ffffff' }}
            >
              <Compass className="w-3.5 h-3.5 md:w-4 md:h-4" strokeWidth={2} />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h1 className="text-[14px] md:text-lg font-bold tracking-tight ui-text-primary whitespace-nowrap">
                  数理棋局
                </h1>
                {apiHealth && (
                  <span
                    className="hidden sm:inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-[11px] font-medium tabular-nums"
                    style={{
                      background: apiHealth.visionConfigured ? 'var(--semantic-ok-soft)' : 'var(--bg-elevated)',
                      color: apiHealth.visionConfigured ? 'var(--semantic-ok)' : 'var(--text-muted)',
                    }}
                    title={apiHealth.visionConfigured ? `视觉识图已连线 (${apiHealth.visionModel})` : '离线示范模式'}
                  >
                    <span
                      className="w-1.5 h-1.5 rounded-full"
                      style={{ background: apiHealth.visionConfigured ? 'var(--semantic-ok)' : 'var(--text-muted)' }}
                    />
                    {apiHealth.visionConfigured ? apiHealth.visionModel : '离线模式'}
                  </span>
                )}
              </div>
              <p className="hidden md:block text-xs ui-text-muted">阿克西姆 · 微积分作业与交互实验</p>
            </div>
          </div>

          <div className="flex items-center gap-1 md:gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => {
                setTextbookTopic('derivative')
                setShowTextbook(true)
              }}
              className="h-8 px-2 md:px-2.5 rounded-[10px] ui-surface-interactive text-[11px] md:text-xs font-medium ui-text-primary flex items-center gap-1 md:gap-1.5 cursor-pointer whitespace-nowrap"
              title="原创微教材与双通道微课"
            >
              <BookMarked className="w-3.5 h-3.5" style={{ color: 'var(--accent)' }} strokeWidth={1.9} />
              <span>微教材</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setNotebookToast(null)
                void refreshVerifyMap()
                setShowNotebook(true)
              }}
              className="h-8 px-2 md:px-2.5 rounded-[10px] ui-surface-interactive text-[11px] md:text-xs font-medium ui-text-primary flex items-center gap-1 md:gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <BookOpen className="w-3.5 h-3.5 ui-text-secondary" strokeWidth={1.8} />
              <span>错题本</span>
              {activeRedMarks.length > 0 && (
                <span
                  className="px-1.5 py-0.2 rounded-full text-[10px] font-semibold tabular-nums"
                  style={{ background: 'var(--semantic-err-soft)', color: 'var(--semantic-err)' }}
                >
                  {activeRedMarks.length}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => setShowTeacher(true)}
              className="h-8 px-2 md:px-2.5 rounded-[10px] ui-surface-interactive text-[11px] md:text-xs font-medium ui-text-primary flex items-center gap-1 md:gap-1.5 cursor-pointer whitespace-nowrap"
              title="切换教师教学与核验工作台"
            >
              <GraduationCap className="w-3.5 h-3.5 ui-text-secondary" strokeWidth={1.8} />
              <span className="sm:hidden">教师</span>
              <span className="hidden sm:inline">教师端</span>
            </button>

            {/* Dark / Light Theme Toggle */}
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={theme === 'dark' ? '切换浅色模式' : '切换深色模式'}
              title={theme === 'dark' ? '切换浅色模式' : '切换深色模式'}
              className="w-8 h-8 rounded-[10px] ui-surface-interactive flex items-center justify-center ui-text-secondary hover:ui-text-primary cursor-pointer shrink-0"
            >
              {theme === 'dark' ? (
                <Sun className="w-4 h-4" strokeWidth={1.8} />
              ) : (
                <Moon className="w-4 h-4" strokeWidth={1.8} />
              )}
            </button>
          </div>
        </header>

        {err && (
          <div
            className="shrink-0 mt-2 md:mt-0 px-3 py-2 rounded-[10px] text-xs font-medium"
            style={{ background: 'var(--semantic-err-soft)', color: 'var(--semantic-err)' }}
          >
            {err}
          </div>
        )}

        {/* Sub-header Toolbar: Concise Title + High-Contrast Segmented Mode Switcher */}
        <div className="shrink-0 mt-2.5 md:mt-0 flex items-center justify-between gap-2">
          <div className="min-w-0">
            <h2 className="text-sm md:text-xl font-semibold tracking-tight ui-text-primary truncate">
              今日学习工作台
            </h2>
            <p className="hidden md:block text-xs ui-text-muted mt-0.5">
              {mode === 'challenge'
                ? '挑战模式 · 5 生命值，无伤通关解锁处决演出'
                : '练习模式 · 超时不扣血，适合专注草稿推导'}
            </p>
          </div>

          <div
            className="p-0.5 rounded-[10px] flex items-center shrink-0 border border-[var(--border-subtle)]"
            style={{ background: 'var(--bg-elevated)' }}
          >
            <button
              type="button"
              onClick={() => setMode('practice')}
              className={`px-3 py-1.5 rounded-[8px] text-xs font-medium transition cursor-pointer whitespace-nowrap ${
                mode === 'practice' ? 'ui-pill-active shadow-xs' : 'ui-text-secondary hover:ui-text-primary'
              }`}
            >
              练习
            </button>
            <button
              type="button"
              onClick={() => setMode('challenge')}
              className={`px-3 py-1.5 rounded-[8px] text-xs font-medium transition cursor-pointer whitespace-nowrap ${
                mode === 'challenge' ? 'ui-pill-active shadow-xs' : 'ui-text-secondary hover:ui-text-primary'
              }`}
            >
              挑战 · 5血
            </button>
          </div>
        </div>

        {/* Main Single-Screen Bento Content Area */}
        <main className="flex-1 min-h-0 flex flex-col justify-center md:block md:space-y-5 py-2 md:py-0 overflow-hidden md:overflow-visible">
          {/* TAB 1: Asymmetric Bento Overview + Dual Entry Cards */}
          <section
            className={`${
              mobileTab === 'adventure' ? 'flex flex-col justify-center gap-2.5 h-full' : 'hidden'
            } md:space-y-4 md:block md:h-auto`}
          >
            {/* Compact Tabular-Nums KPI Strip (Bento Style) */}
            <div className="grid grid-cols-3 gap-2 md:gap-3">
              <div className="ui-surface rounded-[14px] p-2.5 md:p-4 space-y-1.5">
                <div className="text-[11px] ui-text-muted font-medium">已攻克</div>
                <div className="flex items-baseline justify-between gap-1">
                  <span className="text-lg md:text-2xl font-bold tabular-nums ui-text-primary">{solvedCount}</span>
                  <span className="text-[11px] font-medium tabular-nums" style={{ color: 'var(--semantic-ok)' }}>
                    {masteryPct}%
                  </span>
                </div>
                <div className="h-1.5 rounded-full overflow-hidden" style={{ background: 'var(--bg-elevated)' }}>
                  <div
                    className="h-full rounded-full transition-all duration-300"
                    style={{ width: `${Math.max(8, masteryPct)}%`, background: 'var(--accent)' }}
                  />
                </div>
              </div>

              <button
                type="button"
                onClick={() => setShowNotebook(true)}
                className="text-left ui-surface-interactive rounded-[14px] p-2.5 md:p-4 space-y-1.5 cursor-pointer"
              >
                <div className="text-[11px] ui-text-muted font-medium">待消红印</div>
                <div className="flex items-baseline justify-between gap-1">
                  <span className="text-lg md:text-2xl font-bold tabular-nums ui-text-primary">
                    {activeRedMarks.length}
                  </span>
                  <span
                    className="text-[10px] px-1.5 py-0.5 rounded font-medium"
                    style={{
                      background: activeRedMarks.length > 0 ? 'var(--semantic-warn-soft)' : 'var(--semantic-ok-soft)',
                      color: activeRedMarks.length > 0 ? 'var(--semantic-warn)' : 'var(--semantic-ok)',
                    }}
                  >
                    {activeRedMarks.length > 0 ? '待复盘' : '已清空'}
                  </span>
                </div>
                <div className="text-[10px] md:text-[11px] ui-text-muted truncate">点此打开错题本</div>
              </button>

              <button
                type="button"
                onClick={() => setShowMotionLab(true)}
                className="text-left ui-surface-interactive rounded-[14px] p-2.5 md:p-4 space-y-1.5 cursor-pointer"
              >
                <div className="text-[11px] ui-text-muted font-medium">物理实感</div>
                <div className="flex items-baseline justify-between gap-1">
                  <span className="text-lg md:text-2xl font-bold tabular-nums ui-text-primary">3.0s</span>
                  <ArrowUpRight className="w-3.5 h-3.5 ui-text-muted" />
                </div>
                <div className="text-[10px] md:text-[11px] ui-text-muted truncate">加速度积分实验</div>
              </button>
            </div>

            {/* Dual Bento Entry Cards */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 md:gap-4">
              {/* Entry A: Homework Photo Battle */}
              <div className="ui-surface rounded-[14px] p-3.5 md:p-5 flex flex-col justify-between gap-3 md:gap-5">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold ui-text-secondary flex items-center gap-1.5">
                      <Camera className="w-3.5 h-3.5" style={{ color: 'var(--accent)' }} strokeWidth={1.9} />
                      拍照作业对决
                    </span>
                    <span
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-medium"
                      style={{ background: 'var(--semantic-ok-soft)', color: 'var(--semantic-ok)' }}
                    >
                      <Check className="w-3 h-3" strokeWidth={2.2} />
                      SymPy 验算
                    </span>
                  </div>
                  <h3 className="text-[15px] md:text-lg font-bold tracking-tight ui-text-primary">
                    拍下今晚作业，直接进入棋局
                  </h3>
                  <p className="text-xs ui-text-secondary leading-relaxed line-clamp-2 md:line-clamp-none">
                    涂黑遮挡姓名学号后自动拆题，纸上正常写作业，写完一道直接核验，不用写两份。
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => setShowUpload(true)}
                  className="w-full h-10 md:h-11 rounded-[10px] ui-btn-accent font-semibold text-xs md:text-sm flex items-center justify-center gap-2 cursor-pointer active:scale-[0.99]"
                >
                  <Camera className="w-4 h-4" strokeWidth={1.9} />
                  上传作业照片 / 体验示例页
                </button>
              </div>

              {/* Entry B: Targeted Practice */}
              <div className="ui-surface rounded-[14px] p-3.5 md:p-5 flex flex-col justify-between gap-2.5 md:gap-3.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold ui-text-secondary flex items-center gap-1.5">
                    <SlidersHorizontal className="w-3.5 h-3.5" style={{ color: 'var(--accent)' }} strokeWidth={1.9} />
                    目标专项训练
                  </span>
                  <span className="text-[11px] ui-text-muted tabular-nums">3–5 题验算库</span>
                </div>

                <input
                  type="text"
                  value={goalText}
                  onChange={(e) => setGoalText(e.target.value)}
                  placeholder="输入学习目标，如：链式法则与极值判断"
                  className="w-full px-3 py-2 rounded-[10px] ui-input text-[16px] md:text-xs"
                />

                <div className="grid grid-cols-4 md:grid-cols-2 gap-1.5">
                  {GOAL_TYPES.map((gt) => {
                    const active = selectedTypes.includes(gt.id)
                    return (
                      <button
                        key={gt.id}
                        type="button"
                        onClick={() => toggleType(gt.id)}
                        className="px-2 py-1.5 rounded-[8px] text-[11px] md:text-xs font-medium cursor-pointer transition text-center whitespace-nowrap border"
                        style={
                          active
                            ? {
                                background: 'var(--accent-soft)',
                                borderColor: 'var(--accent)',
                                color: 'var(--accent)',
                              }
                            : {
                                background: 'var(--bg-elevated)',
                                borderColor: 'transparent',
                                color: 'var(--text-secondary)',
                              }
                        }
                      >
                        <span className="md:hidden">{gt.shortLabel}</span>
                        <span className="hidden md:inline">{gt.label}</span>
                      </button>
                    )
                  })}
                </div>

                <div className="flex items-center justify-between gap-2 pt-0.5">
                  <div
                    className="p-0.5 rounded-[8px] flex items-center gap-0.5 border border-[var(--border-subtle)]"
                    style={{ background: 'var(--bg-elevated)' }}
                  >
                    {[15, 25, 40].map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => setMinutes(m)}
                        className={`px-2 py-1 rounded-[6px] text-[11px] font-medium tabular-nums cursor-pointer transition whitespace-nowrap ${
                          minutes === m ? 'ui-pill-active' : 'ui-text-secondary hover:ui-text-primary'
                        }`}
                      >
                        {m}分
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    disabled={loading}
                    onClick={handleGoalStart}
                    className="h-9 px-4 rounded-[10px] ui-pill-active font-semibold text-xs flex items-center gap-1.5 cursor-pointer disabled:opacity-40 whitespace-nowrap active:scale-[0.98]"
                  >
                    <Play className="w-3.5 h-3.5" strokeWidth={2} />
                    {loading ? '生成中' : '开始练习'}
                  </button>
                </div>
              </div>
            </div>
          </section>

          {/* TAB 2: Classroom 6-Digit Challenge Code + 4 Built-in Offline Preset Battles */}
          <section
            className={`${
              mobileTab === 'presets' ? 'flex flex-col justify-center gap-2.5 h-full' : 'hidden'
            } md:block md:space-y-3 md:h-auto`}
          >
            {/* 6-Digit Classroom / Roommate Challenge Code Bar */}
            <div className="ui-surface rounded-[14px] p-3 md:p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <div className="flex items-center gap-2 min-w-0">
                <div
                  className="w-8 h-8 rounded-[9px] flex items-center justify-center shrink-0"
                  style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}
                >
                  <KeyRound className="w-4 h-4" strokeWidth={1.9} />
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-semibold ui-text-primary truncate">课堂 / 室友 6 位挑战口令</div>
                  <div className="text-[11px] ui-text-muted truncate">
                    输入教师端或同伴口令同步开局（示例：AXIOM-204）
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <input
                  type="text"
                  autoCapitalize="characters"
                  autoCorrect="off"
                  spellCheck={false}
                  value={taskCodeInput}
                  onChange={(e) => setTaskCodeInput(e.target.value.toUpperCase())}
                  placeholder="AXIOM-204"
                  className="w-full sm:w-36 px-3 py-1.5 rounded-[9px] ui-input font-mono text-[16px] md:text-xs uppercase"
                />
                <button
                  type="button"
                  disabled={joiningTask}
                  onClick={() => void handleJoinTaskCode()}
                  className="h-8 px-3.5 rounded-[9px] ui-btn-accent font-semibold text-xs whitespace-nowrap cursor-pointer disabled:opacity-45"
                >
                  {joiningTask ? '加入中' : '加入挑战'}
                </button>
              </div>
            </div>

            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs md:text-sm font-semibold ui-text-primary">内置示范局</h3>
              <span className="text-[11px] ui-text-muted">离线可玩 · 人工与 SymPy 双核验</span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 md:gap-3">
              {presets.map((p, idx) => (
                <button
                  key={p.presetId}
                  type="button"
                  disabled={loading}
                  onClick={() => handlePresetStart(p.presetId)}
                  className="text-left ui-surface-interactive rounded-[14px] p-3.5 md:p-4 flex items-center justify-between gap-3 cursor-pointer group active:scale-[0.99]"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className="w-8 h-8 rounded-[9px] flex items-center justify-center text-xs font-bold tabular-nums shrink-0"
                      style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}
                    >
                      0{idx + 1}
                    </div>
                    <div className="space-y-0.5 min-w-0">
                      <div className="text-xs md:text-sm font-semibold ui-text-primary truncate">{p.title}</div>
                      <div className="text-[11px] ui-text-muted line-clamp-1">{p.subtitle}</div>
                    </div>
                  </div>
                  <div className="shrink-0 w-8 h-8 rounded-[9px] ui-elevated flex items-center justify-center ui-text-secondary group-hover:ui-text-primary transition">
                    <ArrowUpRight className="w-4 h-4" strokeWidth={1.8} />
                  </div>
                </button>
              ))}
            </div>
          </section>

          {/* TAB 3: 9-World Knowledge Universe Map (Clean 3x3 Bento Matrix) */}
          <section
            className={`${
              mobileTab === 'worlds' ? 'flex flex-col justify-center gap-2.5 h-full' : 'hidden'
            } md:block md:space-y-3 md:h-auto`}
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs md:text-sm font-semibold ui-text-primary">学科世界蓝图</h3>
              <span className="text-[11px] ui-text-muted">数学已实装 · 物理支持实感实验</span>
            </div>
            <div className="grid grid-cols-3 gap-2 md:gap-3">
              {worlds.map((w) => {
                const isPhysicsLab = w.worldId === 'entropy' || w.subject === '物理'
                const interactive = w.playable || isPhysicsLab
                return (
                  <div
                    key={w.worldId}
                    onClick={() => {
                      if (w.playable) setMobileTab('adventure')
                      else if (isPhysicsLab) setShowMotionLab(true)
                    }}
                    className={`rounded-[14px] p-2.5 md:p-4 transition flex flex-col justify-between ${
                      interactive ? 'ui-surface-interactive cursor-pointer' : 'ui-surface opacity-55'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span
                        className="text-[10px] md:text-[11px] font-medium px-1.5 py-0.5 rounded-[6px] truncate"
                        style={{ background: 'var(--bg-elevated)', color: 'var(--text-secondary)' }}
                      >
                        {w.subject}
                      </span>
                      {w.playable ? (
                        <span className="w-2 h-2 rounded-full shrink-0" style={{ background: 'var(--semantic-ok)' }} title="已实装" />
                      ) : isPhysicsLab ? (
                        <span className="w-2 h-2 rounded-full shrink-0" style={{ background: 'var(--accent)' }} title="实感实验" />
                      ) : (
                        <Lock className="w-3 h-3 ui-text-muted shrink-0" strokeWidth={1.7} />
                      )}
                    </div>
                    <div className="mt-2">
                      <div className="text-xs md:text-sm font-semibold ui-text-primary truncate">{w.name}</div>
                      <div className="text-[10px] md:text-xs ui-text-muted mt-0.5 line-clamp-2">
                        {isPhysicsLab ? '3 秒加速度微积分实验' : w.subtitle}
                      </div>
                    </div>
                    <div className="hidden md:flex items-center justify-between text-[11px] ui-text-muted mt-2.5 pt-2 border-t border-[var(--border-subtle)]">
                      <span className="truncate">{w.playerRole}</span>
                      {interactive && (
                        <span style={{ color: w.playable ? 'var(--semantic-ok)' : 'var(--accent)' }} className="font-medium shrink-0">
                          {w.playable ? '可玩' : '实验'}
                        </span>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
          </section>
        </main>

        {/* Native Mobile Bottom Tab Bar (Clean monochrome linear icons, pill active indicator) */}
        <nav
          className="md:hidden shrink-0 -mx-3.5 px-3.5 pt-1.5 border-t border-[var(--border-subtle)] backdrop-blur-md grid grid-cols-3 gap-1.5 safe-bottom"
          style={{ background: 'var(--bg-nav)' }}
        >
          <button
            type="button"
            onClick={() => setMobileTab('adventure')}
            className={`py-2 rounded-[10px] flex flex-col items-center justify-center gap-0.5 transition cursor-pointer ${
              mobileTab === 'adventure' ? 'ui-pill-active' : 'ui-text-muted hover:ui-text-primary'
            }`}
          >
            <Compass className="w-4 h-4" strokeWidth={1.9} />
            <span className="text-[11px] font-medium">工作台</span>
          </button>
          <button
            type="button"
            onClick={() => setMobileTab('presets')}
            className={`py-2 rounded-[10px] flex flex-col items-center justify-center gap-0.5 transition cursor-pointer ${
              mobileTab === 'presets' ? 'ui-pill-active' : 'ui-text-muted hover:ui-text-primary'
            }`}
          >
            <Layers className="w-4 h-4" strokeWidth={1.9} />
            <span className="text-[11px] font-medium">示范局</span>
          </button>
          <button
            type="button"
            onClick={() => setMobileTab('worlds')}
            className={`py-2 rounded-[10px] flex flex-col items-center justify-center gap-0.5 transition cursor-pointer ${
              mobileTab === 'worlds' ? 'ui-pill-active' : 'ui-text-muted hover:ui-text-primary'
            }`}
          >
            <Globe2 className="w-4 h-4" strokeWidth={1.9} />
            <span className="text-[11px] font-medium">世界</span>
          </button>
        </nav>
      </div>

      {/* Wrong Notebook Overlay Modal (Ebbinghaus .ics + A4 Study Guide + Teacher Verification) */}
      {showNotebook &&
        createPortal(
          <div
            data-no-rubber="true"
            className="fixed inset-0 z-[80] bg-black/65 backdrop-blur-xs flex items-end md:items-center justify-center p-0 md:p-4"
            onClick={() => setShowNotebook(false)}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full md:max-w-2xl max-h-[86dvh] ui-surface rounded-t-2xl md:rounded-2xl p-4 md:p-5 flex flex-col gap-3 safe-bottom shadow-2xl"
            >
              <div className="flex items-center justify-between gap-2 border-b border-[var(--border-subtle)] pb-3">
                <div className="min-w-0">
                  <h3 className="text-sm font-bold ui-text-primary">错题本 · 艾宾浩斯复习与教师核验</h3>
                  <p className="text-[11px] ui-text-muted truncate">
                    支持导出 A4 打印讲义、手机日历抗遗忘提醒与教师批注核验
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowNotebook(false)}
                  className="w-8 h-8 rounded-[9px] ui-elevated flex items-center justify-center ui-text-secondary hover:ui-text-primary cursor-pointer shrink-0"
                  title="关闭错题本"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Compact Study Output Toolbar */}
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    const ok = openPrintableA4Guide(wrongNotebook, verifyMap)
                    if (!ok) {
                      exportStudyGuideMarkdown(wrongNotebook, verifyMap)
                      setNotebookToast('打印窗口被拦截，已自动下载 Markdown 错题讲义。')
                    }
                  }}
                  className="h-8 px-2.5 rounded-[8px] ui-surface-interactive text-[11px] font-medium ui-text-primary flex items-center gap-1.5 cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" style={{ color: 'var(--accent)' }} />
                  导出 A4 讲义
                </button>
                <button
                  type="button"
                  onClick={() => {
                    exportStudyGuideMarkdown(wrongNotebook, verifyMap)
                    setNotebookToast('已导出个人错题微讲义（.md）')
                  }}
                  className="h-8 px-2.5 rounded-[8px] ui-elevated text-[11px] font-medium ui-text-secondary hover:ui-text-primary flex items-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  Markdown
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const ok = downloadEbbinghausIcs(wrongNotebook)
                    setNotebookToast(
                      ok
                        ? '已下载 Day 1 / 3 / 7 艾宾浩斯复习日程（.ics），手机点击即可导入日历！'
                        : '当前暂无错题可生成日程提醒',
                    )
                  }}
                  className="h-8 px-2.5 rounded-[8px] ui-elevated text-[11px] font-medium ui-text-secondary hover:ui-text-primary flex items-center gap-1.5 cursor-pointer"
                >
                  <CalendarPlus className="w-3.5 h-3.5" style={{ color: 'var(--semantic-ok)' }} />
                  艾宾浩斯日历 (.ics)
                </button>
              </div>

              {notebookToast && (
                <div
                  className="px-3 py-2 rounded-[9px] text-[11px] font-medium"
                  style={{ background: 'var(--semantic-ok-soft)', color: 'var(--semantic-ok)' }}
                >
                  {notebookToast}
                </div>
              )}

              {wrongNotebook.length === 0 ? (
                <p className="text-xs ui-text-muted py-8 text-center">暂无错题记录</p>
              ) : (
                <div className="space-y-2.5 overflow-y-auto pr-1 flex-1">
                  {wrongNotebook.map((item) => {
                    const eb = getEbbinghausStage(item)
                    const vInfo = verifyMap[item.entryId]
                    const isAsking = askingVerifyId === item.entryId
                    return (
                      <div key={item.entryId} className="p-3 rounded-[12px] ui-elevated space-y-2 text-xs">
                        <div className="flex items-start justify-between gap-2">
                          <div className="space-y-1 min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span
                                className="px-1.5 py-0.5 rounded-[6px] font-medium text-[10px]"
                                style={
                                  item.redMark
                                    ? { background: 'var(--semantic-err-soft)', color: 'var(--semantic-err)' }
                                    : { background: 'var(--semantic-ok-soft)', color: 'var(--semantic-ok)' }
                                }
                              >
                                {item.redMark ? '残局红印' : '已消印'}
                              </span>
                              <span
                                className="px-1.5 py-0.5 rounded-[6px] font-medium text-[10px]"
                                style={
                                  eb.urgency === 'today'
                                    ? { background: 'var(--semantic-warn-soft)', color: 'var(--semantic-warn)' }
                                    : { background: 'var(--accent-soft)', color: 'var(--accent)' }
                                }
                              >
                                {eb.label}
                              </span>
                              {vInfo?.status === 'verified' && (
                                <span
                                  className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-[6px] font-semibold text-[10px]"
                                  style={{ background: 'var(--semantic-ok-soft)', color: 'var(--semantic-ok)' }}
                                >
                                  <CheckCircle2 className="w-3 h-3" />
                                  教师已核验
                                </span>
                              )}
                              {vInfo?.status === 'pending' && (
                                <span
                                  className="px-1.5 py-0.5 rounded-[6px] font-medium text-[10px]"
                                  style={{ background: 'var(--semantic-warn-soft)', color: 'var(--semantic-warn)' }}
                                >
                                  待教师核验
                                </span>
                              )}
                            </div>
                            <div className="ui-text-primary font-medium break-words">{item.stem}</div>
                            <div className="text-[11px] ui-text-muted break-all tabular-nums">
                              SymPy：{item.standardDisplay} · {item.reason}
                            </div>
                          </div>
                        </div>

                        {vInfo?.status === 'verified' && vInfo.teacherComment && (
                          <div
                            className="px-2.5 py-1.5 rounded-[8px] text-[11px] leading-relaxed"
                            style={{ background: 'var(--semantic-ok-soft)', color: 'var(--semantic-ok)' }}
                          >
                            <strong>教师批注：</strong>
                            <span className="ui-text-primary">{vInfo.teacherComment}</span>
                          </div>
                        )}

                        {isAsking && (
                          <div className="flex flex-col sm:flex-row gap-1.5 pt-1">
                            <input
                              type="text"
                              value={verifyQuestionDraft}
                              onChange={(e) => setVerifyQuestionDraft(e.target.value)}
                              placeholder="写下你的疑问，如：这里为什么需要乘内层导数？"
                              className="flex-1 px-2.5 py-1.5 rounded-[8px] ui-input text-[11px]"
                            />
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={async () => {
                                  await api.requestWrongVerify(item.entryId, verifyQuestionDraft, item)
                                  await refreshVerifyMap()
                                  setAskingVerifyId(null)
                                  setVerifyQuestionDraft('')
                                  setNotebookToast('已提交教师核验请求，可切换顶栏「教师端」立即批注示范！')
                                }}
                                className="h-7 px-3 rounded-[7px] ui-btn-accent text-[11px] font-semibold cursor-pointer"
                              >
                                提交核验
                              </button>
                              <button
                                type="button"
                                onClick={() => setAskingVerifyId(null)}
                                className="h-7 px-2 rounded-[7px] ui-surface text-[11px] ui-text-muted cursor-pointer"
                              >
                                取消
                              </button>
                            </div>
                          </div>
                        )}

                        <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                          <button
                            type="button"
                            onClick={() => {
                              setTextbookTopic(item.problemType)
                              setShowNotebook(false)
                              setShowTextbook(true)
                            }}
                            className="px-2 py-1 rounded-[7px] ui-surface-interactive text-[11px] ui-text-secondary hover:ui-text-primary flex items-center gap-1 cursor-pointer"
                          >
                            <BookMarked className="w-3 h-3" style={{ color: 'var(--accent)' }} />
                            微教材与微课
                          </button>
                          {!vInfo && (
                            <button
                              type="button"
                              onClick={() => {
                                setAskingVerifyId(item.entryId)
                                setVerifyQuestionDraft('')
                              }}
                              className="px-2 py-1 rounded-[7px] ui-surface-interactive text-[11px] ui-text-secondary hover:ui-text-primary flex items-center gap-1 cursor-pointer"
                            >
                              <MessageSquarePlus className="w-3 h-3" />
                              请求教师核验
                            </button>
                          )}
                          {item.redMark && (
                            <button
                              type="button"
                              onClick={async () => {
                                await api.clearRedMark(item.entryId)
                                onRefreshData()
                              }}
                              className="ml-auto px-2.5 py-1 rounded-[7px] ui-surface-interactive text-[11px] ui-text-secondary hover:ui-text-primary cursor-pointer"
                            >
                              标为已复盘
                            </button>
                          )}
                        </div>
                      </div>
                    )
                  })}
                </div>
              )}
            </div>
          </div>,
          document.body,
        )}

      {showUpload && (
        <HomeworkUploadModal
          initialMode={mode}
          onClose={() => setShowUpload(false)}
          onBattleCreated={(b) => {
            setShowUpload(false)
            onStartBattle(b)
          }}
        />
      )}

      {showMotionLab && (
        <MotionCalculusLabModal
          mode={mode}
          onClose={() => setShowMotionLab(false)}
          onBattleCreated={(b) => {
            setShowMotionLab(false)
            onStartBattle(b)
          }}
        />
      )}

      {showTextbook && (
        <MicroTextbookModal
          initialTopic={textbookTopic}
          mode={mode}
          wrongNotebook={wrongNotebook}
          onClose={() => setShowTextbook(false)}
          onStartBattle={(b) => {
            setShowTextbook(false)
            onStartBattle(b)
          }}
        />
      )}

      {showTeacher && (
        <TeacherDashboardModal
          onClose={() => setShowTeacher(false)}
          onVerifyUpdated={() => {
            void refreshVerifyMap()
          }}
        />
      )}
    </RubberBandViewport>
  )
}
