import { useCallback, useEffect, useRef, useState } from 'react'
import { CheckCircle2, Download, ExternalLink, Minimize2, RefreshCw, Sparkles, X } from 'lucide-react'
import {
  checkForAppUpdate,
  isAndroidApk,
  startInAppApkUpdate,
  type DownloadProgressEvent,
  type UpdateCheckResult,
} from '../utils/appUpdater'

const DISMISSED_KEY = 'axiom_dismissed_update_code'

function formatMB(bytes: number): string {
  if (!bytes || bytes <= 0) return '0.0 MB'
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

function formatSpeed(bytesPerSec?: number): string {
  if (!bytesPerSec || bytesPerSec <= 0) return ''
  if (bytesPerSec < 1024 * 1024) {
    return `${Math.max(1, Math.round(bytesPerSec / 1024))} KB/s`
  }
  return `${(bytesPerSec / (1024 * 1024)).toFixed(2)} MB/s`
}

export function AppUpdateBanner() {
  const [visible, setVisible] = useState(false)
  const [minimized, setMinimized] = useState(false)
  const [manualMode, setManualMode] = useState(false)
  const [checking, setChecking] = useState(false)
  const [result, setResult] = useState<UpdateCheckResult | null>(null)
  const [downloading, setDownloading] = useState(false)
  const [progress, setProgress] = useState<DownloadProgressEvent | null>(null)
  const [statusMsg, setStatusMsg] = useState<string | null>(null)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const autoCheckedRef = useRef(false)

  const runCheck = useCallback(async (isManual: boolean) => {
    setManualMode(isManual)
    setChecking(true)
    setErrorMsg(null)
    setStatusMsg(null)
    if (isManual) {
      setMinimized(false)
      setVisible(true)
    }

    const res = await checkForAppUpdate()
    setResult(res)
    setChecking(false)

    if (res.hasUpdate && res.remote) {
      if (!isManual) {
        try {
          const dismissed = Number(window.sessionStorage.getItem(DISMISSED_KEY) || '0')
          if (dismissed === res.remote.versionCode) return
        } catch {
          // ignore storage
        }
      }
      setMinimized(false)
      setVisible(true)
    } else if (isManual) {
      setMinimized(false)
      setVisible(true)
    }
  }, [])

  // Silently auto-check for new APK versions on native Android APK launch
  useEffect(() => {
    if (autoCheckedRef.current) return
    autoCheckedRef.current = true
    if (!isAndroidApk()) return
    const timer = window.setTimeout(() => {
      void runCheck(false)
    }, 2200)
    return () => window.clearTimeout(timer)
  }, [runCheck])

  // Listen for manual check requests from Profile ("我的") tab
  useEffect(() => {
    const onManual = () => {
      void runCheck(true)
    }
    window.addEventListener('axiom:check-app-update', onManual)
    return () => window.removeEventListener('axiom:check-app-update', onManual)
  }, [runCheck])

  const handleMinimizeToBackground = () => {
    setMinimized(true)
  }

  const handleDismiss = () => {
    if (downloading) {
      // Allow closing completely while native download continues in the background
      setMinimized(false)
      setVisible(false)
      return
    }
    if (result?.remote?.versionCode) {
      try {
        window.sessionStorage.setItem(DISMISSED_KEY, String(result.remote.versionCode))
      } catch {
        // ignore storage
      }
    }
    setMinimized(false)
    setVisible(false)
  }

  const handleInstallNow = async () => {
    if (!result?.remote || downloading) return
    setDownloading(true)
    setMinimized(false)
    setErrorMsg(null)
    setStatusMsg(isAndroidApk() ? '正在连接更新源并下载安装包...' : '正在打开 APK 下载链接...')
    setProgress({ percent: 0, downloadedBytes: 0, totalBytes: 0 })

    try {
      const outcome = await startInAppApkUpdate(result.remote, (ev) => {
        setProgress(ev)
        const formattedSpeed = formatSpeed(ev.speedBps)
        const speedText = formattedSpeed ? ` · ${formattedSpeed}` : ''
        const sourceText = ev.sourceHost ? ` [${ev.sourceHost}]` : ''
        if (ev.percent >= 0) {
          setStatusMsg(
            `正在下载新版本 ${ev.percent}%（${formatMB(ev.downloadedBytes)} / ${formatMB(ev.totalBytes)}${speedText}）${sourceText}`,
          )
        } else {
          setStatusMsg(`正在下载新版本（已下载 ${formatMB(ev.downloadedBytes)}${speedText}）${sourceText}`)
        }
      })

      if (outcome.status === 'needs_permission') {
        setMinimized(false)
        setVisible(true)
        setStatusMsg(outcome.message || '请在刚打开的设置页允许本应用安装更新，返回后再点一次「一键更新」')
      } else if (outcome.status === 'installing') {
        setProgress({ percent: 100, downloadedBytes: 1, totalBytes: 1 })
        setMinimized(false)
        setVisible(true)
        setStatusMsg('下载完成！已自动调起安卓系统安装更新界面')
      } else {
        setStatusMsg(outcome.message || '已开始下载最新 APK')
      }
    } catch (e) {
      setMinimized(false)
      setVisible(true)
      setErrorMsg(e instanceof Error ? e.message : '自动下载更新失败，请尝试浏览器直下')
      setStatusMsg(null)
    } finally {
      setDownloading(false)
    }
  }

  if (!visible) return null

  const remote = result?.remote
  const hasUpdate = Boolean(result?.hasUpdate && remote)

  // Compact non-intrusive background download pill
  if (minimized) {
    const pct = progress && progress.percent >= 0 ? progress.percent : null
    return (
      <div
        className="fixed right-3 z-[95] pointer-events-none"
        style={{ top: 'calc(max(env(safe-area-inset-top, 0px), 6px) + 52px)' }}
      >
        <div className="pointer-events-auto inline-flex items-center gap-1.5 pl-2.5 pr-1.5 py-1.5 rounded-full ui-surface border border-[var(--border-strong)] shadow-xl text-[11px] font-semibold ui-text-primary">
          <button
            type="button"
            onClick={() => setMinimized(false)}
            className="inline-flex items-center gap-1.5 cursor-pointer"
            title="点击展开更新详情"
          >
            <RefreshCw className={`w-3 h-3 shrink-0 ${downloading ? 'animate-spin' : ''}`} style={{ color: 'var(--accent)' }} />
            <span className="tabular-nums">
              {downloading ? (pct !== null ? `后台更新 ${pct}%` : '后台下载中...') : '更新就绪'}
            </span>
          </button>
          <button
            type="button"
            onClick={handleDismiss}
            aria-label="完全隐藏更新浮窗"
            title="隐藏浮窗（下载继续在后台进行）"
            className="w-5 h-5 rounded-full ui-elevated flex items-center justify-center ui-text-muted hover:ui-text-primary cursor-pointer"
          >
            <X className="w-3 h-3" />
          </button>
        </div>
      </div>
    )
  }

  return (
    <div
      className="fixed inset-x-0 top-0 z-[95] flex justify-center px-3 pt-3 pointer-events-none"
      style={{ paddingTop: 'calc(env(safe-area-inset-top, 0px) + 12px)' }}
    >
      <div className="pointer-events-auto w-full max-w-md rounded-[18px] ui-surface border border-[var(--border-strong)] shadow-[0_14px_38px_rgba(15,23,42,0.28)] p-3.5 space-y-2.5 animate-in fade-in slide-in-from-top-2 duration-200">
        {/* Header row */}
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <div
              className="w-8 h-8 rounded-[10px] shrink-0 flex items-center justify-center"
              style={{ background: 'var(--accent)', color: 'var(--accent-fg)' }}
            >
              {checking ? (
                <RefreshCw className="w-4 h-4 animate-spin" />
              ) : hasUpdate ? (
                <Sparkles className="w-4 h-4" />
              ) : (
                <CheckCircle2 className="w-4 h-4" />
              )}
            </div>
            <div className="min-w-0">
              <div className="text-xs font-bold ui-text-primary flex items-center gap-1.5 flex-wrap">
                {checking
                  ? '正在检查新版本...'
                  : hasUpdate && remote
                    ? `发现新版本 v${remote.versionName}`
                    : result?.error
                      ? '版本检查暂不可用'
                      : '当前已是最新版本'}
                {hasUpdate && remote && (
                  <span
                    className="px-1.5 py-0.5 rounded-full text-[10px] font-semibold"
                    style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}
                  >
                    Build #{remote.versionCode}
                  </span>
                )}
              </div>
              <div className="text-[11px] ui-text-muted truncate">
                {checking
                  ? '正在比对云端最新 APK 发布清单'
                  : hasUpdate && remote
                    ? `当前 v${result?.installed.versionName} (#${result?.installed.versionCode}) → 最新 v${remote.versionName}`
                    : result?.installed
                      ? `当前版本 v${result.installed.versionName} (Build #${result.installed.versionCode})`
                      : '数理棋局 · Android 客户端'}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            {downloading && (
              <button
                type="button"
                onClick={handleMinimizeToBackground}
                aria-label="收起到后台下载"
                title="收起到后台下载"
                className="h-7 px-2 rounded-full ui-elevated flex items-center gap-1 text-[10.5px] font-semibold ui-text-secondary hover:ui-text-primary cursor-pointer"
              >
                <Minimize2 className="w-3 h-3" />
                <span>后台</span>
              </button>
            )}
            <button
              type="button"
              onClick={handleDismiss}
              aria-label={downloading ? '关闭窗口并在后台下载' : '关闭更新提示'}
              title={downloading ? '关闭窗口（后台继续下载，完成后自动提示安装）' : '关闭更新提示'}
              className="w-7 h-7 rounded-full ui-elevated flex items-center justify-center ui-text-muted hover:ui-text-primary cursor-pointer shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Release Notes */}
        {!checking && hasUpdate && remote && (
          <div className="rounded-[12px] ui-elevated px-3 py-2 text-[11px] ui-text-secondary leading-relaxed">
            <div className="font-semibold ui-text-primary mb-0.5">更新内容</div>
            <div className="line-clamp-3">{remote.notes}</div>
          </div>
        )}

        {/* Already up-to-date or error details in manual mode */}
        {!checking && !hasUpdate && manualMode && (
          <div className="rounded-[12px] ui-elevated px-3 py-2 text-[11px] ui-text-secondary leading-relaxed">
            {result?.error
              ? result.error
              : remote
                ? `云端最新版本为 v${remote.versionName} (Build #${remote.versionCode})，无需更新。`
                : '当前已是最新构建版本。'}
          </div>
        )}

        {/* Download Progress Bar */}
        {(downloading || (progress && progress.percent === 100)) && (
          <div className="space-y-1.5">
            <div className="h-2 w-full rounded-full overflow-hidden bg-slate-200/80 dark:bg-slate-700/80">
              <div
                className="h-full rounded-full transition-all duration-200"
                style={{
                  width: `${progress && progress.percent >= 0 ? Math.max(4, progress.percent) : 35}%`,
                  background: 'var(--accent)',
                }}
              />
            </div>
          </div>
        )}

        {statusMsg && (
          <div
            className="px-2.5 py-1.5 rounded-[10px] text-[11px] font-medium"
            style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}
          >
            {statusMsg}
          </div>
        )}

        {errorMsg && (
          <div className="px-2.5 py-1.5 rounded-[10px] text-[11px] font-medium bg-rose-500/10 text-rose-600 dark:text-rose-400">
            {errorMsg}
          </div>
        )}

        {/* Actions */}
        {!checking && hasUpdate && remote && (
          <div className="flex items-center gap-2 pt-0.5">
            <button
              type="button"
              disabled={downloading}
              onClick={() => void handleInstallNow()}
              className="flex-1 h-9 rounded-[11px] ui-btn-accent font-semibold text-xs flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
            >
              {downloading ? (
                <>
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                  <span>正在下载更新...</span>
                </>
              ) : (
                <>
                  <Download className="w-3.5 h-3.5" />
                  <span>{isAndroidApk() ? '一键自动更新' : '下载最新 APK'}</span>
                </>
              )}
            </button>

            {downloading ? (
              <button
                type="button"
                onClick={handleMinimizeToBackground}
                className="h-9 px-3 rounded-[11px] ui-elevated text-[11px] font-semibold ui-text-primary hover:border-[var(--border-strong)] border border-[var(--border-subtle)] flex items-center gap-1 shrink-0 cursor-pointer"
              >
                <Minimize2 className="w-3.5 h-3.5" />
                <span>后台下载</span>
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={handleDismiss}
                  className="h-9 px-3 rounded-[11px] ui-elevated text-[11px] font-semibold ui-text-secondary hover:ui-text-primary shrink-0 cursor-pointer"
                >
                  稍后
                </button>
                <a
                  href={remote.apkUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="h-9 px-3 rounded-[11px] ui-elevated text-[11px] font-semibold ui-text-secondary flex items-center gap-1 shrink-0"
                  title="浏览器直接下载 APK"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>直下</span>
                </a>
              </>
            )}
          </div>
        )}

        {!checking && !hasUpdate && manualMode && (
          <div className="flex justify-end gap-2">
            {remote && (
              <button
                type="button"
                onClick={() => void handleInstallNow()}
                className="h-8 px-3 rounded-[9px] ui-elevated text-[11px] font-semibold ui-text-secondary cursor-pointer"
              >
                重新下载 APK
              </button>
            )}
            <button
              type="button"
              onClick={handleDismiss}
              className="h-8 px-3.5 rounded-[9px] ui-btn-accent text-[11px] font-semibold cursor-pointer"
            >
              知道了
            </button>
          </div>
        )}
      </div>
    </div>
  )
}
