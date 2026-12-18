import { Activity, Check, Globe2, Play, Sparkles, Swords, X } from 'lucide-react'
import { AXIOMVERSE_DOMAINS, type AxiomverseDomain, type DomainMapNode } from '../data/axiomverseDomains'
import { AXIOM_CAMPAIGN_ACTS } from '../data/storyScripts'
import type { BattleMode } from '../types'

const CHAPTER_CN = ['一', '二', '三', '四', '五', '六', '七', '八', '九']

interface SwitcherProps {
  activeWorldId: string
  isDark: boolean
  onSelectWorld: (worldId: string) => void
  onClose: () => void
}

export function WorldSwitcherModal({ activeWorldId, isDark, onSelectWorld, onClose }: SwitcherProps) {
  return (
    <div
      className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-lg rounded-t-[22px] sm:rounded-[22px] ui-surface p-4 md:p-5 max-h-[86vh] overflow-y-auto no-scrollbar space-y-3.5 shadow-2xl"
      >
        <div className="flex items-start justify-between gap-2">
          <div>
            <div className="flex items-center gap-1.5">
              <Globe2 className="w-4 h-4" style={{ color: 'var(--accent)' }} />
              <h3 className="text-sm font-bold font-display ui-text-primary">万象裂陆 · 九大邦国速览</h3>
            </div>
            <p className="text-[11px] ui-text-muted mt-0.5 leading-snug">
              黑曜裂谷撕裂古大陆九大邦国——选定单一邦国亲手实证修复，终章与平行世界的「汐」共同拼合大陆
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-full ui-text-muted hover:ui-text-primary cursor-pointer"
            aria-label="关闭切换"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {AXIOMVERSE_DOMAINS.map((d, idx) => {
            const active = d.worldId === activeWorldId
            const isEroded = d.status === 'upcoming'
            return (
              <button
                key={d.worldId}
                type="button"
                onClick={() => {
                  onSelectWorld(d.worldId)
                  onClose()
                }}
                className="text-left rounded-[14px] p-3 border transition cursor-pointer active:scale-[0.99] flex items-start gap-2.5"
                style={{
                  background: active ? (isDark ? d.accentSoftDark : d.accentSoftLight) : 'var(--bg-elevated)',
                  borderColor: active ? d.accent : 'var(--border-subtle)',
                }}
              >
                {d.heroAvatarUrl ? (
                  <img
                    src={d.heroAvatarUrl}
                    alt={d.heroName}
                    className="w-10 h-10 rounded-[10px] object-cover object-top shrink-0 border"
                    style={{ borderColor: d.accent }}
                  />
                ) : (
                  <div
                    className="w-10 h-10 rounded-[10px] shrink-0 overflow-hidden flex items-center justify-center border"
                    style={{
                      background: 'radial-gradient(circle at 50% 40%, #12223a 0%, #05080f 75%)',
                      borderColor: isEroded ? 'rgba(217, 68, 58, 0.5)' : d.accent,
                    }}
                  >
                    <img
                      src={`/assets/islands/${d.worldId}.png`}
                      alt={d.name}
                      className="w-[130%] max-w-none h-auto"
                    />
                  </div>
                )}

                <div className="min-w-0 flex-1 space-y-0.5">
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-xs font-bold font-display ui-text-primary truncate">
                      第{CHAPTER_CN[idx] || idx + 1}章 · {d.name}
                    </span>
                    {active ? (
                      <Check className="w-3.5 h-3.5 shrink-0" style={{ color: d.accent }} />
                    ) : isEroded ? (
                      <span
                        className="text-[9px] font-bold px-1.5 py-0.5 rounded-full shrink-0"
                        style={{ background: 'var(--corrupt-soft)', color: 'var(--corrupt)' }}
                      >
                        黑曜侵蚀
                      </span>
                    ) : (
                      <span
                        className="text-[9px] font-bold px-1.5 py-0.5 rounded-full shrink-0"
                        style={{ background: isDark ? d.accentSoftDark : d.accentSoftLight, color: d.accent }}
                      >
                        {d.statusLabel}
                      </span>
                    )}
                  </div>
                  <div className="text-[10px] font-medium ui-text-secondary truncate">
                    {d.subject} · {d.testimonyTitle}
                  </div>
                  <div className="text-[10px] ui-text-muted line-clamp-1">{d.tagline}</div>
                </div>
              </button>
            )
          })}
        </div>
      </div>
    </div>
  )
}

interface NodeModalProps {
  domain: AxiomverseDomain
  node: DomainMapNode
  isDark: boolean
  mode: BattleMode
  loading: boolean
  isCleared: boolean
  onModeChange: (m: BattleMode) => void
  onStartMathAct: (node: DomainMapNode) => void
  onOpenMotionLab: () => void
  onReturnToAxiom: () => void
  onClose: () => void
}

