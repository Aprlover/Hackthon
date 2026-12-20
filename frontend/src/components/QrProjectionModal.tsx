import { AlertTriangle, Check, Copy, QrCode, Swords, X } from 'lucide-react'
import QRCode from 'qrcode'
import { useEffect, useState } from 'react'
import { getApiBaseUrl } from '../api'
import type { TeacherTaskCode } from '../types'
import { AnimatedModal } from './AnimatedModal'

interface Props {
  task: TeacherTaskCode
  isDemoSandbox?: boolean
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

export function QrProjectionModal({ task, isDemoSandbox = false, onClose }: Props) {
  const [shareOrigin, setShareOrigin] = useState<string>(() => getDefaultShareOrigin())
  const [svgMarkup, setSvgMarkup] = useState<string>('')
  const [copied, setCopied] = useState(false)

  let cleanOrigin = ''
  try {
    const url = new URL(shareOrigin.trim())
    if (['https:', 'http:'].includes(url.protocol) && !url.username && !url.password) cleanOrigin = url.origin
  } catch { /* Allow editing an incomplete address without publishing it. */ }
  const joinUrl = cleanOrigin ? `${cleanOrigin}/?join=${encodeURIComponent(task.taskCode)}` : task.taskCode
  const isLocalWarn = isUnreachableLocalOrigin(cleanOrigin)

  useEffect(() => {
    let active = true
    QRCode.toString(joinUrl, {
      type: 'svg',
      margin: 4,
      color: { dark: '#060d17', light: '#ffffff' },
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

  return (
    <AnimatedModal
      onClose={onClose}
      zIndexClass="z-[98]"
      sheetOnMobile={false}
      staggerMs={42}
      panelClassName="theme-adaptive-modal obsidian-glass w-full max-w-md rounded-[24px] p-5 md:p-6 shadow-[0_32px_96px_rgba(0,0,0,0.88)] space-y-4 border border-[#e6c36a]/38"
    >
      {(requestClose) => (
        <>
          <div data-anime-stagger className="flex items-start justify-between gap-2">
            <div>
              <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-cyan-500/18 border border-cyan-400/35 text-[#3fe0ee] text-[11px] font-bold">
                <Swords className="w-3.5 h-3.5" />
                世界 Boss 联合作战 · 课堂大屏投影
              </div>
              <h3 className="text-base md:text-lg font-bold font-display text-white mt-1.5">{task.title}</h3>
            </div>
            <button
              type="button"
              onClick={requestClose}
              aria-label="关闭二维码投影"
              className="w-8 h-8 rounded-[9px] bg-white/8 hover:bg-white/16 text-slate-300 hover:text-white flex items-center justify-center cursor-pointer shrink-0 transition"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {isDemoSandbox && (
            <div className="rounded-[10px] px-3 py-2 bg-amber-500/15 border border-amber-400/35 text-amber-200 text-[11px] leading-relaxed flex items-start gap-2">
              <AlertTriangle size={15} className="shrink-0 mt-0.5" />
              <span>当前为评审免密示范舱本地口令：本机学生端可直接输入 6 位口令体验；跨设备扫码请用教师密钥登录真实班级库。</span>
            </div>
          )}

          <label className="block space-y-1.5 text-xs text-slate-200">
            学生可访问的网页地址
            <input type="url" value={shareOrigin} onChange={e => setShareOrigin(e.target.value)}
              placeholder="https://学校网址" className="mt-1 w-full px-2.5 py-2 rounded-lg ui-input font-mono text-xs" />
            {isLocalWarn && <span className="flex items-center gap-1 text-amber-200"><AlertTriangle size={15}/>
              请填写手机能访问的网页地址，否则请学生在 App 中输入课堂口令。</span>}
          </label>

          {/* High-Contrast Scannable QR Plate (White Quiet Zone inside Celestial Obsidian Frame) */}
          <div
            data-anime-stagger
            className="rounded-2xl bg-[#071322]/90 border border-[#e6c36a]/28 p-4 flex flex-col items-center gap-3"
          >
            {svgMarkup ? (
              <div
                className="w-[216px] h-[216px] rounded-xl overflow-hidden bg-white p-2.5 shadow-[0_0_28px_rgba(63,224,238,0.22)] border-2 border-[#e6c36a]/55 [&>svg]:w-full [&>svg]:h-full [&>svg]:block"
                dangerouslySetInnerHTML={{ __html: svgMarkup }}
              />
            ) : (
              <div className="w-[216px] h-[216px] rounded-xl bg-white flex items-center justify-center text-slate-400">
                <QrCode className="w-10 h-10" />
              </div>
            )}

            <div className="text-center space-y-0.5">
              <div className="text-[11px] text-slate-300 font-medium">扫码或手动输入 6 位课堂作战口令</div>
              <div className="text-3xl md:text-4xl font-mono font-extrabold tracking-[0.22em] text-[#e6c36a] tabular-nums drop-shadow">
                {formattedCode}
              </div>
            </div>

            {task.teacherNote && (
              <div className="w-full px-3 py-2 rounded-[9px] bg-cyan-500/12 border border-cyan-400/25 text-cyan-100 text-xs text-center leading-relaxed">
                <strong className="text-[#3fe0ee]">教师指令：</strong>
                {task.teacherNote}
              </div>
            )}
          </div>

          {/* Share URL Copy Row */}
          <div data-anime-stagger className="flex items-center gap-2">
            <div className="flex-1 px-2.5 py-1.5 rounded-[8px] bg-[#040a14] border border-white/12 text-[11px] font-mono text-slate-300 truncate">
              {joinUrl}
            </div>
            <button
              type="button"
              onClick={() => void handleCopyLink()}
              className="h-8 px-3 rounded-[8px] order-cta text-xs font-bold flex items-center gap-1 cursor-pointer shrink-0"
            >
              {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              {copied ? '已复制链接' : '复制直连'}
            </button>
          </div>
        </>
      )}
    </AnimatedModal>
  )
}
