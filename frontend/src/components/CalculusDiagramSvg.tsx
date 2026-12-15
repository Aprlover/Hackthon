import type { ProblemType } from '../types'

interface DiagramProps {
  topic: ProblemType
  variant?: 'card' | 'chalkboard'
  className?: string
}

interface Palette {
  bg: string
  grid: string
  axis: string
  primary: string
  secondary: string
  accent: string
  warn: string
  ok: string
  text: string
  muted: string
}

function getPalette(variant: 'card' | 'chalkboard'): Palette {
  if (variant === 'chalkboard') {
    return {
      bg: '#101421',
      grid: 'rgba(148, 163, 184, 0.14)',
      axis: 'rgba(226, 232, 240, 0.52)',
      primary: '#60a5fa',
      secondary: '#a78bfa',
      accent: '#fbbf24',
      warn: '#fb7185',
      ok: '#34d399',
      text: '#f8fafc',
      muted: '#94a3b8',
    }
  }
  return {
    bg: 'var(--bg-elevated)',
    grid: 'rgba(120, 130, 150, 0.16)',
    axis: 'rgba(120, 130, 150, 0.55)',
    primary: '#6346f5',
    secondary: '#0ea5e9',
    accent: '#d97706',
    warn: '#e11d48',
    ok: '#16a34a',
    text: 'var(--text-primary)',
    muted: 'var(--text-muted)',
  }
}

/**
 * Pure 3B1B-inspired precision SVG geometric diagram for each of the 4 core calculus chapters.
 * Automatically adapts to Light/Dark card surfaces AND dark chalkboard micro-lectures.
 */
