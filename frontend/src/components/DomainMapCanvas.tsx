import { Check, Lock, Play, Sparkles, Swords } from 'lucide-react'
import type { AxiomverseDomain, DomainMapNode } from '../data/axiomverseDomains'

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

export function DomainMapCanvas({
  domain,
  isDark,
  clearedNodeIds,
  recommendedNodeId,
  onSelectNode,
}: Props) {
  const clearedSet = new Set(clearedNodeIds)
  const clearedCount = domain.nodes.filter((n) => clearedSet.has(n.id)).length
  const pct = Math.round((clearedCount / Math.max(1, domain.nodes.length)) * 100)

  // Build smooth SVG quadratic path connecting domain nodes in order
  const pathPoints = domain.nodes
  const svgPathD = pathPoints.reduce((acc, pt, idx) => {
    if (idx === 0) return `M ${pt.x} ${pt.y}`
    const prev = pathPoints[idx - 1]
    const mx = (prev.x + pt.x) / 2
    const my = (prev.y + pt.y) / 2
    const ctrlX = idx % 2 === 1 ? mx + 8 : mx - 8
    return `${acc} Q ${ctrlX} ${my} ${pt.x} ${pt.y}`
  }, '')

  return (
    <div
      className="relative flex-1 min-h-[380px] rounded-[20px] border border-[var(--border-subtle)] overflow-hidden flex flex-col"
      style={{
        background: isDark ? domain.mapBgDark : domain.mapBgLight,
      }}
    >
      {/* Biome SVG terrain backdrop */}
      <BiomeBackdropSvg domain={domain} isDark={isDark} />

      {/* Top Floating Protagonist Identity & Domain Status Card */}
      <div className="relative z-10 p-3 pb-0">
        <div
          className="rounded-[14px] px-3 py-2.5 border border-[var(--border-subtle)] backdrop-blur-md flex items-center justify-between gap-2.5 shadow-xs"
          style={{
            background: isDark ? 'rgba(13, 18, 34, 0.84)' : 'rgba(255, 255, 255, 0.90)',
          }}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            {/* Domain Protagonist Avatar / Emblem */}
            {domain.heroAvatarUrl ? (
              <img
                src={domain.heroAvatarUrl}
                alt={domain.heroName}
                className="w-10 h-10 rounded-[11px] object-cover object-top shrink-0 border-2"
                style={{ borderColor: domain.accent }}
              />
            ) : (
              <div
                className="w-10 h-10 rounded-[11px] shrink-0 flex items-center justify-center font-black text-xs text-white shadow-xs"
                style={{ background: domain.accent }}
              >
                {domain.heroMonogram}
              </div>
            )}

            <div className="min-w-0">
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="text-xs font-bold ui-text-primary">{domain.heroName}</span>
                <span
                  className="px-1.5 py-0.5 rounded-full text-[9px] font-bold"
                  style={{
                    background: isDark ? domain.accentSoftDark : domain.accentSoftLight,
                    color: domain.accent,
                  }}
                >
                  {domain.heroRole}
                </span>
                <span className="text-[10px] ui-text-muted truncate hidden sm:inline">
                  · {domain.heroArtifact}
                </span>
              </div>
              <p className="text-[10px] ui-text-secondary truncate mt-0.5">{domain.heroQuote}</p>
            </div>
          </div>

          {/* Restoration / Status Badge */}
          <div className="shrink-0 text-right">
            <div
              className="text-[10px] font-bold px-2 py-0.5 rounded-full"
              style={{
                background: isDark ? domain.accentSoftDark : domain.accentSoftLight,
                color: domain.accent,
              }}
            >
              {domain.status === 'playable' ? `修复 ${pct}%` : domain.statusLabel}
            </div>
            <div className="text-[9px] ui-text-muted mt-0.5 tabular-nums">
              {domain.nodes.length} 座地标
            </div>
          </div>
        </div>
      </div>

      {/* Interactive Map Stage (Path + Tappable Nodes) */}
      <div className="relative flex-1 min-h-[300px] w-full">
        {/* Path Overlay SVG */}
        <svg
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          className="absolute inset-0 w-full h-full pointer-events-none"
        >
          {/* Base soft track */}
          <path
            d={svgPathD}
            fill="none"
            stroke={domain.accent}
            strokeOpacity={isDark ? 0.25 : 0.20}
            strokeWidth="1.8"
            strokeLinecap="round"
          />
          {/* Animated dashed energy flow */}
          <path
            d={svgPathD}
            fill="none"
            stroke={domain.accent}
            strokeOpacity={isDark ? 0.85 : 0.68}
            strokeWidth="0.9"
            strokeDasharray="2.2 2.4"
            strokeLinecap="round"
          />
        </svg>

        {/* Interactive Nodes */}
        {domain.nodes.map((node) => {
          const isCleared = clearedSet.has(node.id)
          const isRec = recommendedNodeId === node.id
          const alignRight = node.x > 62

          return (
            <button
              key={node.id}
              type="button"
              onClick={() => onSelectNode(node)}
              style={{
                left: `${node.x}%`,
                top: `${node.y}%`,
              }}
              className="absolute -translate-x-1/2 -translate-y-1/2 z-10 group cursor-pointer focus:outline-none"
            >
              <div className="relative flex items-center justify-center">
                {/* Pulse ring on next recommended playable node */}
                {isRec && (
                  <span
                    className="absolute w-12 h-12 rounded-full animate-ping opacity-25 pointer-events-none"
                    style={{ background: domain.accent }}
                  />
                )}

                {/* Node Emblem Circle */}
                <div
                  className={`relative w-10 h-10 rounded-full flex items-center justify-center border-2 transition-transform group-hover:scale-110 group-active:scale-95 shadow-md ${
                    isRec ? 'scale-105' : ''
                  }`}
                  style={{
                    background: isCleared
                      ? '#10b981'
                      : node.playable
                        ? domain.accent
                        : isDark
                          ? '#151c30'
                          : '#ffffff',
                    borderColor: isCleared
                      ? '#34d399'
                      : node.playable
                        ? isDark
                          ? '#ffffff'
                          : '#ffffff'
                        : domain.accent,
                    color: isCleared || node.playable ? '#ffffff' : domain.accent,
                  }}
                >
                  {isCleared ? (
                    <Check className="w-4 h-4" strokeWidth={2.8} />
                  ) : node.playable ? (
                    domain.worldId === 'entropy' ? (
                      <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
                    ) : (
                      <Swords className="w-4 h-4" strokeWidth={2.2} />
                    )
                  ) : (
                    <Lock className="w-3.5 h-3.5" strokeWidth={2} />
                  )}

                  {/* Mini Roman/Act Code Chip */}
                  <span
                    className="absolute -top-1.5 -right-1.5 px-1 min-w-[16px] h-4 rounded-full text-[9px] font-black flex items-center justify-center border shadow-xs"
                    style={{
                      background: isDark ? '#0c1224' : '#ffffff',
                      borderColor: domain.accent,
                      color: domain.accent,
                    }}
                  >
                    {node.code}
                  </span>
                </div>

                {/* Floating Crisp Node Label Pill (auto-flips side near right edge so ZERO overflow on 390px!) */}
                <div
                  className={`absolute top-1/2 -translate-y-1/2 pointer-events-none px-2 py-1 rounded-[9px] border border-[var(--border-subtle)] shadow-xs backdrop-blur-sm max-w-[132px] text-left ${
                    alignRight ? 'right-11' : 'left-11'
                  }`}
                  style={{
                    background: isDark ? 'rgba(13, 18, 34, 0.88)' : 'rgba(255, 255, 255, 0.94)',
                  }}
                >
                  <div className="text-[11px] font-bold ui-text-primary leading-tight truncate flex items-center gap-1">
                    {isRec && <Sparkles className="w-2.5 h-2.5 shrink-0" style={{ color: domain.accent }} />}
                    <span className="truncate">{node.name}</span>
                  </div>
                  <div className="text-[9px] ui-text-muted leading-tight truncate mt-0.5">{node.subtitle}</div>
                </div>
              </div>
            </button>
          )
        })}
      </div>
    </div>
  )
}
