import { AlertTriangle, Check, Copy, QrCode, Swords, X } from 'lucide-react'
import QRCode from 'qrcode'
import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { getApiBaseUrl } from '../api'
import type { TeacherTaskCode } from '../types'

interface Props {
  task: TeacherTaskCode
  onClose: () => void
}

function getDefaultShareOrigin(): string {
  const configured = getApiBaseUrl()
  if (configured && /^https?:\/\//i.test(configured)) return configured
  if (typeof window !== 'undefined' && /^https?:\/\//i.test(window.location.origin)) {
    return window.location.origin
  }
  return ''
}

function isUnreachableLocalOrigin(origin: string): boolean {
  if (!origin) return true
  return /:\/\/(localhost|127\.0\.0\.1|0\.0\.0\.0)(:|\/|$)/i.test(origin) || /^capacitor:\/\//i.test(origin)
}

export function QrProjectionModal({ task, onClose }: Props) {
  const [shareOrigin, setShareOrigin] = useState<string>(() => getDefaultShareOrigin())
  const [svgMarkup, setSvgMarkup] = useState<string>('')
  const [copied, setCopied] = useState(false)

  const cleanOrigin = shareOrigin.trim().replace(/\/+$/, '')
  const joinUrl = cleanOrigin ? `${cleanOrigin}/?join=${encodeURIComponent(task.taskCode)}` : task.taskCode
  const isLocalWarn = isUnreachableLocalOrigin(cleanOrigin)

  useEffect(() => {
    let active = true
    QRCode.toString(joinUrl, {
      type: 'svg',
      margin: 2,
      color: { dark: '#111827', light: '#ffffff' },
    })
      .then((svg) => {
        if (active) setSvgMarkup(svg)
      })
      .catch(() => {
        if (active) setSvgMarkup('')
      })
    return () => {
      active = false
    }
  }, [joinUrl])

  const formattedCode =
    task.taskCode.length === 6 ? `${task.taskCode.slice(0, 3)} ${task.taskCode.slice(3)}` : task.taskCode

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(joinUrl)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1600)
    } catch {
      // ignore clipboard errors
    }
  }

  const node = (
    <div
      data-no-rubber="true"
      className="fixed inset-0 z-[98] bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-2xl bg-white text-slate-900 p-5 md:p-6 shadow-2xl space-y-4 border border-slate-200"
      >
        <div className="flex items-start justify-between gap-2">
          <div>
            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-indigo-50 text-indigo-700 text-[11px] font-bold">
              <Swords className="w-3.5 h-3.5" />
              世界 Boss 联合作战 · 课堂大屏投影
            </div>
            <h3 className="text-base md:text-lg font-bold text-slate-900 mt-1">{task.title}</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-[9px] bg-slate-100 hover:bg-slate-200 text-slate-700 flex items-center justify-center cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Localhost / Capacitor Dead-QR Guardrail */}
        {isLocalWarn && (
          <div className="p-2.5 rounded-[10px] bg-amber-50 border border-amber-200 text-[11px] text-amber-800 space-y-1.5">
            <div className="flex items-center gap-1.5 font-semibold">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
              当前为本机回环地址，手机扫码会打不开
            </div>
            <input
              type="url"
              value={shareOrigin}
              onChange={(e) => setShareOrigin(e.target.value)}
              placeholder="填入局域网地址如 http://10.106.14.88:8000 或公网 HTTPS 域名"
              className="w-full px-2.5 py-1.5 rounded-[7px] bg-white border border-amber-300 text-slate-900 font-mono text-xs"
            />
          </div>
        )}

        {/* Giant Scannable QR + High-Contrast 6-Digit Code */}
        <div className="rounded-2xl bg-slate-50 border border-slate-200 p-4 flex flex-col items-center gap-3">
          {svgMarkup ? (
            <div
              className="w-[216px] h-[216px] rounded-xl overflow-hidden bg-white p-2 shadow-xs border border-slate-200 [&>svg]:w-full [&>svg]:h-full [&>svg]:block"
              dangerouslySetInnerHTML={{ __html: svgMarkup }}
            />
          ) : (
            <div className="w-[216px] h-[216px] rounded-xl bg-white flex items-center justify-center text-slate-400">
              <QrCode className="w-10 h-10" />
            </div>
          )}

          <div className="text-center space-y-0.5">
            <div className="text-[11px] text-slate-500 font-medium">扫码或手动输入 6 位课堂作战口令</div>
            <div className="text-3xl md:text-4xl font-mono font-extrabold tracking-[0.22em] text-indigo-600 tabular-nums">
              {formattedCode}
            </div>
          </div>

          {task.teacherNote && (
            <div className="w-full px-3 py-2 rounded-[9px] bg-indigo-50 text-indigo-900 text-xs text-center leading-relaxed">
              <strong>教师指令：</strong>
              {task.teacherNote}
            </div>
          )}
        </div>

        {/* Share URL Copy Row */}
        <div className="flex items-center gap-2">
          <div className="flex-1 px-2.5 py-1.5 rounded-[8px] bg-slate-100 text-[11px] font-mono text-slate-600 truncate">
            {joinUrl}
          </div>
          <button
            type="button"
            onClick={() => void handleCopyLink()}
            className="h-8 px-3 rounded-[8px] bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold flex items-center gap-1 cursor-pointer shrink-0"
          >
            {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
            {copied ? '已复制链接' : '复制直连'}
          </button>
        </div>
      </div>
    </div>
  )

  return typeof document !== 'undefined' ? createPortal(node, document.body) : node
}
