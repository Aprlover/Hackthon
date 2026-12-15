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

const MOBILE_NUM_KEYS = ['7', '8', '9', '/', '4', '5', '6', '*', '1', '2', '3', '-', '0', '.', ',', '+']

const MOBILE_FUNC_KEYS: { label: string; insert: string }[] = [
  { label: 'x', insert: 'x' },
  { label: 'x²', insert: 'x^2' },
  { label: 'x³', insert: 'x^3' },
  { label: '^', insert: '^' },
  { label: '(', insert: '(' },
  { label: ')', insert: ')' },
  { label: 'π', insert: 'pi' },
  { label: 'sin(', insert: 'sin(' },
  { label: 'cos(', insert: 'cos(' },
  { label: 'e^(', insert: 'exp(' },
  { label: 'ln(', insert: 'ln(' },
  { label: '√(', insert: 'sqrt(' },
]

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
  const sheetInputRef = useRef<HTMLInputElement>(null)
  const [sheetOpen, setSheetOpen] = useState(false)
  const [sheetUseSystemKb, setSheetUseSystemKb] = useState(false)

  const previewLatex = useMemo(() => toPreviewLatex(value), [value])

  const insertAtCursor = (insert: string, cursorBack = 0, focusMain = true) => {
    if (insert === 'none') {
      onChange('none')
      return
    }
    const el = focusMain ? inputRef.current : null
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

  const backspaceAtCursor = (focusMain = true) => {
    const el = focusMain ? inputRef.current : null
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
          className="min-w-[42px] min-h-[40px] md:min-w-[34px] md:min-h-[32px] px-2.5 py-1.5 md:py-1 rounded-[8px] ui-elevated hover:border-[var(--border-strong)] text-sm md:text-xs font-mono ui-text-primary transition active:scale-95 cursor-pointer disabled:opacity-40"
        >
          {k.label}
        </button>
      ))}
      <button
        type="button"
        disabled={submitting}
        onClick={() => backspaceAtCursor(true)}
        className="min-w-[42px] min-h-[40px] md:min-w-[34px] md:min-h-[32px] px-2.5 py-1.5 md:py-1 rounded-[8px] ui-elevated hover:border-[var(--border-strong)] text-xs ui-text-secondary flex items-center justify-center gap-1 cursor-pointer disabled:opacity-40"
        title="退格"
      >
        <Delete className="w-4 h-4 md:w-3.5 md:h-3.5" strokeWidth={1.8} />
      </button>
      <button
        type="button"
        disabled={submitting}
        onClick={() => onChange('')}
        className="min-w-[42px] min-h-[40px] md:min-w-[34px] md:min-h-[32px] px-2.5 py-1.5 md:py-1 rounded-[8px] ui-elevated hover:border-[var(--border-strong)] text-xs ui-text-muted flex items-center justify-center gap-1 cursor-pointer disabled:opacity-40"
        title="清空"
      >
        <Trash2 className="w-4 h-4 md:w-3.5 md:h-3.5" strokeWidth={1.8} />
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
            inputMode="text"
            autoCapitalize="off"
            autoCorrect="off"
            spellCheck={false}
            value={value}
            onChange={(e) => onChange(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && value.trim() && !submitting) onSubmit()
            }}
            placeholder={placeholder}
            className="flex-1 min-w-0 px-3 py-2 md:px-3.5 md:py-2.5 rounded-[10px] ui-input text-[16px] md:text-sm font-mono tabular-nums"
          />
          {compactMobile && (
            <button
              type="button"
              disabled={submitting}
              onClick={() => {
                inputRef.current?.blur()
                setSheetUseSystemKb(false)
                setSheetOpen(true)
              }}
              className="md:hidden shrink-0 h-[40px] px-2.5 rounded-[10px] ui-elevated ui-text-primary text-xs font-medium flex items-center gap-1 cursor-pointer active:scale-95 disabled:opacity-40 whitespace-nowrap"
              title="数学符号键盘"
            >
              <Keyboard className="w-4 h-4" strokeWidth={1.8} />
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
            className="flex-1 md:flex-none min-h-[38px] md:min-h-[42px] px-3 py-2 md:py-2.5 rounded-[10px] ui-surface-interactive ui-text-primary text-xs font-medium flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50 whitespace-nowrap"
          >
            <Camera className="w-4 h-4 shrink-0 ui-text-secondary" strokeWidth={1.8} />
            {recognizingPhoto ? '识图中' : '拍照交答案'}
          </button>
          <button
            type="button"
            disabled={!value.trim() || submitting}
            onClick={onSubmit}
            className="flex-1 md:flex-none min-h-[38px] md:min-h-[42px] px-4 py-2 md:py-2.5 rounded-[10px] ui-btn-accent font-semibold text-xs flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-40 whitespace-nowrap"
          >
            <Send className="w-3.5 h-3.5 shrink-0" strokeWidth={1.9} />
            {submitting ? '验算中' : '提交核验'}
          </button>
        </div>
      </div>

      {/* Live KaTeX Math Preview */}
      {previewLatex && (
        <div className="px-2.5 py-1 md:px-3 md:py-1.5 rounded-[8px] ui-elevated flex items-center gap-2 text-xs ui-text-muted overflow-x-auto">
          <span className="shrink-0 text-[10px] md:text-[11px]">预览</span>
          <span className="ui-text-primary">
            <MathLatex latex={previewLatex} />
          </span>
        </div>
      )}

      {/* Inline Formula Keys */}
      <div className={compactMobile ? 'hidden md:block' : 'block'}>{keyPadButtons}</div>

      {/* Native Mobile Floating Scientific Formula Keyboard Sheet (Zero System-Keyboard Clash!) */}
      {compactMobile &&
        sheetOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            data-no-rubber="true"
            className="md:hidden fixed inset-0 z-[90] bg-black/60 backdrop-blur-xs flex flex-col justify-end"
            onClick={() => setSheetOpen(false)}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full ui-surface rounded-t-2xl p-4 space-y-2.5 shadow-2xl safe-bottom"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold ui-text-primary flex items-center gap-1.5">
                  <Keyboard className="w-4 h-4" style={{ color: 'var(--accent)' }} strokeWidth={1.8} />
                  数学公式小键盘
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      const next = !sheetUseSystemKb
                      setSheetUseSystemKb(next)
                      if (next) {
                        window.requestAnimationFrame(() => sheetInputRef.current?.focus())
                      } else {
                        sheetInputRef.current?.blur()
                      }
                    }}
                    className={`px-2 py-1 rounded-[8px] text-[11px] font-medium cursor-pointer ${
                      sheetUseSystemKb ? 'ui-pill-active' : 'ui-elevated ui-text-secondary'
                    }`}
                  >
                    {sheetUseSystemKb ? '用公式键' : '系统键盘'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setSheetOpen(false)}
                    className="px-2.5 py-1 rounded-[8px] ui-elevated text-xs ui-text-secondary flex items-center gap-1 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" /> 收起
                  </button>
                </div>
              </div>

              <input
                ref={sheetInputRef}
                type="text"
                readOnly={!sheetUseSystemKb}
                inputMode={sheetUseSystemKb ? 'text' : 'none'}
                autoCapitalize="off"
                autoCorrect="off"
                spellCheck={false}
                value={value}
                onChange={(e) => onChange(e.target.value)}
                placeholder={placeholder}
                className="w-full px-3 py-2.5 rounded-[10px] ui-input text-[16px] font-mono tabular-nums"
              />

              {previewLatex && (
                <div className="px-3 py-1.5 rounded-[8px] ui-elevated flex items-center gap-2 text-xs ui-text-primary overflow-x-auto overflow-y-hidden">
                  <span className="shrink-0 text-[11px] ui-text-muted">预览</span>
                  <MathLatex latex={previewLatex} />
                </div>
              )}

              {/* Function & Calculus Row */}
              <div className="grid grid-cols-6 gap-1.5">
                {MOBILE_FUNC_KEYS.map((k) => (
                  <button
                    key={k.label}
                    type="button"
                    disabled={submitting}
                    onClick={() => insertAtCursor(k.insert, 0, false)}
                    className="h-10 rounded-[9px] ui-elevated hover:border-[var(--border-strong)] text-xs font-mono font-semibold ui-text-primary active:scale-95 cursor-pointer disabled:opacity-40"
                  >
                    {k.label}
                  </button>
                ))}
              </div>

              {/* Numeric + Operator Pad */}
              <div className="grid grid-cols-4 gap-1.5">
                {MOBILE_NUM_KEYS.map((k) => (
                  <button
                    key={k}
                    type="button"
                    disabled={submitting}
                    onClick={() => insertAtCursor(k === ',' ? ', ' : k, 0, false)}
                    className="h-10 rounded-[9px] ui-surface-interactive text-sm font-mono font-semibold ui-text-primary active:scale-95 cursor-pointer disabled:opacity-40 tabular-nums"
                  >
                    {k === '*' ? '×' : k}
                  </button>
                ))}
              </div>

              {/* Bottom Utility + Submit Bar */}
              <div className="grid grid-cols-4 gap-1.5 pt-0.5">
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => insertAtCursor('none', 0, false)}
                  className="h-10 rounded-[9px] ui-elevated text-xs font-medium ui-text-secondary active:scale-95 cursor-pointer"
                >
                  无(none)
                </button>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => backspaceAtCursor(false)}
                  className="h-10 rounded-[9px] ui-elevated ui-text-primary flex items-center justify-center active:scale-95 cursor-pointer"
                  title="退格"
                >
                  <Delete className="w-4 h-4" strokeWidth={1.9} />
                </button>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => onChange('')}
                  className="h-10 rounded-[9px] ui-elevated ui-text-muted flex items-center justify-center active:scale-95 cursor-pointer"
                  title="清空"
                >
                  <Trash2 className="w-4 h-4" strokeWidth={1.9} />
                </button>
                <button
                  type="button"
                  disabled={!value.trim() || submitting}
                  onClick={() => {
                    setSheetOpen(false)
                    onSubmit()
                  }}
                  className="h-10 rounded-[9px] ui-btn-accent font-semibold text-xs flex items-center justify-center gap-1 disabled:opacity-40 cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" strokeWidth={1.9} />
                  提交
                </button>
              </div>
            </div>
          </div>,
          document.body,
        )}
    </div>
  )
}
