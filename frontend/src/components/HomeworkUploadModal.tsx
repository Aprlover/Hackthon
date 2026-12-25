import {
  Activity,
  AlertTriangle,
  BookOpen,
  Camera,
  CheckCircle2,
  Coffee,
  Crop,
  Edit3,
  Eraser,
  ScanLine,
  ShieldCheck,
  Sparkles,
  Star,
  Swords,
  Trash2,
  X,
} from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { api } from '../api'
import { AXIOMVERSE_DOMAINS, getDomainById } from '../data/axiomverseDomains'
import type {
  BattleMode,
  BattleState,
  ExtractedNotePoint,
  ExtractedProblemInput,
  ProblemType,
  SolvedMathProblemItem,
} from '../types'
import { recordAchievementEvent } from '../utils/achievementStore'
import { animateProblemCardTransition } from '../utils/animeMotion'
import { getDomainBackdropUrl } from '../utils/coverCapture'
import {
  buildProblemPreviewLatex,
  formatHumanMathText,
  normalizeHumanInputToSympy,
  sympyToEditableHuman,
} from '../utils/mathFormat'
import {
  formatFormulaToLatex,
  loadTeaHouseNickname,
  loadTeaHousePosts,
  saveTeaHousePosts,
  sortTeaHousePostsByHeat,
} from '../utils/teahouseStore'
import { saveArchivedNote } from '../utils/v5LearningStore'
import { AnimatedModal } from './AnimatedModal'
import { DEMO_ALL_MATH_SOLUTIONS, PhotoMathSolutionModal } from './PhotoMathSolutionModal'
import { ProblemFolio } from './ProblemFolio'
import { MathLatex } from './MathLatex'
import { RichMathText } from './RichMathText'

interface CropRect {
  x: number
  y: number
  w: number
  h: number
}

interface Props {
  initialMode?: BattleMode
  initialWorldId?: string
  onOpenMotionLab?: () => void
  onOpenCoursewareStudio?: () => void
  onJumpTeaHouse?: () => void
  onDataChanged?: () => void
  onClose: () => void
  onBattleCreated: (battle: BattleState) => void
}

const ROMAN_NUMERALS = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII']

const TYPE_OPTIONS: { value: ProblemType; label: string; color: string; directive: string }[] = [
  { value: 'derivative', label: '一阶求导', color: '#22d3ee', directive: '求函数一阶导数' },
  { value: 'higher_derivative', label: '高阶导数', color: '#38bdf8', directive: '求函数高阶导数' },
  { value: 'extrema', label: '单调极值', color: '#e6c36a', directive: '求函数驻点与极值点' },
  { value: 'inflection', label: '凹凸拐点', color: '#f59e0b', directive: '求曲线凹凸性与拐点' },
  { value: 'definite_integral', label: '定积分', color: '#a855f7', directive: '计算定积分精确值' },
  { value: 'indefinite_integral', label: '不定积分', color: '#c084fc', directive: '求不定积分原函数' },
  { value: 'limit', label: '极限计算', color: '#34d399', directive: '求极限精确收敛值' },
]

const QUICK_MATH_CHIPS = ['^2', '^3', '√()', 'sin()', 'cos()', 'ln()', 'e^x', 'π', '∞']

function getTypeMeta(t: ProblemType | string) {
  return TYPE_OPTIONS.find((opt) => opt.value === t) || TYPE_OPTIONS[0]
}

/**
 * Entry A: Continent-Themed Homework & Notes Scanner Studio.
 * Features authentic 9-continent backdrops, Anime.js transitions, laser-reticle crop/privacy canvas,
 * and textbook-grade Problem Folio cards with diamond crests, difficulty stars, and KaTeX stages.
 */
