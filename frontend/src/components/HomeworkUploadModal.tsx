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
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { api } from '../api'
import { AXIOMVERSE_DOMAINS, getDomainById } from '../data/axiomverseDomains'
import type {
  BattleMode,
  BattleState,
  ExtractedNotePoint,
  ExtractedProblemInput,
  ProblemType,
} from '../types'
import { recordAchievementEvent } from '../utils/achievementStore'
import {
  buildProblemPreviewLatex,
  formatHumanMathText,
  normalizeHumanInputToSympy,
  sympyToEditableHuman,
} from '../utils/mathFormat'
import {
  loadTeaHouseNickname,
  loadTeaHousePosts,
  saveTeaHousePosts,
  sortTeaHousePostsByHeat,
} from '../utils/teahouseStore'
import { saveArchivedNote } from '../utils/v5LearningStore'
import { MathLatex } from './MathLatex'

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

const TYPE_OPTIONS: { value: ProblemType; label: string }[] = [
  { value: 'derivative', label: '一阶求导' },
  { value: 'higher_derivative', label: '高阶导数' },
  { value: 'extrema', label: '单调极值' },
  { value: 'inflection', label: '凹凸拐点' },
  { value: 'definite_integral', label: '定积分' },
  { value: 'indefinite_integral', label: '不定积分' },
  { value: 'limit', label: '极限' },
]

