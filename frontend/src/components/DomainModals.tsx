import { Activity, Check, Globe2, Lock, Play, Sparkles, Swords, X } from 'lucide-react'
import { AXIOMVERSE_DOMAINS, type AxiomverseDomain, type DomainMapNode } from '../data/axiomverseDomains'
import type { BattleMode } from '../types'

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
              <h3 className="text-sm font-bold ui-text-primary">真理之穹 · 九界万象星图</h3>
            </div>
            <p className="text-[11px] ui-text-muted mt-0.5 leading-snug">
              黑曜谬误侵蚀九大学科法则棋界——每位主角镇守一座专属世界与地貌地图，点击一键跨界切换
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
          {AXIOMVERSE_DOMAINS.map((d) => {
            const active = d.worldId === activeWorldId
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
                    className="w-10 h-10 rounded-[10px] shrink-0 flex items-center justify-center text-xs font-black text-white"
                    style={{ background: d.accent }}
                  >
                    {d.heroMonogram}
                  </div>
                )}

                <div className="min-w-0 flex-1 space-y-0.5">
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-xs font-bold ui-text-primary truncate">
                      {d.subject} · {d.name}
                    </span>
                    {active ? (
                      <Check className="w-3.5 h-3.5 shrink-0" style={{ color: d.accent }} />
                    ) : d.status === 'upcoming' ? (
                      <Lock className="w-3 h-3 ui-text-muted shrink-0" />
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
                    主角：{d.heroName}（{d.heroRole}）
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
  isDark,
  mode,
  loading,
  isCleared,
  onModeChange,
  onStartMathAct,
  onOpenMotionLab,
  onReturnToAxiom,
  onClose,
}: NodeModalProps) {
  return (
    <div
      className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-md rounded-t-[22px] sm:rounded-[22px] ui-surface p-4 md:p-5 space-y-3.5 shadow-2xl"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-2.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <div
              className="w-10 h-10 rounded-[12px] flex items-center justify-center text-xs font-black text-white shrink-0"
              style={{ background: domain.accent }}
            >
              {node.code}
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 flex-wrap">
                <h3 className="text-sm font-bold ui-text-primary truncate">{node.name}</h3>
                {isCleared && (
                  <span className="px-1.5 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-500/15 text-emerald-600 dark:text-emerald-300">
                    已修复
                  </span>
                )}
                {!node.playable && (
                  <span className="px-1.5 py-0.5 rounded-full text-[10px] font-semibold border border-[var(--border-subtle)] ui-text-muted">
                    筹备预告
                  </span>
                )}
              </div>
              <div className="text-[11px] ui-text-muted truncate">
                {domain.subject} · {domain.name} · {node.subtitle}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-full ui-text-muted hover:ui-text-primary cursor-pointer"
            aria-label="关闭节点详情"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Protagonist & Crisis Card */}
        <div
          className="rounded-[13px] p-3 space-y-2 border border-[var(--border-subtle)]"
          style={{ background: isDark ? domain.accentSoftDark : domain.accentSoftLight }}
        >
          <div className="flex items-center justify-between text-[11px]">
            <span className="font-bold" style={{ color: domain.accent }}>
              镇守主角：{domain.heroName}（{domain.heroRole}）
            </span>
            <span className="text-[10px] ui-text-secondary">法器：{domain.heroArtifact}</span>
          </div>
          <p className="text-xs ui-text-primary leading-relaxed">{node.loreSnippet}</p>
        </div>

        {/* Enemy / Hazard & Core Mechanic */}
        <div className="grid grid-cols-1 gap-2">
          <div className="rounded-[12px] p-2.5 border border-[var(--border-subtle)]" style={{ background: 'var(--bg-elevated)' }}>
            <div className="text-[10px] font-semibold ui-text-muted">黑曜谬误 / 镇守强敌</div>
            <div className="text-xs font-bold ui-text-primary mt-0.5">{node.bossOrHazard}</div>
          </div>
          <div className="rounded-[12px] p-2.5 border border-[var(--border-subtle)]" style={{ background: 'var(--bg-elevated)' }}>
            <div className="text-[10px] font-semibold ui-text-muted flex items-center gap-1">
              <Sparkles className="w-3 h-3" style={{ color: domain.accent }} />
              核心交互玩法
            </div>
            <div className="text-xs ui-text-secondary mt-0.5 leading-snug">{node.mechanicPreview}</div>
          </div>
        </div>

        {/* Action Area */}
        {node.mathTopic ? (
          <div className="space-y-2.5 pt-0.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold ui-text-secondary">对局模式</span>
              <div
                className="p-0.5 rounded-[8px] grid grid-cols-2 border border-[var(--border-subtle)]"
                style={{ background: 'var(--bg-elevated)' }}
              >
                <button
                  type="button"
                  onClick={() => onModeChange('practice')}
                  className={`px-3 py-1 rounded-[6px] text-[11px] font-semibold cursor-pointer transition ${
                    mode === 'practice' ? 'ui-pill-active' : 'ui-text-secondary'
                  }`}
                >
                  练习模式
                </button>
                <button
                  type="button"
                  onClick={() => onModeChange('challenge')}
                  className={`px-3 py-1 rounded-[6px] text-[11px] font-semibold cursor-pointer transition ${
                    mode === 'challenge' ? 'ui-pill-active' : 'ui-text-secondary'
                  }`}
                >
                  挑战 · 5血
                </button>
              </div>
            </div>

            <button
              type="button"
              disabled={loading}
              onClick={() => onStartMathAct(node)}
              className="w-full py-2.5 rounded-[12px] text-xs font-bold text-white flex items-center justify-center gap-1.5 cursor-pointer shadow-sm active:scale-[0.99] transition disabled:opacity-60"
              style={{ background: domain.accent }}
            >
              <Swords className="w-4 h-4" />
              <span>{loading ? '正在展开 3D 阿克西姆棋盘...' : `立即校准 · 进入「${node.name}」`}</span>
            </button>
          </div>
        ) : node.opensMotionLab ? (
          <button
            type="button"
            onClick={() => {
              onClose()
              onOpenMotionLab()
            }}
            className="w-full py-2.5 rounded-[12px] text-xs font-bold text-white flex items-center justify-center gap-1.5 cursor-pointer shadow-sm active:scale-[0.99] transition"
            style={{ background: domain.accent }}
          >
            <Activity className="w-4 h-4" />
            <span>开启 3 秒物理加速度实感实验室</span>
          </button>
        ) : (
          <div className="flex items-center gap-2 pt-0.5">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 py-2.5 rounded-[12px] text-xs font-semibold ui-text-secondary border border-[var(--border-subtle)] cursor-pointer"
            >
              敬请期待 · v6 开放
            </button>
            <button
              type="button"
              onClick={() => {
                onClose()
                onReturnToAxiom()
              }}
              className="flex-1 py-2.5 rounded-[12px] text-xs font-bold text-white flex items-center justify-center gap-1 cursor-pointer"
              style={{ background: '#5b46f5' }}
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              <span>去数学棋界实战</span>
            </button>
          </div>
        )}
      </div>
    </div>
  )
}