export function CalculusDiagramSvg({ topic, variant = 'card', className = '' }: DiagramProps) {
  const c = getPalette(variant)

  if (topic === 'derivative') {
    // Chain rule: y = sin(x^2) with tangent line at x0 and zoomed inner-layer stretch factor 2x
    return (
      <svg viewBox="0 0 420 170" className={`w-full h-auto rounded-[10px] ${className}`} role="img" aria-label="链式法则与切线斜率几何示意图">
        <rect width="420" height="170" rx="10" fill={c.bg} />
        {/* Coordinate Grid */}
        {[35, 70, 105, 140].map((y) => (
          <line key={y} x1="28" y1={y} x2="265" y2={y} stroke={c.grid} strokeWidth="1" />
        ))}
        {[60, 110, 160, 210, 260].map((x) => (
          <line key={x} x1={x} y1="18" x2={x} y2="150" stroke={c.grid} strokeWidth="1" />
        ))}
        {/* Axes */}
        <line x1="24" y1="108" x2="262" y2="108" stroke={c.axis} strokeWidth="1.3" />
        <line x1="56" y1="152" x2="56" y2="20" stroke={c.axis} strokeWidth="1.3" />
        <text x="266" y="112" fill={c.muted} fontSize="10" fontFamily="monospace">x</text>
        <text x="43" y="25" fill={c.muted} fontSize="10" fontFamily="monospace">y</text>

        {/* Curve y = sin(x^2) accelerating frequency */}
        <path
          d="M 56 108 C 84 107, 108 75, 130 48 C 148 27, 164 33, 178 81 C 190 123, 202 146, 214 113 C 224 85, 234 38, 244 56 C 250 67, 255 104, 259 124"
          fill="none"
          stroke={c.primary}
          strokeWidth="2.5"
          strokeLinecap="round"
        />

        {/* Tangent Line at x0 */}
        <line x1="86" y1="115" x2="174" y2="25" stroke={c.accent} strokeWidth="2.2" strokeDasharray="5 3" />
        {/* Slope triangle dx / dy */}
        <line x1="122" y1="78" x2="154" y2="78" stroke={c.ok} strokeWidth="1.5" />
        <line x1="154" y1="78" x2="154" y2="46" stroke={c.ok} strokeWidth="1.5" />
        <text x="132" y="90" fill={c.ok} fontSize="9.5" fontWeight="600">Δx</text>
        <text x="159" y="65" fill={c.ok} fontSize="9.5" fontWeight="600">Δy</text>

        {/* Tangent point */}
        <circle cx="122" cy="78" r="4.5" fill={c.accent} stroke="#ffffff" strokeWidth="1.5" />
        {/* Zero-collision clean header & footer legend strip inside clear margin */}
        <text x="64" y="25" fill={c.primary} fontSize="10.5" fontWeight="700">y = sin(x²)</text>
        <rect x="64" y="131" width="118" height="18" rx="5" fill={c.accent} fillOpacity="0.14" />
        <text x="123" y="143" textAnchor="middle" fill={c.accent} fontSize="9.5" fontWeight="700">切线 k = 2x cos(x²)</text>

        {/* Right Side: Chain Rule 2-Stage Pipeline */}
        <rect x="284" y="22" width="122" height="126" rx="8" fill={variant === 'chalkboard' ? 'rgba(255,255,255,0.04)' : 'rgba(99,70,245,0.06)'} stroke={c.grid} />
        <text x="345" y="40" textAnchor="middle" fill={c.text} fontSize="10.5" fontWeight="700">复合传导链</text>
        <rect x="296" y="50" width="98" height="24" rx="6" fill={c.primary} fillOpacity="0.16" stroke={c.primary} strokeWidth="1" />
        <text x="345" y="66" textAnchor="middle" fill={c.text} fontSize="10" fontWeight="600">内层 u = x² → 2x</text>
        <line x1="345" y1="74" x2="345" y2="91" stroke={c.accent} strokeWidth="1.6" />
        <polygon points="341,89 349,89 345,95" fill={c.accent} />
        <rect x="296" y="96" width="98" height="24" rx="6" fill={c.accent} fillOpacity="0.16" stroke={c.accent} strokeWidth="1" />
        <text x="345" y="112" textAnchor="middle" fill={c.text} fontSize="10" fontWeight="600">外层 sin(u) → cos(u)</text>
        <text x="345" y="138" textAnchor="middle" fill={c.ok} fontSize="10" fontWeight="700">总导数 = 两者相乘</text>
      </svg>
    )
  }

  if (topic === 'extrema') {
    // Side-by-side comparison: True Extrema (x^3 - 3x^2 + 2) vs False Stationary Point (x^3)
    return (
      <svg viewBox="0 0 420 170" className={`w-full h-auto rounded-[10px] ${className}`} role="img" aria-label="真极值与伪驻点对比示意图">
        <rect width="420" height="170" rx="10" fill={c.bg} />
        {/* Divider */}
        <line x1="210" y1="16" x2="210" y2="154" stroke={c.grid} strokeWidth="1.2" strokeDasharray="4 4" />

        {/* LEFT: True Peak & Valley */}
        <text x="105" y="24" textAnchor="middle" fill={c.ok} fontSize="10.5" fontWeight="700">✓ 真极值：一阶导变号</text>
        <line x1="22" y1="108" x2="194" y2="108" stroke={c.axis} strokeWidth="1.2" />
        <line x1="78" y1="148" x2="78" y2="34" stroke={c.axis} strokeWidth="1.2" />
        <path
          d="M 32 146 C 50 92, 62 56, 78 56 C 98 56, 114 128, 134 128 C 152 128, 168 88, 186 38"
          fill="none"
          stroke={c.primary}
          strokeWidth="2.5"
          strokeLinecap="round"
        />
        {/* Horizontal tangents */}
        <line x1="56" y1="56" x2="100" y2="56" stroke={c.accent} strokeWidth="1.8" strokeDasharray="4 2" />
        <line x1="112" y1="128" x2="156" y2="128" stroke={c.ok} strokeWidth="1.8" strokeDasharray="4 2" />
        <circle cx="78" cy="56" r="4.5" fill={c.accent} stroke="#ffffff" strokeWidth="1.5" />
        <circle cx="134" cy="128" r="4.5" fill={c.ok} stroke="#ffffff" strokeWidth="1.5" />
        <text x="104" y="54" fill={c.accent} fontSize="9.5" fontWeight="700">极大值 (+ → -)</text>
        <text x="116" y="144" fill={c.ok} fontSize="9.5" fontWeight="700">极小值 (- → +)</text>
        <text x="34" y="45" fill={c.muted} fontSize="9.5">f(x)=x³-3x²+2</text>

        {/* RIGHT: False Stationary Point x^3 */}
        <text x="315" y="24" textAnchor="middle" fill={c.warn} fontSize="10.5" fontWeight="700">✕ 伪驻点：停顿但不变号</text>
        <line x1="228" y1="92" x2="400" y2="92" stroke={c.axis} strokeWidth="1.2" />
        <line x1="314" y1="148" x2="314" y2="34" stroke={c.axis} strokeWidth="1.2" />
        <path
          d="M 244 146 C 276 138, 294 94, 314 92 C 334 90, 352 46, 384 38"
          fill="none"
          stroke={c.secondary}
          strokeWidth="2.5"
          strokeLinecap="round"
        />
        <line x1="286" y1="92" x2="342" y2="92" stroke={c.warn} strokeWidth="1.8" strokeDasharray="4 2" />
        <circle cx="314" cy="92" r="4.5" fill={c.warn} stroke="#ffffff" strokeWidth="1.5" />
        <text x="236" y="46" fill={c.muted} fontSize="9.5">g(x) = x³</text>
        <text x="242" y="114" fill={c.warn} fontSize="9.5" fontWeight="600">左增 (+)</text>
        <text x="344" y="79" fill={c.warn} fontSize="9.5" fontWeight="600">右仍增 (+)</text>
        <text x="315" y="146" textAnchor="middle" fill={c.warn} fontSize="9.5" fontWeight="700">g&apos;(0)=0 但无极值</text>
      </svg>
    )
  }

  if (topic === 'inflection') {
    // Concave down (orange) -> Inflection point x=1 with crossing tangent -> Concave up (indigo)
    return (
      <svg viewBox="0 0 420 170" className={`w-full h-auto rounded-[10px] ${className}`} role="img" aria-label="曲线凹凸性与拐点切线穿透示意图">
        <rect width="420" height="170" rx="10" fill={c.bg} />
        {[40, 85, 130].map((y) => (
          <line key={y} x1="30" y1={y} x2="392" y2={y} stroke={c.grid} strokeWidth="1" />
        ))}
        {[90, 150, 210, 270, 330].map((x) => (
          <line key={x} x1={x} y1="20" x2={x} y2="152" stroke={c.grid} strokeWidth="1" />
        ))}
        {/* Axes */}
        <line x1="30" y1="90" x2="394" y2="90" stroke={c.axis} strokeWidth="1.3" />
        <line x1="150" y1="152" x2="150" y2="20" stroke={c.axis} strokeWidth="1.3" />

        {/* Left branch: Concave Down (f'' < 0) */}
        <path
          d="M 54 146 C 90 42, 156 38, 210 85"
          fill="none"
          stroke={c.accent}
          strokeWidth="3"
          strokeLinecap="round"
        />
        {/* Right branch: Concave Up (f'' > 0) */}
        <path
          d="M 210 85 C 264 132, 330 128, 366 26"
          fill="none"
          stroke={c.primary}
          strokeWidth="3"
          strokeLinecap="round"
        />

        {/* Crossing tangent line at inflection point */}
        <line x1="146" y1="30" x2="274" y2="140" stroke={c.ok} strokeWidth="2" strokeDasharray="5 3" />
        <circle cx="210" cy="85" r="5.5" fill={c.ok} stroke="#ffffff" strokeWidth="1.8" />

        {/* Annotations */}
        <rect x="44" y="24" width="110" height="22" rx="6" fill={c.accent} fillOpacity="0.15" />
        <text x="99" y="39" textAnchor="middle" fill={c.accent} fontSize="10" fontWeight="700">上凸区 f&apos;&apos;(x) &lt; 0</text>

        <rect x="266" y="124" width="112" height="22" rx="6" fill={c.primary} fillOpacity="0.15" />
        <text x="322" y="139" textAnchor="middle" fill={c.primary} fontSize="10" fontWeight="700">下凸区 f&apos;&apos;(x) &gt; 0</text>

        <text x="224" y="76" fill={c.ok} fontSize="10.5" fontWeight="700">拐点 x = 1</text>
        <text x="224" y="90" fill={c.muted} fontSize="9.5">切线直接穿透曲线</text>
      </svg>
    )
  }

  // definite_integral: Signed area (positive + negative cancellation) & integral of x sin x
  return (
    <svg viewBox="0 0 420 170" className={`w-full h-auto rounded-[10px] ${className}`} role="img" aria-label="定积分有向面积与牛顿莱布尼茨示意图">
      <rect width="420" height="170" rx="10" fill={c.bg} />
      {[38, 72, 106, 140].map((y) => (
        <line key={y} x1="28" y1={y} x2="394" y2={y} stroke={c.grid} strokeWidth="1" />
      ))}
      <line x1="28" y1="106" x2="394" y2="106" stroke={c.axis} strokeWidth="1.4" />
      <line x1="54" y1="152" x2="54" y2="18" stroke={c.axis} strokeWidth="1.4" />

      {/* Positive Area Shading [0, pi] */}
      <path
        d="M 54 106 C 102 104, 152 24, 198 36 C 234 46, 250 86, 266 106 Z"
        fill={c.primary}
        fillOpacity="0.22"
      />
      {/* Negative Area Shading [pi, 1.4pi] */}
      <path
        d="M 266 106 C 288 134, 326 146, 362 106 Z"
        fill={c.warn}
        fillOpacity="0.22"
      />

      {/* Riemann thin slices inside positive area */}
      {[94, 118, 142, 166, 190, 214, 238].map((rx, i) => {
        const heights = [18, 36, 56, 68, 70, 56, 32]
        const h = heights[i]
        return (
          <rect
            key={rx}
            x={rx}
            y={106 - h}
            width="16"
            height={h}
            fill="none"
            stroke={c.primary}
            strokeOpacity="0.45"
            strokeWidth="1"
          />
        )
      })}

      {/* Main Curve */}
      <path
        d="M 54 106 C 102 104, 152 24, 198 36 C 234 46, 250 86, 266 106 C 288 134, 326 146, 362 106"
        fill="none"
        stroke={c.primary}
        strokeWidth="2.6"
        strokeLinecap="round"
      />

      {/* Markers */}
      <circle cx="54" cy="106" r="3.8" fill={c.ok} />
      <circle cx="266" cy="106" r="4.2" fill={c.accent} stroke="#ffffff" strokeWidth="1.4" />
      <text x="48" y="121" fill={c.muted} fontSize="10" fontFamily="monospace">0</text>
      <text x="262" y="121" fill={c.accent} fontSize="11" fontWeight="700">π</text>
      <text x="174" y="80" textAnchor="middle" fill={c.primary} fontSize="11" fontWeight="700">正面积 (+π)</text>
      <text x="314" y="125" textAnchor="middle" fill={c.warn} fontSize="10" fontWeight="700">负面积 (-)</text>
      <text x="72" y="30" fill={c.text} fontSize="10.5" fontWeight="700">y = x sin x · 窄矩形无限累加</text>
    </svg>
  )
}

