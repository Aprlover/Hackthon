import { AlertTriangle, Camera, CheckCircle2, Eraser, ShieldCheck, Trash2, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { api } from '../api'
import type { BattleMode, BattleState, ExtractedProblemInput, ProblemType } from '../types'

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
  const [step, setStep] = useState<'upload' | 'confirm'>('upload')
  const [imgSrc, setImgSrc] = useState<string | null>(null)
  const [privacyChecked, setPrivacyChecked] = useState(true)
  const [extracting, setExtracting] = useState(false)
  const [starting, setStarting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const [supported, setSupported] = useState<ExtractedProblemInput[]>([])
  const [unsupported, setUnsupported] = useState<ExtractedProblemInput[]>([])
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
      const res = await api.extractHomeworkImage(maskedDataUrl, privacyChecked)
      setSupported(res.supportedProblems)
      setUnsupported(res.unsupportedProblems)
      setStep('confirm')
    } catch (err) {
      setError(err instanceof Error ? err.message : '识别失败，请检查 .env 中的视觉 API Key 或使用下方手动录题演示')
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
        title: '高数作业冒险',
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

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
      <div className="w-full max-w-2xl axiom-card rounded-2xl p-5 space-y-4 my-auto">
        <div className="flex items-center justify-between border-b border-slate-800 pb-3">
          <div>
            <h2 className="text-base sm:text-lg font-bold text-white flex items-center gap-2">
              <Camera className="w-5 h-5 text-cyan-400" />
              作业冒险 · 拍照上传高数作业
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              支持 4 类核心题型自动验算：求导、单调与极值、凹凸与拐点、定积分计算
            </p>
          </div>
          <button type="button" onClick={onClose} className="p-1.5 text-slate-400 hover:text-white cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        </div>

        {error && (
          <div className="p-3 rounded-lg bg-rose-500/15 border border-rose-500/40 text-xs text-rose-200 flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        {step === 'upload' ? (
          <div className="space-y-4">
            <input ref={fileRef} type="file" accept="image/*" capture="environment" className="hidden" onChange={handleFile} />

            {!imgSrc ? (
              <div className="border-2 border-dashed border-slate-700 rounded-xl p-8 text-center space-y-3 bg-slate-950/60">
                <p className="text-sm text-slate-200 font-medium">拍摄或选择一页高数作业照片</p>
                <p className="text-xs text-slate-400">
                  照片将发往所配置的多模态大模型识别，服务器不保存原图；下一步可在图片上直接涂黑遮挡姓名学号
                </p>
                <div className="flex flex-wrap justify-center gap-2.5 pt-2">
                  <button
                    type="button"
                    onClick={() => fileRef.current?.click()}
                    className="px-4 py-2 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-semibold text-xs cursor-pointer"
                  >
                    📷 拍照 / 选择图片
                  </button>
                  <button
                    type="button"
                    onClick={loadDemoHomeworkSheet}
                    className="px-4 py-2 rounded-lg border border-amber-400/40 bg-amber-500/10 hover:bg-amber-500/20 text-amber-200 text-xs cursor-pointer"
                  >
                    ✨ 载入示例作业页（3 题支持 + 1 题极限）
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                <div className="flex items-center justify-between text-xs text-amber-300">
                  <span className="flex items-center gap-1.5">
                    <Eraser className="w-4 h-4" />
                    在图片上按住拖动，可直接涂黑遮挡姓名、学号或班级
                  </span>
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => setRedrawNonce((n) => n + 1)}
                      className="text-slate-300 hover:text-white hover:underline cursor-pointer"
                    >
                      重置涂黑
                    </button>
                    <button
                      type="button"
                      onClick={() => fileRef.current?.click()}
                      className="text-cyan-300 hover:underline cursor-pointer"
                    >
                      重选图片
                    </button>
                  </div>
                </div>
                <div className="rounded-xl overflow-hidden border border-slate-700 bg-slate-950 flex justify-center">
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
                <label className="flex items-center gap-2 text-xs text-slate-300">
                  <input
                    type="checkbox"
                    checked={privacyChecked}
                    onChange={(e) => setPrivacyChecked(e.target.checked)}
                    className="accent-cyan-400"
                  />
                  <ShieldCheck className="w-4 h-4 text-emerald-400" />
                  我已确认遮挡个人信息，并知晓图片仅用于本次识别、服务器不留存原图
                </label>
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={extracting || !privacyChecked}
                    onClick={handleExtract}
                    className="flex-1 py-2.5 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold text-xs cursor-pointer disabled:opacity-40"
                  >
                    {extracting ? '多模态识图拆题中...' : '识别并拆分作业题目'}
                  </button>
                  <button
                    type="button"
                    onClick={loadDemoHomeworkSheet}
                    className="px-3 py-2.5 rounded-lg border border-slate-700 text-xs text-slate-300 hover:text-white cursor-pointer"
                  >
                    跳过并用示例
                  </button>
                </div>
              </div>
            )}
          </div>
        ) : (
          <div className="space-y-4">
            {/* 1-Second Editable Formula Confirm Bar */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between text-xs">
                <span className="text-emerald-300 font-semibold flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4" />
                  已识别 {supported.length} 道可验算题目（可直接修正表达式）
                </span>
              </div>

              <div className="space-y-2 max-h-[250px] overflow-y-auto pr-1">
                {supported.map((p, idx) => (
                  <div key={p.tempId} className="p-3 rounded-lg bg-slate-950/80 border border-slate-800 space-y-2">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="text-slate-200 font-medium truncate">{p.stem}</span>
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
                          className="px-2 py-0.5 rounded bg-slate-900 border border-cyan-500/35 text-cyan-300 text-[11px] focus:outline-none cursor-pointer"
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
                          className="p-1 rounded hover:bg-rose-500/20 text-slate-500 hover:text-rose-300 cursor-pointer"
                          title="移除此题"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="text-slate-400 shrink-0">表达式：</span>
                      <input
                        type="text"
                        value={p.exprSympy}
                        onChange={(e) => {
                          const next = [...supported]
                          next[idx] = { ...p, exprSympy: e.target.value }
                          setSupported(next)
                        }}
                        className="flex-1 min-w-[160px] px-2 py-1 rounded bg-slate-900 border border-slate-700 font-mono text-cyan-200"
                      />
                      {p.problemType === 'definite_integral' && (
                        <div className="flex items-center gap-1 text-[11px] text-slate-400">
                          <span>下限</span>
                          <input
                            type="text"
                            value={p.lowerBound ?? ''}
                            onChange={(e) => {
                              const next = [...supported]
                              next[idx] = { ...p, lowerBound: e.target.value }
                              setSupported(next)
                            }}
                            className="w-12 px-1.5 py-1 rounded bg-slate-900 border border-slate-700 font-mono text-amber-200 text-center"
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
                            className="w-12 px-1.5 py-1 rounded bg-slate-900 border border-slate-700 font-mono text-amber-200 text-center"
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
              <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-400/30 space-y-2">
                <div className="text-xs font-semibold text-amber-300">
                  暂不支持自动验算（{unsupported.length} 题 · 不计入棋局）
                </div>
                {unsupported.map((u) => (
                  <div key={u.tempId} className="text-xs space-y-1 bg-slate-950/70 rounded-lg p-2.5">
                    <div className="text-slate-200 font-medium">{u.stem}</div>
                    <div className="text-amber-200/80">{u.unsupportedReason}</div>
                    {u.aiUnverifiedSolution && <div className="text-slate-300 pt-1">{u.aiUnverifiedSolution}</div>}
                  </div>
                ))}
              </div>
            )}

            {/* Mode & Order Controls */}
            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-800 text-xs">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setMode('practice')}
                  className={`px-3 py-1.5 rounded-lg border cursor-pointer ${
                    mode === 'practice'
                      ? 'border-cyan-400 bg-cyan-500/20 text-cyan-200 font-semibold'
                      : 'border-slate-700 text-slate-400'
                  }`}
                >
                  练习模式（默认 · 超时不扣血）
                </button>
                <button
                  type="button"
                  onClick={() => setMode('challenge')}
                  className={`px-3 py-1.5 rounded-lg border cursor-pointer ${
                    mode === 'challenge'
                      ? 'border-amber-400 bg-amber-500/20 text-amber-200 font-semibold'
                      : 'border-slate-700 text-slate-400'
                  }`}
                >
                  挑战模式（5血 · 满分处决）
                </button>
              </div>
              <label className="flex items-center gap-1.5 text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={sortByDifficulty}
                  onChange={(e) => setSortByDifficulty(e.target.checked)}
                  className="accent-cyan-400"
                />
                按难度从低到高排序（取消则保留原题顺序）
              </label>
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setStep('upload')}
                className="px-4 py-2 rounded-lg border border-slate-700 text-xs text-slate-300 cursor-pointer"
              >
                返回
              </button>
              <button
                type="button"
                disabled={supported.length === 0 || starting}
                onClick={handleStartBattle}
                className="px-5 py-2 rounded-lg bg-gradient-to-r from-cyan-500 to-blue-600 text-slate-950 font-bold text-xs cursor-pointer disabled:opacity-40"
              >
                {starting ? 'SymPy 验算初始化中...' : '0秒进入阿克西姆棋盘 →'}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
