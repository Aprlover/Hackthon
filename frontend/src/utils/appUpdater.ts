import { Capacitor, registerPlugin, type PluginListenerHandle } from '@capacitor/core'
import { getApiBaseUrl } from '../api'

export interface InstalledAppVersion {
  versionCode: number
  versionName: string
  packageName: string
  isNativeAndroid: boolean
}

export interface RemoteAppRelease {
  versionCode: number
  versionName: string
  buildCommit: string
  publishedAt: string
  notes: string
  apkUrl: string
  fallbackApkUrl: string
  /** Ordered multi-mirror download candidates (fastest domestic sources first, GitHub direct last) */
  candidateUrls: string[]
  source: 'self-hosted' | 'mirror-json' | 'github-api'
}

export interface UpdateCheckResult {
  installed: InstalledAppVersion
  remote: RemoteAppRelease | null
  hasUpdate: boolean
  error?: string
}

export interface DownloadProgressEvent {
  percent: number
  downloadedBytes: number
  totalBytes: number
  /** Active download source host (e.g. ghfast.top) reported by native updater */
  sourceHost?: string
  /** Instant or average download speed in bytes/sec (computed by frontend when absent) */
  speedBps?: number
}

interface AppUpdaterPluginInterface {
  getAppVersion(): Promise<{ versionCode: number; versionName: string; packageName: string }>
  canInstallPackages(): Promise<{ allowed: boolean }>
  openInstallPermissionSettings(): Promise<void>
  downloadAndInstall(options: {
    url: string
    fallbackUrl?: string
    urls?: string[]
    expectedVersionCode?: number
  }): Promise<{ status: 'installing' | 'needs_permission'; message?: string; path?: string }>
  addListener(
    eventName: 'downloadProgress',
    listenerFunc: (event: DownloadProgressEvent) => void,
  ): Promise<PluginListenerHandle>
}

const AppUpdaterNative = registerPlugin<AppUpdaterPluginInterface>('AppUpdater')

const REPO_OWNER = 'Aprlover'
const REPO_NAME = 'Hackthon'
const RELEASE_TAG = 'latest-apk'
const DIRECT_APK_DEFAULT = `https://github.com/${REPO_OWNER}/${REPO_NAME}/releases/download/${RELEASE_TAG}/calculus-gambit-android.apk`
const DIRECT_JSON_DEFAULT = `https://github.com/${REPO_OWNER}/${REPO_NAME}/releases/download/${RELEASE_TAG}/version.json`
const GITHUB_API_RELEASE = `https://api.github.com/repos/${REPO_OWNER}/${REPO_NAME}/releases/tags/${RELEASE_TAG}`
const DOMESTIC_MIRROR_PREFIXES = [
  'https://gh-proxy.com/',
  'https://ghfast.top/',
  'https://hk.gh-proxy.com/',
  'https://ghproxy.net/',
]

/**
 * Build an ordered, deduplicated list of APK download URLs:
 * 1. Self-hosted cloud server URL (when manifest came from self-hosted /apk/version.json)
 * 2. Fast mainland-China GitHub Release mirrors (ghfast.top, gh-proxy.com)
 * 3. Direct GitHub Releases URL as final fallback
 */
function withVersionQuery(url: string, versionCode?: number): string {
  const clean = url.trim()
  if (!clean || !versionCode || versionCode <= 0) return clean
  if (/[?&]v=\d+/.test(clean)) return clean
  return `${clean}${clean.includes('?') ? '&' : '?'}v=${versionCode}`
}

export function buildApkCandidateUrls(
  directOrPrimaryUrl: string,
  selfHostedUrl?: string,
  versionCode?: number,
): string[] {
  const cleanDirect = (directOrPrimaryUrl || DIRECT_APK_DEFAULT).trim()
  const isGithubUrl = /^https:\/\/github\.com\//i.test(cleanDirect)
  const urls: string[] = []
  const pushUnique = (u?: string) => {
    const clean = withVersionQuery(u || '', versionCode)
    if (clean && /^https?:\/\//i.test(clean) && !urls.includes(clean)) {
      urls.push(clean)
    }
  }

  if (selfHostedUrl) {
    pushUnique(selfHostedUrl)
  }
  if (isGithubUrl) {
    for (const prefix of DOMESTIC_MIRROR_PREFIXES) {
      pushUnique(`${prefix}${cleanDirect}`)
    }
    pushUnique(cleanDirect)
  } else {
    pushUnique(cleanDirect)
    for (const prefix of DOMESTIC_MIRROR_PREFIXES) {
      pushUnique(`${prefix}${DIRECT_APK_DEFAULT}`)
    }
    pushUnique(DIRECT_APK_DEFAULT)
  }
  return urls
}

