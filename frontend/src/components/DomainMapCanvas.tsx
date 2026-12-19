import { useEffect, useRef } from 'react'
import type { AxiomverseDomain, DomainMapNode } from '../data/axiomverseDomains'
import { animateDomainMapEntrance } from '../utils/animeMotion'

interface Props {
  domain: AxiomverseDomain
  isDark: boolean
  /** Cleared node IDs (e.g. Math campaign acts completed) */
  clearedNodeIds: string[]
  /** Next recommended node ID to pulse-highlight */
  recommendedNodeId?: string
  onSelectNode: (node: DomainMapNode) => void
}

/**
 * Distinct SVG terrain & architectural background layer for each of the 9 Axiomverse domains.
 * Theme-aware: crisp architectural light blueprint in Pure-White Light Mode, glowing star-chart in Dark Mode.
 */
function BiomeBackdropSvg({ domain, isDark }: { domain: AxiomverseDomain; isDark: boolean }) {
  const strokeMain = domain.accent
  const lineAlpha = isDark ? 0.22 : 0.14
  const subtleAlpha = isDark ? 0.11 : 0.08

  return (
    <svg
      viewBox="0 0 100 100"
      preserveAspectRatio="none"
      className="absolute inset-0 w-full h-full pointer-events-none select-none"
      aria-hidden="true"
    >
      <defs>
        <radialGradient id={`glow-${domain.worldId}`} cx="50%" cy="35%" r="65%">
          <stop offset="0%" stopColor={strokeMain} stopOpacity={isDark ? 0.24 : 0.11} />
          <stop offset="100%" stopColor={strokeMain} stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect x="0" y="0" width="100" height="100" fill={`url(#glow-${domain.worldId})`} />

      {domain.biome === 'gears' && (
        <g stroke={strokeMain} fill="none">
          <circle cx="84" cy="20" r="24" strokeOpacity={subtleAlpha} strokeWidth="0.6" strokeDasharray="2 1.8" />
          <circle cx="84" cy="20" r="16" strokeOpacity={lineAlpha} strokeWidth="0.45" />
          <circle cx="15" cy="68" r="28" strokeOpacity={subtleAlpha} strokeWidth="0.65" strokeDasharray="3 2" />
          <circle cx="15" cy="68" r="19" strokeOpacity={lineAlpha} strokeWidth="0.4" />
          <circle cx="50" cy="48" r="36" strokeOpacity={subtleAlpha} strokeWidth="0.35" strokeDasharray="1.2 2.4" />
          {/* Subtle chessboard perspective grid at bottom */}
          <path d="M0 90 H100 M0 95 H100 M20 84 L10 100 M50 84 L50 100 M80 84 L90 100" strokeOpacity={subtleAlpha} strokeWidth="0.35" />
        </g>
      )}

      {domain.biome === 'orbits' && (
        <g stroke={strokeMain} fill="none">
          <ellipse cx="50" cy="50" rx="44" ry="18" transform="rotate(-24 50 50)" strokeOpacity={lineAlpha} strokeWidth="0.5" strokeDasharray="2 1.6" />
          <ellipse cx="50" cy="50" rx="34" ry="13" transform="rotate(20 50 50)" strokeOpacity={lineAlpha} strokeWidth="0.45" />
          <ellipse cx="50" cy="50" rx="22" ry="9" transform="rotate(-12 50 50)" strokeOpacity={subtleAlpha} strokeWidth="0.4" />
          <circle cx="50" cy="50" r="4.5" fill={strokeMain} fillOpacity={isDark ? 0.25 : 0.12} strokeOpacity={lineAlpha} strokeWidth="0.5" />
        </g>
      )}

      {domain.biome === 'circuit' && (
        <g stroke={strokeMain} fill="none" strokeLinecap="square">
          <path d="M8 92 V64 L22 52 H44 V32 L62 18 H92" strokeOpacity={lineAlpha} strokeWidth="0.6" />
          <path d="M90 88 V70 L74 56 H54 V24 L36 12 H10" strokeOpacity={subtleAlpha} strokeWidth="0.5" />
          <path d="M12 24 H30 L42 36 M88 34 H68 L56 46" strokeOpacity={subtleAlpha} strokeWidth="0.45" />
          <rect x="40" y="45" width="20" height="12" rx="1.5" strokeOpacity={lineAlpha} strokeWidth="0.5" />
          <circle cx="22" cy="52" r="1.4" fill={strokeMain} fillOpacity={lineAlpha} />
          <circle cx="74" cy="56" r="1.4" fill={strokeMain} fillOpacity={lineAlpha} />
        </g>
      )}

      {domain.biome === 'hexgrid' && (
        <g stroke={strokeMain} fill="none">
          {[
            [26, 28],
            [50, 20],
            [74, 28],
            [38, 48],
            [62, 48],
            [26, 68],
            [50, 76],
            [74, 68],
          ].map(([cx, cy], i) => (
            <polygon
              key={i}
              points={`${cx},${cy - 11} ${cx + 9.5},${cy - 5.5} ${cx + 9.5},${cy + 5.5} ${cx},${cy + 11} ${cx - 9.5},${cy + 5.5} ${cx - 9.5},${cy - 5.5}`}
              strokeOpacity={i % 2 === 0 ? lineAlpha : subtleAlpha}
              strokeWidth="0.5"
            />
          ))}
        </g>
      )}

      {domain.biome === 'archipelago' && (
        <g stroke={strokeMain} fill="none">
          <path d="M6 76 Q26 68 42 78 T86 72" strokeOpacity={subtleAlpha} strokeWidth="0.45" />
          <path d="M10 52 Q34 44 58 56 T94 46" strokeOpacity={subtleAlpha} strokeWidth="0.45" />
          <path d="M8 26 Q38 18 64 28 T94 20" strokeOpacity={subtleAlpha} strokeWidth="0.45" />
          {/* Island contour rings */}
          <ellipse cx="24" cy="78" rx="14" ry="8" fill={strokeMain} fillOpacity={0.05} strokeOpacity={lineAlpha} strokeWidth="0.45" />
          <ellipse cx="74" cy="57" rx="15" ry="9" fill={strokeMain} fillOpacity={0.05} strokeOpacity={lineAlpha} strokeWidth="0.45" />
          <ellipse cx="30" cy="35" rx="13" ry="7.5" fill={strokeMain} fillOpacity={0.05} strokeOpacity={lineAlpha} strokeWidth="0.45" />
          <ellipse cx="68" cy="16" rx="14" ry="8" fill={strokeMain} fillOpacity={0.06} strokeOpacity={lineAlpha} strokeWidth="0.5" />
        </g>
      )}

      {domain.biome === 'timeline' && (
        <g stroke={strokeMain} fill="none">
          <line x1="50" y1="8" x2="50" y2="92" strokeOpacity={lineAlpha} strokeWidth="0.65" strokeDasharray="2.2 1.4" />
          {[18, 36, 56, 78].map((yy) => (
            <g key={yy}>
              <line x1="14" y1={yy} x2="86" y2={yy} strokeOpacity={subtleAlpha} strokeWidth="0.35" />
              <circle cx="50" cy={yy} r="2.2" strokeOpacity={lineAlpha} strokeWidth="0.45" />
            </g>
          ))}
        </g>
      )}

      {domain.biome === 'helix' && (
        <g stroke={strokeMain} fill="none">
          <path d="M26 92 C78 74, 22 52, 74 34 C88 28, 60 14, 34 8" strokeOpacity={lineAlpha} strokeWidth="0.65" />
          <path d="M74 92 C22 74, 78 52, 26 34 C12 28, 40 14, 66 8" strokeOpacity={lineAlpha} strokeWidth="0.65" strokeDasharray="2 1.4" />
          {[22, 34, 46, 58, 70, 82].map((yy) => (
            <line key={yy} x1="30" y1={yy} x2="70" y2={yy} strokeOpacity={subtleAlpha} strokeWidth="0.4" />
          ))}
        </g>
      )}

      {domain.biome === 'contour' && (
        <g stroke={strokeMain} fill="none">
          <path d="M8 86 Q34 62 56 76 T94 64" strokeOpacity={lineAlpha} strokeWidth="0.55" />
          <path d="M12 72 Q40 44 62 58 T92 42" strokeOpacity={lineAlpha} strokeWidth="0.5" />
          <path d="M16 54 Q46 24 68 38 T90 20" strokeOpacity={subtleAlpha} strokeWidth="0.45" />
          <path d="M24 34 Q48 12 72 22" strokeOpacity={subtleAlpha} strokeWidth="0.45" />
        </g>
      )}

      {domain.biome === 'isometric' && (
        <g stroke={strokeMain} fill="none">
          <path d="M0 78 L50 52 L100 78 M0 60 L50 34 L100 60 M0 42 L50 16 L100 42" strokeOpacity={subtleAlpha} strokeWidth="0.45" />
          <path d="M24 96 V46 L50 32 L76 46 V96" strokeOpacity={lineAlpha} strokeWidth="0.55" />
          <line x1="50" y1="10" x2="50" y2="96" strokeOpacity={subtleAlpha} strokeWidth="0.4" strokeDasharray="1.8 1.8" />
        </g>
      )}
    </svg>
  )
}

