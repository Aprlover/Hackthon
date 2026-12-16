import { lazy, Suspense, useCallback, useEffect, useState } from 'react'
import { api, getApiBaseUrl } from './api'
import { AppUpdateBanner } from './components/AppUpdateBanner'
import { WorldMapView } from './components/WorldMapView'
import type { BattleState, PresetSummary, ProfileSummary, WorldInfo, WrongNotebookItem } from './types'

const BattleArenaView = lazy(() =>
  import('./components/BattleArenaView').then((m) => ({ default: m.BattleArenaView })),
)

export default function App() {
  const [worlds, setWorlds] = useState<WorldInfo[]>([])
  const [presets, setPresets] = useState<PresetSummary[]>([])
  const [profile, setProfile] = useState<ProfileSummary | null>(null)
  const [wrongNotebook, setWrongNotebook] = useState<WrongNotebookItem[]>([])
  const [apiHealth, setApiHealth] = useState<{
    visionConfigured: boolean
    visionModel: string
    imageGenConfigured?: boolean
    imageModel?: string
  } | null>(null)
  const [activeBattle, setActiveBattle] = useState<BattleState | null>(null)
  const [bootError, setBootError] = useState<string | null>(null)
  const [apiBaseDraft, setApiBaseDraft] = useState(() => getApiBaseUrl())

  const refreshData = useCallback(async () => {
    try {
      const [h, w, p, prof, wn] = await Promise.all([
        api.health(),
        api.getWorlds(),
        api.getPresets(),
        api.getProfile(),
        api.getWrongNotebook(),
      ])
      setApiHealth(h)
      setWorlds(w)
      setPresets(p)
      setProfile(prof)
      setWrongNotebook(wn)
      setBootError(null)
    } catch (e) {
      setBootError(
        e instanceof Error
          ? `无法连接后端服务（${e.message}）。请先运行 E:\\hackmaster\\run_backend.ps1 启动 FastAPI。`
          : '无法连接后端服务',
      )
    }
  }, [])

  useEffect(() => {
    void refreshData()
  }, [refreshData])

  if (bootError) {
    return (
      <>
        <AppUpdateBanner />
        <div className="min-h-screen flex items-center justify-center p-6 ui-canvas">
        <div className="max-w-md w-full ui-surface rounded-2xl p-6 text-center space-y-3.5">
          <div className="text-base font-bold ui-text-primary">后端服务未连接</div>
          <p className="text-xs ui-text-secondary leading-relaxed">{bootError}</p>
          <div className="text-left space-y-1.5 pt-1">
            <label className="block text-[11px] ui-text-muted">
              服务器地址（留空默认同源；手机 APK 可填公网或局域网地址）
            </label>
            <input
              type="url"
              autoCapitalize="off"
              autoCorrect="off"
              spellCheck={false}
              value={apiBaseDraft}
              onChange={(e) => setApiBaseDraft(e.target.value)}
              placeholder="例如 http://10.106.14.88:8000"
              className="w-full px-3 py-2 rounded-[10px] ui-input text-[16px] md:text-xs font-mono"
            />
          </div>
          <button
            type="button"
            onClick={() => {
              try {
                const clean = apiBaseDraft.trim().replace(/\/+$/, '')
                if (clean) window.localStorage.setItem('axiom_api_base', clean)
                else window.localStorage.removeItem('axiom_api_base')
              } catch {
                // ignore storage failure
              }
              void refreshData()
            }}
            className="w-full h-10 rounded-[10px] ui-btn-accent font-semibold text-xs cursor-pointer"
          >
            保存地址并重新连接
          </button>
        </div>
      </div>
      </>
    )
  }

  if (activeBattle) {
    return (
      <Suspense
        fallback={
          <div className="min-h-screen flex flex-col items-center justify-center gap-3 p-6 bg-[#070b18] text-slate-200">
            <div className="w-9 h-9 rounded-full border-2 border-indigo-400 border-t-transparent animate-spin" />
            <div className="text-xs font-medium tracking-wide text-slate-300">正在载入阿克西姆 3D 秩序棋盘...</div>
          </div>
        }
      >
        <BattleArenaView
          initialBattle={activeBattle}
          onExit={() => {
            setActiveBattle(null)
            void refreshData()
          }}
        />
      </Suspense>
    )
  }

  return (
    <>
      <AppUpdateBanner />
      <WorldMapView
        worlds={worlds}
        presets={presets}
        profile={profile}
        wrongNotebook={wrongNotebook}
        apiHealth={apiHealth}
        onStartBattle={(b) => setActiveBattle(b)}
        onRefreshData={() => void refreshData()}
      />
    </>
  )
}
