import { AlertTriangle, BookOpen, Camera, CheckCircle2, Eraser, ShieldCheck, Trash2, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { api } from '../api'
import type {
  BattleMode,
  BattleState,
  ExtractedNotePoint,
  ExtractedProblemInput,
  ProblemType,
} from '../types'
import { MathLatex } from './MathLatex'

interface Props {
  initialMode?: BattleMode
  onClose: () => void
  onBattleCreated: (battle: BattleState) => void
}

const TYPE_OPTIONS: { value: ProblemType; label: string }[] = [
  { value: 'derivative', label: '求导' },
  { value: 'extrema', label: '极值' },
  { value: 'inflection', label: '拐点' },
  { value: 'definite_integral', label: '定积分' },
]

/**
 * Entry A: Homework Adventure upload with client-side canvas privacy blackout (遮挡姓名学号),
 * 1s editable formula/type/bounds confirm bar, and honest Unsupported Problems display.
 */
export function HomeworkUploadModal({ initialMode = 'challenge', onClose, onBattleCreated }: Props) {
  const [uploadKind, setUploadKind] = useState<'homework' | 'notes'>('homework')
  const [step, setStep] = useState<'upload' | 'confirm'>('upload')
  const [imgSrc, setImgSrc] = useState<string | null>(null)
  const [privacyChecked, setPrivacyChecked] = useState(true)
  const [copyrightChecked, setCopyrightChecked] = useState(true)
  const [extracting, setExtracting] = useState(false)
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

  const canvasRef = useRef<HTMLCanvasElement>(null)
  const drawingRef = useRef(false)
  const fileRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (!imgSrc || !canvasRef.current) return
    const canvas = canvasRef.current
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    const img = new Image()
    img.onload = () => {
      // Keep crisp 1400px max width so tiny math exponents/subscripts remain razor-sharp for VLM OCR!
      const maxW = 1400
      const ratio = Math.min(1, maxW / img.width)
      canvas.width = Math.round(img.width * ratio)
      canvas.height = Math.round(img.height * ratio)
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
    }
    img.src = imgSrc
  }, [imgSrc, redrawNonce])

  const paintMask = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current || !canvasRef.current) return
    const canvas = canvasRef.current
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    const rect = canvas.getBoundingClientRect()
    const x = ((e.clientX - rect.left) / rect.width) * canvas.width
    const y = ((e.clientY - rect.top) / rect.height) * canvas.height
    const bw = Math.max(36, canvas.width * 0.065)
    const bh = Math.max(22, canvas.height * 0.04)
    ctx.fillStyle = '#020617'
    ctx.fillRect(x - bw / 2, y - bh / 2, bw, bh)
  }

  const handleFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    setError(null)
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
      const maskedDataUrl = canvasRef.current.toDataURL('image/jpeg', 0.85)
      if (uploadKind === 'notes') {
        const notesRes = await api.extractNotesImage(maskedDataUrl, '自有课堂笔记/公开教学材料')
        setNoteTitle(notesRes.title)
        setNotePoints(notesRes.keyPoints)
        setNoteNotice(notesRes.notice)
        setSupported(notesRes.suggestedProblems)
        setUnsupported([])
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
      setError(err instanceof Error ? err.message : '识别失败，请检查 .env 中的视觉 API Key 或使用下方示例载入')
    } finally {
      setExtracting(false)
    }
  }

  const loadDemoNotesSheet = async () => {
    setExtracting(true)
    setError(null)
    try {
      const notesRes = await api.extractNotesImage('', '自有课堂笔记/公开教学材料')
      setNoteTitle(notesRes.title)
      setNotePoints(notesRes.keyPoints)
      setNoteNotice(notesRes.notice)
      setSupported(notesRes.suggestedProblems)
      setUnsupported([])
      setStep('confirm')
    } finally {
      setExtracting(false)
    }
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
        problemType: 'definite_integral',
        stem: '3. 计算定积分 ∫_0^pi x * sin(x) dx。',
        exprSympy: 'x * sin(x)',
        variable: 'x',
        lowerBound: '0',
        upperBound: 'pi',
        llmDifficultyEstimate: 4,
        openingTaunt: '分部积分的终局能源锁，算准才能恢复供能。',
        unsupportedReason: '',
        aiUnverifiedSolution: '',
      },
    ])
    setUnsupported([
      {
        tempId: 'hw-4',
        problemType: 'unsupported',
        stem: '4. 求极限 lim_{x→0} (sin x - x) / x^3。',
        exprSympy: '',
        variable: 'x',
        llmDifficultyEstimate: 3,
        openingTaunt: '',
        unsupportedReason: '当前第一版仅支持一元求导、极值、凹凸拐点与定积分自动验算，极限题暂不计入棋局。',
        aiUnverifiedSolution: '【AI 参考解答 · 未验算】使用洛必达法则或泰勒展开 sin x = x - x³/6 + o(x³)，可得极限为 -1/6。',
      },
    ])
    setStep('confirm')
  }

  const handleStartBattle = async () => {
    setStarting(true)
    setError(null)
    try {
      const battle = await api.startCustomBattle({
        title: uploadKind === 'notes' && noteTitle ? noteTitle : '高数作业冒险',
        sourceType: 'photo_homework',
        mode,
        sortByDifficulty,
        problems: supported,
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
              {uploadKind === 'notes' ? '拍自有笔记 / 板书提炼微教材' : '拍照上传高数作业'}
            </h2>
            <p className="text-xs ui-text-muted mt-0.5">
              {uploadKind === 'notes'
                ? '将课堂笔记或公开板书提炼为公式要点卡，并生成可验算练习题'
                : '支持求导、单调极值、凹凸拐点、定积分 4 类题型自动验算'}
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

        {/* Mode Switcher: Homework vs Notes/Blackboard */}
        {step === 'upload' && (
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
            className="p-3 rounded-[10px] text-xs flex items-start gap-2 font-medium"
            style={{ background: 'var(--semantic-err-soft)', color: 'var(--semantic-err)' }}
          >
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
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
                      : '载入示例作业页（3 题支持 + 1 题极限）'}
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                <div className="flex items-center justify-between text-xs ui-text-secondary">
                  <span className="flex items-center gap-1.5 font-medium" style={{ color: 'var(--semantic-warn)' }}>
                    <Eraser className="w-4 h-4" />
                    按住拖动可直接涂黑遮挡姓名、学号或班级
                  </span>
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => setRedrawNonce((n) => n + 1)}
                      className="ui-text-secondary hover:ui-text-primary hover:underline cursor-pointer"
                    >
                      重置涂黑
                    </button>
                    <button
                      type="button"
                      onClick={() => fileRef.current?.click()}
                      className="hover:underline cursor-pointer font-medium"
                      style={{ color: 'var(--accent)' }}
                    >
                      重选图片
                    </button>
                  </div>
                </div>
                <div className="rounded-[12px] overflow-hidden border border-[var(--border-subtle)] bg-[#0c0c10] flex justify-center">
                  <canvas
                    ref={canvasRef}
                    onPointerDown={(e) => {
                      drawingRef.current = true
                      paintMask(e)
                    }}
                    onPointerMove={paintMask}
                    onPointerUp={() => {
                      drawingRef.current = false
                    }}
                    onPointerLeave={() => {
                      drawingRef.current = false
                    }}
                    className="max-h-[280px] w-auto cursor-crosshair touch-none"
                  />
                </div>
                <label className="flex items-center gap-2 text-xs ui-text-secondary cursor-pointer">
                  <input
                    type="checkbox"
                    checked={privacyChecked}
                    onChange={(e) => setPrivacyChecked(e.target.checked)}
                    className="accent-[#7C5CFF]"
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
                      className="accent-[#7C5CFF]"
                    />
                    <BookOpen className="w-4 h-4 shrink-0" style={{ color: 'var(--accent)' }} />
                    我确认所拍内容为自有课堂笔记或公开合规教学材料，不上传盗版扫描教材
                  </label>
                )}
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
                {noteNotice && <div className="text-[11px] ui-text-muted">{noteNotice}</div>}
              </div>
            )}

            {/* 1-Second Editable Formula Confirm Bar */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold flex items-center gap-1.5" style={{ color: 'var(--semantic-ok)' }}>
                  <CheckCircle2 className="w-4 h-4" />
                  已识别 {supported.length} 道可验算题目（可直接修正表达式）
                </span>
              </div>

              <div className="space-y-2 max-h-[250px] overflow-y-auto pr-1">
                {supported.map((p, idx) => (
                  <div key={p.tempId} className="p-3 rounded-[10px] ui-elevated space-y-2">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="ui-text-primary font-medium truncate">{p.stem}</span>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <select
                          value={p.problemType}
                          onChange={(e) => {
                            const nextType = e.target.value as ProblemType
                            const next = [...supported]
                            next[idx] = {
                              ...p,
                              problemType: nextType,
                              lowerBound: nextType === 'definite_integral' ? p.lowerBound || '0' : null,
                              upperBound: nextType === 'definite_integral' ? p.upperBound || '1' : null,
                            }
                            setSupported(next)
                          }}
                          className="px-2 py-0.5 rounded-[6px] ui-input text-[11px] cursor-pointer"
                        >
                          {TYPE_OPTIONS.map((opt) => (
                            <option key={opt.value} value={opt.value}>
                              {opt.label}
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          onClick={() => setSupported((prev) => prev.filter((_, i) => i !== idx))}
                          className="p-1 rounded ui-text-muted hover:text-rose-500 cursor-pointer"
                          title="移除此题"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="ui-text-muted shrink-0">表达式</span>
                      <input
                        type="text"
                        value={p.exprSympy}
                        onChange={(e) => {
                          const next = [...supported]
                          next[idx] = { ...p, exprSympy: e.target.value }
                          setSupported(next)
                        }}
                        className="flex-1 min-w-[160px] px-2.5 py-1 rounded-[7px] ui-input font-mono text-xs"
                      />
                      {p.problemType === 'definite_integral' && (
                        <div className="flex items-center gap-1 text-[11px] ui-text-muted">
                          <span>下限</span>
                          <input
                            type="text"
                            value={p.lowerBound ?? ''}
                            onChange={(e) => {
                              const next = [...supported]
                              next[idx] = { ...p, lowerBound: e.target.value }
                              setSupported(next)
                            }}
                            className="w-12 px-1.5 py-1 rounded-[7px] ui-input font-mono text-center"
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
                            className="w-12 px-1.5 py-1 rounded-[7px] ui-input font-mono text-center"
                          />
                        </div>
                      )}
                    </div>
                  </div>
                ))}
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
                    <div className="ui-text-primary font-medium">{u.stem}</div>
                    <div style={{ color: 'var(--semantic-warn)' }}>{u.unsupportedReason}</div>
                    {u.aiUnverifiedSolution && <div className="ui-text-secondary pt-1">{u.aiUnverifiedSolution}</div>}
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
                  className="accent-[#7C5CFF]"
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