const BUILD_ENV = (import.meta as unknown as { env?: Record<string, string> }).env || {}

export function isAndroidApk(): boolean {
  try {
    return Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android'
  } catch {
    return false
  }
}

export async function getInstalledAppVersion(): Promise<InstalledAppVersion> {
  const fallbackCode = Number(BUILD_ENV.VITE_APP_VERSION_CODE || '100') || 100
  const fallbackName = (BUILD_ENV.VITE_APP_VERSION_NAME || '5.2.0').trim()

  if (isAndroidApk()) {
    try {
      const info = await AppUpdaterNative.getAppVersion()
      return {
        versionCode: Number(info.versionCode) || fallbackCode,
        versionName: info.versionName || fallbackName,
        packageName: info.packageName || 'com.axiom.calculusgambit',
        isNativeAndroid: true,
      }
    } catch {
      return {
        versionCode: fallbackCode,
        versionName: fallbackName,
        packageName: 'com.axiom.calculusgambit',
        isNativeAndroid: true,
      }
    }
  }

  return {
    versionCode: fallbackCode,
    versionName: fallbackName,
    packageName: 'web',
    isNativeAndroid: false,
  }
}

async function fetchJsonWithTimeout<T>(url: string, timeoutMs = 5500): Promise<T> {
  const controller = new AbortController()
  const timer = window.setTimeout(() => controller.abort(), timeoutMs)
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      cache: 'no-store',
      headers: { Accept: 'application/json' },
    })
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    return (await res.json()) as T
  } finally {
    window.clearTimeout(timer)
  }
}

interface RawVersionManifest {
  versionCode?: number
  versionName?: string
  buildCommit?: string
  publishedAt?: string
  notes?: string
  apkUrl?: string
}

interface GithubReleasePayload {
  name?: string
  body?: string
  published_at?: string
  assets?: Array<{ name?: string; browser_download_url?: string }>
}