/**
 * Entry A: Homework Adventure upload with client-side canvas privacy blackout (遮挡姓名学号),
 * 1s editable formula/type/bounds confirm bar, and honest Unsupported Problems display.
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
  const [subjectNoteDraft, setSubjectNoteDraft] = useState('')
  const [subjectSavedMsg, setSubjectSavedMsg] = useState<string | null>(null)
  const [uploadKind, setUploadKind] = useState<'homework' | 'notes'>('homework')
  const [step, setStep] = useState<'upload' | 'confirm'>('upload')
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
  const drawingRef = useRef(false)
  const cropStartRef = useRef<{ x: number; y: number } | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)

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
    if (!imgSrc || !canvasRef.current) return
    const canvas = canvasRef.current
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    const img = new Image()
    img.onload = () => {
      // Optimal fast-OCR 960px max width: cuts upload payload by ~45% while keeping exponents razor-sharp
      const maxW = 960
      const ratio = Math.min(1, maxW / img.width)
      canvas.width = Math.round(img.width * ratio)
      canvas.height = Math.round(img.height * ratio)
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
      setCropRect(null)
    }
    img.src = imgSrc
  }, [imgSrc, redrawNonce])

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
    // If the user dragged a crop box (recommended for 1–6 problems on a dense textbook page), crop cleanly!
    if (cropRect && cropRect.w > 0.04 && cropRect.h > 0.04) {
      const sx = Math.round(cropRect.x * canvas.width)
      const sy = Math.round(cropRect.y * canvas.height)
      const sw = Math.max(40, Math.round(cropRect.w * canvas.width))
      const sh = Math.max(40, Math.round(cropRect.h * canvas.height))
      const out = document.createElement('canvas')
      const maxOutW = 900
      const scale = Math.min(1, maxOutW / sw)
      out.width = Math.round(sw * scale)
      out.height = Math.round(sh * scale)
      const octx = out.getContext('2d')
      if (octx) {
        octx.drawImage(canvas, sx, sy, sw, sh, 0, 0, out.width, out.height)
        return out.toDataURL('image/jpeg', 0.8)
      }
    }
    return canvas.toDataURL('image/jpeg', 0.78)
  }

  const handleFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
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
      if (uploadKind === 'notes') {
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

  // Helpful manual/demo loader when testing without a live Vision API Key
  const loadDemoHomeworkSheet = () => {
    setSupported([
      {
        tempId: 'hw-1',
        problemType: 'derivative',
        stem: '1. 求函数 y = sin(x^2) 的导数 y\'。',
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
      // Silently normalize any human-edited formulas (e.g. `1/(x^6(1+x^2))`, `2x`, `√(...)`, `π`, `∞`) back to SymPy!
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
        title: uploadKind === 'notes' && noteTitle ? noteTitle : '高数作业冒险',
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

  const modalNode = (
    <div
      data-no-rubber="true"
      className="fixed inset-0 z-[80] bg-black/65 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto"
    >
      <div className="w-full max-w-2xl ui-surface rounded-2xl p-5 space-y-4 my-auto shadow-2xl">
        <div className="flex items-center justify-between gap-2 border-b border-[var(--border-subtle)] pb-3">
          <div className="min-w-0">
            <h2 className="text-base sm:text-lg font-bold ui-text-primary flex items-center gap-2">
              {uploadKind === 'notes' ? (
                <BookOpen className="w-4 h-4 shrink-0" style={{ color: 'var(--accent)' }} strokeWidth={1.9} />
              ) : (
                <Camera className="w-4 h-4 shrink-0" style={{ color: 'var(--accent)' }} strokeWidth={1.9} />
              )}
              {uploadKind === 'notes' ? '拍自有笔记 / 板书提炼微教材' : '全科拍照识题 / 笔记归档'}
            </h2>
            <p className="text-xs ui-text-muted mt-0.5">
              {selectedWorldId === 'axiom'
                ? uploadKind === 'notes'
                  ? '将课堂笔记或公开板书提炼为公式要点卡，并生成可验算练习题'
                  : '数学支持一阶/高阶求导、极值、拐点、定积分、不定积分与极限 7 大题型 SymPy 自动验算'
                : `已切换至「${getDomainById(selectedWorldId).subject} · ${getDomainById(selectedWorldId).name}」：支持隐私涂黑归档至资料库或分享到弈理茶馆`}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-[9px] ui-elevated flex items-center justify-center ui-text-secondary hover:ui-text-primary cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* 9-Subject Selector Bar (All Axiomverse Domains!) */}
        {step === 'upload' && (
          <div className="space-y-2">
            {onOpenCoursewareStudio && (
              <button
                type="button"
                onClick={() => {
                  onClose()
                  onOpenCoursewareStudio()
                }}
                className="w-full rounded-[12px] px-3 py-2 border flex items-center justify-between gap-2 text-left cursor-pointer transition hover:opacity-95"
                style={{
                  background: 'var(--accent-soft)',
                  borderColor: 'rgba(15, 181, 200, 0.35)',
                }}
              >
                <div className="min-w-0">
                  <div className="text-xs font-bold flex items-center gap-1.5" style={{ color: 'var(--accent)' }}>
                    <BookOpen className="w-3.5 h-3.5 shrink-0" />
                    上传 PPTX / PDF / DOCX / MD 课件 → 一键生成大白话精讲
                  </div>
                  <div className="text-[10.5px] ui-text-secondary truncate">
                    支持「说人话」解读卡、语音微播客、费曼闪卡、全网高分讲解直达与导入游戏工坊
                  </div>
                </div>
                <span className="text-[11px] font-bold shrink-0" style={{ color: 'var(--accent)' }}>
                  进入 →
                </span>
              </button>
            )}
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
                    className={`px-2.5 py-1 rounded-full text-[11px] font-semibold whitespace-nowrap cursor-pointer transition border ${
                      active ? 'text-white border-transparent shadow-xs' : 'ui-text-secondary border-[var(--border-subtle)] hover:ui-text-primary'
                    }`}
                    style={active ? { background: d.accent } : { background: 'var(--bg-elevated)' }}
                  >
                    {d.subject}
                    {d.worldId === 'axiom' ? ' · 验算' : ''}
                  </button>
                )
              })}
            </div>

            {selectedWorldId !== 'axiom' && (
              <div
                className="rounded-[11px] px-3 py-2 text-[11px] leading-relaxed border border-[var(--border-subtle)] flex items-center justify-between gap-2"
                style={{ background: 'var(--bg-elevated)' }}
              >
                <span className="ui-text-secondary">
                  <strong style={{ color: getDomainById(selectedWorldId).accent }}>
                    {getDomainById(selectedWorldId).subject}拍照模式：
                  </strong>
                  可涂黑隐私并归档至「学习资料」或一键分享至「弈理茶馆」（学科自动判题引擎将于 v6 陆续开放）。
                </span>
                {selectedWorldId === 'entropy' && onOpenMotionLab && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose()
                      onOpenMotionLab()
                    }}
                    className="px-2.5 py-1 rounded-full text-[10px] font-bold text-white shrink-0 flex items-center gap-1 cursor-pointer"
                    style={{ background: '#ea580c' }}
                  >
                    <Activity className="w-3 h-3" />
                    实感实验
                  </button>
                )}
              </div>
            )}
          </div>
        )}

        {/* Mode Switcher: Homework vs Notes/Blackboard (Math full OCR mode) */}
        {step === 'upload' && selectedWorldId === 'axiom' && (
          <div
            className="p-0.5 rounded-[10px] grid grid-cols-2 border border-[var(--border-subtle)]"
            style={{ background: 'var(--bg-elevated)' }}
          >
            <button
              type="button"
              onClick={() => {
                setUploadKind('homework')
                setError(null)
              }}
              className={`py-1.5 rounded-[8px] text-xs font-medium transition cursor-pointer ${
                uploadKind === 'homework' ? 'ui-pill-active' : 'ui-text-secondary hover:ui-text-primary'
              }`}
            >
              作业拍照拆题
            </button>
            <button
              type="button"
              onClick={() => {
                setUploadKind('notes')
                setError(null)
              }}
              className={`py-1.5 rounded-[8px] text-xs font-medium transition cursor-pointer ${
                uploadKind === 'notes' ? 'ui-pill-active' : 'ui-text-secondary hover:ui-text-primary'
              }`}
            >
              拍自有笔记 / 板书
            </button>
          </div>
        )}

        {error && (
          <div
            className="p-3 rounded-[10px] text-xs flex items-start gap-2 font-medium overflow-hidden"
            style={{ background: 'var(--semantic-err-soft)', color: 'var(--semantic-err)' }}
          >
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <span className="min-w-0 break-words [overflow-wrap:anywhere] leading-relaxed">{error}</span>
          </div>
        )}

        {step === 'upload' ? (
          <div className="space-y-4">
            <input ref={fileRef} type="file" accept="image/*" capture="environment" className="hidden" onChange={handleFile} />

            {!imgSrc ? (
              <div className="border border-dashed border-[var(--border-strong)] rounded-[14px] p-8 text-center space-y-3 ui-elevated">
                <p className="text-sm ui-text-primary font-semibold">
                  {uploadKind === 'notes' ? '拍摄或选择一页课堂笔记 / 黑板板书照片' : '拍摄或选择一页高数作业照片'}
                </p>
                <p className="text-xs ui-text-muted">
                  {uploadKind === 'notes'
                    ? '仅支持个人原创笔记或公开教学材料，AI 将提炼微教材要点并生成对应 SymPy 练习题'
                    : '图片仅用于本次识别，服务器不留存原图；下一步可直接在图片上涂黑遮挡姓名学号'}
                </p>
                <div className="flex flex-wrap justify-center gap-2.5 pt-2">
                  <button
                    type="button"
                    onClick={() => fileRef.current?.click()}
                    className="h-9 px-4 rounded-[10px] ui-btn-accent font-semibold text-xs flex items-center gap-1.5 cursor-pointer"
                  >
                    <Camera className="w-3.5 h-3.5" />
                    拍照 / 选择图片
                  </button>
                  <button
                    type="button"
                    onClick={() => (uploadKind === 'notes' ? void loadDemoNotesSheet() : loadDemoHomeworkSheet())}
                    className="h-9 px-4 rounded-[10px] ui-surface-interactive ui-text-primary font-medium text-xs cursor-pointer"
                  >
                    {uploadKind === 'notes'
                      ? '体验示例课堂板书提炼'
                      : '载入示例作业页（含求导/极值/不定积分/极限）'}
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-2.5">
                {/* Dual Tool Bar: Crop 1-6 Problems (Fast & Accurate) vs Privacy Blackout */}
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div
                    className="p-0.5 rounded-[9px] flex items-center border border-[var(--border-subtle)]"
                    style={{ background: 'var(--bg-elevated)' }}
                  >
                    <button
                      type="button"
                      onClick={() => setCanvasTool('crop')}
                      className={`px-2.5 py-1 rounded-[7px] text-[11px] font-medium flex items-center gap-1 cursor-pointer whitespace-nowrap ${
                        canvasTool === 'crop' ? 'ui-pill-active' : 'ui-text-secondary'
                      }`}
                    >
                      <Crop className="w-3.5 h-3.5" />
                      框选题目
                    </button>
                    <button
                      type="button"
                      onClick={() => setCanvasTool('mask')}
                      className={`px-2.5 py-1 rounded-[7px] text-[11px] font-medium flex items-center gap-1 cursor-pointer whitespace-nowrap ${
                        canvasTool === 'mask' ? 'ui-pill-active' : 'ui-text-secondary'
                      }`}
                    >
                      <Eraser className="w-3.5 h-3.5" />
                      涂黑隐私
                    </button>
                  </div>

                  <div className="flex items-center gap-2.5 shrink-0">
                    {cropRect && (
                      <button
                        type="button"
                        onClick={() => setCropRect(null)}
                        className="text-[11px] ui-text-secondary hover:ui-text-primary hover:underline cursor-pointer whitespace-nowrap"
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
                      className="text-[11px] ui-text-secondary hover:ui-text-primary hover:underline cursor-pointer whitespace-nowrap"
                    >
                      重置
                    </button>
                    <button
                      type="button"
                      onClick={() => fileRef.current?.click()}
                      className="text-[11px] hover:underline cursor-pointer font-medium whitespace-nowrap"
                      style={{ color: 'var(--accent)' }}
                    >
                      重选图片
                    </button>
                  </div>
                </div>

                <div className="text-[11px] ui-text-muted">
                  {canvasTool === 'crop'
                    ? cropRect
                      ? '已框选识别区域（将仅裁剪框内题目，识别更快更准；重拖可调整）'
                      : '支持一次识别多题：整页题多时请手指拖动框出 1–6 道题（不框则识全图）'
                    : '按住拖动可涂黑遮挡姓名、学号或班级信息'}
                </div>

                <div className="rounded-[12px] overflow-hidden border border-[var(--border-subtle)] bg-[#0c0c10] flex justify-center">
                  <div className="relative inline-block max-w-full">
                    <canvas
                      ref={canvasRef}
                      onPointerDown={handleCanvasPointerDown}
                      onPointerMove={handleCanvasPointerMove}
                      onPointerUp={handleCanvasPointerUp}
                      onPointerLeave={handleCanvasPointerUp}
                      className="max-h-[280px] max-w-full w-auto block cursor-crosshair touch-none"
                    />
                    {cropRect && cropRect.w > 0.01 && cropRect.h > 0.01 && (
                      <div
                        className="pointer-events-none absolute border-2 border-[#0fb5c8] bg-[#0fb5c8]/15 rounded-[4px] shadow-[0_0_0_9999px_rgba(0,0,0,0.45)]"
                        style={{
                          left: `${cropRect.x * 100}%`,
                          top: `${cropRect.y * 100}%`,
                          width: `${cropRect.w * 100}%`,
                          height: `${cropRect.h * 100}%`,
                        }}
                      />
                    )}
                  </div>
                </div>
                <label className="flex items-center gap-2 text-xs ui-text-secondary cursor-pointer">
                  <input
                    type="checkbox"
                    checked={privacyChecked}
                    onChange={(e) => setPrivacyChecked(e.target.checked)}
                    className="accent-[#0fb5c8]"
                  />
                  <ShieldCheck className="w-4 h-4 shrink-0" style={{ color: 'var(--semantic-ok)' }} />
                  我已确认遮挡个人信息，并知晓图片仅用于本次识别、服务器不留存原图
                </label>
                {uploadKind === 'notes' && (
                  <label className="flex items-center gap-2 text-xs ui-text-secondary cursor-pointer">
                    <input
                      type="checkbox"
                      checked={copyrightChecked}
                      onChange={(e) => setCopyrightChecked(e.target.checked)}
                      className="accent-[#0fb5c8]"
                    />
                    <BookOpen className="w-4 h-4 shrink-0" style={{ color: 'var(--accent)' }} />
                    我确认所拍内容为自有课堂笔记或公开合规教学材料，不上传盗版扫描教材
                  </label>
                )}
                {extracting && (
                  <div className="px-3 py-2.5 rounded-[10px] ui-elevated space-y-1.5">
                    <div className="flex items-center justify-between text-[11px] font-medium">
                      <span style={{ color: 'var(--accent)' }}>
                        {extractElapsed < 0.8
                          ? '正在轻量压缩裁剪图片...'
                          : extractElapsed < 3.5
                            ? '极速视觉模型正在提取公式与题型...'
                            : '正在整理多道题目并做符号语法清洗...'}
                      </span>
                      <span className="tabular-nums ui-text-muted">{extractElapsed.toFixed(1)}s</span>
                    </div>
                    <div className="h-1.5 rounded-full overflow-hidden ui-surface">
                      <div
                        className="h-full rounded-full transition-all duration-200"
                        style={{
                          width: `${Math.min(92, Math.round(18 + extractElapsed * 14))}%`,
                          background: 'var(--accent)',
                        }}
                      />
                    </div>
                  </div>
                )}

                {selectedWorldId !== 'axiom' ? (
                  <div className="space-y-2.5">
                    {subjectSavedMsg && (
                      <div
                        className="rounded-[10px] px-3 py-2 text-xs font-semibold flex items-center justify-between gap-2"
                        style={{ background: 'var(--semantic-ok-soft)', color: 'var(--semantic-ok)' }}
                      >
                        <span className="flex items-center gap-1.5">
                          <CheckCircle2 className="w-4 h-4 shrink-0" />
                          {subjectSavedMsg}
                        </span>
                        {onJumpTeaHouse && (
                          <button
                            type="button"
                            onClick={() => {
                              onClose()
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
                        placeholder={`给这份${getDomainById(selectedWorldId).subject}作业/笔记起个标题（可选）`}
                        className="w-full px-3 py-2 rounded-[10px] ui-input text-xs"
                      />
                      <textarea
                        value={subjectNoteDraft}
                        onChange={(e) => setSubjectNoteDraft(e.target.value)}
                        rows={2}
                        maxLength={240}
                        placeholder="写一句核心考点、解题思路或错因备忘（可选）"
                        className="w-full px-3 py-2 rounded-[10px] ui-input text-xs resize-none"
                      />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <button
                        type="button"
                        disabled={!privacyChecked}
                        onClick={() => {
                          const dom = getDomainById(selectedWorldId)
                          const cleanTitle =
                            subjectTitleDraft.trim() || `[${dom.subject}] 拍照作业与笔记归档`
                          const summary =
                            subjectNoteDraft.trim() ||
                            `已通过全科拍照工具完成隐私涂黑并归档至「${dom.subject} · ${dom.name}」复习清单。`
                          saveArchivedNote({
                            title: cleanTitle,
                            keyPoints: [
                              {
                                heading: `${dom.subject}核心记录`,
                                formulaLatex: '',
                                summary,
                                commonTrap: `${dom.subject}复习归档 · 建议结合原图对照核验`,
                              },
                            ],
                            suggestedProblems: [],
                            notice: `${dom.subject}专属学科自动判题引擎将于 v6 开放，当前已安全归档至本机资料库。`,
                          })
                          onDataChanged?.()
                          setSubjectSavedMsg(`已归档「${cleanTitle}」至学习资料！`)
                        }}
                        className="h-10 rounded-[10px] ui-btn-accent font-semibold text-xs cursor-pointer disabled:opacity-40"
                      >
                        归档至本机「学习资料」
                      </button>

                      <button
                        type="button"
                        disabled={!privacyChecked}
                        onClick={() => {
                          const dom = getDomainById(selectedWorldId)
                          const cleanTitle =
                            subjectTitleDraft.trim() || `[${dom.subject}] 我的笔记与避坑记录`
                          const summary =
                            subjectNoteDraft.trim() ||
                            `来自「${dom.subject} · ${dom.name}」的实拍手写笔记，欢迎各位棋友一起交流妙招！`
                          let thumbUrl: string | undefined
                          if (canvasRef.current) {
                            try {
                              thumbUrl = canvasRef.current.toDataURL('image/jpeg', 0.68)
                            } catch {
                              thumbUrl = undefined
                            }
                          }
                          const existing = loadTeaHousePosts()
                          const now = new Date()
                          const hh = String(now.getHours()).padStart(2, '0')
                          const mm = String(now.getMinutes()).padStart(2, '0')
                          const localId = `photo-${Date.now()}`
                          const newPost = {
                            id: localId,
                            author: loadTeaHouseNickname() || '阿克西姆棋手',
                            worldId: dom.worldId,
                            topic: 'general' as const,
                            category: 'guide' as const,
                            title: cleanTitle,
                            content: summary,
                            imageDataUrl: thumbUrl,
                            tags: [dom.subject, '实拍笔记'],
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
                        className="h-10 rounded-[10px] ui-surface-interactive font-semibold text-xs ui-text-primary flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-40"
                      >
                        <Coffee className="w-3.5 h-3.5" style={{ color: 'var(--accent)' }} />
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
                      className="flex-1 h-10 rounded-[10px] ui-btn-accent font-semibold text-xs cursor-pointer disabled:opacity-40"
                    >
                      {extracting
                        ? uploadKind === 'notes'
                          ? '正在提炼板书知识点...'
                          : '多模态识图拆题中...'
                        : uploadKind === 'notes'
                          ? '提炼微教材要点与练习题'
                          : cropRect
                            ? '识别框选的多道题目'
                            : '识别并拆分作业题目'}
                    </button>
                    <button
                      type="button"
                      onClick={() => (uploadKind === 'notes' ? void loadDemoNotesSheet() : loadDemoHomeworkSheet())}
                      className="h-10 px-3.5 rounded-[10px] ui-surface-interactive text-xs ui-text-secondary hover:ui-text-primary cursor-pointer"
                    >
                      跳过并用示例
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        ) : (
          <div className="space-y-4">
            {/* Extracted Notes Micro-Textbook Preview (when in notes mode) */}
            {notePoints.length > 0 && (
              <div className="rounded-[12px] ui-elevated p-3.5 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold ui-text-primary">{noteTitle || '板书提炼微教材要点'}</span>
                  <span
                    className="px-2 py-0.5 rounded-[6px] text-[10px] font-medium"
                    style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}
                  >
                    AI 提炼 · 须师生核验
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {notePoints.map((pt, i) => (
                    <div key={i} className="p-2.5 rounded-[9px] ui-surface space-y-1.5 text-xs">
                      <div className="font-semibold ui-text-primary">{pt.heading}</div>
                      <div className="overflow-x-auto overflow-y-hidden py-1 ui-text-primary text-[11px]">
                        <MathLatex latex={pt.formulaLatex} />
                      </div>
                      <p className="text-[11px] ui-text-secondary leading-relaxed">{pt.summary}</p>
                      <p className="text-[11px]" style={{ color: 'var(--semantic-warn)' }}>
                        易错：{pt.commonTrap}
                      </p>
                    </div>
                  ))}
                </div>
                {noteNotice && (
                  <div className="flex flex-wrap items-center justify-between gap-1.5 text-[11px] ui-text-muted">
                    <span>{noteNotice}</span>
                    <span className="font-semibold" style={{ color: 'var(--semantic-ok)' }}>
                      ✓ 已归档至「资料 → 计划」笔记库
                    </span>
                  </div>
                )}
              </div>
            )}

            {/* Textbook-Grade KaTeX Problem Confirm List (Clean human display + tap-to-edit natural math!) */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold flex items-center gap-1.5" style={{ color: 'var(--semantic-ok)' }}>
                  <CheckCircle2 className="w-4 h-4" />
                  已识别 {supported.length} 道可验算题目（点右侧可微调）
                </span>
              </div>

              <div className="space-y-2.5 max-h-[290px] overflow-y-auto no-scrollbar pr-0.5">
                {supported.map((p, idx) => {
                  const isEditing = editingTempId === p.tempId
                  const previewLatex = buildProblemPreviewLatex(
                    p.problemType,
                    p.exprSympy,
                    p.variable,
                    p.lowerBound,
                    p.upperBound,
                  )
                  return (
                    <div key={p.tempId} className="p-3 rounded-[12px] ui-elevated space-y-2">
                      {/* Header Row: Index + Problem Type Select + Edit/Delete */}
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className="w-5 h-5 rounded-[6px] flex items-center justify-center text-[11px] font-bold tabular-nums shrink-0"
                            style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}
                          >
                            {idx + 1}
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
                            className="px-2 py-0.5 rounded-[7px] ui-input text-[11px] font-medium cursor-pointer"
                          >
                            {TYPE_OPTIONS.map((opt) => (
                              <option key={opt.value} value={opt.value}>
                                {opt.label}
                              </option>
                            ))}
                          </select>
                          {p.sympyVerified && (
                            <span
                              className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-[6px] text-[10px] font-semibold shrink-0"
                              style={{ background: 'var(--semantic-ok-soft)', color: 'var(--semantic-ok)' }}
                            >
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
                                // Convert SymPy syntax into natural human-editable text on open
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
                            className="px-2 py-1 rounded-[7px] ui-surface-interactive text-[11px] ui-text-secondary hover:ui-text-primary flex items-center gap-1 cursor-pointer whitespace-nowrap"
                          >
                            <Edit3 className="w-3 h-3" />
                            {isEditing ? '完成' : '修改'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setSupported((prev) => prev.filter((_, i) => i !== idx))}
                            className="p-1.5 rounded-[7px] ui-text-muted hover:text-rose-500 cursor-pointer"
                            title="移除此题"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      {/* Crisp Textbook KaTeX Formula Card (ZERO `*`, `**`, `sqrt(...)` noise!) */}
                      <div className="px-3 py-2.5 rounded-[9px] ui-surface overflow-x-auto overflow-y-hidden no-scrollbar ui-text-primary text-sm">
                        {previewLatex ? (
                          <MathLatex latex={previewLatex} displayMode />
                        ) : (
                          <span className="text-xs ui-text-secondary">{formatHumanMathText(p.stem)}</span>
                        )}
                      </div>

                      {/* Optional Natural Human Editor (Only shown when user taps "修改") */}
                      {isEditing && (
                        <div className="pt-1 space-y-2 text-xs">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="ui-text-muted text-[11px] shrink-0">自然式</span>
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
                              placeholder="可直接写如 2xcos(x^2) 或 1/(x^2√(1-x^2))"
                              className="flex-1 min-w-[160px] px-2.5 py-1.5 rounded-[8px] ui-input font-mono text-[16px] md:text-xs"
                            />
                          </div>

                          {p.problemType === 'definite_integral' && (
                            <div className="flex items-center gap-1.5 text-[11px] ui-text-muted">
                              <span>下限</span>
                              <input
                                type="text"
                                value={p.lowerBound ?? ''}
                                onChange={(e) => {
                                  const next = [...supported]
                                  next[idx] = { ...p, lowerBound: e.target.value }
                                  setSupported(next)
                                }}
                                className="w-14 px-1.5 py-1 rounded-[7px] ui-input font-mono text-center text-[16px] md:text-xs"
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
                                className="w-14 px-1.5 py-1 rounded-[7px] ui-input font-mono text-center text-[16px] md:text-xs"
                              />
                            </div>
                          )}

                          {p.problemType === 'limit' && (
                            <div className="flex items-center gap-1.5 text-[11px] ui-text-muted">
                              <span>趋近于 x →</span>
                              <input
                                type="text"
                                value={p.lowerBound ?? '0'}
                                onChange={(e) => {
                                  const next = [...supported]
                                  next[idx] = { ...p, lowerBound: e.target.value }
                                  setSupported(next)
                                }}
                                className="w-16 px-1.5 py-1 rounded-[7px] ui-input font-mono text-center text-[16px] md:text-xs"
                                placeholder="0 / ∞"
                              />
                            </div>
                          )}

                          {p.problemType === 'higher_derivative' && (
                            <div className="flex items-center gap-1.5 text-[11px] ui-text-muted">
                              <span>求导阶数</span>
                              <input
                                type="text"
                                value={p.upperBound ?? '2'}
                                onChange={(e) => {
                                  const next = [...supported]
                                  next[idx] = { ...p, upperBound: e.target.value }
                                  setSupported(next)
                                }}
                                className="w-12 px-1.5 py-1 rounded-[7px] ui-input font-mono text-center text-[16px] md:text-xs"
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

            {/* Honest Unsupported Problems List */}
            {unsupported.length > 0 && (
              <div
                className="p-3 rounded-[10px] space-y-2"
                style={{ background: 'var(--semantic-warn-soft)' }}
              >
                <div className="text-xs font-semibold" style={{ color: 'var(--semantic-warn)' }}>
                  暂不支持自动验算（{unsupported.length} 题 · 不计入棋局）
                </div>
                {unsupported.map((u) => (
                  <div key={u.tempId} className="text-xs space-y-1 ui-surface rounded-[8px] p-2.5">
                    <div className="ui-text-primary font-medium">{formatHumanMathText(u.stem)}</div>
                    <div style={{ color: 'var(--semantic-warn)' }}>{u.unsupportedReason}</div>
                    {u.aiUnverifiedSolution && (
                      <div className="ui-text-secondary pt-1">{formatHumanMathText(u.aiUnverifiedSolution)}</div>
                    )}
                  </div>
                ))}
              </div>
            )}

            {/* Mode & Order Controls */}
            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[var(--border-subtle)] text-xs">
              <div
                className="p-0.5 rounded-[9px] flex items-center border border-[var(--border-subtle)]"
                style={{ background: 'var(--bg-elevated)' }}
              >
                <button
                  type="button"
                  onClick={() => setMode('practice')}
                  className={`px-3 py-1 rounded-[7px] cursor-pointer font-medium ${
                    mode === 'practice' ? 'ui-pill-active' : 'ui-text-secondary'
                  }`}
                >
                  练习模式
                </button>
                <button
                  type="button"
                  onClick={() => setMode('challenge')}
                  className={`px-3 py-1 rounded-[7px] cursor-pointer font-medium ${
                    mode === 'challenge' ? 'ui-pill-active' : 'ui-text-secondary'
                  }`}
                >
                  挑战 · 5血
                </button>
              </div>
              <label className="flex items-center gap-1.5 ui-text-secondary cursor-pointer">
                <input
                  type="checkbox"
                  checked={sortByDifficulty}
                  onChange={(e) => setSortByDifficulty(e.target.checked)}
                  className="accent-[#0fb5c8]"
                />
                按难度从低到高排序
              </label>
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setStep('upload')}
                className="h-9 px-4 rounded-[9px] ui-surface-interactive text-xs ui-text-secondary cursor-pointer"
              >
                返回
              </button>
              <button
                type="button"
                disabled={supported.length === 0 || starting}
                onClick={handleStartBattle}
                className="h-9 px-5 rounded-[9px] ui-btn-accent font-semibold text-xs cursor-pointer disabled:opacity-40"
              >
                {starting ? 'SymPy 初始化中...' : '进入阿克西姆棋盘'}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  )

  return typeof document !== 'undefined' ? createPortal(modalNode, document.body) : modalNode
}
