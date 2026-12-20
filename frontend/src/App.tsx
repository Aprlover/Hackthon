import { lazy, Suspense, useCallback, useEffect, useState } from 'react'
import { api, getApiBaseUrl } from './api'
import { AppUpdateBanner } from './components/AppUpdateBanner'
import { WorldMapView } from './components/WorldMapView'
import type { BattleState, PresetSummary, ProfileSummary, WorldInfo, WrongNotebookItem } from './types'
import { triggerManualUpdateCheck } from './utils/appUpdater'
import { installBackNavigationBridge, subscribeRootBackHint, useBackHandler } from './utils/backNavigation'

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
  const [openLibrary, setOpenLibrary] = useState(false)
  const [lastExitedBattleId, setLastExitedBattleId] = useState<string | null>(null)
  const [bootError, setBootError] = useState<string | null>(null)
  const [offlineDemoMode, setOfflineDemoMode] = useState(false)
  const [apiBaseDraft, setApiBaseDraft] = useState(() => getApiBaseUrl())
  const [rootBackHint, setRootBackHint] = useState<string | null>(null)

  useEffect(() => {
    installBackNavigationBridge()
    let timer: number | undefined
    const unsub = subscribeRootBackHint((msg) => {
      setRootBackHint(msg)
      if (timer) window.clearTimeout(timer)
      timer = window.setTimeout(() => setRootBackHint(null), 2200)
    })
    return () => {
      unsub()
      if (timer) window.clearTimeout(timer)
    }
  }, [])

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
      return true
    } catch (e) {
      const msg = e instanceof Error ? e.message : '网络不可达'
      setBootError(
        `无法连接公理服务（${msg}）。请检查手机网络或确认下方服务地址正确。`,
      )
    }
  }, [])

  useEffect(() => {
    void refreshData()
  }, [refreshData])

  const exitActiveBattle = useCallback(() => {
    if (!activeBattle) return
    // The result scene must never consume the pre-battle profile.
    setActiveBattle(null)
    void refreshData().then(updated => {
      if (updated) setLastExitedBattleId(activeBattle.battleId)
    })
  }, [activeBattle, refreshData])

  useBackHandler(Boolean(activeBattle), () => {
    exitActiveBattle()
    return true
  })

  if (bootError && !offlineDemoMode) {
    return (
      <>
        <AppUpdateBanner />
        <div className="min-h-screen flex items-center justify-center p-6 ui-canvas">
          <div className="max-w-md w-full codex-page p-6 text-center space-y-3.5">
            <div className="text-base font-bold font-display ui-text-primary">星穹服务暂未连通</div>
            <p className="text-xs ui-text-secondary leading-relaxed">{bootError}</p>
            <div className="text-left space-y-1.5 pt-1">
              <label className="block text-[11px] ui-text-muted">
                公网或局域网服务地址（网页版留空即可自动同源连接）
              </label>
              <input
                type="url"
                autoCapitalize="off"
                autoCorrect="off"
                spellCheck={false}
                value={apiBaseDraft}
                onChange={(e) => setApiBaseDraft(e.target.value)}
                placeholder="例如 https://公网服务地址"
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
              className="w-full h-10 rounded-[10px] order-cta font-display font-bold text-xs cursor-pointer"
            >
              保存地址并重新连接
            </button>
            <button
              type="button"
              onClick={() => {
                setOfflineDemoMode(true)
                setProfile({
                  totalBattlesCompleted: 0,
                  realHomeworkCompleted: 0,
                  totalProblemsSolved: 0,
                  specimenCabinet: {},
                  unlockedThemes: ['obsidian_cyan'],
                  selectedTheme: 'obsidian_cyan',
                  redMarkCount: 0,
                })
              }}
              className="w-full h-9 rounded-[10px] ui-surface-interactive font-semibold text-xs ui-text-primary cursor-pointer"
            >
              直接进入 Web 离线全功能体验模式
            </button>
            <div className="flex items-center justify-between gap-2 pt-0.5 text-[11px]">
              <button
                type="button"
                onClick={() => {
                  try {
                    window.localStorage.removeItem('axiom_api_base')
                  } catch {
                    // ignore
                  }
                  const def = getApiBaseUrl()
                  setApiBaseDraft(def)
                  void refreshData()
                }}
                className="ui-text-secondary hover:ui-text-primary underline cursor-pointer"
              >
                恢复内置默认地址
              </button>
              <button
                type="button"
                onClick={() => triggerManualUpdateCheck()}
                className="underline cursor-pointer"
                style={{ color: 'var(--accent)' }}
              >
                检查 APK 新版本
              </button>
            </div>
          </div>
        </div>
      </>
    )
  }

  if (activeBattle) {
    return (
      <Suspense
        fallback={
          <div className="min-h-screen flex flex-col items-center justify-center gap-3 p-6 bg-[#05080f] text-slate-200">
            <div className="w-9 h-9 rounded-full border-2 border-[#3fe0ee] border-t-transparent animate-spin" />
            <div className="text-xs font-medium font-display tracking-wide text-slate-300">正在载入阿克西姆 3D 秩序棋盘...</div>
          </div>
        }
      >
        <BattleArenaView
          key={activeBattle.battleId}
          onPractice={setActiveBattle}
          initialBattle={activeBattle}
          onLibrary={() => {setOpenLibrary(true); setActiveBattle(null); void refreshData()}}
          onExit={exitActiveBattle}
        />
      </Suspense>
    )
  }

  return (
    <>
      <AppUpdateBanner />
      {rootBackHint && (
        <div className="fixed bottom-[calc(86px_+_env(safe-area-inset-bottom,0px))] left-1/2 -translate-x-1/2 z-[130] pointer-events-none px-4 py-2 rounded-full bg-[#091322]/94 border border-[#e6c36a]/45 text-xs font-semibold text-slate-100 shadow-2xl backdrop-blur-md whitespace-nowrap">
          {rootBackHint}
        </div>
      )}
      <WorldMapView
        worlds={worlds}
        presets={presets}
        profile={profile}
        wrongNotebook={wrongNotebook}
        apiHealth={apiHealth}
        lastExitedBattleId={lastExitedBattleId}
        onConsumedBattleEpilogue={() => setLastExitedBattleId(null)}
        openLibrary={openLibrary}
        onStartBattle={(b) => {setOpenLibrary(false); setActiveBattle(b)}}
        onRefreshData={() => void refreshData()}
      />
    </>
  )
}
