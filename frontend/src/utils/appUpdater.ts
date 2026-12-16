import { Capacitor, registerPlugin, type PluginListenerHandle } from '@capacitor/core'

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
  source: 'github-api' | 'mirror-json'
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
}

interface AppUpdaterPluginInterface {
  getAppVersion(): Promise<{ versionCode: number; versionName: string; packageName: string }>
  canInstallPackages(): Promise<{ allowed: boolean }>
  openInstallPermissionSettings(): Promise<void>
  downloadAndInstall(options: {
    url: string
    fallbackUrl?: string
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
const MIRROR_PREFIX = 'https://gh-proxy.com/'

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
  return {
    versionCode: Number(parsed.versionCode),
    versionName: parsed.versionName || `5.2.${parsed.versionCode}`,
    buildCommit: parsed.buildCommit || '',
    publishedAt: parsed.publishedAt || rel.published_at || '',
    notes: parsed.notes || '包含最新 3D 星图、交互体验与问题修复',
    apkUrl: parsed.apkUrl || apkUrl,
    fallbackApkUrl: `${MIRROR_PREFIX}${parsed.apkUrl || apkUrl}`,
    source: 'github-api',
  }
}

async function fetchLatestReleaseManifest(): Promise<RemoteAppRelease | null> {
  // 1. Direct GitHub Releases API (CORS-enabled, reliable globally)
  try {
    const rel = await fetchJsonWithTimeout<GithubReleasePayload>(GITHUB_API_RELEASE, 5500)
    const parsed = parseManifestFromGithubRelease(rel)
    if (parsed) return parsed
  } catch {
    // Fall through to China-friendly mirror proxy
  }

  // 2. Mirror fallback for China cellular networks where api.github.com may time out
  try {
    const m = await fetchJsonWithTimeout<RawVersionManifest>(
      `${MIRROR_PREFIX}${DIRECT_JSON_DEFAULT}?t=${Date.now()}`,
      6500,
    )
    if (m.versionCode) {
      const directUrl = m.apkUrl || DIRECT_APK_DEFAULT
      return {
        versionCode: Number(m.versionCode),
        versionName: m.versionName || `5.2.${m.versionCode}`,
        buildCommit: m.buildCommit || '',
        publishedAt: m.publishedAt || '',
        notes: m.notes || '包含最新 3D 星图、交互体验与问题修复',
        // Prefer mirror first when GitHub API was unreachable, with direct GitHub as fallback
        apkUrl: `${MIRROR_PREFIX}${directUrl}`,
        fallbackApkUrl: directUrl,
        source: 'mirror-json',
      }
    }
  } catch {
    // Both sources unreachable
  }

  return null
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
    const res = await AppUpdaterNative.downloadAndInstall({
      url: remote.apkUrl,
      fallbackUrl: remote.fallbackApkUrl,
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