function parseManifestFromGithubRelease(rel: GithubReleasePayload): RemoteAppRelease | null {
  const apkAsset = rel.assets?.find((a) => a.name?.endsWith('.apk'))
  const apkUrl = apkAsset?.browser_download_url || DIRECT_APK_DEFAULT

  // Extract embedded JSON manifest block from release body (written by build-apk.yml)
  let parsed: RawVersionManifest = {}
  const body = rel.body || ''
  const jsonMatch = body.match(/```json\s*([\s\S]*?)```/)
  if (jsonMatch) {
    try {
      parsed = JSON.parse(jsonMatch[1]) as RawVersionManifest
    } catch {
      // ignore parse fallback
    }
  }

  if (!parsed.versionCode) {
    const codeMatch = body.match(/versionCode["'\s:=]+(\d+)/i)
    if (codeMatch) parsed.versionCode = Number(codeMatch[1])
  }
  if (!parsed.versionName) {
    const verMatch = (rel.name || body).match(/v?(\d+\.\d+\.\d+)/)
    if (verMatch) parsed.versionName = verMatch[1]
  }

  if (!parsed.versionCode) return null
  const directUrl = parsed.apkUrl || apkUrl
  const candidateUrls = buildApkCandidateUrls(directUrl, undefined, Number(parsed.versionCode))
  return {
    versionCode: Number(parsed.versionCode),
    versionName: parsed.versionName || `5.2.${parsed.versionCode}`,
    buildCommit: parsed.buildCommit || '',
    publishedAt: parsed.publishedAt || rel.published_at || '',
    notes: parsed.notes || '包含最新 3D 星图、交互体验与问题修复',
    apkUrl: candidateUrls[0] || directUrl,
    fallbackApkUrl: candidateUrls[1] || directUrl,
    candidateUrls,
    source: 'github-api',
  }
}

async function fetchLatestReleaseManifest(): Promise<RemoteAppRelease | null> {
  const stamp = Date.now()
  const tasks: Array<Promise<RemoteAppRelease | null>> = []

  // 1. Self-hosted cloud server mirror (fastest in mainland China if /apk/version.json is deployed)
  const apiBase = getApiBaseUrl()
  if (apiBase && /^https?:\/\//i.test(apiBase)) {
    tasks.push(
      fetchJsonWithTimeout<RawVersionManifest>(`${apiBase}/apk/version.json?t=${stamp}`, 3500)
        .then((m): RemoteAppRelease | null => {
          if (!m.versionCode) return null
          const selfApkUrl =
            m.apkUrl && /^https?:\/\//i.test(m.apkUrl)
              ? m.apkUrl
              : `${apiBase}/apk/calculus-gambit-android.apk`
          const candidateUrls = buildApkCandidateUrls(DIRECT_APK_DEFAULT, selfApkUrl, Number(m.versionCode))
          return {
            versionCode: Number(m.versionCode),
            versionName: m.versionName || `5.2.${m.versionCode}`,
            buildCommit: m.buildCommit || '',
            publishedAt: m.publishedAt || '',
            notes: m.notes || '包含最新 3D 星图、交互体验与问题修复',
            apkUrl: candidateUrls[0] || selfApkUrl,
            fallbackApkUrl: candidateUrls[1] || DIRECT_APK_DEFAULT,
            candidateUrls,
            source: 'self-hosted',
          }
        })
        .catch(() => null),
    )
  }

  // 2. Domestic China-friendly GitHub Release mirrors (queried in parallel so one stale CDN cannot hide a newer build)
  for (const prefix of DOMESTIC_MIRROR_PREFIXES) {
    tasks.push(
      fetchJsonWithTimeout<RawVersionManifest>(`${prefix}${DIRECT_JSON_DEFAULT}?t=${stamp}`, 4500)
        .then((m): RemoteAppRelease | null => {
          if (!m.versionCode) return null
          const directUrl = m.apkUrl || DIRECT_APK_DEFAULT
          const candidateUrls = buildApkCandidateUrls(directUrl, undefined, Number(m.versionCode))
          return {
            versionCode: Number(m.versionCode),
            versionName: m.versionName || `5.2.${m.versionCode}`,
            buildCommit: m.buildCommit || '',
            publishedAt: m.publishedAt || '',
            notes: m.notes || '包含最新 3D 星图、交互体验与问题修复',
            apkUrl: candidateUrls[0] || `${prefix}${directUrl}`,
            fallbackApkUrl: candidateUrls[1] || directUrl,
            candidateUrls,
            source: 'mirror-json',
          }
        })
        .catch(() => null),
    )
  }

  // 3. Direct GitHub Releases API (uncached source of truth when reachable, e.g. VPN/overseas)
  tasks.push(
    fetchJsonWithTimeout<GithubReleasePayload>(`${GITHUB_API_RELEASE}?t=${stamp}`, 4500)
      .then((rel) => parseManifestFromGithubRelease(rel))
      .catch(() => null),
  )

  const settled = await Promise.all(tasks)
  let best: RemoteAppRelease | null = null
  for (const candidate of settled) {
    if (!candidate) continue
    if (!best || candidate.versionCode > best.versionCode) {
      best = candidate
    }
  }
  return best
}

export async function checkForAppUpdate(): Promise<UpdateCheckResult> {
  const installed = await getInstalledAppVersion()
  try {
    const remote = await fetchLatestReleaseManifest()
    if (!remote) {
      return {
        installed,
        remote: null,
        hasUpdate: false,
        error: '暂未获取到云端新版清单（可能尚未发布新版或当前网络受限）',
      }
    }
    return {
      installed,
      remote,
      hasUpdate: remote.versionCode > installed.versionCode,
    }
  } catch (e) {
    return {
      installed,
      remote: null,
      hasUpdate: false,
      error: e instanceof Error ? e.message : '检查更新失败',
    }
  }
}

export async function startInAppApkUpdate(
  remote: RemoteAppRelease,
  onProgress?: (ev: DownloadProgressEvent) => void,
): Promise<{ status: 'installing' | 'needs_permission' | 'browser'; message?: string }> {
  if (!isAndroidApk()) {
    window.open(remote.apkUrl, '_blank', 'noopener,noreferrer')
    return { status: 'browser', message: '已在浏览器触发最新 APK 下载' }
  }

  let handle: PluginListenerHandle | null = null
  try {
    if (onProgress) {
      handle = await AppUpdaterNative.addListener('downloadProgress', onProgress)
    }
    const candidateUrls =
      remote.candidateUrls && remote.candidateUrls.length > 0
        ? remote.candidateUrls
        : buildApkCandidateUrls(remote.apkUrl, undefined, remote.versionCode)
    const res = await AppUpdaterNative.downloadAndInstall({
      url: candidateUrls[0] || remote.apkUrl,
      fallbackUrl: candidateUrls[1] || remote.fallbackApkUrl,
      urls: candidateUrls,
      expectedVersionCode: remote.versionCode,
    })
    return res
  } finally {
    if (handle) {
      await handle.remove()
    }
  }
}

export function triggerManualUpdateCheck(): void {
  window.dispatchEvent(new CustomEvent('axiom:check-app-update'))
}
