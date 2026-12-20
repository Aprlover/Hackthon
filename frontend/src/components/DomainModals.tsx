import { Activity, Check, Globe2, Play, Sparkles, Swords, X } from 'lucide-react'
import { AXIOMVERSE_DOMAINS, type AxiomverseDomain, type DomainMapNode } from '../data/axiomverseDomains'
import { AXIOM_CAMPAIGN_ACTS } from '../data/storyScripts'
import type { BattleMode } from '../types'
import { getDomainBackdropUrl } from '../utils/coverCapture'
import { AnimatedModal } from './AnimatedModal'

const CHAPTER_CN = ['一', '二', '三', '四', '五', '六', '七', '八', '九']

interface SwitcherProps {
  activeWorldId: string
  isDark: boolean
  onSelectWorld: (worldId: string) => void
  onClose: () => void
}

export function WorldSwitcherModal({ activeWorldId, isDark, onSelectWorld, onClose }: SwitcherProps) {
  return (
    <AnimatedModal
      onClose={onClose}
      zIndexClass="z-[75]"
      staggerMs={28}
      panelClassName="realm-dialog realm-switch realm-body obsidian-glass w-full sm:max-w-lg rounded-t-[24px] sm:rounded-[24px] border border-[#e6c36a]/28 overflow-hidden shadow-[0_28px_80px_rgba(0,0,0,0.82)] max-h-[calc(var(--vh,1vh)*86)] flex flex-col"
    >
      {(requestClose) => (
        <>
          <div
            data-anime-stagger
            className="shrink-0 px-4 pt-4 pb-3 border-b border-white/10 flex items-start justify-between gap-2"
            style={{
              background:
                'linear-gradient(135deg, rgba(15, 181, 200, 0.16) 0%, rgba(10, 19, 34, 0.92) 58%, rgba(230, 195, 106, 0.14) 100%)',
            }}
          >
            <div>
              <div className="flex items-center gap-1.5">
                <Globe2 className="w-4 h-4 text-[#3fe0ee]" />
                <h3 className="text-[15px] font-bold font-display text-white">万象裂陆 · 九大邦国速览</h3>
              </div>
              <p className="text-[11px] text-slate-300 mt-0.5 leading-snug">
                黑曜裂谷撕裂古大陆九大邦国——选定邦国亲手实证修复，终章与平行世界的「汐」共合大陆
              </p>
            </div>
            <button
              type="button"
              onClick={requestClose}
              className="w-8 h-8 rounded-[10px] bg-white/8 hover:bg-white/16 flex items-center justify-center text-slate-300 hover:text-white cursor-pointer shrink-0 transition"
              aria-label="关闭切换"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto no-scrollbar p-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {AXIOMVERSE_DOMAINS.map((d, idx) => {
                const active = d.worldId === activeWorldId
                const isEroded = d.status === 'upcoming'
                return (
                  <button
                    key={d.worldId}
                    data-anime-stagger
                    type="button"
                    onClick={() => {
                      onSelectWorld(d.worldId)
                      requestClose()
                    }}
                    className="group relative text-left rounded-[14px] p-3 border transition cursor-pointer active:scale-[0.98] flex items-start gap-2.5 overflow-hidden hover:border-[#e6c36a]/55"
                    style={{
                      background: active
                        ? `linear-gradient(135deg, ${d.accent}28 0%, rgba(10, 19, 33, 0.96) 100%)`
                        : isDark
                          ? 'rgba(13, 24, 40, 0.78)'
                          : 'rgba(13, 24, 40, 0.84)',
                      borderColor: active ? d.accent : 'rgba(148, 179, 209, 0.16)',
                      boxShadow: active ? `0 0 18px ${d.accent}26` : 'none',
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
                          borderColor: isEroded ? 'rgba(255, 90, 78, 0.5)' : d.accent,
                        }}
                      >
                        <img
                          src={`/assets/islands/${d.worldId}.webp`}
                          alt={d.name}
                          className="w-[130%] max-w-none h-auto group-hover:scale-110 transition-transform duration-300"
                        />
                      </div>
                    )}

                    <div className="min-w-0 flex-1 space-y-0.5">
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-xs font-bold font-display text-white truncate">
                          第{CHAPTER_CN[idx] || idx + 1}章 · {d.name}
                        </span>
                        {active ? (
                          <Check className="w-3.5 h-3.5 shrink-0" style={{ color: d.accent }} />
                        ) : isEroded ? (
                          <span
                            className="text-[9px] font-bold px-1.5 py-0.5 rounded-full shrink-0"
                            style={{ background: 'rgba(255, 90, 78, 0.18)', color: '#ff7b72' }}
                          >
                            黑曜侵蚀
                          </span>
                        ) : (
                          <span
                            className="text-[9px] font-bold px-1.5 py-0.5 rounded-full shrink-0"
                            style={{ background: `${d.accent}24`, color: d.accent }}
                          >
                            {d.statusLabel}
                          </span>
                        )}
                      </div>
                      <div className="text-[10px] font-medium text-slate-300 truncate">
                        {d.subject} · {d.testimonyTitle}
                      </div>
                      <div className="text-[10px] text-slate-400 line-clamp-1">{d.tagline}</div>
                    </div>
                  </button>
                )
              })}
            </div>
          </div>
        </>
      )}
    </AnimatedModal>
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

