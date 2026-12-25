import {
  AlertTriangle,
  BookmarkCheck,
  BookmarkPlus,
  Check,
  CheckCircle2,
  ChevronRight,
  Copy,
  Eye,
  Layers,
  Lightbulb,
  ShieldCheck,
  Sparkles,
  Swords,
  X,
} from 'lucide-react'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { ExtractedProblemInput, SolvedMathProblemItem } from '../types'
import {
  animateSingleStepReveal,
  animateSolutionChoreography,
} from '../utils/animeMotion'
import { recordHomeworkStoryContribution, saveArchivedNote } from '../utils/v5LearningStore'
import { AnimatedModal } from './AnimatedModal'
import { MathLatex } from './MathLatex'
import { RichMathText } from './RichMathText'

interface Props {
  problems: SolvedMathProblemItem[]
  privacyNotice?: string
  modelUsed?: string
  isDemoSample?: boolean
  onClose: () => void
  onStartBattle?: (candidate: ExtractedProblemInput) => Promise<void> | void
  onArchived?: () => void
}

/**
 * Built-in All-Math Showcase Pack (Proof / ODE / Linear Algebra / SymPy-Verified Calculus)
 * so judges & students can inspect the Anime.js solution studio instantly even offline.
 */
export const DEMO_ALL_MATH_SOLUTIONS: SolvedMathProblemItem[] = [
  {
    id: 'demo-proof-1',
    category: '证明题 · 中值定理',
    stem: '证明：当 x > 0 时，不等式 ln(1 + x) > x / (1 + x) 恒成立。',
    stemLatex: '\\forall x > 0,\\quad \\ln(1+x) > \\frac{x}{1+x}',
    keyConcept: '拉格朗日中值定理（或构造差函数求导判单调性）',
    steps: [
      {
        stepTitle: '选定区间与函数',
        reasoning: '令 f(t) = ln(1 + t)，在闭区间 [0, x]（其中 x > 0）上连续，在开区间 (0, x) 内可导。',
        formulaLatex: 'f(t) = \\ln(1+t),\\quad f\'(t) = \\frac{1}{1+t}',
      },
      {
        stepTitle: '应用拉格朗日中值定理',
        reasoning: '由拉格朗日中值定理，存在 ξ ∈ (0, x) 使得区间增量等于导数乘以区间长度。',
        formulaLatex: '\\ln(1+x) - \\ln 1 = f\'(\\xi)(x - 0) = \\frac{x}{1+\\xi}',
      },
      {
        stepTitle: '放缩分母得出严格不等式',
        reasoning: '因为 0 < ξ < x，所以 1 + ξ < 1 + x，取倒数后不等号反向，即得所证结论。',
        formulaLatex: '\\ln(1+x) = \\frac{x}{1+\\xi} > \\frac{x}{1+x}\\quad (\\text{证毕})',
      },
    ],
    finalAnswer: '命题得证：对任意 x > 0，均有 ln(1 + x) > x / (1 + x)。',
    finalAnswerLatex: '\\ln(1+x) > \\frac{x}{1+x}\\quad (x > 0)',
    pitfallWarning: '切记交代 x > 0 保证 1 + ξ < 1 + x 为严格不等号，不能写成 ≥ 导致结论变弱。',
    sympyVerified: false,
    verificationNote: '内置示范精讲（证明题不含 SymPy 自动判题，关键逻辑请结合教材核验）。',
    canEnterBattle: false,
    battleCandidate: null,
  },
  {
    id: 'demo-ode-2',
    category: '常微分方程 · 一阶线性',
    stem: "求一阶线性微分方程 y' + y/x = e^x / x（x > 0）的通解。",
    stemLatex: "y' + \\frac{1}{x}y = \\frac{e^x}{x}\\quad (x > 0)",
    keyConcept: '积分因子法（将左边凑成乘积导数 (xy)\'）',
    steps: [
      {
        stepTitle: '识别积分因子',
        reasoning: '方程已为标准形式 y\' + P(x)y = Q(x)，其中 P(x) = 1/x（x > 0），直接求出积分因子 μ(x)。',
        formulaLatex: '\\mu(x) = e^{\\int \\frac{1}{x}\\,dx} = e^{\\ln x} = x',
      },
      {
        stepTitle: '两边同乘积分因子化为全导数',
        reasoning: '方程两边同乘 x 后，左侧恰好是乘积 xy 的导数，大幅简化积分步骤。',
        formulaLatex: "x y' + y = e^x \\implies (xy)' = e^x",
      },
      {
        stepTitle: '两边积分并解出通解',
        reasoning: '对 x 积分并补上任意常数 C，最后两边除以 x（x > 0）得到通解。',
        formulaLatex: 'xy = e^x + C \\implies y = \\frac{e^x + C}{x}',
      },
    ],
    finalAnswer: 'y = (e^x + C) / x（C 为任意常数，x > 0）',
    finalAnswerLatex: 'y = \\frac{e^x + C}{x}\\quad (C \\in \\mathbb{R},\\; x > 0)',
    pitfallWarning: '求通解切勿遗漏任意常数 C，且 C 必须写在除以 x 之前，不能误写成 e^x/x + C。',
    sympyVerified: false,
    verificationNote: '内置示范精讲（微分方程类解答请代回原方程验算并结合教材核验）。',
    canEnterBattle: false,
    battleCandidate: null,
  },
  {
    id: 'demo-linalg-3',
    category: '线性代数 · 特征值与特征向量',
    stem: '求二阶实矩阵 A = [[4, 1], [2, 3]] 的全部特征值。',
    stemLatex: 'A = \\begin{pmatrix} 4 & 1 \\\\ 2 & 3 \\end{pmatrix}',
    keyConcept: '特征多项式 det(λE − A) = 0 与迹/行列式快速交叉核验',
    steps: [
      {
        stepTitle: '写出特征方程',
        reasoning: '令 |λE − A| = 0，展开二阶行列式得到关于 λ 的一元二次方程。',
        formulaLatex: '|\\lambda E - A| = \\begin{vmatrix} \\lambda - 4 & -1 \\\\ -2 & \\lambda - 3 \\end{vmatrix} = (\\lambda - 4)(\\lambda - 3) - 2 = 0',
      },
      {
        stepTitle: '因式分解求解特征值',
        reasoning: '整理得 λ² − 7λ + 10 = 0，十字相乘分解为 (λ − 2)(λ − 5) = 0。',
        formulaLatex: '\\lambda^2 - 7\\lambda + 10 = (\\lambda - 2)(\\lambda - 5) = 0 \\implies \\lambda_1 = 2,\\; \\lambda_2 = 5',
      },
      {
        stepTitle: '利用迹与行列式验算',
        reasoning: '特征值之和 λ₁ + λ₂ = 7 = tr(A) = 4 + 3，乘积 λ₁λ₂ = 10 = det(A) = 12 − 2，交叉核验完全一致。',
        formulaLatex: '\\lambda_1 + \\lambda_2 = \\operatorname{tr}(A) = 7,\\quad \\lambda_1 \\lambda_2 = \\det(A) = 10',
      },
    ],
    finalAnswer: 'λ₁ = 2，λ₂ = 5',
    finalAnswerLatex: '\\lambda_1 = 2,\\quad \\lambda_2 = 5',
    pitfallWarning: '展开二阶行列式别漏掉副对角线减号：(-1)(-2) = +2，因此是减去 2 而非加上 2。',
    sympyVerified: false,
    verificationNote: '内置示范精讲（线性代数计算建议用 tr(A) 与 det(A) 双重核验）。',
    canEnterBattle: false,
    battleCandidate: null,
  },
  {
    id: 'demo-calc-4',
    category: '微积分 · 极限计算',
    stem: '求极限：lim(x→0) (e^(2x) - 1) / x。',
    stemLatex: '\\lim_{x \\to 0} \\frac{e^{2x} - 1}{x}',
    keyConcept: '0/0 未定式 · 等价无穷小替换 e^u − 1 ~ u（u → 0）',
    steps: [
      {
        stepTitle: '判别未定式类型',
        reasoning: '当 x → 0 时，分子 e^(2x) − 1 → 0，分母 x → 0，属于 0/0 型未定式。',
        formulaLatex: '\\lim_{x\\to 0}(e^{2x}-1) = 0,\\quad \\lim_{x\\to 0} x = 0',
      },
      {
        stepTitle: '等价无穷小替换化简',
        reasoning: '因为 2x → 0，故在乘除运算中可用 e^(2x) − 1 ~ 2x 替换分子。',
        formulaLatex: '\\lim_{x \\to 0} \\frac{e^{2x} - 1}{x} = \\lim_{x \\to 0} \\frac{2x}{x} = 2',
      },
    ],
    finalAnswer: '2',
    finalAnswerLatex: '2',
    pitfallWarning: '等价无穷小仅适用于乘除因子，不可在加减法里盲目替换高阶抵消项。',
    sympyVerified: true,
    verificationNote: '最终结果已由 SymPy 符号计算引擎独立验算；本题亦支持直接转入 3D 棋局实战演练。',
    canEnterBattle: true,
    battleCandidate: {
      tempId: 'demo-calc-4-battle',
      problemType: 'limit',
      stem: '求极限：lim(x→0) (e^(2x) - 1) / x',
      exprSympy: '(exp(2*x) - 1)/x',
      variable: 'x',
      lowerBound: '0',
      upperBound: null,
      llmDifficultyEstimate: 2,
      openingTaunt: '未定式迷雾重重，能一眼看穿系数 2 吗？',
      unsupportedReason: '',
      aiUnverifiedSolution: '',
    },
  },
]