/** 由 Boss 名推断悬浮的黑棋剪影（象/马/车/后/王/兵） */
function bossGlyph(name: string): string {
  if (name.includes('王')) return '♚'
  if (name.includes('后')) return '♛'
  if (name.includes('车') || name.includes('城')) return '♜'
  if (name.includes('象')) return '♝'
  if (name.includes('马')) return '♞'
  if (name.includes('兵')) return '♟'
  return '♚'
}

const RELIC = '#e6c36a'
const ORDER = '#3fe0ee'
const CORRUPT = '#ff5a4e'

/**
 * 领域地图「遗迹攀登」：沉浸场景固定暗色。
 * 节点三态 —— 被侵蚀（黑曜裂纹 + 熔岩红微光）/ 当前幕（秩序青脉冲 + 悬浮 Boss 黑棋）/ 已净化（典金镶边）。
 */
export function DomainMapCanvas({
  domain,
  clearedNodeIds,
  recommendedNodeId,
  onSelectNode,
}: Props) {
  const containerRef = useRef<HTMLDivElement | null>(null)
  const clearedSet = new Set(clearedNodeIds)
  const clearedCount = domain.nodes.filter((n) => clearedSet.has(n.id)).length
  const pct = Math.round((clearedCount / Math.max(1, domain.nodes.length)) * 100)
  const ringC = 2 * Math.PI * 17

  useEffect(() => {
    return animateDomainMapEntrance(containerRef.current)
  }, [domain.worldId])

  const nodes = domain.nodes
  const segments = nodes.slice(1).map((pt, i) => {
    const idx = i + 1
    const prev = nodes[i]
    const mx = (prev.x + pt.x) / 2
    const my = (prev.y + pt.y) / 2
    const ctrlX = idx % 2 === 1 ? mx + 8 : mx - 8
    return {
      d: `M ${prev.x} ${prev.y} Q ${ctrlX} ${my} ${pt.x} ${pt.y}`,
      restored: clearedSet.has(prev.id) && clearedSet.has(pt.id),
    }
  })

  return (
    <div
      ref={containerRef}
      className="force-dark relative flex-1 min-h-[380px] rounded-[20px] overflow-hidden flex flex-col"
      style={{ border: '1px solid rgba(230,195,106,0.22)', background: domain.mapBgDark }}
    >
      {/* 浮岛原画放大虚化作为遗迹背景 */}
      <img
        src={`/assets/islands/${domain.worldId}.png`}
        alt=""
        aria-hidden="true"
        className="absolute left-1/2 top-[52%] w-[150%] max-w-none -translate-x-1/2 -translate-y-1/2 pointer-events-none select-none"
        style={{ filter: 'blur(3px) saturate(0.85) brightness(0.55)', opacity: 0.75 }}
      />
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background:
            'radial-gradient(90% 55% at 50% 45%, rgba(5,8,15,0.15) 0%, rgba(5,8,15,0.72) 70%, rgba(5,8,15,0.92) 100%)',
        }}
      />
      <BiomeBackdropSvg domain={domain} isDark />

      {/* 章节横幅：主角 + 台词 + 大号环形修复进度 */}
      <div className="relative z-10 p-3 pb-0">
        <div className="obsidian-glass rounded-[14px] px-3 py-2.5 flex items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5 min-w-0">
            {domain.heroAvatarUrl ? (
              <img
                src={domain.heroAvatarUrl}
                alt={domain.heroName}
                className="w-11 h-11 rounded-[12px] object-cover object-top shrink-0"
                style={{ border: `1.5px solid ${ORDER}`, boxShadow: '0 0 12px rgba(63,224,238,0.35)' }}
              />
            ) : (
              <div
                className="w-11 h-11 rounded-[12px] shrink-0 overflow-hidden flex items-center justify-center"
                style={{ background: 'radial-gradient(circle at 50% 40%, #12223a 0%, #05080f 75%)', border: `1.5px solid ${domain.accent}` }}
              >
                <img src={`/assets/islands/${domain.worldId}.png`} alt={domain.name} className="w-[130%] max-w-none h-auto" />
              </div>
            )}
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="text-[13px] font-bold font-display text-white">{domain.heroName}</span>
                <span
                  className="px-1.5 py-0.5 rounded-full text-[9px] font-bold whitespace-nowrap"
                  style={{ background: 'rgba(63,224,238,0.12)', color: ORDER }}
                >
                  {domain.heroRole}
                </span>
              </div>
              <p className="text-[10.5px] text-[#b3bccb] line-clamp-2 mt-0.5 leading-snug">{domain.heroQuote}</p>
            </div>
          </div>

          {/* 环形修复进度 */}
          <div className="shrink-0 relative w-[46px] h-[46px]" title={`修复 ${pct}%`}>
            <svg viewBox="0 0 40 40" className="w-full h-full -rotate-90">
              <circle cx="20" cy="20" r="17" fill="none" stroke="rgba(255,90,78,0.22)" strokeWidth="3" />
              <circle
                cx="20"
                cy="20"
                r="17"
                fill="none"
                stroke={pct >= 100 ? RELIC : ORDER}
                strokeWidth="3"
                strokeLinecap="round"
                strokeDasharray={ringC}
                strokeDashoffset={ringC * (1 - pct / 100)}
                style={{ transition: 'stroke-dashoffset 900ms cubic-bezier(0.22,1,0.36,1)', filter: 'drop-shadow(0 0 3px rgba(63,224,238,0.7))' }}
              />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center leading-none">
              <span className="text-[12px] font-black text-white tabular-nums">
                {domain.status === 'playable' ? pct : '—'}
              </span>
              <span className="text-[8px] text-[#7d8899] mt-0.5">修复%</span>
            </div>
          </div>
        </div>
      </div>

      {/* 遗迹攀登路径 + 节点 */}
      <div className="relative flex-1 min-h-[300px] w-full">
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 w-full h-full pointer-events-none">
          {segments.map((s, i) => (
            <g key={i}>
              <path
                d={s.d}
                fill="none"
                stroke={s.restored ? RELIC : CORRUPT}
                strokeOpacity={s.restored ? 0.3 : 0.12}
                strokeWidth="2.2"
                strokeLinecap="round"
              />
              <path
                data-map-path
                d={s.d}
                fill="none"
                stroke={s.restored ? RELIC : CORRUPT}
                strokeOpacity={s.restored ? 0.95 : 0.5}
                strokeWidth={s.restored ? 0.8 : 0.55}
                strokeDasharray={s.restored ? undefined : '1.4 2.2'}
                strokeLinecap="round"
              />
            </g>
          ))}
        </svg>

        {nodes.map((node) => {
          const isCleared = clearedSet.has(node.id)
          const isRec = recommendedNodeId === node.id && !isCleared
          const alignRight = node.x > 62

          return (
            <button
              key={node.id}
              type="button"
              onClick={() => onSelectNode(node)}
              aria-label={`${node.code} ${node.name}${isCleared ? '（已净化）' : isRec ? '（当前幕）' : '（被侵蚀）'}`}
              style={{ left: `${node.x}%`, top: `${node.y}%` }}
              className="absolute -translate-x-1/2 -translate-y-1/2 z-10 group cursor-pointer focus:outline-none"
            >
              <div data-map-node className="relative flex items-center justify-center">
                {/* 当前幕：悬浮 Boss 黑棋剪影 */}
                {isRec && (
                  <span
                    className="absolute left-1/2 -top-[34px] text-[26px] leading-none animate-boss-hover pointer-events-none"
                    style={{
                      color: '#0b0d12',
                      textShadow: `0 0 6px ${CORRUPT}, 0 0 14px rgba(255,90,78,0.55)`,
                      WebkitTextStroke: `0.6px ${CORRUPT}`,
                    }}
                    aria-hidden="true"
                  >
                    {bossGlyph(node.bossOrHazard || '')}
                  </span>
                )}

                {/* 节点石碑（菱形） */}
                <div
                  className={`relative w-[38px] h-[38px] rotate-45 rounded-[9px] flex items-center justify-center transition-transform group-active:scale-90 ${
                    isRec ? 'animate-order-pulse' : ''
                  }`}
                  style={
                    isCleared
                      ? {
                          background: 'linear-gradient(135deg, #2a2312 0%, #14110a 100%)',
                          border: `1.5px solid ${RELIC}`,
                          boxShadow: '0 0 14px rgba(230,195,106,0.45)',
                        }
                      : isRec
                        ? {
                            background: 'linear-gradient(135deg, #0d3a42 0%, #071a1f 100%)',
                            border: `2px solid ${ORDER}`,
                            boxShadow: '0 0 18px rgba(63,224,238,0.6)',
                          }
                        : {
                            background: 'linear-gradient(135deg, #15161c 0%, #08090c 100%)',
                            border: '1.5px solid rgba(255,90,78,0.55)',
                            boxShadow: '0 0 10px rgba(255,90,78,0.25)',
                          }
                  }
                >
                  <span
                    className={`-rotate-45 font-display font-black text-[12px] leading-none ${!isCleared && !isRec ? 'animate-corrupt-flicker' : ''}`}
                    style={{ color: isCleared ? RELIC : isRec ? ORDER : CORRUPT }}
                  >
                    {node.code}
                  </span>
                  {/* 侵蚀裂纹 */}
                  {!isCleared && !isRec && (
                    <svg viewBox="0 0 20 20" className="absolute inset-0 w-full h-full -rotate-0 pointer-events-none" aria-hidden="true">
                      <path d="M3 4 L8 9 L6 12 L11 17 M8 9 L13 7 L17 3" fill="none" stroke={CORRUPT} strokeOpacity="0.45" strokeWidth="0.7" />
                    </svg>
                  )}
                </div>

                {/* 名称（只显示设施名，不截断） */}
                <div
                  className={`absolute top-1/2 -translate-y-1/2 pointer-events-none px-2 py-[3px] rounded-[7px] whitespace-nowrap ${
                    alignRight ? 'right-[30px]' : 'left-[30px]'
                  }`}
                  style={{
                    background: 'rgba(6,10,18,0.78)',
                    border: `1px solid ${isCleared ? 'rgba(230,195,106,0.35)' : isRec ? 'rgba(63,224,238,0.45)' : 'rgba(255,90,78,0.22)'}`,
                    backdropFilter: 'blur(6px)',
                  }}
                >
                  <span
                    className="text-[11.5px] font-bold font-display"
                    style={{ color: isCleared ? '#f3e2b0' : isRec ? '#e8fbfd' : '#c9ced8' }}
                  >
                    {node.name}
                  </span>
                  {isCleared && <span className="ml-1 text-[9px]" style={{ color: RELIC }}>★</span>}
                  {isRec && <span className="ml-1 text-[9px] font-bold" style={{ color: ORDER }}>迎战</span>}
                </div>
              </div>
            </button>
          )
        })}
      </div>

      {/* 图例 */}
      <div className="relative z-10 flex items-center justify-center gap-3 pb-2 text-[9.5px] text-[#7d8899]">
        <span className="flex items-center gap-1"><i className="block w-2 h-2 rotate-45" style={{ border: `1px solid ${CORRUPT}` }} />被侵蚀</span>
        <span className="flex items-center gap-1"><i className="block w-2 h-2 rotate-45" style={{ border: `1px solid ${ORDER}`, background: 'rgba(63,224,238,0.3)' }} />当前幕</span>
        <span className="flex items-center gap-1"><i className="block w-2 h-2 rotate-45" style={{ border: `1px solid ${RELIC}` }} />已净化</span>
      </div>
    </div>
  )
}
