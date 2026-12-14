import { BookOpen, Camera, Compass, Flame, Globe2, Lock, Play, Smartphone, Sparkles, Swords, Target, X } from 'lucide-react'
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
  { id: 'derivative', label: '求导与变化塔切线', shortLabel: '求导·切线' },
  { id: 'extrema', label: '单调性与极值', shortLabel: '单调·极值' },
  { id: 'inflection', label: '凹凸与拐点', shortLabel: '凹凸·拐点' },
  { id: 'definite_integral', label: '定积分计算', shortLabel: '定积分' },
]

export function WorldMapView({ worlds, presets, profile, wrongNotebook, apiHealth, onStartBattle, onRefreshData }: Props) {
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
      setErr(e instanceof Error ? e.message : '启动目标冒险失败')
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

  return (
    <RubberBandViewport>
      <div className="h-full md:h-auto max-w-5xl w-full mx-auto px-3 md:px-4 pt-2 md:py-6 flex flex-col md:block justify-between md:space-y-6 safe-top">
        {/* Top Compact Native Header */}
        <header className="shrink-0 flex items-center justify-between gap-2 border-b border-amber-400/20 pb-2 md:pb-4">
          <div className="min-w-0">
            <div className="hidden md:flex items-center gap-2 text-xs text-cyan-300 tracking-widest uppercase">
              <Compass className="w-4 h-4" />
              知识即世界法则 · AI 个性化冒险
            </div>
            <h1 className="text-lg md:text-3xl font-black text-white md:mt-1 tracking-tight truncate">
              数理棋局 <span className="text-amber-300 font-light text-xs md:text-lg">· 阿克西姆</span>
            </h1>
          </div>

          <div className="flex items-center gap-1.5 md:gap-2 text-xs shrink-0">
            <button
              type="button"
              onClick={() => setShowMotionLab(true)}
              className="px-2 py-1.5 md:px-3 md:py-2 rounded-lg bg-indigo-500/18 border border-indigo-400/50 hover:border-cyan-400 text-indigo-200 flex items-center gap-1 cursor-pointer whitespace-nowrap"
              title="物理·熵之星域：摇动手机 3 秒采集真实加速度积分曲线"
            >
              <Smartphone className="w-3.5 h-3.5 md:w-4 md:h-4 text-cyan-300" />
              <span className="text-[11px] md:text-xs font-semibold">实感实验</span>
            </button>
            <button
              type="button"
              onClick={() => setShowNotebook(true)}
              className="px-2.5 py-1.5 md:px-3 md:py-2 rounded-lg axiom-card hover:border-rose-400/60 text-slate-200 flex items-center gap-1 cursor-pointer whitespace-nowrap"
            >
              <BookOpen className="w-3.5 h-3.5 md:w-4 md:h-4 text-rose-400" />
              <span className="text-[11px] md:text-xs">错题本</span>
              {activeRedMarks.length > 0 && (
                <span className="px-1.5 py-0.2 rounded-full bg-rose-500 text-white text-[10px] font-bold">
                  {activeRedMarks.length}
                </span>
              )}
            </button>
            {profile && (
              <div className="hidden sm:flex px-3 py-2 rounded-lg bg-slate-900/80 border border-slate-800 text-slate-300 items-center gap-1.5 whitespace-nowrap">
                <Flame className="w-4 h-4 text-amber-400" />
                已攻克 <span className="font-mono font-bold text-cyan-300">{profile.totalProblemsSolved}</span> 题
              </div>
            )}
            {apiHealth && (
              <div
                className={`px-2 py-1.5 md:px-2.5 md:py-2 rounded-lg border text-[10px] md:text-[11px] flex items-center gap-1 whitespace-nowrap ${
                  apiHealth.visionConfigured
                    ? 'bg-emerald-500/12 border-emerald-400/40 text-emerald-300'
                    : 'bg-slate-900/80 border-slate-700 text-slate-400'
                }`}
                title={
                  apiHealth.visionConfigured
                    ? `视觉识图已连线 (${apiHealth.visionModel})`
                    : '尚未配置 VISION_API_KEY，当前离线示范模式'
                }
              >
                <span className={`w-1.5 h-1.5 md:w-2 md:h-2 rounded-full ${apiHealth.visionConfigured ? 'bg-emerald-400' : 'bg-amber-400'}`} />
                <span className="md:hidden">{apiHealth.visionConfigured ? '识图就绪' : '离线'}</span>
                <span className="hidden md:inline">
                  {apiHealth.visionConfigured ? `识图就绪 · ${apiHealth.visionModel}` : '识图未配 Key（离线模式）'}
                </span>
              </div>
            )}
          </div>
        </header>

        {err && (
          <div className="shrink-0 mt-1.5 md:mt-0 p-2 md:p-3 rounded-lg bg-rose-500/15 border border-rose-500/40 text-xs text-rose-200">
            {err}
          </div>
        )}

        {/* Global Shared Mode Bar */}
        <div className="shrink-0 mt-2 md:mt-0 axiom-card rounded-xl px-3 py-1.5 md:px-4 md:py-2.5 flex items-center justify-between gap-2 text-xs">
          <div className="min-w-0 flex items-center gap-1.5 text-slate-300 truncate">
            <span className="font-semibold text-white whitespace-nowrap text-[11px] md:text-xs">棋局模式：</span>
            <span className="text-slate-400 text-[11px] md:text-xs truncate">
              {mode === 'challenge'
                ? '挑战 (5血 · 满分2D处决)'
                : '练习 (刷作业 · 超时不扣血)'}
            </span>
          </div>
          <div className="flex rounded-lg overflow-hidden border border-slate-700 bg-slate-950 shrink-0">
            <button
              type="button"
              onClick={() => setMode('practice')}
              className={`px-2.5 py-1 md:px-3 md:py-1.5 text-[11px] md:text-xs font-medium cursor-pointer transition whitespace-nowrap ${
                mode === 'practice' ? 'bg-cyan-500 text-slate-950 font-bold' : 'text-slate-400 hover:text-white'
              }`}
            >
              练习
            </button>
            <button
              type="button"
              onClick={() => setMode('challenge')}
              className={`px-2.5 py-1 md:px-3 md:py-1.5 text-[11px] md:text-xs font-medium cursor-pointer transition whitespace-nowrap ${
                mode === 'challenge' ? 'bg-amber-400 text-slate-950 font-bold' : 'text-slate-400 hover:text-white'
              }`}
            >
              挑战 5血
            </button>
          </div>
        </div>

        {/* Main Single-Screen Content Area (Mobile switches by bottom tab; Desktop shows all 3 sections) */}
        <main className="flex-1 min-h-0 flex flex-col justify-center md:block md:space-y-6 py-2 md:py-0 overflow-hidden md:overflow-visible">
          {/* TAB 1: Dual Entry Cards (Entry A & Entry B) */}
          <section
            className={`${
              mobileTab === 'adventure' ? 'flex flex-col justify-center gap-2.5 h-full' : 'hidden'
            } md:grid md:grid-cols-2 md:gap-4 md:h-auto`}
          >
            {/* Entry A: Homework Adventure */}
            <div className="axiom-card axiom-glow-cyan rounded-2xl p-3.5 md:p-5 flex flex-col justify-between gap-2.5 md:gap-4">
              <div className="space-y-1.5 md:space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-1">
                  <span className="px-2 py-0.5 rounded-full bg-cyan-500/20 text-cyan-300 text-[11px] md:text-xs font-semibold whitespace-nowrap">
                    入口 A · 作业冒险（不写两份作业）
                  </span>
                  <span className="text-[10px] md:text-[11px] text-emerald-300 whitespace-nowrap">✓ SymPy 验算</span>
                </div>
                <h2 className="text-base md:text-xl font-bold text-white leading-snug">
                  拍下今晚的高数作业，直接变成 3D 棋局
                </h2>
                <p className="text-[11px] md:text-xs text-slate-300 leading-relaxed line-clamp-2 md:line-clamp-none">
                  拍照遮挡姓名学号 → AI 拆题确认 → 纸上正常写作业，写完一道用公式键盘或拍照核对，自动接入变化塔切线机关。
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowUpload(true)}
                className="w-full py-2.5 md:py-3 rounded-xl bg-gradient-to-r from-cyan-400 to-blue-500 hover:from-cyan-300 hover:to-blue-400 text-slate-950 font-bold text-xs md:text-sm flex items-center justify-center gap-2 cursor-pointer transition shadow-lg active:scale-[0.99]"
              >
                <Camera className="w-4 h-4" />
                上传高数作业照片 / 体验示例页
              </button>
            </div>

            {/* Entry B: Goal Adventure */}
            <div className="axiom-card rounded-2xl p-3.5 md:p-5 space-y-2.5 md:space-y-3.5">
              <div className="flex flex-wrap items-center justify-between gap-1">
                <span className="px-2 py-0.5 rounded-full bg-amber-400/20 text-amber-300 text-[11px] md:text-xs font-semibold flex items-center gap-1 whitespace-nowrap">
                  <Target className="w-3.5 h-3.5" />
                  入口 B · 目标专项冒险
                </span>
                <span className="text-[10px] md:text-[11px] text-slate-400 whitespace-nowrap">抽取 3–5 题验算库</span>
              </div>

              <input
                type="text"
                value={goalText}
                onChange={(e) => setGoalText(e.target.value)}
                placeholder="输入本次学习目标，例如：链式法则与极值判断"
                className="w-full px-3 py-1.5 md:py-2 rounded-lg bg-slate-950/90 border border-slate-700 focus:border-amber-400 focus:outline-none text-xs text-slate-100"
              />

              <div className="grid grid-cols-2 sm:flex sm:flex-wrap gap-1.5">
                {GOAL_TYPES.map((gt) => {
                  const active = selectedTypes.includes(gt.id)
                  return (
                    <button
                      key={gt.id}
                      type="button"
                      onClick={() => toggleType(gt.id)}
                      className={`px-2 py-1.5 md:px-2.5 md:py-1 rounded-md text-[11px] md:text-xs border cursor-pointer transition text-center whitespace-nowrap ${
                        active
                          ? 'border-amber-400/70 bg-amber-400/15 text-amber-200 font-medium'
                          : 'border-slate-800 bg-slate-900/60 text-slate-400'
                      }`}
                    >
                      <span className="md:hidden">{gt.shortLabel}</span>
                      <span className="hidden md:inline">{gt.label}</span>
                    </button>
                  )
                })}
              </div>

              <div className="flex items-center justify-between gap-2 pt-0.5">
                <div className="flex items-center gap-1 text-[11px] md:text-xs text-slate-400 shrink-0">
                  <span className="whitespace-nowrap">时长</span>
                  {[15, 25, 40].map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setMinutes(m)}
                      className={`px-2 py-1 rounded border cursor-pointer whitespace-nowrap shrink-0 ${
                        minutes === m ? 'border-cyan-400 text-cyan-200 bg-cyan-500/15' : 'border-slate-800 text-slate-400'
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
                  className="px-3.5 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold text-xs flex items-center gap-1 cursor-pointer disabled:opacity-40 whitespace-nowrap shrink-0 active:scale-[0.98]"
                >
                  <Sparkles className="w-3.5 h-3.5 shrink-0" />
                  {loading ? '生成中...' : '开启专项冒险'}
                </button>
              </div>
            </div>
          </section>

          {/* TAB 2: 4 Built-in Offline Preset Battles */}
          <section
            className={`${
              mobileTab === 'presets' ? 'flex flex-col justify-center gap-2.5 h-full' : 'hidden'
            } md:block md:space-y-3 md:h-auto`}
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-0.5">
              <h3 className="text-xs md:text-sm font-bold text-slate-200">
                阿克西姆文明 · 4 套内置示范局（离线可玩 · 双核验）
              </h3>
              <span className="text-[11px] md:text-xs text-slate-400">
                当前：{mode === 'challenge' ? '挑战模式（满分处决 / 失败漫画）' : '练习模式（超时不扣血）'}
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 md:gap-3">
              {presets.map((p) => (
                <button
                  key={p.presetId}
                  type="button"
                  disabled={loading}
                  onClick={() => handlePresetStart(p.presetId)}
                  className="text-left axiom-card hover:border-cyan-400/55 rounded-xl p-3 md:p-4 flex items-center justify-between gap-3 transition cursor-pointer group active:scale-[0.99]"
                >
                  <div className="space-y-0.5 min-w-0">
                    <div className="text-xs md:text-sm font-bold text-white group-hover:text-cyan-300 transition truncate">
                      {p.title}
                    </div>
                    <div className="text-[11px] md:text-xs text-slate-400 line-clamp-1">{p.subtitle}</div>
                  </div>
                  <div className="shrink-0 w-8 h-8 md:w-9 md:h-9 rounded-lg bg-cyan-500/15 border border-cyan-400/40 flex items-center justify-center text-cyan-300 group-hover:bg-cyan-400 group-hover:text-slate-950 transition">
                    <Play className="w-3.5 h-3.5 md:w-4 md:h-4" />
                  </div>
                </button>
              ))}
            </div>
          </section>

          {/* TAB 3: 9-World Knowledge Universe Map (Compact 3x3 grid fits 100% on single phone screen!) */}
          <section
            className={`${
              mobileTab === 'worlds' ? 'flex flex-col justify-center gap-2 h-full' : 'hidden'
            } md:block md:space-y-3 md:h-auto`}
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-0.5">
              <h3 className="text-xs md:text-sm font-bold text-slate-200">知识宇宙 · 9 大学科世界蓝图</h3>
              <span className="text-[11px] md:text-xs text-slate-400">首版实装「数学 · 阿克西姆文明」，其余 8 界预告</span>
            </div>
            <div className="grid grid-cols-3 md:grid-cols-3 gap-2 md:gap-3">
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
                    className={`rounded-xl p-2.5 md:p-4 border transition flex flex-col justify-between ${
                      w.playable
                        ? 'axiom-card axiom-glow-cyan cursor-pointer'
                        : isPhysicsLab
                          ? 'axiom-card border-indigo-400/65 shadow-[0_0_20px_rgba(99,102,241,0.28)] cursor-pointer hover:border-cyan-400'
                          : 'bg-slate-950/60 border-slate-800/80 opacity-75'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-[10px] md:text-xs font-semibold px-1.5 py-0.5 rounded bg-slate-900 border border-slate-700 text-slate-200 truncate">
                        {w.subject}
                      </span>
                      {w.playable ? (
                        <span className="text-[9px] md:text-[11px] font-semibold text-emerald-300 shrink-0">●可玩</span>
                      ) : isPhysicsLab ? (
                        <span className="text-[9px] md:text-[11px] font-semibold text-indigo-300 shrink-0">●实感实验</span>
                      ) : (
                        <Lock className="w-3 h-3 text-slate-500 shrink-0" />
                      )}
                    </div>
                    <div className="mt-1.5 md:mt-2">
                      <div className="text-xs md:text-base font-bold text-white truncate">{w.name}</div>
                      <div className="text-[10px] md:text-xs text-slate-400 mt-0.5 line-clamp-2">
                        {isPhysicsLab ? '📱 摇手机3秒·加速度数值积分实验' : w.subtitle}
                      </div>
                    </div>
                    <div className="hidden md:block text-[11px] text-amber-300/90 mt-2">
                      {interactive ? `身份：${w.playerRole} · 点击进入` : `身份：${w.playerRole} · ${w.gameplay}`}
                    </div>
                  </div>
                )
              })}
            </div>
          </section>
        </main>

        {/* Native Mobile Bottom Tab Navigation Bar (Hidden on Desktop >= 768px) */}
        <nav className="md:hidden shrink-0 -mx-3 px-3 pt-1.5 border-t border-amber-400/20 bg-slate-950/95 backdrop-blur-md grid grid-cols-3 gap-1.5 safe-bottom">
          <button
            type="button"
            onClick={() => setMobileTab('adventure')}
            className={`py-2 rounded-xl flex flex-col items-center justify-center gap-0.5 transition cursor-pointer ${
              mobileTab === 'adventure'
                ? 'bg-cyan-500/18 text-cyan-300 border border-cyan-400/45'
                : 'text-slate-400 border border-transparent'
            }`}
          >
            <Swords className="w-4 h-4" />
            <span className="text-[11px] font-semibold">拍照/专项</span>
          </button>
          <button
            type="button"
            onClick={() => setMobileTab('presets')}
            className={`py-2 rounded-xl flex flex-col items-center justify-center gap-0.5 transition cursor-pointer ${
              mobileTab === 'presets'
                ? 'bg-amber-400/18 text-amber-300 border border-amber-400/45'
                : 'text-slate-400 border border-transparent'
            }`}
          >
            <Play className="w-4 h-4" />
            <span className="text-[11px] font-semibold">示范局(4)</span>
          </button>
          <button
            type="button"
            onClick={() => setMobileTab('worlds')}
            className={`py-2 rounded-xl flex flex-col items-center justify-center gap-0.5 transition cursor-pointer ${
              mobileTab === 'worlds'
                ? 'bg-indigo-500/20 text-indigo-300 border border-indigo-400/45'
                : 'text-slate-400 border border-transparent'
            }`}
          >
            <Globe2 className="w-4 h-4" />
            <span className="text-[11px] font-semibold">9大世界</span>
          </button>
        </nav>
      </div>

      {/* Wrong Notebook Overlay Modal (Works cleanly inside single-screen mobile App & Desktop!) */}
      {showNotebook && (
        <div
          data-no-rubber="true"
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-end md:items-center justify-center p-0 md:p-4"
          onClick={() => setShowNotebook(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full md:max-w-2xl max-h-[82dvh] axiom-card rounded-t-2xl md:rounded-2xl p-4 md:p-5 flex flex-col gap-3 safe-bottom"
          >
            <div className="flex items-center justify-between gap-2 border-b border-slate-800 pb-2.5">
              <div>
                <h3 className="text-sm font-bold text-white">错题本与残局红印</h3>
                <p className="text-[11px] text-slate-400">后续对决中无伤做对同类题自动消印</p>
              </div>
              <button
                type="button"
                onClick={() => setShowNotebook(false)}
                className="p-1.5 rounded-lg bg-slate-900 text-slate-400 hover:text-white cursor-pointer"
                title="关闭错题本"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            {wrongNotebook.length === 0 ? (
              <p className="text-xs text-slate-400 py-6 text-center">暂无错题记录，继续保持！</p>
            ) : (
              <div className="space-y-2 overflow-y-auto pr-1 flex-1">
                {wrongNotebook.map((item) => (
                  <div
                    key={item.entryId}
                    className="p-3 rounded-lg bg-slate-950/85 border border-slate-800 flex items-start justify-between gap-2.5 text-xs"
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {item.redMark ? (
                          <span className="px-1.5 py-0.5 rounded bg-rose-500/20 text-rose-300 font-semibold text-[11px]">
                            残局红印
                          </span>
                        ) : (
                          <span className="px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300 text-[11px]">
                            已消印
                          </span>
                        )}
                        <span className="text-slate-200 font-medium break-words">{item.stem}</span>
                      </div>
                      <div className="text-[11px] text-slate-400 break-all">
                        SymPy 结论：{item.standardDisplay} · {item.reason}
                      </div>
                    </div>
                    {item.redMark && (
                      <button
                        type="button"
                        onClick={async () => {
                          await api.clearRedMark(item.entryId)
                          onRefreshData()
                        }}
                        className="shrink-0 px-2.5 py-1 rounded border border-slate-700 text-[11px] text-slate-300 hover:text-emerald-300 cursor-pointer"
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
