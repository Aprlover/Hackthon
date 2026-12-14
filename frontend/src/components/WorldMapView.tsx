import {
  Activity,
  ArrowUpRight,
  BookOpen,
  Camera,
  Check,
  Compass,
  Globe2,
  Layers,
  Lock,
  Moon,
  Play,
  SlidersHorizontal,
  Sun,
  X,
} from 'lucide-react'
import { useState } from 'react'
import { api } from '../api'
import type {
  BattleMode,
  BattleState,
  PresetSummary,
  ProblemType,
  ProfileSummary,
  WorldInfo,
  WrongNotebookItem,
} from '../types'
import { useAppTheme } from '../utils/theme'
import { HomeworkUploadModal } from './HomeworkUploadModal'
import { MotionCalculusLabModal } from './MotionCalculusLabModal'
import { RubberBandViewport } from './RubberBandViewport'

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
  const [goalText, setGoalText] = useState('链式法则与极值判断')
  const [selectedTypes, setSelectedTypes] = useState<ProblemType[]>(['derivative', 'extrema'])
  const [minutes, setMinutes] = useState(15)
  const [mode, setMode] = useState<BattleMode>('challenge')
  const [loading, setLoading] = useState(false)
  const [err, setErr] = useState<string | null>(null)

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
          <div className="flex items-center gap-2.5 min-w-0">
            <div
              className="w-8 h-8 rounded-[10px] flex items-center justify-center shrink-0"
              style={{ background: 'var(--accent)', color: '#ffffff' }}
            >
              <Compass className="w-4 h-4" strokeWidth={2} />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h1 className="text-[15px] md:text-lg font-bold tracking-tight ui-text-primary truncate">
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

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setShowMotionLab(true)}
              className="h-8 px-2.5 rounded-[10px] ui-surface-interactive text-xs font-medium ui-text-primary flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              title="物理·熵之星域：3秒加速度积分微实验"
            >
              <Activity className="w-3.5 h-3.5" style={{ color: 'var(--accent)' }} strokeWidth={1.9} />
              <span>实感实验</span>
            </button>

            <button
              type="button"
              onClick={() => setShowNotebook(true)}
              className="h-8 px-2.5 rounded-[10px] ui-surface-interactive text-xs font-medium ui-text-primary flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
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
                  className="w-full px-3 py-2 rounded-[10px] ui-input text-xs"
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

          {/* TAB 2: 4 Built-in Offline Preset Battles */}
          <section
            className={`${
              mobileTab === 'presets' ? 'flex flex-col justify-center gap-2.5 h-full' : 'hidden'
            } md:block md:space-y-3 md:h-auto`}
          >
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

      {/* Wrong Notebook Overlay Modal (Clean Bento Sheet, Dark + Light native) */}
      {showNotebook && (
        <div
          data-no-rubber="true"
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-end md:items-center justify-center p-0 md:p-4"
          onClick={() => setShowNotebook(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full md:max-w-2xl max-h-[82dvh] ui-surface rounded-t-2xl md:rounded-2xl p-4 md:p-5 flex flex-col gap-3 safe-bottom"
          >
            <div className="flex items-center justify-between gap-2 border-b border-[var(--border-subtle)] pb-3">
              <div>
                <h3 className="text-sm font-bold ui-text-primary">错题本与残局红印</h3>
                <p className="text-[11px] ui-text-muted">无伤做对同类题自动消除红印</p>
              </div>
              <button
                type="button"
                onClick={() => setShowNotebook(false)}
                className="w-8 h-8 rounded-[9px] ui-elevated flex items-center justify-center ui-text-secondary hover:ui-text-primary cursor-pointer"
                title="关闭错题本"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            {wrongNotebook.length === 0 ? (
              <p className="text-xs ui-text-muted py-8 text-center">暂无错题记录</p>
            ) : (
              <div className="space-y-2 overflow-y-auto pr-1 flex-1">
                {wrongNotebook.map((item) => (
                  <div
                    key={item.entryId}
                    className="p-3 rounded-[12px] ui-elevated flex items-start justify-between gap-2.5 text-xs"
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className="px-1.5 py-0.5 rounded-[6px] font-medium text-[11px]"
                          style={
                            item.redMark
                              ? { background: 'var(--semantic-err-soft)', color: 'var(--semantic-err)' }
                              : { background: 'var(--semantic-ok-soft)', color: 'var(--semantic-ok)' }
                          }
                        >
                          {item.redMark ? '残局红印' : '已消印'}
                        </span>
                        <span className="ui-text-primary font-medium break-words">{item.stem}</span>
                      </div>
                      <div className="text-[11px] ui-text-muted break-all tabular-nums">
                        SymPy：{item.standardDisplay} · {item.reason}
                      </div>
                    </div>
                    {item.redMark && (
                      <button
                        type="button"
                        onClick={async () => {
                          await api.clearRedMark(item.entryId)
                          onRefreshData()
                        }}
                        className="shrink-0 px-2.5 py-1 rounded-[8px] ui-surface-interactive text-[11px] ui-text-secondary hover:ui-text-primary cursor-pointer"
                      >
                        标为已复盘
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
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
    </RubberBandViewport>
  )
}