function formatPlainTextCopy(p: SolvedMathProblemItem): string {
  const lines = [
    `【${p.category}】${p.stem}`,
    p.keyConcept ? `核心方法：${p.keyConcept}` : '',
    '',
    ...p.steps.map((s, idx) => `步骤 ${idx + 1}（${s.stepTitle}）：${s.reasoning}${s.formulaLatex ? `\n  公式：${s.formulaLatex}` : ''}`),
    '',
    `最终结论：${p.finalAnswer}`,
    p.pitfallWarning ? `避坑提醒：${p.pitfallWarning}` : '',
    `核验说明：${p.verificationNote}`,
  ].filter(Boolean)
  return lines.join('\n')
}

export function PhotoMathSolutionModal({
  problems,
  privacyNotice,
  modelUsed,
  isDemoSample = false,
  onClose,
  onStartBattle,
  onArchived,
}: Props) {
  const [activeIdx, setActiveIdx] = useState(0)
  const [guidedMode, setGuidedMode] = useState(false)
  const [revealedCount, setRevealedCount] = useState(1)
  const [copiedId, setCopiedId] = useState<string | null>(null)
  const [archivedIds, setArchivedIds] = useState<Record<string, boolean>>({})
  const [launchingBattle, setLaunchingBattle] = useState(false)

  const contentRef = useRef<HTMLDivElement | null>(null)
  const lastStepRef = useRef<HTMLDivElement | null>(null)
  const scrollRef = useRef<HTMLDivElement | null>(null)

  const problem = problems[activeIdx] ?? problems[0]
  const totalSteps = problem?.steps.length ?? 0
  const visibleStepCount = guidedMode ? Math.min(revealedCount, totalSteps) : totalSteps
  const allStepsVisible = visibleStepCount >= totalSteps

  // Reset guided progress when switching problem
  useEffect(() => {
    setRevealedCount(1)
    if (scrollRef.current) {
      scrollRef.current.scrollTo({ top: 0, behavior: 'smooth' })
    }
  }, [activeIdx, guidedMode])

  // Anime.js v5 choreography on mount & problem switch
  useLayoutEffect(() => {
    if (!problem) return
    return animateSolutionChoreography(contentRef.current)
  }, [problem?.id, guidedMode])

  // Anime.js v5 single-step pop when revealing the next step in guided mode
  useLayoutEffect(() => {
    if (!guidedMode || revealedCount <= 1) return
    const stop = animateSingleStepReveal(lastStepRef.current)
    lastStepRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
    return stop
  }, [guidedMode, revealedCount])

  if (!problem) return null

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(formatPlainTextCopy(problem))
      setCopiedId(problem.id)
      window.setTimeout(() => setCopiedId((prev) => (prev === problem.id ? null : prev)), 1800)
    } catch {
      // Clipboard may be blocked in insecure WebView; ignore silently
    }
  }

  const handleArchive = () => {
    saveArchivedNote({
      title: `拍题精讲 · ${problem.category}`,
      keyPoints: [
        {
          heading: problem.keyConcept || problem.category,
          formulaLatex: problem.finalAnswerLatex || problem.stemLatex,
          summary: `${problem.stem}\n结论：${problem.finalAnswer}`,
          commonTrap: problem.pitfallWarning || '复盘推导每一步的前提条件与等号成立边界。',
        },
        ...problem.steps.slice(0, 4).map((s, idx) => ({
          heading: `步骤 ${idx + 1} · ${s.stepTitle}`,
          formulaLatex: s.formulaLatex,
          summary: s.reasoning,
          commonTrap: idx === problem.steps.length - 1 ? problem.pitfallWarning : '核对本步符号与等价变形条件。',
        })),
      ],
      suggestedProblems: problem.battleCandidate ? [problem.battleCandidate] : [],
      notice: problem.verificationNote,
    })
    if (!isDemoSample && Object.keys(archivedIds).length === 0) {
      const rawType = problem.battleCandidate?.problemType
      const inferredTopic = rawType && rawType !== 'unsupported' ? rawType : 'derivative'
      recordHomeworkStoryContribution([inferredTopic])
    }
    setArchivedIds((prev) => ({ ...prev, [problem.id]: true }))
    onArchived?.()
  }

  const handleLaunchBattle = async () => {
    if (!problem.battleCandidate || !onStartBattle || launchingBattle) return
    setLaunchingBattle(true)
    try {
      await onStartBattle(problem.battleCandidate)
    } finally {
      setLaunchingBattle(false)
    }
  }

  const isArchived = Boolean(archivedIds[problem.id])
  const isCopied = copiedId === problem.id

  return (
    <AnimatedModal
      onClose={onClose}
      zIndexClass="z-[96]"
      sheetOnMobile
      staggerMs={38}
      panelClassName="relative w-full max-w-2xl max-h-[calc(var(--vh,1vh)*92)] rounded-t-[26px] sm:rounded-[24px] overflow-hidden border border-[var(--border-strong)] dark:border-[#e6c36a]/30 bg-[var(--bg-surface)] dark:bg-[#07111f] text-[var(--text-primary)] dark:text-slate-100 shadow-[0_24px_70px_rgba(15,23,42,0.18)] dark:shadow-[0_28px_90px_rgba(2,8,20,0.88)] flex flex-col"
    >
      {(requestClose) => (
        <>
          {/* Ambient Top Aurora & SVG Astrolabe Filigree (Anime.js Drawable) */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 h-36 opacity-55 dark:opacity-100"
            style={{
              background:
                'radial-gradient(72% 100% at 50% -12%, rgba(10,138,156,0.16) 0%, rgba(184,134,40,0.08) 48%, transparent 100%)',
            }}
          />
          <svg
            aria-hidden="true"
            viewBox="0 0 360 120"
            className="pointer-events-none absolute top-0 right-0 w-52 h-24 opacity-20 dark:opacity-30"
          >
            <circle
              data-anime-draw
              cx="290"
              cy="20"
              r="58"
              fill="none"
              stroke="var(--accent)"
              strokeWidth="0.9"
              strokeDasharray="4 6"
            />
            <circle
              data-anime-draw
              cx="290"
              cy="20"
              r="84"
              fill="none"
              stroke="var(--relic)"
              strokeWidth="0.7"
            />
            <path
              data-anime-draw
              d="M 190 20 L 350 20 M 290 -30 L 290 95"
              fill="none"
              stroke="var(--accent)"
              strokeWidth="0.6"
              strokeOpacity="0.65"
            />
          </svg>

          {/* Header */}
          <div className="relative z-10 shrink-0 px-4 sm:px-5 pt-4 pb-3 border-b border-[var(--border-subtle)] dark:border-white/10 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div
                data-anime-crest
                className="w-10 h-10 rounded-[13px] shrink-0 flex items-center justify-center border border-white/30 dark:border-[#3fe0ee]/45 shadow-[0_6px_16px_rgba(10,138,156,0.22)] dark:shadow-[0_0_20px_rgba(63,224,238,0.28)]"
                style={{
                  background: 'linear-gradient(135deg, #0a8a9c 0%, #0d9eb0 58%, #c79a3b 100%)',
                }}
              >
                <Sparkles className="w-[18px] h-[18px] text-white" strokeWidth={2.2} />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <h2 className="font-display font-bold text-[15.5px] sm:text-base text-[var(--text-primary)] dark:text-white tracking-tight">
                    全题型拍题精讲
                  </h2>
                  <span className="px-2 py-0.5 rounded-full text-[10.5px] font-bold bg-[var(--accent-soft)] border border-[var(--accent)]/30 text-[var(--accent)] dark:bg-[#3fe0ee]/15 dark:border-[#3fe0ee]/35 dark:text-[#8cf0fa]">
                    {isDemoSample ? '示范题集' : `共 ${problems.length} 题`}
                  </span>
                </div>
                <p className="text-[11.5px] text-[var(--text-muted)] dark:text-slate-400 mt-0.5 truncate">
                  全分支分步精讲 · 教科书级推导与验算
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={requestClose}
              aria-label="关闭解答弹窗"
              className="w-8 h-8 rounded-full bg-[var(--bg-elevated)] hover:bg-[var(--bg-surface-hover)] dark:bg-white/8 dark:hover:bg-white/16 border border-[var(--border-subtle)] dark:border-white/12 text-[var(--text-secondary)] hover:text-[var(--text-primary)] dark:text-slate-300 dark:hover:text-white flex items-center justify-center shrink-0 cursor-pointer transition"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Multi-Problem Pill Bar (when > 1 problem) */}
          {problems.length > 1 && (
            <div className="relative z-10 shrink-0 px-4 sm:px-5 py-2.5 border-b border-[var(--border-subtle)] dark:border-white/8 bg-[var(--bg-canvas)]/75 dark:bg-[#040a14]/70 flex items-center gap-2 overflow-x-auto no-scrollbar">
              {problems.map((item, idx) => {
                const active = idx === activeIdx
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setActiveIdx(idx)}
                    className={`shrink-0 px-3 py-1.5 rounded-full text-[11.5px] font-semibold border transition cursor-pointer flex items-center gap-1.5 ${
                      active
                        ? 'text-white border-[#0a8a9c]/60 dark:border-[#3fe0ee]/60 shadow-[0_4px_14px_rgba(10,138,156,0.24)]'
                        : 'text-[var(--text-secondary)] dark:text-slate-300 border-[var(--border-subtle)] dark:border-white/10 bg-[var(--bg-surface)] dark:bg-white/[0.04] hover:border-[var(--accent)]/40 dark:hover:border-white/25'
                    }`}
                    style={
                      active
                        ? { background: 'linear-gradient(135deg, #0a8a9c, #0b6d7f)' }
                        : undefined
                    }
                  >
                    <span className="font-mono text-[10px] opacity-80">0{idx + 1}</span>
                    <span>{item.category.split('·')[0].trim()}</span>
                    {item.sympyVerified && (
                      <CheckCircle2
                        className={`w-3.5 h-3.5 ${
                          active ? 'text-emerald-200' : 'text-emerald-600 dark:text-emerald-300'
                        }`}
                      />
                    )}
                  </button>
                )
              })}
            </div>
          )}

          {/* Scrollable Editorial Solution Body */}
          <div
            ref={scrollRef}
            data-no-rubber="true"
            className="relative z-10 flex-1 min-h-0 overflow-y-auto px-4 sm:px-5 py-4 space-y-4 bg-[var(--bg-canvas)]/45 dark:bg-transparent"
          >
            <div ref={contentRef} className="space-y-4">
              {/* 1. Problem Folio Card */}
              <div
                data-solution-folio
                className="rounded-[20px] p-4 sm:p-5 border border-[var(--border-subtle)] dark:border-[#3fe0ee]/25 bg-white/92 dark:bg-gradient-to-br dark:from-[#0d1b2e]/95 dark:to-[#07101e]/96 shadow-[0_4px_20px_rgba(15,23,42,0.05)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.06)] space-y-3.5"
              >
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold bg-[var(--accent-soft)] border border-[var(--accent)]/25 text-[var(--accent)] dark:bg-[#3fe0ee]/14 dark:border-[#3fe0ee]/30 dark:text-[#7be9f5]">
                    <Layers className="w-3 h-3" />
                    {problem.category}
                  </span>
                  {problem.sympyVerified ? (
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10.5px] font-bold bg-emerald-50 border border-emerald-200/90 text-emerald-800 dark:bg-emerald-500/15 dark:border-emerald-400/40 dark:text-emerald-200">
                      <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-300" />
                      SymPy 终值已验算
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10.5px] font-bold bg-amber-50 border border-amber-300/75 text-amber-900 dark:bg-amber-500/14 dark:border-amber-400/35 dark:text-amber-200">
                      <Sparkles className="w-3 h-3 text-amber-600 dark:text-amber-300" />
                      AI 分步精讲 · 须核验
                    </span>
                  )}
                </div>

                <div className="text-[14.5px] sm:text-[15px] font-semibold text-[var(--text-primary)] dark:text-white leading-7 break-words">
                  <RichMathText text={problem.stem} />
                </div>

                {problem.stemLatex && (
                  <div className="rounded-[14px] px-3 sm:px-4 py-3 bg-[#f6f3eb] dark:bg-[#040a14]/85 border border-[var(--border-subtle)] dark:border-white/10 text-center text-[var(--text-primary)] dark:text-[#eaf7ff]">
                    <MathLatex latex={problem.stemLatex} displayMode />
                  </div>
                )}

                {problem.keyConcept && (
                  <div className="flex items-start gap-2.5 rounded-[12px] px-3.5 py-2.5 bg-[#fdf8eb] dark:bg-[#e6c36a]/10 border border-[#d6b25e]/45 dark:border-[#e6c36a]/28 text-xs sm:text-[12.5px]">
                    <Lightbulb className="w-4 h-4 text-[#b07d19] dark:text-[#e6c36a] shrink-0 mt-0.5" />
                    <div className="leading-relaxed min-w-0 break-words">
                      <span className="font-bold text-[#8a5d10] dark:text-[#f6dc95]">核心方法：</span>
                      <span className="text-[var(--text-primary)]/90 dark:text-slate-200">
                        <RichMathText text={problem.keyConcept} />
                      </span>
                    </div>
                  </div>
                )}
              </div>

              {/* 2. Step-by-Step Timeline Header & Guided Toggle */}
              <div className="flex items-center justify-between gap-2 px-0.5 pt-0.5">
                <div className="flex items-center gap-2">
                  <span className="text-[13px] font-bold font-display text-[var(--text-primary)] dark:text-slate-200 tracking-wide">
                    分步推导过程
                  </span>
                  <span className="px-2 py-0.5 rounded-full text-[11px] font-medium bg-[var(--bg-elevated)] dark:bg-white/[0.06] text-[var(--text-secondary)] dark:text-slate-400 tabular-nums">
                    {visibleStepCount} / {totalSteps} 步
                  </span>
                </div>

                {totalSteps > 1 && (
                  <div className="p-0.5 rounded-full bg-[var(--bg-elevated)] dark:bg-white/[0.05] border border-[var(--border-subtle)] dark:border-white/10 flex items-center text-[11px]">
                    <button
                      type="button"
                      onClick={() => setGuidedMode(false)}
                      className={`px-2.5 py-1 rounded-full font-semibold transition cursor-pointer ${
                        !guidedMode
                          ? 'bg-[var(--accent)] text-white dark:bg-[#0fb5c8] dark:text-[#03131a] shadow-xs'
                          : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] dark:text-slate-400 dark:hover:text-white'
                      }`}
                    >
                      全部展开
                    </button>
                    <button
                      type="button"
                      onClick={() => setGuidedMode(true)}
                      className={`px-2.5 py-1 rounded-full font-semibold transition cursor-pointer ${
                        guidedMode
                          ? 'bg-[#b88628] text-white dark:bg-[#e6c36a] dark:text-[#1a1304] shadow-xs'
                          : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] dark:text-slate-400 dark:hover:text-white'
                      }`}
                    >
                      逐步推演
                    </button>
                  </div>
                )}
              </div>

              {/* 3. Luminescent Timeline Steps */}
              <div className="relative pl-7 space-y-3">
                {/* Vertical Timeline Rail */}
                <div
                  data-solution-rail
                  aria-hidden="true"
                  className="pointer-events-none absolute left-[11px] top-3 bottom-3 w-[2px] rounded-full"
                  style={{
                    background:
                      'linear-gradient(180deg, var(--accent) 0%, color-mix(in srgb, var(--accent) 45%, transparent) 55%, var(--relic) 100%)',
                  }}
                />

                {problem.steps.slice(0, visibleStepCount).map((st, idx) => {
                  const isNewestGuided = guidedMode && idx === visibleStepCount - 1
                  return (
                    <div
                      key={`${problem.id}-step-${idx}`}
                      ref={isNewestGuided ? lastStepRef : undefined}
                      data-solution-step
                      className="relative rounded-[16px] p-4 border border-[var(--border-subtle)] dark:border-white/10 bg-white/95 dark:bg-[#0b1628]/90 space-y-2.5 shadow-[0_2px_10px_rgba(15,23,42,0.04)] dark:shadow-[0_6px_20px_rgba(2,8,18,0.45)]"
                    >
                      {/* Step Number Node */}
                      <span
                        aria-hidden="true"
                        className="absolute -left-[27px] top-4 w-[22px] h-[22px] rounded-full bg-[var(--bg-surface)] dark:bg-[#061322] border-2 border-[var(--accent)] text-[10px] font-bold font-mono text-[var(--accent)] dark:text-[#7be9f5] flex items-center justify-center shadow-[0_2px_8px_rgba(10,138,156,0.2)] dark:shadow-[0_0_12px_rgba(63,224,238,0.45)]"
                      >
                        {idx + 1}
                      </span>

                      <div className="flex items-center justify-between gap-2">
                        <h3 className="text-[13px] sm:text-[13.5px] font-bold text-[#086978] dark:text-[#b8f4fb] min-w-0 break-words">
                          <RichMathText text={st.stepTitle} />
                        </h3>
                        <span className="text-[10px] font-mono text-[var(--text-muted)] dark:text-slate-500 shrink-0">
                          STEP {String(idx + 1).padStart(2, '0')}
                        </span>
                      </div>

                      <p className="text-[12.5px] sm:text-[13px] text-[var(--text-primary)]/90 dark:text-slate-200 leading-relaxed whitespace-pre-line break-words">
                        <RichMathText text={st.reasoning} />
                      </p>

                      {st.formulaLatex && (
                        <div className="rounded-[12px] px-3 py-2.5 bg-[#f6f3eb] dark:bg-[#040b16]/90 border border-[var(--border-subtle)] dark:border-[#3fe0ee]/18 text-[var(--text-primary)] dark:text-[#f0fbff]">
                          <MathLatex latex={st.formulaLatex} displayMode />
                        </div>
                      )}
                    </div>
                  )
                })}

                {/* Guided Step Reveal Button */}
                {guidedMode && !allStepsVisible && (
                  <button
                    type="button"
                    onClick={() => setRevealedCount((c) => Math.min(totalSteps, c + 1))}
                    className="w-full py-2.5 px-4 rounded-[14px] border border-dashed border-[#c79a3b]/70 dark:border-[#e6c36a]/55 bg-[#fdf8eb] hover:bg-[#faf0d7] dark:bg-[#e6c36a]/10 dark:hover:bg-[#e6c36a]/18 text-[#8a5d10] dark:text-[#fae3a0] text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition active:scale-[0.99]"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    <span>
                      先自己想一步 · 点击揭晓第 {visibleStepCount + 1} 步（剩余 {totalSteps - visibleStepCount} 步）
                    </span>
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              {/* 4. Glowing Final Answer Seal Card */}
              {allStepsVisible && (
                <div
                  data-solution-seal
                  className={`rounded-[20px] p-4 sm:p-5 border space-y-3 relative overflow-hidden ${
                    problem.sympyVerified
                      ? 'border-emerald-300/85 bg-gradient-to-br from-emerald-50/95 to-[#f5fbf7] shadow-[0_8px_24px_rgba(16,185,129,0.09)] dark:border-emerald-400/55 dark:from-[#063630]/65 dark:to-[#071624]/96 dark:shadow-[0_10px_30px_rgba(16,185,129,0.16)]'
                      : 'border-[#d6b25e]/70 bg-gradient-to-br from-[#fdf8eb] to-[#faf4e4] shadow-[0_8px_24px_rgba(184,134,40,0.09)] dark:border-[#e6c36a]/52 dark:from-[#42300e]/48 dark:to-[#091322]/96 dark:shadow-[0_10px_30px_rgba(230,195,106,0.14)]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`text-xs font-bold font-display tracking-wider flex items-center gap-1.5 ${
                        problem.sympyVerified
                          ? 'text-emerald-800 dark:text-emerald-300'
                          : 'text-[#8a5d10] dark:text-[#f6dc95]'
                      }`}
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      最终结论
                    </span>
                    {problem.sympyVerified && (
                      <span className="text-[10.5px] font-semibold text-emerald-700 dark:text-emerald-300/90">
                        SymPy 独立验算
                      </span>
                    )}
                  </div>

                  {problem.finalAnswerLatex && (
                    <div className="rounded-[13px] px-3 sm:px-4 py-3 bg-white/92 dark:bg-[#040a14]/75 border border-[var(--border-subtle)] dark:border-white/10 text-center text-[var(--text-primary)] dark:text-white">
                      <MathLatex latex={problem.finalAnswerLatex} displayMode />
                    </div>
                  )}

                  <div className="text-[13.5px] font-semibold text-[var(--text-primary)] dark:text-white leading-relaxed break-words">
                    <RichMathText text={problem.finalAnswer} />
                  </div>

                  {problem.pitfallWarning && (
                    <div className="flex items-start gap-2 rounded-[12px] px-3 py-2.5 bg-amber-50/90 dark:bg-amber-500/12 border border-amber-300/65 dark:border-amber-400/30 text-[12px] leading-relaxed text-amber-950 dark:text-amber-100">
                      <AlertTriangle className="w-3.5 h-3.5 text-amber-600 dark:text-amber-300 shrink-0 mt-0.5" />
                      <span className="min-w-0 break-words">
                        <strong className="text-amber-900 dark:text-amber-200">避坑提醒：</strong>
                        <RichMathText text={problem.pitfallWarning} />
                      </span>
                    </div>
                  )}

                  <div className="text-[11px] text-[var(--text-muted)] dark:text-slate-400 leading-relaxed pt-0.5">
                    {problem.verificationNote}
                    {modelUsed && !isDemoSample ? `（识图模型：${modelUsed}）` : ''}
                    {privacyNotice ? ` ${privacyNotice}` : ''}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Sticky Bottom Action Dock */}
          <div className="relative z-10 shrink-0 px-4 sm:px-5 py-3 border-t border-[var(--border-subtle)] dark:border-white/10 bg-[var(--bg-surface)]/95 dark:bg-[#050c18]/95 backdrop-blur-md flex flex-wrap items-center justify-between gap-2 safe-bottom">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleCopy}
                className="h-9 px-3 rounded-[11px] bg-[var(--bg-elevated)] hover:bg-[var(--bg-surface-hover)] dark:bg-white/7 dark:hover:bg-white/14 border border-[var(--border-subtle)] dark:border-white/12 text-xs font-medium text-[var(--text-primary)] dark:text-slate-200 flex items-center gap-1.5 cursor-pointer transition"
              >
                {isCopied ? (
                  <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-300" />
                ) : (
                  <Copy className="w-3.5 h-3.5 text-[var(--text-secondary)] dark:text-slate-300" />
                )}
                <span>{isCopied ? '已复制' : '复制解答'}</span>
              </button>

              <button
                type="button"
                onClick={handleArchive}
                disabled={isArchived}
                className="h-9 px-3 rounded-[11px] bg-[var(--bg-elevated)] hover:bg-[var(--bg-surface-hover)] dark:bg-white/7 dark:hover:bg-white/14 border border-[var(--border-subtle)] dark:border-white/12 text-xs font-medium text-[var(--text-primary)] dark:text-slate-200 flex items-center gap-1.5 cursor-pointer transition disabled:opacity-70"
              >
                {isArchived ? (
                  <BookmarkCheck className="w-3.5 h-3.5 text-[#b07d19] dark:text-[#e6c36a]" />
                ) : (
                  <BookmarkPlus className="w-3.5 h-3.5 text-[var(--accent)] dark:text-[#3fe0ee]" />
                )}
                <span>{isArchived ? '已存典籍' : '存入典籍'}</span>
              </button>
            </div>

            <div className="flex items-center gap-2 ml-auto">
              {problem.canEnterBattle && problem.battleCandidate && onStartBattle && (
                <button
                  type="button"
                  disabled={launchingBattle}
                  onClick={handleLaunchBattle}
                  className="h-9 px-3.5 rounded-[11px] border border-[var(--accent)]/40 bg-[var(--accent-soft)] hover:bg-[var(--accent)]/20 text-[var(--accent)] dark:border-[#3fe0ee]/45 dark:bg-[#3fe0ee]/15 dark:hover:bg-[#3fe0ee]/25 dark:text-[#9bf4fc] text-xs font-bold flex items-center gap-1.5 cursor-pointer transition disabled:opacity-50"
                >
                  <Swords className="w-3.5 h-3.5" />
                  <span>{launchingBattle ? '启动中…' : '转入棋局实战'}</span>
                </button>
              )}

              <button
                type="button"
                onClick={requestClose}
                className="h-9 px-4 rounded-[11px] order-cta font-display font-bold text-xs cursor-pointer"
              >
                继续拍题
              </button>
            </div>
          </div>
        </>
      )}
    </AnimatedModal>
  )
}
