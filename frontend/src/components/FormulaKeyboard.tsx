import { Camera, Delete, Keyboard, Send, Trash2, X } from 'lucide-react'
import { useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { MathLatex } from './MathLatex'

interface Props {
  value: string
  onChange: (next: string) => void
  onSubmit: () => void
  onPhotoSelect: (base64: string) => void
  submitting: boolean
  recognizingPhoto: boolean
  placeholder: string
  compactMobile?: boolean
}

const KEYS: { label: string; insert: string; cursorBack?: number }[] = [
  { label: 'x', insert: 'x' },
  { label: 'x²', insert: 'x^2' },
  { label: 'x³', insert: 'x^3' },
  { label: '+', insert: ' + ' },
  { label: '-', insert: ' - ' },
  { label: '×', insert: '*' },
  { label: '/', insert: '/' },
  { label: '^', insert: '^' },
  { label: '()', insert: '()', cursorBack: 1 },
  { label: 'π', insert: 'pi' },
  { label: 'sin(', insert: 'sin()', cursorBack: 1 },
  { label: 'cos(', insert: 'cos()', cursorBack: 1 },
  { label: 'e^(', insert: 'exp()', cursorBack: 1 },
  { label: 'ln(', insert: 'ln()', cursorBack: 1 },
  { label: '√(', insert: 'sqrt()', cursorBack: 1 },
  { label: ',', insert: ', ' },
  { label: '无(none)', insert: 'none' },
]

/** Best-effort lightweight conversion of typed math string into readable KaTeX preview */
function toPreviewLatex(raw: string): string {
  const s = raw.trim()
  if (!s) return ''
  if (/^(none|无|无极值|无拐点)$/i.test(s)) return rText('无 (none)')
  let out = s
    .replace(/\*\*/g, '^')
    .replace(/\*/g, ' \\cdot ')
    .replace(/\bpi\b/gi, '\\pi')
    .replace(/\bsin\(/g, '\\sin(')
    .replace(/\bcos\(/g, '\\cos(')
    .replace(/\btan\(/g, '\\tan(')
    .replace(/\bln\(/g, '\\ln(')
    .replace(/\blog\(/g, '\\ln(')
    .replace(/\bsqrt\(([^()]+)\)/g, '\\sqrt{$1}')
    .replace(/\bexp\(([^()]+)\)/g, 'e^{$1}')
    .replace(/\^\(([^()]+)\)/g, '^{$1}')
    .replace(/\^([a-zA-Z0-9]+)/g, '^{$1}')
  return out
}

function rText(txt: string): string {
  return `\\text{${txt}}`
}

export function FormulaKeyboard({
  value,
  onChange,
  onSubmit,
  onPhotoSelect,
  submitting,
  recognizingPhoto,
  placeholder,
  compactMobile = false,
}: Props) {
  const fileRef = useRef<HTMLInputElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const [sheetOpen, setSheetOpen] = useState(false)

  const previewLatex = useMemo(() => toPreviewLatex(value), [value])

  const insertAtCursor = (insert: string, cursorBack = 0) => {
    if (insert === 'none') {
      onChange('none')
      return
    }
    const el = inputRef.current
    if (!el) {
      onChange(value + insert)
      return
    }
    const start = el.selectionStart ?? value.length
    const end = el.selectionEnd ?? value.length
    const next = value.slice(0, start) + insert + value.slice(end)
    onChange(next)
    const nextPos = start + insert.length - cursorBack
    window.requestAnimationFrame(() => {
      el.focus()
      el.setSelectionRange(nextPos, nextPos)
    })
  }

  const backspaceAtCursor = () => {
    const el = inputRef.current
    if (!el) {
      onChange(value.slice(0, -1))
      return
    }
    const start = el.selectionStart ?? value.length
    const end = el.selectionEnd ?? value.length
    if (start !== end) {
      const next = value.slice(0, start) + value.slice(end)
      onChange(next)
      window.requestAnimationFrame(() => {
        el.focus()
        el.setSelectionRange(start, start)
      })
      return
    }
    if (start === 0) return
    const next = value.slice(0, start - 1) + value.slice(end)
    onChange(next)
    window.requestAnimationFrame(() => {
      el.focus()
      el.setSelectionRange(start - 1, start - 1)
    })
  }

  const handleFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    const reader = new FileReader()
    reader.onload = () => {
      if (typeof reader.result !== 'string') return
      // Resize giant smartphone photos down to crisp 1280px max width JPEG before answer OCR
      const img = new Image()
      img.onload = () => {
        const maxW = 1280
        const ratio = Math.min(1, maxW / img.width)
        const canvas = document.createElement('canvas')
        canvas.width = Math.round(img.width * ratio)
        canvas.height = Math.round(img.height * ratio)
        const ctx = canvas.getContext('2d')
        if (ctx) {
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
          onPhotoSelect(canvas.toDataURL('image/jpeg', 0.86))
        } else {
          onPhotoSelect(reader.result as string)
        }
      }
      img.onerror = () => onPhotoSelect(reader.result as string)
      img.src = reader.result
    }
    reader.readAsDataURL(file)
    e.target.value = ''
  }

  const keyPadButtons = (
    <div className="flex flex-wrap items-center gap-1.5">
      {KEYS.map((k) => (
        <button
          key={k.label}
          type="button"
          disabled={submitting}
          onClick={() => insertAtCursor(k.insert, k.cursorBack || 0)}
          className="min-w-[42px] min-h-[40px] md:min-w-[34px] md:min-h-[32px] px-2.5 py-1.5 md:py-1 rounded-lg md:rounded-md bg-slate-900/95 hover:bg-slate-800 border border-slate-700/80 text-sm md:text-xs font-mono text-cyan-200 transition active:scale-95 cursor-pointer disabled:opacity-40"
        >
          {k.label}
        </button>
      ))}
      <button
        type="button"
        disabled={submitting}
        onClick={backspaceAtCursor}
        className="min-w-[42px] min-h-[40px] md:min-w-[34px] md:min-h-[32px] px-2.5 py-1.5 md:py-1 rounded-lg md:rounded-md bg-slate-900 hover:bg-slate-800 border border-slate-700/80 text-xs text-slate-300 flex items-center justify-center gap-1 cursor-pointer disabled:opacity-40"
        title="退格"
      >
        <Delete className="w-4 h-4 md:w-3.5 md:h-3.5" />
      </button>
      <button
        type="button"
        disabled={submitting}
        onClick={() => onChange('')}
        className="min-w-[42px] min-h-[40px] md:min-w-[34px] md:min-h-[32px] px-2.5 py-1.5 md:py-1 rounded-lg md:rounded-md bg-slate-900 hover:bg-slate-800 border border-slate-700/80 text-xs text-slate-400 flex items-center justify-center gap-1 cursor-pointer disabled:opacity-40"
        title="清空"
      >
        <Trash2 className="w-4 h-4 md:w-3.5 md:h-3.5" />
      </button>
    </div>
  )

  return (
    <div className={compactMobile ? 'space-y-1.5 md:space-y-2.5' : 'space-y-2.5'}>
      {/* Main input + Dual Submit/Photo Row */}
      <div className="flex flex-col md:flex-row gap-1.5 md:gap-2">
        <div className="flex-1 flex items-center gap-1.5">
          <input
            ref={inputRef}
            type="text"
            value={value}
            onChange={(e) => onChange(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && value.trim() && !submitting) onSubmit()
            }}
            placeholder={placeholder}
            className="flex-1 min-w-0 px-3 py-2 md:px-3.5 md:py-2.5 rounded-lg bg-slate-950/90 border border-slate-700 focus:border-cyan-400 focus:outline-none text-sm font-mono text-slate-100 placeholder:text-slate-500"
          />
          {compactMobile && (
            <button
              type="button"
              disabled={submitting}
              onClick={() => setSheetOpen(true)}
              className="md:hidden shrink-0 h-[38px] px-2.5 rounded-lg border border-cyan-400/45 bg-cyan-500/15 text-cyan-200 text-xs font-medium flex items-center gap-1 cursor-pointer active:scale-95 disabled:opacity-40 whitespace-nowrap"
              title="弹出数学公式键盘"
            >
              <Keyboard className="w-4 h-4" />
              <span>符号</span>
            </button>
          )}
        </div>
        <div className="flex gap-1.5 md:gap-2">
          <input ref={fileRef} type="file" accept="image/*" capture="environment" className="hidden" onChange={handleFile} />
          <button
            type="button"
            disabled={recognizingPhoto || submitting}
            onClick={() => fileRef.current?.click()}
            className="flex-1 md:flex-none min-h-[38px] md:min-h-[42px] px-3 py-2 md:py-2.5 rounded-lg border border-amber-400/40 bg-amber-500/10 hover:bg-amber-500/20 text-amber-200 text-xs font-medium flex items-center justify-center gap-1.5 transition cursor-pointer disabled:opacity-50 whitespace-nowrap"
          >
            <Camera className="w-4 h-4 shrink-0" />
            {recognizingPhoto ? '识图中...' : '拍照交答案'}
          </button>
          <button
            type="button"
            disabled={!value.trim() || submitting}
            onClick={onSubmit}
            className="flex-1 md:flex-none min-h-[38px] md:min-h-[42px] px-4 py-2 md:py-2.5 rounded-lg bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-slate-950 font-semibold text-xs flex items-center justify-center gap-1.5 transition cursor-pointer disabled:opacity-40 whitespace-nowrap"
          >
            <Send className="w-3.5 h-3.5 shrink-0" />
            {submitting ? '验算/切换中...' : '提交核验'}
          </button>
        </div>
      </div>

      {/* Live KaTeX Math Preview */}
      {previewLatex && (
        <div className="px-2.5 py-1 md:px-3 md:py-1.5 rounded-lg bg-slate-950/70 border border-slate-800/90 flex items-center gap-2 text-xs text-slate-400 overflow-x-auto">
          <span className="shrink-0 text-[10px] md:text-[11px] text-cyan-400/80">预览：</span>
          <span className="text-cyan-100">
            <MathLatex latex={previewLatex} />
          </span>
        </div>
      )}

      {/* Inline Formula Keys (Always visible on Desktop; on compactMobile shown via native popup sheet!) */}
      <div className={compactMobile ? 'hidden md:block' : 'block'}>{keyPadButtons}</div>

      {/* Native Mobile Floating Formula Keyboard Sheet (Portaled to document.body to escape backdrop-filter stacking context!) */}
      {compactMobile &&
        sheetOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            data-no-rubber="true"
            className="md:hidden fixed inset-0 z-[90] bg-black/70 backdrop-blur-xs flex flex-col justify-end"
            onClick={() => setSheetOpen(false)}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full axiom-card rounded-t-2xl border-t border-cyan-400/45 p-3.5 space-y-3 bg-[#091022]/98 shadow-2xl safe-bottom"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-cyan-300 flex items-center gap-1.5">
                  <Keyboard className="w-4 h-4" />
                  数学公式键盘
                </span>
                <button
                  type="button"
                  onClick={() => setSheetOpen(false)}
                  className="px-2.5 py-1 rounded-lg bg-slate-900 border border-slate-700 text-xs text-slate-300 flex items-center gap-1 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" /> 收起
                </button>
              </div>

              <input
                type="text"
                value={value}
                onChange={(e) => onChange(e.target.value)}
                placeholder={placeholder}
                className="w-full px-3 py-2.5 rounded-lg bg-slate-950 border border-cyan-500/50 focus:outline-none text-sm font-mono text-white"
              />

              {previewLatex && (
                <div className="px-3 py-1.5 rounded-lg bg-slate-950/90 border border-slate-800 flex items-center gap-2 text-xs text-cyan-100 overflow-x-auto">
                  <span className="shrink-0 text-[11px] text-cyan-400/80">公式预览：</span>
                  <MathLatex latex={previewLatex} />
                </div>
              )}

              {keyPadButtons}

              <button
                type="button"
                disabled={!value.trim() || submitting}
                onClick={() => {
                  setSheetOpen(false)
                  onSubmit()
                }}
                className="w-full py-2.5 rounded-xl bg-gradient-to-r from-cyan-400 to-blue-500 text-slate-950 font-bold text-sm flex items-center justify-center gap-1.5 disabled:opacity-40 cursor-pointer"
              >
                <Send className="w-4 h-4" />
                {submitting ? '验算/切换中...' : '确认并提交核验'}
              </button>
            </div>
          </div>,
          document.body,
        )}
    </div>
  )
}