/**
 * Flagship Anime.js Detail Modal for Domain Map Nodes (详情弹窗).
 * Features live-drawn SVG astrolabe arcs (`data-anime-draw`), spring diamond crest (`data-anime-crest`),
 * continent architectural backdrop, and staggered choreography (`data-anime-stagger`).
 */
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
  const matchedAct = node.mathTopic
    ? AXIOM_CAMPAIGN_ACTS.find((a) => a.topic === node.mathTopic)
    : undefined
  const bossTaunt = matchedAct?.bossTaunts?.[0]
  const backdropUrl = getDomainBackdropUrl(domain.worldId)
  const accentColor = isCleared ? '#e6c36a' : node.playable ? '#3fe0ee' : '#ff5a4e'

  return (
    <AnimatedModal
      onClose={onClose}
      zIndexClass="z-[78]"
      staggerMs={46}
      panelClassName="realm-dialog obsidian-glass w-full sm:max-w-md rounded-t-[24px] sm:rounded-[24px] max-h-[calc(var(--vh,1vh)*92)] overflow-y-auto shadow-[0_30px_90px_rgba(0,0,0,0.88)] border border-[#e6c36a]/30"
    >
      {(requestClose) => (
        <div className="relative">
          {/* Atmospheric Continent Backdrop & Anime.js Drawn Astrolabe Rings */}
          <div className="relative h-36 overflow-hidden border-b border-white/10">
            <img
              src={backdropUrl}
              alt=""
              aria-hidden="true"
              className="absolute inset-0 w-full h-full object-cover scale-105 opacity-100"
              style={{ filter: 'saturate(1.1)' }}
            />
            <div
              className="absolute inset-0"
              style={{
                background:
                  'linear-gradient(180deg, rgba(6, 13, 23, 0.02) 0%, rgba(7, 14, 25, 0.18) 43%, rgba(8, 15, 27, 0.94) 100%)',
              }}
            />

            {/* Anime.js Animated Astrolabe Geometry */}
            <svg
              viewBox="0 0 360 112"
              className="pointer-events-none absolute inset-0 w-full h-full"
              aria-hidden="true"
            >
              <circle
                data-anime-draw
                cx="310"
                cy="24"
                r="52"
                fill="none"
                stroke={accentColor}
                strokeOpacity="0.34"
                strokeWidth="1"
              />
              <circle
                data-anime-draw
                cx="310"
                cy="24"
                r="34"
                fill="none"
                stroke="#e6c36a"
                strokeOpacity="0.4"
                strokeWidth="0.85"
                strokeDasharray="4 4"
              />
              <path
                data-anime-draw
                d="M 16 96 L 96 96 L 118 78 L 344 78"
                fill="none"
                stroke="#e6c36a"
                strokeOpacity="0.32"
                strokeWidth="0.9"
              />
            </svg>

            {/* Close Button */}
            <button
              type="button"
              onClick={requestClose}
              className="absolute top-3 right-3 z-20 w-8 h-8 rounded-full bg-black/55 hover:bg-black/80 border border-white/15 flex items-center justify-center text-slate-300 hover:text-white cursor-pointer transition"
              aria-label="关闭节点详情"
            >
              <X className="w-4 h-4" />
            </button>

            {/* Diamond Node Crest + Title Header */}
            <div className="relative z-10 h-full px-5 pb-3.5 flex items-end gap-3.5">
              <div
                data-anime-crest
                className="w-11 h-11 rounded-[11px] rotate-45 flex items-center justify-center shrink-0 mb-0.5 ml-1"
                style={{
                  background: isCleared
                    ? 'linear-gradient(135deg, rgba(230,195,106,0.28), rgba(18,14,7,0.92))'
                    : node.playable
                      ? 'linear-gradient(135deg, rgba(63,224,238,0.28), rgba(7,24,32,0.94))'
                      : 'linear-gradient(135deg, rgba(255,90,78,0.26), rgba(24,10,12,0.94))',
                  border: `1.8px solid ${accentColor}`,
                  boxShadow: `0 0 22px ${accentColor}55`,
                }}
              >
                <span
                  className="-rotate-45 text-[13px] font-black font-display"
                  style={{ color: accentColor }}
                >
                  {node.code}
                </span>
              </div>

              <div className="min-w-0 flex-1 pl-1">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <h3 className="text-[16px] font-bold font-display text-white truncate drop-shadow">
                    {node.name}
                  </h3>
                  {isCleared && (
                    <span
                      className="px-1.5 py-0.5 rounded-full text-[9.5px] font-bold border"
                      style={{
                        background: 'rgba(230,195,106,0.2)',
                        borderColor: 'rgba(230,195,106,0.45)',
                        color: '#fef08a',
                      }}
                    >
                      ★ 已净化
                    </span>
                  )}
                  {!node.playable && (
                    <span
                      className="px-1.5 py-0.5 rounded-full text-[9.5px] font-bold border"
                      style={{
                        background: 'rgba(255,90,78,0.18)',
                        borderColor: 'rgba(255,90,78,0.42)',
                        color: '#fca5a5',
                      }}
                    >
                      黑曜封锁
                    </span>
                  )}
                </div>
                <div className="text-[11px] text-slate-300 truncate mt-0.5">
                  {matchedAct ? `${matchedAct.actNo} · ${matchedAct.title}` : `${domain.subject} · ${node.subtitle}`}
                </div>
              </div>
            </div>
          </div>

          {/* Staggered Body Content */}
          <div className="realm-body p-4 md:p-5 space-y-3">
            {/* Protagonist & Lore Card */}
            <div
              data-anime-stagger
              className="rounded-[14px] p-3.5 space-y-1.5 border"
              style={{
                background: !isDark ? '#eaf7f7' : 'linear-gradient(135deg, rgba(34,211,238,0.08) 0%, rgba(10,18,31,0.7) 100%)',
                borderColor: 'rgba(63,224,238,0.22)',
              }}
            >
              <div className="flex items-center justify-between gap-2 text-[11px]">
                <span className="font-bold text-[#3fe0ee] truncate">
                  镇守校准师：{domain.heroName}（{domain.heroRole}）
                </span>
                <span className="text-[10px] text-[#e6c36a] shrink-0">{domain.heroArtifact}</span>
              </div>
              <p className="text-xs text-slate-100 leading-relaxed">{node.loreSnippet}</p>
            </div>

            {/* Boss Threat & Core Mechanic */}
            <div className="grid grid-cols-1 gap-2.5">
              <div
                data-anime-stagger
                className="rounded-[14px] p-3.5 border space-y-1"
                style={{
                  background: !isDark ? '#fff0eb' : 'linear-gradient(135deg, rgba(255,90,78,0.11) 0%, rgba(22,10,14,0.8) 100%)',
                  borderColor: 'rgba(255,90,78,0.34)',
                }}
              >
                <div className="flex items-center justify-between text-[10px]">
                  <span className="font-bold tracking-wide text-[#ff8a80]">黑曜谬误 · 镇守强敌</span>
                  <span className="text-[#ff5a4e] font-black text-sm">♚</span>
                </div>
                <div className="text-[13px] font-bold font-display text-white">{node.bossOrHazard}</div>
                {bossTaunt && (
                  <p className="text-[11px] text-[#ffd1cc] italic leading-snug pt-0.5">「{bossTaunt}」</p>
                )}
              </div>

              <div
                data-anime-stagger
                className="rounded-[13px] p-3 border border-white/10"
                style={{ background: 'rgba(255,255,255,0.035)' }}
              >
                <div className="text-[10px] font-semibold text-[#e6c36a] flex items-center gap-1">
                  <Sparkles className="w-3 h-3 text-[#3fe0ee]" />
                  核心校准玩法
                </div>
                <div className="text-xs text-slate-200 mt-1 leading-snug">{node.mechanicPreview}</div>
              </div>
            </div>

            {/* Action Area */}
            <div data-anime-stagger className="pt-1">
              {node.mathTopic || node.schoolStage ? (
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold text-slate-300">对局模式</span>
                    <div className="p-0.5 rounded-[9px] grid grid-cols-2 border border-white/15 bg-white/5">
                      <button
                        type="button"
                        onClick={() => onModeChange('practice')}
                        className={`px-3 py-1 rounded-[7px] text-[11px] font-semibold cursor-pointer transition ${
                          mode === 'practice' ? 'ui-pill-active' : 'text-slate-400 hover:text-white'
                        }`}
                      >
                        练习模式
                      </button>
                      <button
                        type="button"
                        onClick={() => onModeChange('challenge')}
                        className={`px-3 py-1 rounded-[7px] text-[11px] font-semibold cursor-pointer transition ${
                          mode === 'challenge' ? 'ui-pill-active' : 'text-slate-400 hover:text-white'
                        }`}
                      >
                        {node.schoolStage ? '挑战 · 3点生命' : '挑战 · 5水晶'}
                      </button>
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={loading}
                    onClick={() => onStartMathAct(node)}
                    className="w-full py-3 rounded-[13px] order-cta font-display text-[13.5px] font-bold tracking-wider flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
                  >
                    <Swords className="w-4 h-4" />
                    <span>{loading ? '正在展开 3D 阿克西姆棋盘...' : `迎战 · 校准「${node.name}」`}</span>
                  </button>
                </div>
              ) : node.opensMotionLab ? (
                <button
                  type="button"
                  onClick={() => {
                    requestClose()
                    onOpenMotionLab()
                  }}
                  className="w-full py-3 rounded-[13px] order-cta font-display text-[13.5px] font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Activity className="w-4 h-4" />
                  <span>开启 3 秒物理加速度实感实验室</span>
                </button>
              ) : (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={requestClose}
                    className="flex-1 py-2.5 rounded-[12px] text-xs font-semibold text-slate-300 border border-white/15 bg-white/5 hover:bg-white/10 cursor-pointer transition"
                  >
                    暂待秩序解封
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      requestClose()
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
        </div>
      )}
    </AnimatedModal>
  )
}