export function DomainNodeDetailModal({
  domain,
  node,
  mode,
  loading,
  isCleared,
  onModeChange,
  onStartMathAct,
  onOpenMotionLab,
  onReturnToAxiom,
  onClose,
}: NodeModalProps) {
  const matchedAct = node.mathTopic
    ? AXIOM_CAMPAIGN_ACTS.find((a) => a.topic === node.mathTopic)
    : undefined
  const bossTaunt = matchedAct?.bossTaunts?.[0]

  return (
    <div
      className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="force-dark obsidian-glass w-full sm:max-w-md rounded-t-[22px] sm:rounded-[22px] p-4 md:p-5 space-y-3.5 shadow-2xl"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-2.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <div
              className="w-10 h-10 rounded-[10px] rotate-45 flex items-center justify-center shrink-0 ml-1"
              style={{
                background: isCleared ? 'rgba(230,195,106,0.16)' : 'rgba(63,224,238,0.14)',
                border: `1.5px solid ${isCleared ? '#e6c36a' : node.playable ? '#3fe0ee' : '#ff5a4e'}`,
              }}
            >
              <span
                className="-rotate-45 text-xs font-black font-display"
                style={{ color: isCleared ? '#e6c36a' : node.playable ? '#3fe0ee' : '#ff5a4e' }}
              >
                {node.code}
              </span>
            </div>
            <div className="min-w-0 pl-1">
              <div className="flex items-center gap-1.5 flex-wrap">
                <h3 className="text-[15px] font-bold font-display text-white truncate">{node.name}</h3>
                {isCleared && (
                  <span
                    className="px-1.5 py-0.5 rounded-full text-[10px] font-bold"
                    style={{ background: 'rgba(230,195,106,0.18)', color: '#e6c36a' }}
                  >
                    ★ 已净化
                  </span>
                )}
                {!node.playable && (
                  <span
                    className="px-1.5 py-0.5 rounded-full text-[10px] font-bold"
                    style={{ background: 'rgba(255,90,78,0.16)', color: '#ff7b72' }}
                  >
                    黑曜封锁
                  </span>
                )}
              </div>
              <div className="text-[11px] text-[#9aa7bc] truncate">
                {matchedAct ? `${matchedAct.actNo} · ${matchedAct.title}` : `${domain.subject} · ${node.subtitle}`}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-full text-slate-400 hover:text-white cursor-pointer"
            aria-label="关闭节点详情"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Protagonist & Lore Card */}
        <div
          className="rounded-[13px] p-3 space-y-1.5 border"
          style={{ background: 'rgba(63,224,238,0.06)', borderColor: 'rgba(63,224,238,0.2)' }}
        >
          <div className="flex items-center justify-between text-[11px]">
            <span className="font-bold text-[#3fe0ee]">
              镇守校准师：{domain.heroName}（{domain.heroRole}）
            </span>
            <span className="text-[10px] text-slate-400">{domain.heroArtifact}</span>
          </div>
          <p className="text-xs text-slate-100 leading-relaxed">{node.loreSnippet}</p>
        </div>

        {/* Boss Taunt & Core Mechanic */}
        <div className="grid grid-cols-1 gap-2">
          <div
            className="rounded-[12px] p-3 border space-y-1"
            style={{ background: 'rgba(255,90,78,0.08)', borderColor: 'rgba(255,90,78,0.28)' }}
          >
            <div className="flex items-center justify-between text-[10px]">
              <span className="font-bold text-[#ff7b72]">黑曜谬误 · 镇守强敌</span>
              <span className="text-[#ff5a4e] font-black text-xs">♚</span>
            </div>
            <div className="text-xs font-bold font-display text-white">{node.bossOrHazard}</div>
            {bossTaunt && (
              <p className="text-[11px] text-[#ffd1cc] italic leading-snug">「{bossTaunt}」</p>
            )}
          </div>
          <div
            className="rounded-[12px] p-2.5 border border-white/10"
            style={{ background: 'rgba(255,255,255,0.04)' }}
          >
            <div className="text-[10px] font-semibold text-slate-400 flex items-center gap-1">
              <Sparkles className="w-3 h-3 text-[#3fe0ee]" />
              核心校准玩法
            </div>
            <div className="text-xs text-slate-200 mt-0.5 leading-snug">{node.mechanicPreview}</div>
          </div>
        </div>

        {/* Action Area */}
        {node.mathTopic ? (
          <div className="space-y-2.5 pt-0.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold text-slate-300">对局模式</span>
              <div className="p-0.5 rounded-[8px] grid grid-cols-2 border border-white/15 bg-white/5">
                <button
                  type="button"
                  onClick={() => onModeChange('practice')}
                  className={`px-3 py-1 rounded-[6px] text-[11px] font-semibold cursor-pointer transition ${
                    mode === 'practice' ? 'ui-pill-active' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  练习模式
                </button>
                <button
                  type="button"
                  onClick={() => onModeChange('challenge')}
                  className={`px-3 py-1 rounded-[6px] text-[11px] font-semibold cursor-pointer transition ${
                    mode === 'challenge' ? 'ui-pill-active' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  挑战 · 5水晶
                </button>
              </div>
            </div>

            <button
              type="button"
              disabled={loading}
              onClick={() => onStartMathAct(node)}
              className="w-full py-2.5 rounded-[12px] order-cta font-display text-[13px] font-bold tracking-wider flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
            >
              <Swords className="w-4 h-4" />
              <span>{loading ? '正在展开 3D 阿克西姆棋盘...' : `迎战 · 校准「${node.name}」`}</span>
            </button>
          </div>
        ) : node.opensMotionLab ? (
          <button
            type="button"
            onClick={() => {
              onClose()
              onOpenMotionLab()
            }}
            className="w-full py-2.5 rounded-[12px] order-cta font-display text-[13px] font-bold flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Activity className="w-4 h-4" />
            <span>开启 3 秒物理加速度实感实验室</span>
          </button>
        ) : (
          <div className="flex items-center gap-2 pt-0.5">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 py-2.5 rounded-[12px] text-xs font-semibold text-slate-300 border border-white/15 bg-white/5 cursor-pointer"
            >
              暂待秩序解封
            </button>
            <button
              type="button"
              onClick={() => {
                onClose()
                onReturnToAxiom()
              }}
              className="flex-1 py-2.5 rounded-[12px] order-cta font-display text-xs font-bold flex items-center justify-center gap-1 cursor-pointer"
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              <span>前往数学棋界</span>
            </button>
          </div>
        )}
      </div>
    </div>
  )
}
