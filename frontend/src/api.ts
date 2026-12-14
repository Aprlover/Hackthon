import type {
  BattleMode,
  BattleState,
  ExtractedProblemInput,
  ExtractImageResponse,
  FailureComicPack,
  PresetSummary,
  ProblemType,
  ProfileSummary,
  StoryPack,
  SubmitAnswerResponse,
  ThemeId,
  TimeoutResponse,
  WorldInfo,
  WrongNotebookItem,
} from './types'

/**
 * APK / WebView compatible API base resolution:
 * - Web / same-origin dev & FastAPI static hosting: '' (relative /api/...)
 * - Packaged APK (Capacitor / Android WebView): set VITE_API_BASE_URL at build time
 *   or override dynamically via localStorage.setItem('axiom_api_base', 'https://your-server')
 */
export function getApiBaseUrl(): string {
  try {
    const override = window.localStorage.getItem('axiom_api_base')?.trim()
    if (override) return override.replace(/\/+$/, '')
  } catch {
    // ignore storage access errors in restricted WebViews
  }
  const envBase = ((import.meta as unknown as { env?: Record<string, string> }).env?.VITE_API_BASE_URL || '').trim()
  return envBase.replace(/\/+$/, '')
}

async function req<T>(url: string, init?: RequestInit): Promise<T> {
  const fullUrl = url.startsWith('http') ? url : `${getApiBaseUrl()}${url}`
  const res = await fetch(fullUrl, {
    headers: { 'Content-Type': 'application/json', ...(init?.headers || {}) },
    ...init,
  })
  if (!res.ok) {
    let msg = `请求失败 (${res.status})`
    try {
      const body = await res.json()
      if (body?.detail) msg = typeof body.detail === 'string' ? body.detail : JSON.stringify(body.detail)
    } catch {
      // ignore non-json error body
    }
    throw new Error(msg)
  }
  return res.json() as Promise<T>
}

export const api = {
  health: () =>
    req<{
      status: string
      version: string
      visionConfigured: boolean
      visionModel: string
      imageGenConfigured?: boolean
      imageModel?: string
    }>('/api/health'),
  getWorlds: () => req<WorldInfo[]>('/api/worlds'),
  getPresets: () => req<PresetSummary[]>('/api/presets'),
  getProfile: () => req<ProfileSummary>('/api/profile'),
  selectTheme: (themeId: ThemeId) =>
    req<ProfileSummary>('/api/profile/theme', { method: 'POST', body: JSON.stringify({ themeId }) }),
  getWrongNotebook: () => req<WrongNotebookItem[]>('/api/wrong-notebook'),
  clearRedMark: (entryId: string) =>
    req<{ cleared: boolean }>(`/api/wrong-notebook/${entryId}/clear`, { method: 'POST' }),

  startPreset: (presetId: string, mode: BattleMode) =>
    req<BattleState>(`/api/presets/${presetId}/start?mode=${mode}`, { method: 'POST' }),

  startGoalAdventure: (payload: {
    goalText: string
    selectedTypes: ProblemType[]
    availableMinutes: number
    mode: BattleMode
  }) => req<BattleState>('/api/goal/start', { method: 'POST', body: JSON.stringify(payload) }),

  extractHomeworkImage: (imageBase64: string, privacyMaskedConfirmed: boolean) =>
    req<ExtractImageResponse>('/api/vision/extract-problems', {
      method: 'POST',
      body: JSON.stringify({ imageBase64, privacyMaskedConfirmed }),
    }),

  recognizeAnswerImage: (imageBase64: string, problemType: ProblemType) =>
    req<{ recognizedText: string; recognizedSympy: string; processSummary: string; privacyNotice: string }>(
      '/api/vision/recognize-answer',
      { method: 'POST', body: JSON.stringify({ imageBase64, problemType }) },
    ),

  startCustomBattle: (payload: {
    title: string
    sourceType: 'photo_homework' | 'goal_adventure'
    mode: BattleMode
    sortByDifficulty: boolean
    goalText?: string
    problems: ExtractedProblemInput[]
  }) => req<BattleState>('/api/battles/start', { method: 'POST', body: JSON.stringify(payload) }),

  getBattle: (battleId: string) => req<BattleState>(`/api/battles/${battleId}`),

  generateStoryAsync: (battleId: string, goalText: string) =>
    req<StoryPack>('/api/stories', { method: 'POST', body: JSON.stringify({ battleId, goalText }) }),

  adjustDifficulty: (battleId: string, problemId: string, newDifficulty: number) =>
    req<BattleState>(`/api/battles/${battleId}/adjust-difficulty`, {
      method: 'POST',
      body: JSON.stringify({ problemId, newDifficulty }),
    }),

  submitAnswer: (
    battleId: string,
    payload: {
      problemId: string
      studentAnswer: string
      processSummary?: string
      inputSource: 'photo_confirmed' | 'formula_keyboard'
    },
  ) =>
    req<SubmitAnswerResponse>(`/api/battles/${battleId}/submit`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  reportTimeout: (battleId: string, problemId: string) =>
    req<TimeoutResponse>(`/api/battles/${battleId}/timeout`, {
      method: 'POST',
      body: JSON.stringify({ problemId }),
    }),

  revealAnswer: (battleId: string, problemId: string) =>
    req<{
      problemId: string
      standardDisplay: string
      standardLatex: string
      explanation: string
      notice: string
      redMark: boolean
    }>(`/api/battles/${battleId}/reveal-answer`, {
      method: 'POST',
      body: JSON.stringify({ problemId }),
    }),

  prepareFailureComic: (battleId: string, missedTopics: string[] = [], forceRegenerate = false) =>
    req<FailureComicPack>(`/api/battles/${battleId}/failure-comic/prepare`, {
      method: 'POST',
      body: JSON.stringify({ missedTopics, forceRegenerate }),
    }),

  getFailureComic: (battleId: string) =>
    req<FailureComicPack>(`/api/battles/${battleId}/failure-comic`),
}
