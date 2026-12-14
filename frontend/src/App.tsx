import { useCallback, useEffect, useState } from 'react'
import { api } from './api'
import { BattleArenaView } from './components/BattleArenaView'
import { WorldMapView } from './components/WorldMapView'
import type { BattleState, PresetSummary, ProfileSummary, WorldInfo, WrongNotebookItem } from './types'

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
      <div className="min-h-screen flex items-center justify-center p-6">
        <div className="max-w-md axiom-card rounded-2xl p-6 text-center space-y-3">
          <div className="text-lg font-bold text-amber-300">后端服务未连接</div>
          <p className="text-xs text-slate-300 leading-relaxed">{bootError}</p>
          <button
            type="button"
            onClick={() => void refreshData()}
            className="px-4 py-2 rounded-lg bg-cyan-500 text-slate-950 font-bold text-xs cursor-pointer"
          >
            重新连接
          </button>
        </div>
      </div>
    )
  }

  if (activeBattle) {
    return (
      <BattleArenaView
        initialBattle={activeBattle}
        onExit={() => {
          setActiveBattle(null)
          void refreshData()
        }}
      />
    )
  }

  return (
    <WorldMapView
      worlds={worlds}
      presets={presets}
      profile={profile}
      wrongNotebook={wrongNotebook}
      apiHealth={apiHealth}
      onStartBattle={(b) => setActiveBattle(b)}
      onRefreshData={() => void refreshData()}
    />
  )
}
