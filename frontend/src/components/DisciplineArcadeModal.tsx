import { Activity, CheckCircle2, Sparkles, Volume2, VolumeX, X } from 'lucide-react'
import { useCallback, useState } from 'react'
import { createPortal } from 'react-dom'
import { gameSfx } from '../utils/miniGameAudio'
import { saveCrossSubjectLab, type MiniGameWorldId } from '../utils/v5LearningStore'
import { ArchitectureTrussGame } from './minigames/ArchitectureTrussGame'
import { BiologyHelixGame } from './minigames/BiologyHelixGame'
import { ChemistryTitrationGame } from './minigames/ChemistryTitrationGame'
import { EnglishLighthouseGame } from './minigames/EnglishLighthouseGame'
import { GeographyContourGame } from './minigames/GeographyContourGame'
import { HistoryArchiveGame } from './minigames/HistoryArchiveGame'
import { PhysicsProjectileGame } from './minigames/PhysicsProjectileGame'
import { PythonCircuitGame } from './minigames/PythonCircuitGame'

interface Props {
  worldId: MiniGameWorldId
  onClose: () => void
  onCompleted?: () => void
  onSwitchToPhysicsSensor?: () => void
}

export const ARCADE_META: Record<
  MiniGameWorldId,
  { subject: string; nation: string; gameTitle: string; subtitle: string; accent: string; monogram: string }
> = {
  entropy: {
    subject: '物理',
    nation: '熵火高地',
    gameTitle: '熵火能量弹射',
    subtitle: '斜抛轨迹 · 重力加速度与机械能守恒',
    accent: '#ea580c',
    monogram: 'ΔE',
  },
  elementia: {
    subject: '化学',
    nation: '元素公国',
    gameTitle: '紫晶滴定炼金釜',
    subtitle: '酚酞酸碱滴定终点 · 分子原子守恒配平',
    accent: '#9333ea',
    monogram: 'H₂O',
  },
  cybermatrix: {
    subject: 'Python',
    nation: '矩阵特区',
    gameTitle: '赛博总线数据包分流',
    subtitle: 'is None 空值分流 · while 循环熔断护盾',
    accent: '#0891b2',
    monogram: '</>',
  },
  babel: {
    subject: '英语',
    nation: '巴别列岛',
    gameTitle: '迷雾灯塔 · 句法架桥',
    subtitle: '高频词根信号灯 · 定语从句长难句架桥',
    accent: '#0284c7',
    monogram: 'Aa',
  },
  chronos: {
    subject: '历史',
    nation: '时序书院',
    gameTitle: '检档透光镜 · 纪年齿轮',
    subtitle: '北宋史料透光鉴伪 · 四大文明纪年啮合',
    accent: '#d97706',
    monogram: '⏳',
  },
  eden: {
    subject: '生物',
    nation: '伊甸林地',
    gameTitle: '荧光双螺旋 · 生态稳态',
    subtitle: 'DNA 碱基互补配对 · 湿地种群动态平衡',
    accent: '#059669',
    monogram: 'DNA',
  },
  terra: {
    subject: '地理',
    nation: '万象山脉',
    gameTitle: '等高线高程雷达',
    subtitle: '实时海拔剖面选线 · 寒暖洋流气候校准',
    accent: '#0d9488',
    monogram: 'N↑',
  },
  ark: {
    subject: '建筑学',
    nation: '方舟桥城',
    gameTitle: '方舟桁架力学桥',
    subtitle: '三角形稳态钢构 · 实时拉压内力通车测试',
    accent: '#e11d48',
    monogram: '△',
  },
}