/**
 * Pure static SVG markup strings for embedding crisp vector math diagrams directly
 * inside the printable A4 study guide HTML (100% crisp at any print DPI!).
 */
export function getCalculusDiagramSvgString(topic: ProblemType): string {
  if (topic === 'derivative') {
    return `<svg viewBox="0 0 420 155" width="100%" style="display:block;max-width:520px;margin:8px 0;border-radius:8px;border:1px solid #e5e7eb;background:#f8fafc" xmlns="http://www.w3.org/2000/svg">
      <line x1="28" y1="98" x2="270" y2="98" stroke="#94a3b8" stroke-width="1.3"/>
      <line x1="60" y1="142" x2="60" y2="16" stroke="#94a3b8" stroke-width="1.3"/>
      <path d="M 60 98 C 88 97, 112 65, 134 38 C 152 17, 168 23, 182 71 C 194 113, 206 137, 218 103 C 228 75, 238 27, 248 45" fill="none" stroke="#4f46e5" stroke-width="2.4"/>
      <line x1="88" y1="107" x2="178" y2="15" stroke="#d97706" stroke-width="2" stroke-dasharray="5 3"/>
      <circle cx="126" cy="68" r="4.5" fill="#d97706" stroke="#fff" stroke-width="1.5"/>
      <text x="70" y="28" fill="#4f46e5" font-size="11" font-weight="700">y = sin(x²)</text>
      <text x="168" y="26" fill="#b45309" font-size="10" font-weight="700">切线斜率 k = 2x cos(x²)</text>
      <rect x="284" y="20" width="122" height="114" rx="7" fill="#eef2ff" stroke="#c7d2fe"/>
      <text x="345" y="40" text-anchor="middle" fill="#1e1b4b" font-size="10.5" font-weight="700">链式传导两步法</text>
      <text x="345" y="64" text-anchor="middle" fill="#4338ca" font-size="10">1. 内层 u = x² → 2x</text>
      <text x="345" y="88" text-anchor="middle" fill="#b45309" font-size="10">2. 外层 sin(u) → cos(u)</text>
      <text x="345" y="116" text-anchor="middle" fill="#15803d" font-size="10.5" font-weight="700">乘积：2x cos(x²)</text>
    </svg>`
  }
  if (topic === 'extrema') {
    return `<svg viewBox="0 0 420 155" width="100%" style="display:block;max-width:520px;margin:8px 0;border-radius:8px;border:1px solid #e5e7eb;background:#f8fafc" xmlns="http://www.w3.org/2000/svg">
      <line x1="210" y1="14" x2="210" y2="142" stroke="#cbd5e1" stroke-dasharray="4 4"/>
      <text x="105" y="22" text-anchor="middle" fill="#15803d" font-size="10.5" font-weight="700">✓ 真极值：一阶导变号</text>
      <line x1="24" y1="100" x2="194" y2="100" stroke="#94a3b8"/>
      <line x1="78" y1="138" x2="78" y2="30" stroke="#94a3b8"/>
      <path d="M 32 138 C 50 86, 62 50, 78 50 C 98 50, 114 120, 134 120 C 152 120, 168 82, 186 34" fill="none" stroke="#4f46e5" stroke-width="2.4"/>
      <circle cx="78" cy="50" r="4.5" fill="#d97706" stroke="#fff" stroke-width="1.5"/>
      <circle cx="134" cy="120" r="4.5" fill="#15803d" stroke="#fff" stroke-width="1.5"/>
      <text x="104" y="48" fill="#b45309" font-size="9.5" font-weight="700">极大值 (+→-)</text>
      <text x="122" y="136" fill="#15803d" font-size="9.5" font-weight="700">极小值 (-→+)</text>
      <text x="315" y="22" text-anchor="middle" fill="#be123c" font-size="10.5" font-weight="700">✕ 伪驻点：停顿不变号</text>
      <line x1="228" y1="86" x2="400" y2="86" stroke="#94a3b8"/>
      <line x1="314" y1="138" x2="314" y2="30" stroke="#94a3b8"/>
      <path d="M 244 138 C 276 130, 294 88, 314 86 C 334 84, 352 42, 384 34" fill="none" stroke="#0284c7" stroke-width="2.4"/>
      <circle cx="314" cy="86" r="4.5" fill="#be123c" stroke="#fff" stroke-width="1.5"/>
      <text x="315" y="138" text-anchor="middle" fill="#be123c" font-size="9.5" font-weight="700">g(x)=x³ 在 0 处左右皆增，无极值</text>
    </svg>`
  }
  if (topic === 'inflection') {
    return `<svg viewBox="0 0 420 155" width="100%" style="display:block;max-width:520px;margin:8px 0;border-radius:8px;border:1px solid #e5e7eb;background:#f8fafc" xmlns="http://www.w3.org/2000/svg">
      <line x1="30" y1="84" x2="394" y2="84" stroke="#94a3b8"/>
      <line x1="150" y1="142" x2="150" y2="18" stroke="#94a3b8"/>
      <path d="M 54 138 C 90 36, 156 32, 210 79" fill="none" stroke="#d97706" stroke-width="2.8"/>
      <path d="M 210 79 C 264 126, 330 122, 366 22" fill="none" stroke="#4f46e5" stroke-width="2.8"/>
      <line x1="146" y1="24" x2="274" y2="134" stroke="#15803d" stroke-width="1.8" stroke-dasharray="5 3"/>
      <circle cx="210" cy="79" r="5" fill="#15803d" stroke="#fff" stroke-width="1.6"/>
      <text x="96" y="34" text-anchor="middle" fill="#b45309" font-size="10" font-weight="700">上凸 f''(x) &lt; 0</text>
      <text x="322" y="132" text-anchor="middle" fill="#4f46e5" font-size="10" font-weight="700">下凸 f''(x) &gt; 0</text>
      <text x="224" y="74" fill="#15803d" font-size="10.5" font-weight="700">拐点 x = 1（切线穿曲线）</text>
    </svg>`
  }
  return `<svg viewBox="0 0 420 155" width="100%" style="display:block;max-width:520px;margin:8px 0;border-radius:8px;border:1px solid #e5e7eb;background:#f8fafc" xmlns="http://www.w3.org/2000/svg">
    <line x1="28" y1="98" x2="394" y2="98" stroke="#94a3b8"/>
    <line x1="54" y1="142" x2="54" y2="16" stroke="#94a3b8"/>
    <path d="M 54 98 C 102 96, 152 18, 198 30 C 234 40, 250 78, 266 98 Z" fill="#4f46e5" fill-opacity="0.18"/>
    <path d="M 266 98 C 288 126, 326 138, 362 98 Z" fill="#e11d48" fill-opacity="0.18"/>
    <path d="M 54 98 C 102 96, 152 18, 198 30 C 234 40, 250 78, 266 98 C 288 126, 326 138, 362 98" fill="none" stroke="#4f46e5" stroke-width="2.4"/>
    <circle cx="266" cy="98" r="4" fill="#d97706"/>
    <text x="174" y="74" text-anchor="middle" fill="#4338ca" font-size="11" font-weight="700">正面积 (+π)</text>
    <text x="314" y="118" text-anchor="middle" fill="#be123c" font-size="10" font-weight="700">负面积 (-)</text>
    <text x="72" y="28" fill="#1e293b" font-size="10.5" font-weight="700">定积分几何直观：有向面积累加</text>
  </svg>`
}
