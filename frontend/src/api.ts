import {
  buildDemoGeneratedLecture,
  buildDemoNotesExtract,
  getDemoTeacherAnalytics,
  loadLocalLectures,
  loadLocalTasks,
  loadLocalVerifyQueue,
  saveLocalTask,
  upsertLocalLecture,
  upsertLocalVerifyItem,
} from './data/v4DemoStore'
import type {
  BattleMode,
  BattleState,
  ExtractedProblemInput,
  ExtractImageResponse,
  ExtractNotesResponse,
  FailureComicPack,
  MicroLectureItem,
  PresetSummary,
  ProblemType,
  ProfileSummary,
  StoryPack,
  SubmitAnswerResponse,
  TeacherAnalytics,
  TeacherTaskCode,
  ThemeId,
  TimeoutResponse,
  VerifyQueueItem,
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

  // ===== v4.0 Track-1 Addon Contracts (graceful fallback until Backend B lands endpoints) =====

  getTeacherAnalytics: async (includeDemoClass = true): Promise<TeacherAnalytics> => {
    try {
      const data = await req<TeacherAnalytics>(
        `/api/teacher/analytics?includeDemoClass=${includeDemoClass ? 'true' : 'false'}`,
      )
      return { ...data, source: 'backend' }
    } catch {
      return getDemoTeacherAnalytics(includeDemoClass)
    }
  },

  listTeacherTasks: async (): Promise<TeacherTaskCode[]> => {
    try {
      return await req<TeacherTaskCode[]>('/api/teacher/tasks')
    } catch {
      return loadLocalTasks()
    }
  },

  createTeacherTask: async (payload: {
    title: string
    problemTypes: ProblemType[]
    count: number
    mode: BattleMode
    teacherNote: string
  }): Promise<TeacherTaskCode> => {
    try {
      const created = await req<TeacherTaskCode>('/api/teacher/tasks', {
        method: 'POST',
        body: JSON.stringify(payload),
      })
      saveLocalTask(created)
      return created
    } catch {
      const randNum = Math.floor(100 + Math.random() * 900)
      const task: TeacherTaskCode = {
        taskCode: `AXIOM-${randNum}`,
        title: payload.title.trim() || '课堂随堂微积分挑战',
        problemTypes: payload.problemTypes.length > 0 ? payload.problemTypes : ['derivative', 'extrema'],
        count: Math.max(2, Math.min(5, payload.count)),
        mode: payload.mode,
        teacherNote: payload.teacherNote.trim() || '注意审题与符号检查，完成后核对 SymPy 验算结果。',
        createdAt: new Date().toLocaleString('zh-CN', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }),
      }
      saveLocalTask(task)
      return task
    }
  },

  startTeacherTask: async (taskCode: string): Promise<BattleState> => {
    const cleanCode = taskCode.trim().toUpperCase()
    try {
      return await req<BattleState>(`/api/teacher/tasks/${encodeURIComponent(cleanCode)}/start`, {
        method: 'POST',
      })
    } catch {
      const localTask = loadLocalTasks().find((t) => t.taskCode.toUpperCase() === cleanCode)
      if (!localTask) {
        throw new Error(`未找到挑战口令 ${cleanCode}，可试试示范口令 AXIOM-204 或 CALC-309`)
      }
      return api.startGoalAdventure({
        goalText: `[${localTask.taskCode}] ${localTask.title}`,
        selectedTypes: localTask.problemTypes,
        availableMinutes: localTask.count >= 4 ? 25 : 15,
        mode: localTask.mode,
      })
    }
  },

  requestWrongVerify: async (
    entryId: string,
    studentQuestion: string,
    snapshot: Pick<WrongNotebookItem, 'stem' | 'problemType' | 'standardDisplay'>,
  ): Promise<VerifyQueueItem> => {
    const item: VerifyQueueItem = {
      entryId,
      stem: snapshot.stem,
      problemType: snapshot.problemType,
      standardDisplay: snapshot.standardDisplay,
      studentQuestion: studentQuestion.trim() || '请求老师核验本题推导步骤与关键易错点。',
      status: 'pending',
      updatedAt: '刚刚',
    }
    try {
      await req(`/api/wrong-notebook/${encodeURIComponent(entryId)}/request-verify`, {
        method: 'POST',
        body: JSON.stringify({ studentQuestion: item.studentQuestion }),
      })
    } catch {
      // fallback to synchronized local demo store
    }
    upsertLocalVerifyItem(item)
    return item
  },

  getVerifyQueue: async (): Promise<VerifyQueueItem[]> => {
    try {
      return await req<VerifyQueueItem[]>('/api/teacher/verify-queue')
    } catch {
      return loadLocalVerifyQueue()
    }
  },

  submitTeacherVerify: async (
    entryId: string,
    teacherComment: string,
    approved = true,
  ): Promise<VerifyQueueItem[]> => {
    try {
      await req(`/api/wrong-notebook/${encodeURIComponent(entryId)}/teacher-verify`, {
        method: 'POST',
        body: JSON.stringify({ teacherComment, approved }),
      })
    } catch {
      // fallback to synchronized local demo store
    }
    const existing = loadLocalVerifyQueue().find((v) => v.entryId === entryId)
    if (existing) {
      return upsertLocalVerifyItem({
        ...existing,
        status: approved ? 'verified' : 'pending',
        teacherComment: teacherComment.trim() || '已核验 SymPy 结论准确，请重点复盘内层导数与符号检验。',
        updatedAt: '刚刚核验',
      })
    }
    return loadLocalVerifyQueue()
  },

  getMicroLectures: async (topic?: ProblemType): Promise<MicroLectureItem[]> => {
    let list: MicroLectureItem[]
    try {
      const qs = topic ? `?topic=${encodeURIComponent(topic)}` : ''
      list = await req<MicroLectureItem[]>(`/api/teacher/videos${qs}`)
    } catch {
      list = loadLocalLectures()
    }
    return topic ? list.filter((l) => l.topic === topic) : list
  },

  saveMicroLecture: async (lecture: MicroLectureItem): Promise<MicroLectureItem[]> => {
    try {
      await req('/api/teacher/videos', {
        method: 'POST',
        body: JSON.stringify(lecture),
      })
    } catch {
      // fallback to local store
    }
    return upsertLocalLecture({
      ...lecture,
      updatedAt: new Date().toLocaleDateString('zh-CN'),
    })
  },

  generateMicroLectureScript: async (
    topic: ProblemType,
    title: string,
    focusExpr: string,
  ): Promise<MicroLectureItem> => {
    try {
      const generated = await req<MicroLectureItem>('/api/teacher/videos/generate-script', {
        method: 'POST',
        body: JSON.stringify({ topic, title, focusExpr }),
      })
      upsertLocalLecture(generated)
      return generated
    } catch {
      const demo = buildDemoGeneratedLecture(topic, title, focusExpr)
      upsertLocalLecture(demo)
      return demo
    }
  },

  extractNotesImage: async (
    imageBase64: string,
    sourceDeclaration: string,
  ): Promise<ExtractNotesResponse> => {
    try {
      const res = await req<ExtractNotesResponse>('/api/vision/extract-notes', {
        method: 'POST',
        body: JSON.stringify({ imageBase64, sourceDeclaration }),
      })
      return { ...res, source: 'backend' }
    } catch {
      return buildDemoNotesExtract()
    }
  },
}