export function DisciplineArcadeModal({ worldId, onClose, onCompleted, onSwitchToPhysicsSensor }: Props) {
  const meta = ARCADE_META[worldId]
  const [muted, setMuted] = useState(gameSfx.muted)
  const [completedBanner, setCompletedBanner] = useState<string | null>(null)

  const handleToggleMute = () => {
    const next = !muted
    gameSfx.muted = next
    setMuted(next)
    if (!next) gameSfx.playTap(600)
  }

  const handleGameComplete = useCallback(
    (summary: string, passedCount: number, totalCount: number) => {
      saveCrossSubjectLab({
        worldId,
        subject: meta.subject,
        title: `《${meta.gameTitle}》`,
        passedCount,
        totalCount,
        summary,
      })
      setCompletedBanner(summary)
      onCompleted?.()
    },
    [worldId, meta.subject, meta.gameTitle, onCompleted],
  )

  const modal = (
    <div
      data-no-rubber="true"
      onClick={onClose}
      className="fixed inset-0 z-[94] bg-[#030712]/82 backdrop-blur-md flex items-end md:items-center justify-center p-0 md:p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full md:max-w-xl max-h-[94dvh] rounded-t-[24px] md:rounded-[24px] bg-[#09111f] text-slate-100 border border-white/12 flex flex-col overflow-hidden shadow-[0_24px_80px_rgba(0,0,0,0.8)] safe-bottom"
      >
        {/* Header */}
        <div
          className="shrink-0 px-4 py-3 border-b border-white/10 flex items-center justify-between gap-2"
          style={{
            background: `linear-gradient(135deg, ${meta.accent}33 0%, rgba(9, 17, 31, 0.4) 100%)`,
          }}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <div
              className="w-9 h-9 rounded-[11px] flex items-center justify-center text-white font-black font-display text-xs shrink-0 shadow-md"
              style={{ background: meta.accent }}
            >
              {meta.monogram}
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span
                  className="px-1.5 py-0.5 rounded text-[9.5px] font-bold shrink-0"
                  style={{ background: `${meta.accent}30`, color: '#ffffff' }}
                >
                  {meta.subject}
                </span>
                <h2 className="text-[14.5px] font-black font-display text-white truncate">
                  {meta.gameTitle}
                </h2>
              </div>
              <p className="text-[10.5px] text-slate-300 truncate">{meta.subtitle}</p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {worldId === 'entropy' && onSwitchToPhysicsSensor && (
              <button
                type="button"
                onClick={() => {
                  onClose()
                  onSwitchToPhysicsSensor()
                }}
                className="h-8 px-2.5 rounded-[9px] bg-orange-500/20 hover:bg-orange-500/30 border border-orange-400/50 text-orange-200 text-[10.5px] font-bold flex items-center gap-1 cursor-pointer transition"
                title="切换至 3 秒真机加速度传感积分实验"
              >
                <Activity className="w-3.5 h-3.5" />
                <span>3s传感实验</span>
              </button>
            )}
            <button
              type="button"
              onClick={handleToggleMute}
              aria-label={muted ? '开启音效' : '静音'}
              className="w-8 h-8 rounded-[9px] bg-white/8 hover:bg-white/15 flex items-center justify-center text-slate-200 cursor-pointer"
            >
              {muted ? <VolumeX className="w-4 h-4 text-slate-400" /> : <Volume2 className="w-4 h-4 text-cyan-300" />}
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="关闭小游戏"
              className="w-8 h-8 rounded-[9px] bg-white/8 hover:bg-white/15 flex items-center justify-center text-slate-200 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Interactive Game Stage Body */}
        <div className="flex-1 overflow-y-auto p-3.5 space-y-3">
          {worldId === 'entropy' && <PhysicsProjectileGame onComplete={handleGameComplete} />}
          {worldId === 'elementia' && <ChemistryTitrationGame onComplete={handleGameComplete} />}
          {worldId === 'cybermatrix' && <PythonCircuitGame onComplete={handleGameComplete} />}
          {worldId === 'babel' && <EnglishLighthouseGame onComplete={handleGameComplete} />}
          {worldId === 'chronos' && <HistoryArchiveGame onComplete={handleGameComplete} />}
          {worldId === 'eden' && <BiologyHelixGame onComplete={handleGameComplete} />}
          {worldId === 'terra' && <GeographyContourGame onComplete={handleGameComplete} />}
          {worldId === 'ark' && <ArchitectureTrussGame onComplete={handleGameComplete} />}

          {completedBanner && (
            <div className="rounded-[14px] p-3 border border-emerald-400/45 bg-emerald-500/14 flex items-center justify-between gap-3">
              <div className="min-w-0 space-y-0.5">
                <div className="text-xs font-bold text-emerald-300 flex items-center gap-1.5">
                  <Sparkles className="w-4 h-4 shrink-0" />
                  <span>{meta.nation} · 学科小游戏已通关！</span>
                </div>
                <p className="text-[10.5px] text-emerald-100/85 truncate">{completedBanner}</p>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="h-8 px-3 rounded-[9px] bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-bold text-xs flex items-center gap-1 shrink-0 cursor-pointer"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                返回裂陆
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  )

  return typeof document !== 'undefined' ? createPortal(modal, document.body) : modal
}
