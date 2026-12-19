import { Award, Check, Lock, Trophy } from 'lucide-react'
import { useState } from 'react'
import {
  ACHIEVEMENT_CATALOG,
  equipAchievementTitle,
  loadAchievementState,
  type AchievementCategory,
  type AchievementState,
  type AchievementTier,
} from '../../utils/achievementStore'
import { gameSfx } from '../../utils/miniGameAudio'

interface Props {
  versionNonce: number
  onTitleChanged?: () => void
}

const CATEGORY_TABS: Array<{ id: 'all' | AchievementCategory; label: string }> = [
  { id: 'all', label: '全部勋章' },
  { id: 'discipline', label: '学科征服' },
  { id: 'lab', label: '实验规范' },
  { id: 'study', label: '备考坚持' },
  { id: 'creation', label: '工坊茶馆' },
]

const TIER_COLORS: Record<AchievementTier, { label: string; color: string; bg: string }> = {
  bronze: { label: '青铜', color: '#f59e0b', bg: 'rgba(245, 158, 11, 0.16)' },
  silver: { label: '白银', color: '#38bdf8', bg: 'rgba(56, 189, 248, 0.16)' },
  gold: { label: '典金', color: '#e6c36a', bg: 'rgba(230, 195, 106, 0.2)' },
  legendary: { label: '传奇', color: '#c084fc', bg: 'rgba(192, 132, 252, 0.18)' },
}

export function AchievementWallCard({ versionNonce, onTitleChanged }: Props) {
  void versionNonce
  const [cat, setCat] = useState<'all' | AchievementCategory>('all')
  const [state, setState] = useState<AchievementState>(() => loadAchievementState())

  // Keep fresh whenever parent refreshes caches
  const liveState = loadAchievementState()
  const records = liveState.records || state.records
  const equippedId = liveState.equippedTitleId ?? state.equippedTitleId

  const unlockedCount = ACHIEVEMENT_CATALOG.filter((a) => Boolean(records[a.id]?.unlockedAt)).length
  const visible =
    cat === 'all' ? ACHIEVEMENT_CATALOG : ACHIEVEMENT_CATALOG.filter((a) => a.category === cat)

  // Sort unlocked first
  const sorted = [...visible].sort((a, b) => {
    const ua = records[a.id]?.unlockedAt ? 1 : 0
    const ub = records[b.id]?.unlockedAt ? 1 : 0
    return ub - ua
  })

  const handleEquip = (id: string) => {
    const nextId = equippedId === id ? null : id
    const next = equipAchievementTitle(nextId)
    setState(next)
    gameSfx.playTap(640)
    onTitleChanged?.()
  }

  return (
    <div className="ui-surface rounded-[18px] p-4 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="text-sm font-bold font-display ui-text-primary flex items-center gap-1.5">
            <Trophy className="w-4 h-4 shrink-0" style={{ color: 'var(--relic)' }} />
            <span>秩序勋章墙（成就与称号系统）</span>
          </div>
          <div className="text-[11px] ui-text-muted mt-0.5 tabular-nums">
            已解锁 {unlockedCount} / {ACHIEVEMENT_CATALOG.length} 枚勋章 · 点击已解锁勋章可切换佩戴荣誉称号
          </div>
        </div>
        <span
          className="px-2 py-0.5 rounded-full text-[11px] font-bold tabular-nums shrink-0"
          style={{ background: 'var(--relic-soft)', color: 'var(--relic)' }}
        >
          {Math.round((unlockedCount / Math.max(1, ACHIEVEMENT_CATALOG.length)) * 100)}%
        </span>
      </div>

      {/* Category Filter Strip */}
      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
        {CATEGORY_TABS.map((t) => {
          const active = cat === t.id
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setCat(t.id)}
              className={`px-2.5 py-1 rounded-full text-[11px] font-semibold whitespace-nowrap cursor-pointer transition border ${
                active
                  ? 'border-transparent'
                  : 'ui-text-secondary border-[var(--border-subtle)] hover:ui-text-primary'
              }`}
              style={
                active
                  ? { background: 'var(--accent)', color: 'var(--accent-fg)' }
                  : { background: 'var(--bg-elevated)' }
              }
            >
              {t.label}
            </button>
          )
        })}
      </div>

      {/* Badges Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        {sorted.map((badge) => {
          const rec = records[badge.id]
          const unlocked = Boolean(rec?.unlockedAt)
          const prog = Math.min(badge.target, rec?.progress || 0)
          const pct = Math.round((prog / Math.max(1, badge.target)) * 100)
          const tier = TIER_COLORS[badge.tier]
          const equipped = equippedId === badge.id

          return (
            <div
              key={badge.id}
              className="rounded-[12px] p-2.5 border transition flex flex-col justify-between gap-2"
              style={{
                background: unlocked ? 'var(--bg-surface)' : 'var(--bg-elevated)',
                borderColor: equipped
                  ? 'var(--relic)'
                  : unlocked
                    ? `${tier.color}55`
                    : 'var(--border-subtle)',
                opacity: unlocked ? 1 : 0.78,
              }}
            >
              <div className="flex items-start gap-2.5">
                <div
                  className="w-9 h-9 rounded-[10px] flex items-center justify-center text-base font-black shrink-0"
                  style={
                    unlocked
                      ? { background: tier.bg, color: tier.color, border: `1px solid ${tier.color}66` }
                      : { background: 'var(--bg-canvas)', color: 'var(--text-muted)', border: '1px dashed var(--border-strong)' }
                  }
                >
                  {unlocked ? badge.icon : <Lock className="w-3.5 h-3.5" />}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="text-xs font-bold ui-text-primary truncate">{badge.name}</span>
                    <span
                      className="px-1.5 py-0.2 rounded text-[9.5px] font-bold shrink-0"
                      style={{ background: tier.bg, color: tier.color }}
                    >
                      {tier.label}
                    </span>
                  </div>
                  <p className="text-[10.5px] ui-text-secondary leading-snug mt-0.5">{badge.description}</p>
                </div>
              </div>

              <div className="space-y-1">
                {!unlocked ? (
                  <div className="flex items-center gap-2 text-[10px] ui-text-muted tabular-nums">
                    <div className="flex-1 h-1.5 rounded-full overflow-hidden" style={{ background: 'var(--bg-canvas)' }}>
                      <div
                        className="h-full rounded-full"
                        style={{ width: `${pct}%`, background: tier.color }}
                      />
                    </div>
                    <span>
                      {prog}/{badge.target}
                    </span>
                  </div>
                ) : (
                  <div className="flex items-center justify-between gap-2 pt-0.5">
                    <span className="text-[10px] ui-text-muted flex items-center gap-1 truncate">
                      <Award className="w-3 h-3 shrink-0" style={{ color: tier.color }} />
                      称号「{badge.titleReward}」· {rec?.unlockedAt}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleEquip(badge.id)}
                      className="px-2 py-0.5 rounded-[7px] text-[10px] font-bold flex items-center gap-0.5 cursor-pointer shrink-0 transition"
                      style={
                        equipped
                          ? { background: 'var(--relic)', color: '#111318' }
                          : { background: 'var(--bg-elevated)', color: 'var(--text-primary)' }
                      }
                    >
                      {equipped && <Check className="w-2.5 h-2.5" />}
                      {equipped ? '已佩戴' : '佩戴称号'}
                    </button>
                  </div>
                )}
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