export function HomeworkUploadModal({
  initialMode = 'challenge',
  initialWorldId = 'axiom',
  onOpenMotionLab,
  onOpenCoursewareStudio,
  onJumpTeaHouse,
  onDataChanged,
  onClose,
  onBattleCreated,
}: Props) {
  const [selectedWorldId, setSelectedWorldId] = useState<string>(initialWorldId)
  const [subjectTitleDraft, setSubjectTitleDraft] = useState('')
  const [subjectFormulaDraft, setSubjectFormulaDraft] = useState('')
  const [subjectNoteDraft, setSubjectNoteDraft] = useState('')
  const [subjectSavedMsg, setSubjectSavedMsg] = useState<string | null>(null)
  const [uploadKind, setUploadKind] = useState<'solve' | 'homework' | 'notes'>('solve')
  const [step, setStep] = useState<'upload' | 'confirm'>('upload')
  const [solvedPack, setSolvedPack] = useState<{
    problems: SolvedMathProblemItem[]
    privacyNotice?: string
    modelUsed?: string
    isDemoSample?: boolean
  } | null>(null)
  const [imgSrc, setImgSrc] = useState<string | null>(null)
  const [privacyChecked, setPrivacyChecked] = useState(true)
  const [copyrightChecked, setCopyrightChecked] = useState(true)
  const [extracting, setExtracting] = useState(false)
  const [extractElapsed, setExtractElapsed] = useState(0)
  const [starting, setStarting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const [supported, setSupported] = useState<ExtractedProblemInput[]>([])
  const [unsupported, setUnsupported] = useState<ExtractedProblemInput[]>([])
  const [noteTitle, setNoteTitle] = useState('')
  const [notePoints, setNotePoints] = useState<ExtractedNotePoint[]>([])
  const [noteNotice, setNoteNotice] = useState('')
  const [mode, setMode] = useState<BattleMode>(initialMode)
  const [sortByDifficulty, setSortByDifficulty] = useState(true)
  const [redrawNonce, setRedrawNonce] = useState(0)
  const [canvasTool, setCanvasTool] = useState<'crop' | 'mask'>('crop')
  const [cropRect, setCropRect] = useState<CropRect | null>(null)
  const [editingTempId, setEditingTempId] = useState<string | null>(null)

  const canvasRef = useRef<HTMLCanvasElement>(null)
  const stageBodyRef = useRef<HTMLDivElement>(null)
  const drawingRef = useRef(false)
  const cropStartRef = useRef<{ x: number; y: number } | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)

  const activeDomain = getDomainById(selectedWorldId)
  const activeBackdropUrl = getDomainBackdropUrl(selectedWorldId)
  const activeChapterIdx = Math.max(
    0,
    AXIOMVERSE_DOMAINS.findIndex((d) => d.worldId === selectedWorldId),
  )
  const stageNumber: 1 | 2 | 3 = step === 'confirm' ? 3 : imgSrc ? 2 : 1

  useEffect(() => {
    return animateProblemCardTransition(stageBodyRef.current)
  }, [selectedWorldId, step])

  useEffect(() => {
    if (!extracting) {
      setExtractElapsed(0)
      return
    }
    const t0 = Date.now()
    const id = window.setInterval(() => {
      setExtractElapsed((Date.now() - t0) / 1000)
    }, 100)
    return () => window.clearInterval(id)
  }, [extracting])

  useEffect(() => {
    if (step !== 'upload' || !imgSrc || !canvasRef.current) return
    const canvas = canvasRef.current
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    let cancelled = false
    const img = new Image()
    img.onload = () => {
      if (cancelled || !canvasRef.current) return
      const maxW = 960
      const ratio = Math.min(1, maxW / img.width)
      canvas.width = Math.round(img.width * ratio)
      canvas.height = Math.round(img.height * ratio)
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
      setCropRect(null)
    }
    img.src = imgSrc
    return () => {
      cancelled = true
    }
  }, [imgSrc, redrawNonce, step])

  const getRelativePoint = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current
    if (!canvas) return null
    const rect = canvas.getBoundingClientRect()
    const rx = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width))
    const ry = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height))
    return { rx, ry, cx: rx * canvas.width, cy: ry * canvas.height }
  }

  const paintMask = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current || !canvasRef.current) return
    const canvas = canvasRef.current
    const ctx = canvas.getContext('2d')
    const pt = getRelativePoint(e)
    if (!ctx || !pt) return
    const bw = Math.max(36, canvas.width * 0.065)
    const bh = Math.max(22, canvas.height * 0.04)
    ctx.fillStyle = '#020617'
    ctx.fillRect(pt.cx - bw / 2, pt.cy - bh / 2, bw, bh)
  }

  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const pt = getRelativePoint(e)
    if (!pt) return
    drawingRef.current = true
    if (canvasTool === 'mask') {
      paintMask(e)
    } else {
      cropStartRef.current = { x: pt.rx, y: pt.ry }
      setCropRect({ x: pt.rx, y: pt.ry, w: 0, h: 0 })
    }
  }

  const handleCanvasPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current) return
    if (canvasTool === 'mask') {
      paintMask(e)
    } else if (cropStartRef.current) {
      const pt = getRelativePoint(e)
      if (!pt) return
      const sx = cropStartRef.current.x
      const sy = cropStartRef.current.y
      setCropRect({
        x: Math.min(sx, pt.rx),
        y: Math.min(sy, pt.ry),
        w: Math.abs(pt.rx - sx),
        h: Math.abs(pt.ry - sy),
      })
    }
  }

  const handleCanvasPointerUp = () => {
    drawingRef.current = false
    cropStartRef.current = null
    setCropRect((prev) => (prev && prev.w > 0.04 && prev.h > 0.04 ? prev : null))
  }

  const buildUploadDataUrl = (): string => {
    const canvas = canvasRef.current
    if (!canvas) return ''
    if (cropRect && cropRect.w > 0.04 && cropRect.h > 0.04) {
      const sx = Math.round(cropRect.x * canvas.width)
      const sy = Math.round(cropRect.y * canvas.height)
      const sw = Math.max(40, Math.round(cropRect.w * canvas.width))
      const sh = Math.max(40, Math.round(cropRect.h * canvas.height))
      const out = document.createElement('canvas')
      const maxOutSide = 960
      const scale = Math.min(1, maxOutSide / Math.max(sw, sh))
      out.width = Math.max(1, Math.round(sw * scale))
      out.height = Math.max(1, Math.round(sh * scale))
      const octx = out.getContext('2d')
      if (octx) {
        octx.drawImage(canvas, sx, sy, sw, sh, 0, 0, out.width, out.height)
        return out.toDataURL('image/jpeg', 0.72)
      }
    }
    const maxFullSide = 1024
    const longest = Math.max(canvas.width, canvas.height)
    if (longest > maxFullSide) {
      const scale = maxFullSide / longest
      const out = document.createElement('canvas')
      out.width = Math.max(1, Math.round(canvas.width * scale))
      out.height = Math.max(1, Math.round(canvas.height * scale))
      const octx = out.getContext('2d')
      if (octx) {
        octx.drawImage(canvas, 0, 0, out.width, out.height)
        return out.toDataURL('image/jpeg', 0.72)
      }
    }
    return canvas.toDataURL('image/jpeg', 0.72)
  }

  const handleFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    setError(null)
    setCropRect(null)
    const reader = new FileReader()
    reader.onload = () => {
      if (typeof reader.result === 'string') setImgSrc(reader.result)
    }
    reader.readAsDataURL(file)
  }

  const handleExtract = async () => {
    if (!canvasRef.current) return
    setExtracting(true)
    setError(null)
    try {
      const maskedDataUrl = buildUploadDataUrl()
      if (uploadKind === 'solve') {
        const solvedRes = await api.solveMathImage(maskedDataUrl, privacyChecked)
        if (!solvedRes.problems || solvedRes.problems.length === 0) {
          setError('未在画面中识别到清晰数学题，请使用「框选题目区域」放大单题后再试。')
          return
        }
        setSolvedPack({
          problems: solvedRes.problems,
          privacyNotice: solvedRes.privacyNotice,
          modelUsed: solvedRes.modelUsed,
          isDemoSample: false,
        })
      } else if (uploadKind === 'notes') {
        const notesRes = await api.extractNotesImage(maskedDataUrl, '自有课堂笔记/公开教学材料')
        setNoteTitle(notesRes.title)
        setNotePoints(notesRes.keyPoints)
        setNoteNotice(notesRes.notice)
        setSupported(notesRes.suggestedProblems)
        setUnsupported([])
        saveArchivedNote({
          title: notesRes.title,
          keyPoints: notesRes.keyPoints,
          suggestedProblems: notesRes.suggestedProblems,
          notice: notesRes.notice,
        })
        setStep('confirm')
      } else {
        const res = await api.extractHomeworkImage(maskedDataUrl, privacyChecked)
        setNoteTitle('')
        setNotePoints([])
        setNoteNotice('')
        setSupported(res.supportedProblems)
        setUnsupported(res.unsupportedProblems)
        setStep('confirm')
      }
    } catch (err) {
      const rawMsg = err instanceof Error ? err.message : ''
      if (/timed?\s*out|timeout|504/i.test(rawMsg)) {
        setError('图片题目数量较多导致识别超时（>30s）。请使用下方「框选题目」一次圈出 1–6 道题再识别，通常 3–6 秒即可完成！')
      } else {
        setError(rawMsg || '识别失败，请缩小框选范围重试或使用下方示例载入')
      }
    } finally {
      setExtracting(false)
    }
  }

  const loadDemoSolveSheet = () => {
    setError(null)
    setSolvedPack({
      problems: DEMO_ALL_MATH_SOLUTIONS,
      privacyNotice: '内置示范精讲（离线亦可预览 Anime.js 弹窗与分步推演体验）。',
      modelUsed: 'demo',
      isDemoSample: true,
    })
  }

  const handleLaunchBattleFromSolution = async (candidate: ExtractedProblemInput) => {
    setError(null)
    try {
      const battle = await api.startCustomBattle({
        title: `拍题实战 · ${activeDomain.subject}`,
        sourceType: 'photo_homework',
        mode,
        sortByDifficulty: false,
        goalText: '拍题精讲一键转入 SymPy 棋盘验算演练',
        problems: [candidate],
      })
      setSolvedPack(null)
      onBattleCreated(battle)
    } catch (err) {
      setSolvedPack(null)
      setError(err instanceof Error ? err.message : '棋局初始化失败，请确认网络与后端连接后重试。')
    }
  }

  const openUnsupportedInSolutionModal = () => {
    if (unsupported.length === 0) return
    const mapped: SolvedMathProblemItem[] = unsupported.map((u, idx) => ({
      id: u.tempId || `u-${idx + 1}`,
      category: '扩展数学题型',
      stem: u.stem,
      stemLatex: '',
      keyConcept: u.unsupportedReason || '非一元微积分自动验算题型',
      steps: [
        {
          stepTitle: 'AI 解题思路',
          reasoning: u.aiUnverifiedSolution || '本题不在 7 类 SymPy 棋局范围内，可切换至「全题型精讲」模式获取完整分步推导。',
          formulaLatex: '',
        },
      ],
      finalAnswer: u.aiUnverifiedSolution || '请切换至「全题型精讲」重新拍题获取完整步骤。',
      finalAnswerLatex: '',
      pitfallWarning: '非符号引擎自动验算题型，关键步骤请结合教材或教师复核。',
      sympyVerified: false,
      verificationNote: u.unsupportedReason || '由 AI 生成思路参考，须结合教材核验。',
      canEnterBattle: false,
      battleCandidate: null,
    }))
    setSolvedPack({
      problems: mapped,
      privacyNotice: '如需更完整的分步 LaTeX 推导，建议切换至「全题型精讲」直接拍题。',
      isDemoSample: false,
    })
  }

  const loadDemoNotesSheet = () => {
    setError(null)
    const notesRes = api.getDemoNotesExtract()
    setNoteTitle(notesRes.title)
    setNotePoints(notesRes.keyPoints)
    setNoteNotice(notesRes.notice)
    setSupported(notesRes.suggestedProblems)
    setUnsupported([])
    saveArchivedNote({
      title: notesRes.title,
      keyPoints: notesRes.keyPoints,
      suggestedProblems: notesRes.suggestedProblems,
      notice: notesRes.notice,
    })
    setStep('confirm')
  }

  const loadDemoHomeworkSheet = () => {
    setSupported([
      {
        tempId: 'hw-1',
        problemType: 'derivative',
        stem: "1. 求函数 y = sin(x^2) 的导数 y'。",
        exprSympy: 'sin(x**2)',
        variable: 'x',
        llmDifficultyEstimate: 2,
        openingTaunt: '我把内层导数藏得很深，没人找得到。',
        unsupportedReason: '',
        aiUnverifiedSolution: '',
      },
      {
        tempId: 'hw-2',
        problemType: 'extrema',
        stem: '2. 求函数 f(x) = x^3 - 3*x^2 + 2 的极值点 x。',
        exprSympy: 'x**3 - 3*x**2 + 2',
        variable: 'x',
        llmDifficultyEstimate: 2,
        openingTaunt: '导数为零的地方，我说是极小值就是极小值。',
        unsupportedReason: '',
        aiUnverifiedSolution: '',
      },
      {
        tempId: 'hw-3',
        problemType: 'indefinite_integral',
        stem: '3. 求不定积分 ∫ 2x cos(x²) dx。',
        exprSympy: '2*x*cos(x**2)',
        variable: 'x',
        llmDifficultyEstimate: 2,
        openingTaunt: '凑微分一击破局，别忘了求导验算！',
        unsupportedReason: '',
        aiUnverifiedSolution: '',
      },
      {
        tempId: 'hw-4',
        problemType: 'limit',
        stem: '4. 求极限 lim_{x→0} (sin x - x) / x³。',
        exprSympy: '(sin(x) - x)/x**3',
        variable: 'x',
        lowerBound: '0',
        upperBound: null,
        llmDifficultyEstimate: 3,
        openingTaunt: '泰勒展开或洛必达连击，看穿 0/0 迷雾！',
        unsupportedReason: '',
        aiUnverifiedSolution: '',
      },
    ])
    setUnsupported([])
    setStep('confirm')
  }

  const handleStartBattle = async () => {
    setStarting(true)
    setError(null)
    try {
      const normalizedProblems = supported.map((p) => ({
        ...p,
        exprSympy: normalizeHumanInputToSympy(p.exprSympy),
        lowerBound: p.lowerBound ? normalizeHumanInputToSympy(p.lowerBound) : p.lowerBound,
        upperBound:
          p.upperBound && p.upperBound !== '+' && p.upperBound !== '-'
            ? normalizeHumanInputToSympy(p.upperBound)
            : p.upperBound,
      }))
      const battle = await api.startCustomBattle({
        title: uploadKind === 'notes' && noteTitle ? noteTitle : `${activeDomain.name} · 拍照题卷实战`,
        sourceType: 'photo_homework',
        mode,
        sortByDifficulty,
        problems: normalizedProblems,
      })
      onBattleCreated(battle)
    } catch (err) {
      setError(err instanceof Error ? err.message : '无法启动棋局，请核对表达式格式')
    } finally {
      setStarting(false)
    }
  }

  const liveSubjectFormulaLatex = formatFormulaToLatex(subjectFormulaDraft)

  return (
    <>
    <AnimatedModal
      onClose={onClose}
      zIndexClass="z-[84]"
      staggerMs={34}
      panelClassName="theme-adaptive-modal relative w-full sm:max-w-2xl rounded-t-[26px] sm:rounded-[26px] overflow-hidden border border-[#e6c36a]/32 bg-[#07111e] text-slate-100 shadow-[0_32px_96px_rgba(0,0,0,0.88)] max-h-[calc(var(--vh,1vh)*92)] flex flex-col"
    >
      {(requestClose) => (
        <div className="relative flex flex-col max-h-[calc(var(--vh,1vh)*92)] overflow-hidden">
          {/* Full-Modal Subtle Continent Ambient Backdrop */}
          <img
            src={activeBackdropUrl}
            alt=""
            aria-hidden="true"
            className="pointer-events-none select-none absolute inset-0 w-full h-full object-cover opacity-[0.65] scale-105 transition-all duration-700"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0"
            style={{
              background: `radial-gradient(95% 42% at 50% 0%, ${activeDomain.accent}24 0%, rgba(6, 13, 23, 0.61) 52%, rgba(5, 10, 18, 0.78) 100%)`,
            }}
          />

          {/* ================= CONTINENT HERO HEADER ================= */}
          <div className="relative shrink-0 overflow-hidden border-b border-white/10">
            <img
              src={activeBackdropUrl}
              alt={`${activeDomain.name}场景背景`}
              className="absolute inset-0 w-full h-full object-cover opacity-100 transition-all duration-700"
              style={{ filter: 'saturate(1.1)' }}
            />
            <div
              className="absolute inset-0"
              style={{
                background:
                  'linear-gradient(90deg, rgba(5, 11, 20, 0.95) 0%, rgba(7, 15, 27, 0.68) 54%, rgba(7, 17, 30, 0.12) 100%)',
              }}
            />

            {/* Anime.js Astrolabe SVG Geometry */}
            <svg
              viewBox="0 0 640 120"
              className="pointer-events-none absolute inset-0 w-full h-full"
              aria-hidden="true"
            >
              <circle
                data-anime-draw
                cx="572"
                cy="34"
                r="58"
                fill="none"
                stroke={activeDomain.accent}
                strokeOpacity="0.34"
                strokeWidth="1"
              />
              <circle
                data-anime-draw
                cx="572"
                cy="34"
                r="38"
                fill="none"
                stroke="#e6c36a"
                strokeOpacity="0.42"
                strokeWidth="0.9"
                strokeDasharray="4 4"
              />
              <path
                data-anime-draw
                d="M 18 106 L 146 106 L 172 86 L 622 86"
                fill="none"
                stroke="#e6c36a"
                strokeOpacity="0.3"
                strokeWidth="0.9"
              />
            </svg>

            <div className="relative z-10 px-4 pt-4 pb-3 space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    data-anime-crest
                    className="w-11 h-11 rounded-[11px] rotate-45 flex items-center justify-center shrink-0 ml-1"
                    style={{
                      background: `linear-gradient(135deg, ${activeDomain.accent}44 0%, rgba(7, 16, 28, 0.94) 100%)`,
                      border: `1.6px solid ${activeDomain.accent}`,
                      boxShadow: `0 0 20px ${activeDomain.accent}44`,
                    }}
                  >
                    <span className="-rotate-45 text-xs font-black font-display text-white">
                      {activeDomain.heroMonogram}
                    </span>
                  </div>
                  <div className="min-w-0 pl-1">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span
                        className="px-2 py-0.5 rounded-full text-[9.5px] font-bold tracking-wider uppercase border"
                        style={{
                          background: `${activeDomain.accent}28`,
                          borderColor: `${activeDomain.accent}70`,
                          color: '#ffffff',
                        }}
                      >
                        第 {ROMAN_NUMERALS[activeChapterIdx]} 邦 · {activeDomain.subject}
                      </span>
                      <span className="text-[10px] font-mono text-[#e6c36a] uppercase tracking-wider hidden sm:inline">
                        {activeDomain.enTitle}
                      </span>
                    </div>
                    <h2 className="text-[16px] sm:text-[17px] font-black font-display text-white flex items-center gap-1.5 mt-0.5 truncate">
                      <span>
                        {activeDomain.name} · {uploadKind === 'notes' ? '板书典籍提炼台' : '裂隙识题实战台'}
                      </span>
                    </h2>
                    <p className="text-[11px] text-slate-300 truncate mt-0.5">{activeDomain.heroQuote}</p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={requestClose}
                  aria-label="关闭识题实战台"
                  className="w-8 h-8 rounded-full bg-black/55 hover:bg-black/80 border border-white/15 flex items-center justify-center text-slate-300 hover:text-white cursor-pointer shrink-0 transition"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* 3-Step Pipeline Indicator */}
              <div className="grid grid-cols-3 gap-1.5 text-[10.5px]">
                {[
                  { n: 1, label: 'I · 择邦载图' },
                  { n: 2, label: 'II · 框选与扫描' },
                  { n: 3, label: 'III · 题卷精校开局' },
                ].map((s) => {
                  const active = stageNumber === s.n
                  const done = stageNumber > s.n
                  return (
                    <div
                      key={s.n}
                      className="px-2.5 py-1.5 rounded-[9px] border flex items-center justify-center gap-1.5 font-semibold transition"
                      style={
                        active
                          ? {
                              background: `${activeDomain.accent}2c`,
                              borderColor: activeDomain.accent,
                              color: '#ffffff',
                            }
                          : done
                            ? {
                                background: 'rgba(230, 195, 106, 0.14)',
                                borderColor: 'rgba(230, 195, 106, 0.45)',
                                color: '#fef08a',
                              }
                            : {
                                background: 'rgba(255, 255, 255, 0.04)',
                                borderColor: 'rgba(255, 255, 255, 0.09)',
                                color: '#6e859e',
                              }
                      }
                    >
                      <span>{done ? '✓' : ''}</span>
                      <span className="truncate">{s.label}</span>
                    </div>
                  )
                })}
              </div>
            </div>
          </div>

          {/* ================= SCROLLABLE BODY ================= */}
          <div ref={stageBodyRef} className="relative z-10 flex-1 overflow-y-auto no-scrollbar p-4 sm:p-5 space-y-4">
            {/* 9-Continent Selector Strip */}
            {step === 'upload' && (
              <div data-anime-stagger className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold text-slate-300">切换所属大陆（同步切换场景与学科工具）</span>
                  {onOpenCoursewareStudio && (
                    <button
                      type="button"
                      onClick={() => {
                        requestClose()
                        onOpenCoursewareStudio()
                      }}
                      className="text-[10.5px] font-bold text-[#3fe0ee] hover:underline flex items-center gap-1 cursor-pointer shrink-0"
                    >
                      <BookOpen className="w-3 h-3" />
                      传 PPT/PDF 课件 →
                    </button>
                  )}
                </div>

                <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                  {AXIOMVERSE_DOMAINS.map((d) => {
                    const active = selectedWorldId === d.worldId
                    return (
                      <button
                        key={d.worldId}
                        type="button"
                        onClick={() => {
                          setSelectedWorldId(d.worldId)
                          setError(null)
                          setSubjectSavedMsg(null)
                        }}
                        className={`px-3 py-1.5 rounded-full text-[11px] font-semibold whitespace-nowrap cursor-pointer transition border flex items-center gap-1.5 ${
                          active
                            ? 'text-white border-transparent shadow-md'
                            : 'text-slate-300 border-white/12 bg-white/[0.04] hover:border-white/30'
                        }`}
                        style={
                          active
                            ? {
                                background: `linear-gradient(135deg, ${d.accent}, ${d.accent}cc)`,
                                boxShadow: `0 4px 16px ${d.accent}44`,
                              }
                            : undefined
                        }
                      >
                        <span className="font-mono text-[10px] opacity-85">{d.heroMonogram}</span>
                        <span>{d.subject}</span>
                        {d.worldId === 'axiom' && (
                          <span className="px-1 py-[1px] rounded bg-black/30 text-[9px]">SymPy验算</span>
                        )}
                      </button>
                    )
                  })}
                </div>

                {/* Mode Switcher for Axiom Math vs Context Card for Other Continents */}
                {selectedWorldId === 'axiom' ? (
                  <div className="p-0.5 rounded-[11px] grid grid-cols-3 border border-white/12 bg-white/[0.04]">
                    <button
                      type="button"
                      onClick={() => {
                        setUploadKind('solve')
                        setError(null)
                      }}
                      className={`py-2 px-1 rounded-[9px] text-[11px] sm:text-xs font-semibold transition cursor-pointer flex items-center justify-center gap-1 whitespace-nowrap ${
                        uploadKind === 'solve' ? 'ui-pill-active' : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      <Sparkles className="w-3.5 h-3.5 shrink-0" />
                      全题型精讲
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setUploadKind('homework')
                        setError(null)
                      }}
                      className={`py-2 px-1 rounded-[9px] text-[11px] sm:text-xs font-semibold transition cursor-pointer flex items-center justify-center gap-1 whitespace-nowrap ${
                        uploadKind === 'homework' ? 'ui-pill-active' : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      <ScanLine className="w-3.5 h-3.5 shrink-0" />
                      棋局实战
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setUploadKind('notes')
                        setError(null)
                      }}
                      className={`py-2 px-1 rounded-[9px] text-[11px] sm:text-xs font-semibold transition cursor-pointer flex items-center justify-center gap-1 whitespace-nowrap ${
                        uploadKind === 'notes' ? 'ui-pill-active' : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      <BookOpen className="w-3.5 h-3.5 shrink-0" />
                      拍笔记板书
                    </button>
                  </div>
                ) : (
                  <div
                    className="rounded-[13px] px-3.5 py-2.5 text-[11px] leading-relaxed border flex items-center justify-between gap-2.5"
                    style={{
                      background: `${activeDomain.accent}18`,
                      borderColor: `${activeDomain.accent}45`,
                    }}
                  >
                    <span className="text-slate-200">
                      <strong style={{ color: activeDomain.accent }}>
                        {activeDomain.name} · {activeDomain.subject}拍题工坊：
                      </strong>
                      支持框选题目与涂黑隐私，归档至本机「公理典籍」或带高清题图投递至「弈理茶馆」。
                    </span>
                    {selectedWorldId === 'entropy' && onOpenMotionLab && (
                      <button
                        type="button"
                        onClick={() => {
                          requestClose()
                          onOpenMotionLab()
                        }}
                        className="px-2.5 py-1.5 rounded-full text-[10.5px] font-bold text-white shrink-0 flex items-center gap-1 cursor-pointer"
                        style={{ background: '#ea580c' }}
                      >
                        <Activity className="w-3 h-3" />
                        3s传感实验
                      </button>
                    )}
                  </div>
                )}
              </div>
            )}

            {error && (
              <div className="p-3 rounded-[12px] text-xs flex items-start gap-2 font-medium bg-rose-500/15 border border-rose-400/35 text-rose-200">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-rose-400" />
                <span className="min-w-0 break-words leading-relaxed">{error}</span>
              </div>
            )}

            {step === 'upload' ? (
              <div className="space-y-4">
                <input
                  ref={fileRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={handleFile}
                />

                {!imgSrc ? (
                  /* Tactical Continent Viewfinder Dropzone */
                  <div
                    data-anime-stagger
                    className="relative rounded-[18px] overflow-hidden border p-7 sm:p-9 text-center space-y-4"
                    style={{
                      borderColor: `${activeDomain.accent}52`,
                      background: `linear-gradient(180deg, #04102444, #041023d9 50%, #040c19ed), url(${activeBackdropUrl}) center / cover`,
                    }}
                  >
                    {/* Viewfinder Corner Reticles */}
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute top-3 left-3 w-5 h-5 border-t-2 border-l-2 rounded-tl-md"
                      style={{ borderColor: activeDomain.accent }}
                    />
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute top-3 right-3 w-5 h-5 border-t-2 border-r-2 rounded-tr-md"
                      style={{ borderColor: '#e6c36a' }}
                    />
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute bottom-3 left-3 w-5 h-5 border-b-2 border-l-2 rounded-bl-md"
                      style={{ borderColor: '#e6c36a' }}
                    />
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute bottom-3 right-3 w-5 h-5 border-b-2 border-r-2 rounded-br-md"
                      style={{ borderColor: activeDomain.accent }}
                    />

                    <div
                      className="w-14 h-14 mx-auto rounded-[15px] rotate-45 flex items-center justify-center"
                      style={{
                        background: `linear-gradient(135deg, ${activeDomain.accent}b0, #051522de)`,
                        border: `1.5px solid ${activeDomain.accent}88`,
                        boxShadow: `0 0 28px ${activeDomain.accent}33`,
                      }}
                    >
                      <Camera className="-rotate-45 w-6 h-6 text-white" strokeWidth={1.9} />
                    </div>

                    <div className="space-y-1.5 max-w-md mx-auto">
                      <h3 className="text-[15px] font-bold font-display text-white">
                        {uploadKind === 'solve'
                          ? '全题型数学拍题精讲（证明 / 线代 / 方程 / 微积分全覆盖）'
                          : uploadKind === 'notes'
                            ? `拍摄或导入「${activeDomain.subject}」课堂笔记 / 板书`
                            : `拍摄或导入「${activeDomain.name}」作业与练习题`}
                      </h3>
                      <p className="text-xs text-slate-300 leading-relaxed">
                        {selectedWorldId === 'axiom'
                          ? uploadKind === 'solve'
                            ? '任意数学题型拍照直出分步 LaTeX 精讲与避坑提醒（无需游戏化）；一元微积分还将叠加 SymPy 独立验算'
                            : uploadKind === 'notes'
                              ? '智能提炼核心定理、公式卡片与易错提示，并自动生成 SymPy 可验算对弈题卷'
                              : '支持框选单题/多题与一键涂黑姓名学号；服务器不留存原图，识别后直入 3D 棋盘对战'
                          : `以「${activeDomain.name}」视觉场景整理题图、公式与错因笔记，支持一键归档或分享茶馆`}
                      </p>
                    </div>

                    <div className="flex flex-wrap justify-center gap-2.5 pt-1">
                      <button
                        type="button"
                        onClick={() => fileRef.current?.click()}
                        className="h-10 px-5 rounded-[12px] order-cta font-display font-bold text-xs flex items-center gap-1.5 cursor-pointer"
                      >
                        <Camera className="w-4 h-4" />
                        拍照 / 选择作业图片
                      </button>
                      {selectedWorldId === 'axiom' && (
                        <button
                          type="button"
                          onClick={() =>
                            uploadKind === 'solve'
                              ? loadDemoSolveSheet()
                              : uploadKind === 'notes'
                                ? void loadDemoNotesSheet()
                                : loadDemoHomeworkSheet()
                          }
                          className="h-10 px-4 rounded-[12px] bg-white/8 hover:bg-white/14 border border-[#e6c36a]/35 text-[#fef08a] font-semibold text-xs flex items-center gap-1.5 cursor-pointer transition"
                        >
                          <Sparkles className="w-3.5 h-3.5 text-[#e6c36a]" />
                          {uploadKind === 'solve'
                            ? '预览全题型精讲弹窗（4 类示例）'
                            : uploadKind === 'notes'
                              ? '体验示例板书提炼'
                              : '载入 4 题示例作业卷（即刻体验）'}
                        </button>
                      )}
                    </div>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {/* Dual Tool Bar: Crop vs Privacy Mask */}
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div className="p-0.5 rounded-[10px] flex items-center border border-white/12 bg-white/5">
                        <button
                          type="button"
                          onClick={() => setCanvasTool('crop')}
                          className={`px-3 py-1 rounded-[8px] text-[11px] font-semibold flex items-center gap-1 cursor-pointer whitespace-nowrap ${
                            canvasTool === 'crop' ? 'ui-pill-active' : 'text-slate-400 hover:text-white'
                          }`}
                        >
                          <Crop className="w-3.5 h-3.5" />
                          框选题目区域
                        </button>
                        <button
                          type="button"
                          onClick={() => setCanvasTool('mask')}
                          className={`px-3 py-1 rounded-[8px] text-[11px] font-semibold flex items-center gap-1 cursor-pointer whitespace-nowrap ${
                            canvasTool === 'mask' ? 'ui-pill-active' : 'text-slate-400 hover:text-white'
                          }`}
                        >
                          <Eraser className="w-3.5 h-3.5" />
                          涂黑姓名隐私
                        </button>
                      </div>

                      <div className="flex items-center gap-2.5 shrink-0 text-[11px]">
                        {cropRect && (
                          <button
                            type="button"
                            onClick={() => setCropRect(null)}
                            className="text-slate-300 hover:text-white underline cursor-pointer"
                          >
                            清除选框
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            setCropRect(null)
                            setRedrawNonce((n) => n + 1)
                          }}
                          className="text-slate-300 hover:text-white underline cursor-pointer"
                        >
                          还原画布
                        </button>
                        <button
                          type="button"
                          onClick={() => fileRef.current?.click()}
                          className="font-semibold text-[#3fe0ee] hover:underline cursor-pointer"
                        >
                          重选图片
                        </button>
                      </div>
                    </div>

                    <div className="text-[11px] text-slate-400">
                      {canvasTool === 'crop'
                        ? cropRect
                          ? '✓ 已锁定扫描区域（仅裁剪框内题目，识图更快更准；重新拖动可调整）'
                          : '手指或鼠标拖动框出 1–6 道题目（不框选则默认扫描全图）'
                        : '按住拖动涂黑姓名、学号或班级信息'}
                    </div>

                    {/* Reticle-Framed Canvas Stage + Live Scanning Laser Beam */}
                    <div
                      className="relative rounded-[14px] overflow-hidden border bg-[#040811] flex justify-center p-1.5"
                      style={{ borderColor: `${activeDomain.accent}55` }}
                    >
                      <div className="relative inline-block max-w-full">
                        <canvas
                          ref={canvasRef}
                          onPointerDown={handleCanvasPointerDown}
                          onPointerMove={handleCanvasPointerMove}
                          onPointerUp={handleCanvasPointerUp}
                          onPointerLeave={handleCanvasPointerUp}
                          className="max-h-[290px] max-w-full w-auto block rounded-[8px] cursor-crosshair touch-none"
                        />
                        {cropRect && cropRect.w > 0.01 && cropRect.h > 0.01 && (
                          <div
                            className="pointer-events-none absolute border-2 border-[#3fe0ee] bg-[#3fe0ee]/14 rounded-[4px] shadow-[0_0_0_9999px_rgba(3,8,18,0.55)]"
                            style={{
                              left: `${cropRect.x * 100}%`,
                              top: `${cropRect.y * 100}%`,
                              width: `${cropRect.w * 100}%`,
                              height: `${cropRect.h * 100}%`,
                            }}
                          />
                        )}
                        {extracting && <div className="scan-laser-line" />}
                      </div>
                    </div>

                    <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={privacyChecked}
                        onChange={(e) => setPrivacyChecked(e.target.checked)}
                        className="accent-[#22d3ee]"
                      />
                      <ShieldCheck className="w-4 h-4 shrink-0 text-emerald-400" />
                      我已遮挡个人信息，知晓图片仅用于本次识别、服务器不留存原图
                    </label>

                    {uploadKind === 'notes' && selectedWorldId === 'axiom' && (
                      <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={copyrightChecked}
                          onChange={(e) => setCopyrightChecked(e.target.checked)}
                          className="accent-[#22d3ee]"
                        />
                        <BookOpen className="w-4 h-4 shrink-0 text-[#3fe0ee]" />
                        我确认所拍内容为自有课堂笔记或公开合规教学材料
                      </label>
                    )}

                    {extracting && (
                      <div className="px-3.5 py-2.5 rounded-[12px] bg-[#0a1829] border border-cyan-400/35 space-y-1.5">
                        <div className="flex items-center justify-between text-[11px] font-semibold">
                          <span className="text-[#3fe0ee]">
                            {extractElapsed < 0.8
                              ? '正在裁剪压缩扫描帧...'
                              : extractElapsed < 3.5
                                ? '视觉模型正在提取数学公式与题型结构...'
                                : '正在执行 SymPy 符号语法清洗与验算...'}
                          </span>
                          <span className="tabular-nums font-mono text-[#e6c36a]">
                            {extractElapsed.toFixed(1)}s
                          </span>
                        </div>
                        <div className="h-1.5 rounded-full overflow-hidden bg-white/10">
                          <div
                            className="h-full rounded-full transition-all duration-200"
                            style={{
                              width: `${Math.min(92, Math.round(18 + extractElapsed * 14))}%`,
                              background: 'linear-gradient(90deg, #0fb5c8, #e6c36a)',
                            }}
                          />
                        </div>
                      </div>
                    )}

                    {selectedWorldId !== 'axiom' ? (
                      <div className="space-y-2.5 rounded-[14px] p-3.5 bg-[#091627]/90 border border-white/12">
                        {subjectSavedMsg && (
                          <div className="rounded-[10px] px-3 py-2 text-xs font-semibold flex items-center justify-between gap-2 bg-emerald-500/15 border border-emerald-400/35 text-emerald-200">
                            <span className="flex items-center gap-1.5">
                              <CheckCircle2 className="w-4 h-4 shrink-0" />
                              {subjectSavedMsg}
                            </span>
                            {onJumpTeaHouse && (
                              <button
                                type="button"
                                onClick={() => {
                                  requestClose()
                                  onJumpTeaHouse()
                                }}
                                className="underline text-[11px] font-bold cursor-pointer shrink-0"
                              >
                                去茶馆查看 →
                              </button>
                            )}
                          </div>
                        )}

                        <div className="grid grid-cols-1 gap-2">
                          <input
                            type="text"
                            value={subjectTitleDraft}
                            onChange={(e) => setSubjectTitleDraft(e.target.value)}
                            maxLength={40}
                            placeholder={`给这份「${activeDomain.subject}」题图起个标题（如：酸碱滴定误差分析）`}
                            className="w-full px-3 py-2 rounded-[10px] ui-input text-xs"
                          />
                          <input
                            type="text"
                            value={subjectFormulaDraft}
                            onChange={(e) => setSubjectFormulaDraft(e.target.value)}
                            maxLength={140}
                            placeholder="核心公式 / 定理（可选，支持自动 KaTeX 渲染，如 F = m*a）"
                            className="w-full px-3 py-2 rounded-[10px] ui-input font-mono text-xs"
                          />
                          {(liveSubjectFormulaLatex || subjectTitleDraft) && (
                            <ProblemFolio domain={activeDomain} directive="" stem={subjectTitleDraft || activeDomain.heroArtifact}>
                              {liveSubjectFormulaLatex && (
                                <div className="formula-stage">
                                  <MathLatex latex={liveSubjectFormulaLatex} displayMode />
                                </div>
                              )}
                            </ProblemFolio>
                          )}
                          <textarea
                            value={subjectNoteDraft}
                            onChange={(e) => setSubjectNoteDraft(e.target.value)}
                            rows={2}
                            maxLength={240}
                            placeholder="写下解题思路、关键突破口或错因备忘..."
                            className="w-full px-3 py-2 rounded-[10px] ui-input text-xs resize-none"
                          />
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          <button
                            type="button"
                            disabled={!privacyChecked}
                            onClick={() => {
                              const cleanTitle =
                                subjectTitleDraft.trim() || `[${activeDomain.subject}] ${activeDomain.name} 题图归档`
                              const summary =
                                subjectNoteDraft.trim() ||
                                `已通过「${activeDomain.subject} · ${activeDomain.name}」识题台完成隐私涂黑并归档至典籍复习库。`
                              saveArchivedNote({
                                title: cleanTitle,
                                keyPoints: [
                                  {
                                    heading: `${activeDomain.subject}核心记录`,
                                    formulaLatex: liveSubjectFormulaLatex || '',
                                    summary,
                                    commonTrap: `${activeDomain.subject}复习归档 · 建议结合原图对照核验`,
                                  },
                                ],
                                suggestedProblems: [],
                                notice: `已安全归档至本机「公理典籍 · 备考计划」笔记库。`,
                              })
                              onDataChanged?.()
                              setSubjectSavedMsg(`已归档「${cleanTitle}」至公理典籍！`)
                            }}
                            className="h-10 rounded-[11px] order-cta font-bold text-xs cursor-pointer disabled:opacity-40"
                          >
                            归档至「公理典籍」
                          </button>

                          <button
                            type="button"
                            disabled={!privacyChecked}
                            onClick={() => {
                              const cleanTitle =
                                subjectTitleDraft.trim() || `[${activeDomain.subject}] 我的实拍题图与思路`
                              const summary =
                                subjectNoteDraft.trim() ||
                                `来自「${activeDomain.subject} · ${activeDomain.name}」的实拍手写题解，欢迎各位棋友交流！`
                              const thumbUrl = buildUploadDataUrl() || undefined
                              const existing = loadTeaHousePosts()
                              const now = new Date()
                              const hh = String(now.getHours()).padStart(2, '0')
                              const mm = String(now.getMinutes()).padStart(2, '0')
                              const localId = `photo-${Date.now()}`
                              const newPost = {
                                id: localId,
                                author: loadTeaHouseNickname() || '阿克西姆棋手',
                                worldId: activeDomain.worldId,
                                topic: 'general' as const,
                                category: 'guide' as const,
                                title: cleanTitle,
                                content: summary,
                                formula: subjectFormulaDraft.trim() || undefined,
                                imageDataUrl: thumbUrl,
                                coverDataUrl: thumbUrl,
                                tags: [activeDomain.subject, '实拍题解'],
                                likes: 1,
                                bookmarks: 1,
                                likedByMe: true,
                                bookmarkedByMe: true,
                                createdAt: `今天 ${hh}:${mm}`,
                                isMine: true,
                              }
                              saveTeaHousePosts(sortTeaHousePostsByHeat([newPost, ...existing]))
                              recordAchievementEvent('teahouse_posted', 1)
                              onDataChanged?.()
                              setSubjectSavedMsg('已带图投递到「弈理茶馆」！')
                              void api
                                .createTeaHousePost({
                                  author: newPost.author,
                                  worldId: newPost.worldId,
                                  topic: newPost.topic,
                                  category: newPost.category,
                                  title: newPost.title,
                                  content: newPost.content,
                                  formula: newPost.formula,
                                  tags: newPost.tags,
                                })
                                .then((res) => {
                                  const srvId = String(res?.id || res?.postId || '')
                                  if (!srvId) return
                                  const latest = loadTeaHousePosts().map((p) =>
                                    p.id === localId ? { ...p, serverId: srvId } : p,
                                  )
                                  saveTeaHousePosts(latest)
                                })
                                .catch(() => undefined)
                            }}
                            className="h-10 rounded-[11px] bg-white/8 hover:bg-white/14 border border-white/15 font-semibold text-xs text-white flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-40 transition"
                          >
                            <Coffee className="w-3.5 h-3.5 text-[#e6c36a]" />
                            <span>带图投递至「弈理茶馆」</span>
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="flex gap-2">
                        <button
                          type="button"
                          disabled={extracting || !privacyChecked || (uploadKind === 'notes' && !copyrightChecked)}
                          onClick={handleExtract}
                          className="flex-1 h-11 rounded-[12px] order-cta font-display font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-40"
                        >
                          {uploadKind === 'solve' ? <Sparkles className="w-4 h-4" /> : <ScanLine className="w-4 h-4" />}
                          {extracting
                            ? uploadKind === 'solve'
                              ? 'AI 分步精讲与验算生成中...'
                              : uploadKind === 'notes'
                                ? '正在提炼板书知识点...'
                                : '多模态识图拆题中...'
                            : uploadKind === 'solve'
                              ? cropRect
                                ? '解答框选区域全部数学题 →'
                                : '开始全题型拍题精讲 →'
                              : uploadKind === 'notes'
                                ? '提炼微教材要点与练习题'
                                : cropRect
                                  ? '识别框选区域题目 →'
                                  : '开始智能识图拆题 →'}
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            uploadKind === 'solve'
                              ? loadDemoSolveSheet()
                              : uploadKind === 'notes'
                                ? void loadDemoNotesSheet()
                                : loadDemoHomeworkSheet()
                          }
                          className="h-11 px-3.5 rounded-[12px] bg-white/8 hover:bg-white/14 border border-white/14 text-xs text-slate-200 cursor-pointer shrink-0 transition"
                        >
                          用示例体验
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            ) : (
              /* ================= STEP 3: ELEVATED PROBLEM FOLIO CONFIRMATION ================= */
              <div className="space-y-4">
                {notePoints.length > 0 && (
                  <div className="rounded-[15px] bg-[#0a1829]/90 border border-cyan-400/28 p-3.5 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold font-display text-white">
                        {noteTitle || '板书提炼微教材要点'}
                      </span>
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-cyan-500/18 text-cyan-200 border border-cyan-400/30">
                        AI 提炼 · 须师生核验
                      </span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {notePoints.map((pt, i) => (
                        <div
                          key={i}
                          className="p-3 rounded-[11px] bg-[#060f1c] border border-white/10 space-y-1.5 text-xs"
                        >
                          <div className="font-bold text-[#e6c36a]">{pt.heading}</div>
                          <div className="formula-stage rounded-[8px] px-2.5 py-1.5 overflow-x-auto no-scrollbar text-white text-[11px]">
                            <MathLatex latex={pt.formulaLatex} />
                          </div>
                          <p className="text-[11px] text-slate-300 leading-relaxed"><RichMathText text={pt.summary} /></p>
                          <p className="text-[10.5px] text-amber-300">易错：<RichMathText text={pt.commonTrap} /></p>
                        </div>
                      ))}
                    </div>
                    {noteNotice && (
                      <div className="flex flex-wrap items-center justify-between gap-1.5 text-[11px] text-slate-400">
                        <span>{noteNotice}</span>
                        <span className="font-semibold text-emerald-300">✓ 已归档至「典籍 → 备考计划」</span>
                      </div>
                    )}
                  </div>
                )}

                {/* Problem Folios Header */}
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-bold font-display flex items-center gap-1.5 text-emerald-300">
                      <CheckCircle2 className="w-4 h-4" />
                      题卷校准完毕 · 共 {supported.length} 道可验算真题
                    </span>
                    <span className="text-[10.5px] text-slate-400">点击卡片右上角「精修」可微调公式</span>
                  </div>

                  {/* Elevated Problem Folio Cards */}
                  <div className="space-y-3 max-h-[340px] overflow-y-auto no-scrollbar pr-0.5">
                    {supported.map((p, idx) => {
                      const isEditing = editingTempId === p.tempId
                      const typeMeta = getTypeMeta(p.problemType)
                      const diffStars = Math.max(1, Math.min(5, Math.round(p.llmDifficultyEstimate || 2)))
                      const previewLatex = buildProblemPreviewLatex(
                        p.problemType,
                        p.exprSympy,
                        p.variable,
                        p.lowerBound,
                        p.upperBound,
                      )
                      return (
                        <div
                          key={p.tempId}
                          className="relative rounded-[16px] p-3.5 border space-y-2.5 transition"
                          style={{
                            background:
                              'linear-gradient(155deg, rgba(13, 25, 42, 0.94) 0%, rgba(7, 14, 25, 0.96) 100%)',
                            borderColor: isEditing ? typeMeta.color : 'rgba(230, 195, 106, 0.24)',
                            boxShadow: isEditing
                              ? `0 0 22px ${typeMeta.color}28`
                              : '0 8px 22px rgba(0, 0, 0, 0.35)',
                          }}
                        >
                          {/* Folio Header: Roman Diamond Crest + Type Pill + Difficulty Stars + Controls */}
                          <div className="flex items-center justify-between gap-2 text-xs">
                            <div className="flex items-center gap-2.5 min-w-0 flex-wrap">
                              <span
                                className="w-7 h-7 rounded-[7px] rotate-45 flex items-center justify-center shrink-0 ml-1"
                                style={{
                                  background: `${typeMeta.color}22`,
                                  border: `1.4px solid ${typeMeta.color}`,
                                  boxShadow: `0 0 12px ${typeMeta.color}33`,
                                }}
                              >
                                <span
                                  className="-rotate-45 text-[10px] font-black font-display"
                                  style={{ color: typeMeta.color }}
                                >
                                  {ROMAN_NUMERALS[idx] || idx + 1}
                                </span>
                              </span>

                              <select
                                value={p.problemType}
                                onChange={(e) => {
                                  const nextType = e.target.value as ProblemType
                                  const next = [...supported]
                                  next[idx] = {
                                    ...p,
                                    problemType: nextType,
                                    lowerBound:
                                      nextType === 'definite_integral' || nextType === 'limit'
                                        ? p.lowerBound || '0'
                                        : null,
                                    upperBound:
                                      nextType === 'definite_integral'
                                        ? p.upperBound || '1'
                                        : nextType === 'higher_derivative'
                                          ? p.upperBound || '2'
                                          : null,
                                  }
                                  setSupported(next)
                                }}
                                className="px-2.5 py-1 rounded-[8px] ui-input text-[11px] font-bold cursor-pointer"
                                style={{ borderColor: `${typeMeta.color}55`, color: typeMeta.color }}
                              >
                                {TYPE_OPTIONS.map((opt) => (
                                  <option key={opt.value} value={opt.value} className="bg-[#081322] text-white">
                                    {opt.label}
                                  </option>
                                ))}
                              </select>

                              {/* Difficulty Stars (1-5) */}
                              <span
                                className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full bg-white/5 border border-white/10"
                                title={`预估难度 ${diffStars}/5`}
                              >
                                {[1, 2, 3, 4, 5].map((s) => (
                                  <Star
                                    key={s}
                                    className={`w-2.5 h-2.5 ${
                                      s <= diffStars
                                        ? 'text-[#e6c36a] fill-[#e6c36a]'
                                        : 'text-slate-600'
                                    }`}
                                  />
                                ))}
                              </span>

                              {p.sympyVerified && (
                                <span className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/18 text-emerald-300 border border-emerald-400/35 shrink-0">
                                  <CheckCircle2 className="w-3 h-3" />
                                  SymPy 已验算
                                </span>
                              )}
                            </div>

                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                onClick={() => {
                                  if (!isEditing) {
                                    const next = [...supported]
                                    next[idx] = {
                                      ...p,
                                      exprSympy: sympyToEditableHuman(p.exprSympy),
                                      lowerBound: p.lowerBound ? sympyToEditableHuman(p.lowerBound) : p.lowerBound,
                                      upperBound: p.upperBound ? sympyToEditableHuman(p.upperBound) : p.upperBound,
                                    }
                                    setSupported(next)
                                  }
                                  setEditingTempId(isEditing ? null : p.tempId)
                                }}
                                className="px-2.5 py-1 rounded-[8px] bg-white/8 hover:bg-white/15 border border-white/12 text-[11px] font-semibold text-slate-200 flex items-center gap-1 cursor-pointer whitespace-nowrap transition"
                              >
                                <Edit3 className="w-3 h-3 text-[#3fe0ee]" />
                                {isEditing ? '完成' : '精修'}
                              </button>
                              <button
                                type="button"
                                onClick={() => setSupported((prev) => prev.filter((_, i) => i !== idx))}
                                className="p-1.5 rounded-[8px] text-slate-400 hover:text-rose-400 cursor-pointer transition"
                                title="移除此题"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>

                          <ProblemFolio domain={activeDomain} stem={formatHumanMathText(p.stem)} directive={typeMeta.directive}>
                            {previewLatex && (
                              <div className="formula-stage">
                                <MathLatex latex={previewLatex} displayMode />
                              </div>
                            )}
                          </ProblemFolio>

                          {/* Atmospheric Boss Challenge Strip */}
                          {p.openingTaunt && !isEditing && (
                            <div className="flex items-center gap-1.5 text-[10.5px] text-[#ffd1cc]/85 italic px-1">
                              <span className="text-[#ff5a4e] not-italic font-black">♚</span>
                              <span className="truncate">「{p.openingTaunt}」</span>
                            </div>
                          )}

                          {/* Optional Natural Math Editor + One-Tap Symbol Chips */}
                          {isEditing && (
                            <div className="pt-2 border-t border-white/10 space-y-2 text-xs">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="text-slate-400 text-[11px] shrink-0">自然式</span>
                                <input
                                  type="text"
                                  autoCapitalize="off"
                                  autoCorrect="off"
                                  spellCheck={false}
                                  value={p.exprSympy}
                                  onChange={(e) => {
                                    const next = [...supported]
                                    next[idx] = { ...p, exprSympy: e.target.value }
                                    setSupported(next)
                                  }}
                                  placeholder="如 2xcos(x^2) 或 1/(x^2√(1-x^2))"
                                  className="flex-1 min-w-[160px] px-2.5 py-1.5 rounded-[8px] ui-input font-mono text-[15px] md:text-xs"
                                />
                              </div>

                              <div className="flex flex-wrap gap-1">
                                {QUICK_MATH_CHIPS.map((sym) => (
                                  <button
                                    key={sym}
                                    type="button"
                                    onClick={() => {
                                      const next = [...supported]
                                      next[idx] = { ...p, exprSympy: `${p.exprSympy}${sym}` }
                                      setSupported(next)
                                    }}
                                    className="px-2 py-0.5 rounded-[6px] bg-white/8 hover:bg-cyan-500/20 border border-white/12 text-[10.5px] font-mono text-cyan-100 cursor-pointer transition"
                                  >
                                    {sym}
                                  </button>
                                ))}
                              </div>

                              {p.problemType === 'definite_integral' && (
                                <div className="flex items-center gap-1.5 text-[11px] text-slate-300">
                                  <span>下限</span>
                                  <input
                                    type="text"
                                    value={p.lowerBound ?? ''}
                                    onChange={(e) => {
                                      const next = [...supported]
                                      next[idx] = { ...p, lowerBound: e.target.value }
                                      setSupported(next)
                                    }}
                                    className="w-16 px-1.5 py-1 rounded-[7px] ui-input font-mono text-center text-xs"
                                  />
                                  <span>上限</span>
                                  <input
                                    type="text"
                                    value={p.upperBound ?? ''}
                                    onChange={(e) => {
                                      const next = [...supported]
                                      next[idx] = { ...p, upperBound: e.target.value }
                                      setSupported(next)
                                    }}
                                    className="w-16 px-1.5 py-1 rounded-[7px] ui-input font-mono text-center text-xs"
                                  />
                                </div>
                              )}

                              {p.problemType === 'limit' && (
                                <div className="flex items-center gap-1.5 text-[11px] text-slate-300">
                                  <span>趋近于 x →</span>
                                  <input
                                    type="text"
                                    value={p.lowerBound ?? '0'}
                                    onChange={(e) => {
                                      const next = [...supported]
                                      next[idx] = { ...p, lowerBound: e.target.value }
                                      setSupported(next)
                                    }}
                                    className="w-16 px-1.5 py-1 rounded-[7px] ui-input font-mono text-center text-xs"
                                    placeholder="0 / ∞"
                                  />
                                </div>
                              )}

                              {p.problemType === 'higher_derivative' && (
                                <div className="flex items-center gap-1.5 text-[11px] text-slate-300">
                                  <span>求导阶数</span>
                                  <input
                                    type="text"
                                    value={p.upperBound ?? '2'}
                                    onChange={(e) => {
                                      const next = [...supported]
                                      next[idx] = { ...p, upperBound: e.target.value }
                                      setSupported(next)
                                    }}
                                    className="w-12 px-1.5 py-1 rounded-[7px] ui-input font-mono text-center text-xs"
                                  />
                                  <span>阶</span>
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      )
                    })}
                  </div>
                </div>

                {/* Honest Unsupported Problems List + One-Tap Solution Modal Viewer */}
                {unsupported.length > 0 && (
                  <div className="p-3 rounded-[13px] space-y-2 bg-amber-500/12 border border-amber-400/35">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <div className="text-xs font-bold text-amber-200">
                        暂不支持棋局自动验算（{unsupported.length} 题 · 可直接查看精讲）
                      </div>
                      <button
                        type="button"
                        onClick={openUnsupportedInSolutionModal}
                        className="px-2.5 py-1 rounded-full bg-amber-400/20 hover:bg-amber-400/30 border border-amber-300/45 text-[11px] font-bold text-amber-100 flex items-center gap-1 cursor-pointer transition"
                      >
                        <Sparkles className="w-3 h-3" />
                        打开精讲弹窗 →
                      </button>
                    </div>
                    {unsupported.map((u) => (
                      <div key={u.tempId} className="text-xs space-y-1 bg-[#081322] border border-white/10 rounded-[9px] p-2.5">
                        <div className="text-white font-medium"><RichMathText text={u.stem} /></div>
                        <div className="text-amber-300 text-[11px]">{u.unsupportedReason}</div>
                        {u.aiUnverifiedSolution && (
                          <div className="text-slate-300 pt-1 text-[11px] leading-relaxed">
                            <RichMathText text={u.aiUnverifiedSolution} />
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}

                {/* Battle Mode & Launch Bar */}
                <div className="flex flex-wrap items-center justify-between gap-3 pt-2.5 border-t border-white/10 text-xs">
                  <div className="p-0.5 rounded-[10px] flex items-center border border-white/12 bg-white/5">
                    <button
                      type="button"
                      onClick={() => setMode('practice')}
                      className={`px-3 py-1 rounded-[8px] cursor-pointer font-semibold ${
                        mode === 'practice' ? 'ui-pill-active' : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      练习模式
                    </button>
                    <button
                      type="button"
                      onClick={() => setMode('challenge')}
                      className={`px-3 py-1 rounded-[8px] cursor-pointer font-semibold ${
                        mode === 'challenge' ? 'ui-pill-active' : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      挑战 · 5水晶
                    </button>
                  </div>
                  <label className="flex items-center gap-1.5 text-slate-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={sortByDifficulty}
                      onChange={(e) => setSortByDifficulty(e.target.checked)}
                      className="accent-[#22d3ee]"
                    />
                    按难度由浅入深排序
                  </label>
                </div>

                <div className="flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setStep('upload')}
                    className="h-10 px-4 rounded-[11px] bg-white/8 hover:bg-white/14 border border-white/12 text-xs text-slate-200 cursor-pointer transition"
                  >
                    返回重拍
                  </button>
                  <button
                    type="button"
                    disabled={supported.length === 0 || starting}
                    onClick={handleStartBattle}
                    className="h-10 px-5 rounded-[11px] order-cta font-display font-bold text-xs flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
                  >
                    <Swords className="w-4 h-4" />
                    {starting ? 'SymPy 棋盘初始化中...' : `携 ${supported.length} 题进入「${activeDomain.name}」实战 →`}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </AnimatedModal>
    {solvedPack && (
      <PhotoMathSolutionModal
        problems={solvedPack.problems}
        privacyNotice={solvedPack.privacyNotice}
        modelUsed={solvedPack.modelUsed}
        isDemoSample={solvedPack.isDemoSample}
        onClose={() => setSolvedPack(null)}
        onStartBattle={handleLaunchBattleFromSolution}
        onArchived={() => onDataChanged?.()}
      />
    )}
    </>
  )
}
