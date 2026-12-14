import { BookOpen, Camera, Compass, Flame, Lock, Play, Sparkles, Target } from 'lucide-react'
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

const GOAL_TYPES: { id: ProblemType; label: string }[] = [
  { id: 'derivative', label: '求导与变化塔切线' },
  { id: 'extrema', label: '单调性与极值' },
  { id: 'inflection', label: '凹凸与拐点' },
  { id: 'definite_integral', label: '定积分计算' },
]

export function WorldMapView({ worlds, presets, profile, wrongNotebook, apiHealth, onStartBattle, onRefreshData }: Props) {
  const [showUpload, setShowUpload] = useState(false)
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
    <div className="max-w-5xl mx-auto px-4 py-6 space-y-6">
      {/* Top Hero Header */}
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-amber-400/20 pb-4">
        <div>
          <div className="flex items-center gap-2 text-xs text-cyan-300 tracking-widest uppercase">
            <Compass className="w-4 h-4" />
            知识即世界法则 · AI 个性化冒险
          </div>
          <h1 className="text-2xl sm:text-3xl font-black text-white mt-1 tracking-tight">
            数理棋局 <span className="text-amber-300 font-light text-lg">· 阿克西姆文明</span>
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <button
            type="button"
            onClick={() => setShowNotebook((v) => !v)}
            className="px-3 py-2 rounded-lg axiom-card hover:border-rose-400/60 text-slate-200 flex items-center gap-1.5 cursor-pointer"
          >
            <BookOpen className="w-4 h-4 text-rose-400" />
            错题本与红印
            {activeRedMarks.length > 0 && (
              <span className="px-1.5 py-0.5 rounded-full bg-rose-500 text-white text-[10px] font-bold">
                {activeRedMarks.length}
              </span>
            )}
          </button>
          {profile && (
            <div className="px-3 py-2 rounded-lg bg-slate-900/80 border border-slate-800 text-slate-300 flex items-center gap-2">
              <Flame className="w-4 h-4 text-amber-400" />
              已攻克 <span className="font-mono font-bold text-cyan-300">{profile.totalProblemsSolved}</span> 题
            </div>
          )}
          {apiHealth && (
            <div
              className={`px-2.5 py-2 rounded-lg border text-[11px] flex items-center gap-1.5 ${
                apiHealth.visionConfigured
                  ? 'bg-emerald-500/12 border-emerald-400/40 text-emerald-300'
                  : 'bg-slate-900/80 border-slate-700 text-slate-400'
              }`}
              title={
                apiHealth.visionConfigured
                  ? `视觉识图已连线 (${apiHealth.visionModel})${apiHealth.imageGenConfigured ? ` · 剧情漫画生图已就绪 (${apiHealth.imageModel})` : ''}`
                  : '尚未在 .env 填入 VISION_API_KEY，当前处于离线示范模式'
              }
            >
              <span className={`w-2 h-2 rounded-full ${apiHealth.visionConfigured ? 'bg-emerald-400' : 'bg-amber-400'}`} />
              {apiHealth.visionConfigured ? `识图就绪 · ${apiHealth.visionModel}` : '识图未配 Key（离线模式）'}
            </div>
          )}
        </div>
      </header>

      {err && (
        <div className="p-3 rounded-lg bg-rose-500/15 border border-rose-500/40 text-xs text-rose-200">{err}</div>
      )}

      {/* Global Shared Mode Bar (Applies clearly to Entry A, Entry B, and all 4 Preset Battles) */}
      <div className="axiom-card rounded-xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-slate-300">
          <span className="font-semibold text-white whitespace-nowrap">全局棋局模式：</span>
          <span className="text-slate-400 leading-snug">
            {mode === 'challenge'
              ? '挑战模式（5 血 · 满分触发 2D 处决 · 0 血看失败漫画）'
              : '练习模式（刷作业推荐 · 超时不扣血）'}
          </span>
        </div>
        <div className="flex rounded-lg overflow-hidden border border-slate-700 bg-slate-950 shrink-0">
          <button
            type="button"
            onClick={() => setMode('practice')}
            className={`px-3 py-1.5 font-medium cursor-pointer transition ${
              mode === 'practice' ? 'bg-cyan-500 text-slate-950 font-bold' : 'text-slate-400 hover:text-white'
            }`}
          >
            练习模式
          </button>
          <button
            type="button"
            onClick={() => setMode('challenge')}
            className={`px-3 py-1.5 font-medium cursor-pointer transition ${
              mode === 'challenge' ? 'bg-amber-400 text-slate-950 font-bold' : 'text-slate-400 hover:text-white'
            }`}
          >
            挑战模式 (5血)
          </button>
        </div>
      </div>

      {/* Dual Entry Cards: Entry A (作业冒险) & Entry B (目标冒险) */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Entry A: Homework Adventure */}
        <div className="axiom-card axiom-glow-cyan rounded-2xl p-5 flex flex-col justify-between gap-4">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-1.5">
              <span className="px-2.5 py-0.5 rounded-full bg-cyan-500/20 text-cyan-300 text-xs font-semibold whitespace-nowrap">
                入口 A · 作业冒险（不写两份作业）
              </span>
              <span className="text-[11px] text-emerald-300 whitespace-nowrap">✓ SymPy 独立验算</span>
            </div>
            <h2 className="text-xl font-bold text-white">拍下今晚的高数作业，直接变成棋局</h2>
            <p className="text-xs text-slate-300 leading-relaxed">
              支持拍照裁剪遮挡姓名学号 → AI 拆题确认 → 纸上正常写作业，写完一道用公式键盘或拍照核对，自动接入变化塔切线机关与验算解析。
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowUpload(true)}
            className="w-full py-3 rounded-xl bg-gradient-to-r from-cyan-400 to-blue-500 hover:from-cyan-300 hover:to-blue-400 text-slate-950 font-bold text-sm flex items-center justify-center gap-2 cursor-pointer transition shadow-lg"
          >
            <Camera className="w-4 h-4" />
            上传高数作业照片 / 体验示例作业页
          </button>
        </div>

        {/* Entry B: Goal Adventure */}
        <div className="axiom-card rounded-2xl p-5 space-y-3.5">
          <div className="flex flex-wrap items-center justify-between gap-1.5">
            <span className="px-2.5 py-0.5 rounded-full bg-amber-400/20 text-amber-300 text-xs font-semibold flex items-center gap-1 whitespace-nowrap">
              <Target className="w-3.5 h-3.5" />
              入口 B · 目标专项冒险
            </span>
            <span className="text-[11px] text-slate-400 whitespace-nowrap">抽取 3–5 题验算题库</span>
          </div>

          <input
            type="text"
            value={goalText}
            onChange={(e) => setGoalText(e.target.value)}
            placeholder="输入本次学习目标，例如：15分钟专练链式法则与极值判断"
            className="w-full px-3 py-2 rounded-lg bg-slate-950/90 border border-slate-700 focus:border-amber-400 focus:outline-none text-xs text-slate-100"
          />

          <div className="flex flex-wrap gap-1.5">
            {GOAL_TYPES.map((gt) => {
              const active = selectedTypes.includes(gt.id)
              return (
                <button
                  key={gt.id}
                  type="button"
                  onClick={() => toggleType(gt.id)}
                  className={`px-2.5 py-1 rounded-md text-xs border cursor-pointer transition ${
                    active
                      ? 'border-amber-400/70 bg-amber-400/15 text-amber-200'
                      : 'border-slate-800 bg-slate-900/60 text-slate-400'
                  }`}
                >
                  {gt.label}
                </button>
              )
            })}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2.5 pt-1">
            <div className="flex items-center gap-1.5 text-xs text-slate-400 shrink-0">
              <span className="whitespace-nowrap">时长：</span>
              {[15, 25, 40].map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setMinutes(m)}
                  className={`px-2.5 py-1.5 rounded border cursor-pointer whitespace-nowrap shrink-0 ${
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
              className="px-4 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold text-xs flex items-center gap-1.5 cursor-pointer disabled:opacity-40 whitespace-nowrap shrink-0"
            >
              <Sparkles className="w-3.5 h-3.5 shrink-0" />
              {loading ? '生成中...' : '开启专项冒险'}
            </button>
          </div>
        </div>
      </section>

      {/* 4 Built-in Offline Preset Battles */}
      <section className="space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1">
          <h3 className="text-sm font-bold text-slate-200">阿克西姆文明 · 4 套内置示范局（离线可玩 · 双核验）</h3>
          <span className="text-xs text-slate-400">当前：{mode === 'challenge' ? '挑战模式（满分处决 / 失败漫画）' : '练习模式（超时不扣血）'}</span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {presets.map((p) => (
            <button
              key={p.presetId}
              type="button"
              disabled={loading}
              onClick={() => handlePresetStart(p.presetId)}
              className="text-left axiom-card hover:border-cyan-400/55 rounded-xl p-4 flex items-center justify-between gap-3 transition cursor-pointer group"
            >
              <div className="space-y-1">
                <div className="text-sm font-bold text-white group-hover:text-cyan-300 transition">{p.title}</div>
                <div className="text-xs text-slate-400">{p.subtitle}</div>
              </div>
              <div className="shrink-0 w-9 h-9 rounded-lg bg-cyan-500/15 border border-cyan-400/40 flex items-center justify-center text-cyan-300 group-hover:bg-cyan-400 group-hover:text-slate-950 transition">
                <Play className="w-4 h-4" />
              </div>
            </button>
          ))}
        </div>
      </section>

      {/* 9-World Knowledge Universe Map */}
      <section className="space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1">
          <h3 className="text-sm font-bold text-slate-200">知识宇宙 · 9 大学科世界蓝图</h3>
          <span className="text-xs text-slate-400">首版深度实装「数学 · 阿克西姆文明」，其余 8 个世界为后续预告</span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {worlds.map((w) => (
            <div
              key={w.worldId}
              className={`rounded-xl p-4 border transition ${
                w.playable
                  ? 'axiom-card axiom-glow-cyan'
                  : 'bg-slate-950/60 border-slate-800/80 opacity-70'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold px-2 py-0.5 rounded bg-slate-900 border border-slate-700 text-slate-200">
                  {w.subject}
                </span>
                {w.playable ? (
                  <span className="text-[11px] font-semibold text-emerald-300">● 首版可玩</span>
                ) : (
                  <span className="text-[11px] text-slate-500 flex items-center gap-1">
                    <Lock className="w-3 h-3" /> 即将开放
                  </span>
                )}
              </div>
              <div className="text-base font-bold text-white mt-2">{w.name}</div>
              <div className="text-xs text-slate-400 mt-0.5">{w.subtitle}</div>
              <div className="text-[11px] text-amber-300/90 mt-2">身份：{w.playerRole} · {w.gameplay}</div>
            </div>
          ))}
        </div>
      </section>

      {/* Wrong Notebook Drawer */}
      {showNotebook && (
        <div className="axiom-card rounded-2xl p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-white">错题本与残局红印（在后续对决中无伤做对同类题自动消印）</h3>
            <button
              type="button"
              onClick={() => setShowNotebook(false)}
              className="text-xs text-slate-400 hover:text-white cursor-pointer"
            >
              收起
            </button>
          </div>
          {wrongNotebook.length === 0 ? (
            <p className="text-xs text-slate-400">暂无错题记录，继续保持！</p>
          ) : (
            <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
              {wrongNotebook.map((item) => (
                <div key={item.entryId} className="p-3 rounded-lg bg-slate-950/80 border border-slate-800 flex items-start justify-between gap-3 text-xs">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      {item.redMark ? (
                        <span className="px-1.5 py-0.5 rounded bg-rose-500/20 text-rose-300 font-semibold">残局红印</span>
                      ) : (
                        <span className="px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300">已消印</span>
                      )}
                      <span className="text-slate-200 font-medium">{item.stem}</span>
                    </div>
                    <div className="text-slate-400">SymPy 验算结论：{item.standardDisplay} · {item.reason}</div>
                  </div>
                  {item.redMark && (
                    <button
                      type="button"
                      onClick={async () => {
                        await api.clearRedMark(item.entryId)
                        onRefreshData()
                      }}
                      className="shrink-0 px-2.5 py-1 rounded border border-slate-700 text-slate-300 hover:text-emerald-300 cursor-pointer"
                    >
                      标为已复盘
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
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
    </div>
  )
}
