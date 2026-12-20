import { buildDemoNotesExtract, loadLocalTasks } from './data/v4DemoStore'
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
  SolveMathImageResponse,
  StoryPack,
  SubmitAnswerResponse,
  TeacherAnalytics,
  TeacherTaskCode,
  SchoolClass,
  AssignmentInbox,
  AssignmentStats,
  ThemeId,
  TimeoutResponse,
  VerificationStatus,
  VerifyQueueItem,
  WorldInfo,
  WrongNotebookItem,
} from './types'

export const VIDEO_UPLOAD_MAX_BYTES = 25 * 1024 * 1024

export class ApiError extends Error {
  status: number
  detail: string

  constructor(status: number, detail: string) {
    super(detail)
    this.name = 'ApiError'
    this.status = status
    this.detail = detail
  }
}

/**
 * In-memory only teacher access key for the current page session.
 * Strictly NEVER persisted to localStorage, source code, build config, or student URLs.
 */
let _sessionTeacherKey = ''

export function getSessionTeacherKey(): string {
  return _sessionTeacherKey
}

export function setSessionTeacherKey(key: string): void {
  _sessionTeacherKey = key.trim()
}

export function clearSessionTeacherKey(): void {
  _sessionTeacherKey = ''
}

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

export function resolveApiUrl(url: string): string {
  return url.startsWith('http://') || url.startsWith('https://') ? url : `${getApiBaseUrl()}${url}`
}

async function parseErrorDetail(res: Response): Promise<string> {
  const statusFallback: Record<number, string> = {
    401: '该试玩入口开启了访问验证，请用浏览器输入试玩账号登录，或联系后端确认公网入口权限。',
    403: '服务器拒绝请求，请检查网关开放范围或教师权限。',
    404: '请求的资源或课堂口令不存在。',
    409: '该请求已处理，请刷新查看最新状态。',
    413: '上传内容超出大小上限（视频单文件最多 25 MiB）。',
    415: '不支持的媒体或请求格式。',
    422: '提交字段或模型返回格式无效，请检查后重试。',
    429: '请求过于频繁，请稍后再试。',
    503: '服务或教师权限配置暂不可用，请稍后重试。',
  }
  try {
    const body = await res.json()
    if (body?.detail) {
      return typeof body.detail === 'string' ? body.detail : JSON.stringify(body.detail)
    }
  } catch {
    if (res.status === 403) return '公网网关尚未开放该接口，请联系部署人员更新访问规则。'
  }
  return statusFallback[res.status] || `请求失败 (${res.status})`
}

function getCrossOriginHttpsOrigin(fullUrl: string): string | null {
  if (!fullUrl.startsWith('https://') || typeof window === 'undefined') return null
  try {
    const parsed = new URL(fullUrl)
    return parsed.origin !== window.location.origin ? parsed.origin : null
  } catch {
    return null
  }
}

async function req<T>(url: string, init?: RequestInit): Promise<T> {
  const fullUrl = resolveApiUrl(url)
  const isFormData = typeof FormData !== 'undefined' && init?.body instanceof FormData
  const baseHeaders: Record<string, string> = isFormData ? {} : { 'Content-Type': 'application/json' }
  const headers = { ...baseHeaders, ...(init?.headers as Record<string, string> | undefined) }
  const crossOrigin = getCrossOriginHttpsOrigin(fullUrl)
  // A failed GET must never disable guest identity on subsequent classroom/battle requests.
  const credentials = init?.credentials ?? (crossOrigin ? 'include' : 'same-origin')
  const res = await fetch(fullUrl, { ...init, headers, credentials })
  if (!res.ok) {
    const detail = await parseErrorDetail(res)
    throw new ApiError(res.status, detail)
  }
  return res.json() as Promise<T>
}

function teacherHeaders(teacherKey?: string): Record<string, string> {
  const k = (teacherKey ?? _sessionTeacherKey).trim()
  return k ? { 'X-Teacher-Key': k } : {}
}

export const api = {
  health: () =>
    req<{
      status: string
      version: string
      sympyReady?: boolean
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
  reviewMistake: (item: WrongNotebookItem, answer: string, assisted: boolean) =>
    req<{correct: boolean; cleared: boolean}>(`/api/wrong-notebook/${encodeURIComponent(item.entryId)}/clear?battleId=${encodeURIComponent(item.battleId)}&assisted=${assisted}`, {
      method: 'POST',
      body: JSON.stringify({ problemId: item.entryId.slice(3), studentAnswer: answer }),
    }),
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

  solveMathImage: (imageBase64: string, privacyMaskedConfirmed: boolean, problemHint = '') =>
    req<SolveMathImageResponse>('/api/vision/solve-math-image', {
      method: 'POST',
      body: JSON.stringify({ imageBase64, privacyMaskedConfirmed, problemHint }),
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
    adaptive?: {
      focus: import('./utils/mastery').Skill
      misses: number
      clean: number
      alternatives: ExtractedProblemInput[]
    }
  }) => req<BattleState>(payload.adaptive ? '/api/battles/start?training=true' : '/api/battles/start', {
    method: 'POST', body: JSON.stringify(payload),
  }),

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

  // ===== v3.6 Classroom & Teaching Media Live Backend APIs =====

  getTeacherAnalytics: async (includeDemoClass = false, teacherKey?: string): Promise<TeacherAnalytics> => {
    const qs = includeDemoClass ? '?includeDemoClass=true' : ''
    const data = await req<TeacherAnalytics>(`/api/teacher/analytics${qs}`, {
      headers: teacherHeaders(teacherKey),
    })
    return { ...data, source: 'backend' }
  },

  listClasses: (key: string) => req<SchoolClass[]>('/api/teacher/classes', { headers: teacherHeaders(key) }),
  createClass: (name: string, key: string) => req<SchoolClass>('/api/teacher/classes', {
    method: 'POST', headers: teacherHeaders(key), body: JSON.stringify({ name }),
  }),
  teacherTasks: (key: string) => req<TeacherTaskCode[]>('/api/teacher/tasks', { headers: teacherHeaders(key) }),
  taskStats: (code: string, key: string) =>
    req<AssignmentStats>('/api/teacher/tasks/' + encodeURIComponent(code) + '/stats', { headers: teacherHeaders(key) }),
  studentInbox: (signal: AbortSignal, renew: boolean) =>
    req<AssignmentInbox>('/api/student/inbox' + (renew ? '?renew=1' : ''), { signal }),
  enroll: (classCode: string) => req('/api/student/enroll', {
    method: 'POST', body: JSON.stringify({ classCode }),
  }),
  leaveClass: (classCode: string) => req('/api/student/leave', {
    method: 'POST', body: JSON.stringify({ classCode }),
  }),

  createTeacherTask: async (
    payload: {
      title: string
      problemTypes: ProblemType[]
      count: number
      mode: BattleMode
      teacherNote: string
      classCode?: string
    },
    teacherKey?: string,
  ): Promise<TeacherTaskCode> => {
    const res = await req<{
      taskCode: string
      title: string
      problemCount: number
      className?: string
      delivered?: number
      createdAt: string
    }>('/api/teacher/tasks', {
      method: 'POST',
      headers: teacherHeaders(teacherKey),
      body: JSON.stringify(payload),
    })
    return {
      taskCode: res.taskCode,
      className: res.className,
      delivered: res.delivered,
      title: res.title,
      problemTypes: payload.problemTypes,
      count: res.problemCount,
      mode: payload.mode,
      teacherNote: payload.teacherNote,
      createdAt: res.createdAt,
    }
  },

  startTeacherTask: async (taskCode: string): Promise<BattleState> => {
    const cleanCode = taskCode.trim()
    if (!cleanCode) {
      throw new ApiError(422, '请输入 6 位数字课堂口令。')
    }
    try {
      return await req<BattleState>(`/api/teacher/tasks/${encodeURIComponent(cleanCode)}/start`, {
        method: 'POST',
      })
    } catch (err) {
      // Fallback to local judge-demo sandbox tasks created on the same device so demo flow never hits 404.
      const localTask = loadLocalTasks().find((t) => t.taskCode === cleanCode)
      if (localTask) {
        const selectedTypes: ProblemType[] = localTask.problemTypes?.length
          ? localTask.problemTypes
          : ['derivative', 'extrema', 'definite_integral']
        const count = Math.max(1, Math.min(8, localTask.count || 3))
        return api.startGoalAdventure({
          goalText: localTask.title || `示范舱挑战 ${cleanCode}`,
          selectedTypes,
          availableMinutes: Math.max(10, count * 4),
          mode: localTask.mode || 'challenge',
        })
      }
      throw err
    }
  },

  requestWrongVerify: async (
    entryId: string,
    studentQuestion: string,
  ): Promise<{
    entryId: string
    status: VerificationStatus
    teacherVerified: boolean
    studentQuestion: string
    teacherComment: string
    requestedAt: string
    reviewedAt?: string | null
  }> => {
    const q = studentQuestion.trim() || '请求老师核验本题推导步骤与关键易错点。'
    return req(`/api/wrong-notebook/${encodeURIComponent(entryId)}/request-verify`, {
      method: 'POST',
      body: JSON.stringify({ studentQuestion: q }),
    })
  },

  getVerifyQueue: async (teacherKey?: string): Promise<VerifyQueueItem[]> => {
    return req<VerifyQueueItem[]>('/api/teacher/verify-queue', {
      headers: teacherHeaders(teacherKey),
    })
  },

  submitTeacherVerify: async (
    entryId: string,
    teacherComment: string,
    approved: boolean,
    teacherKey?: string,
  ): Promise<{
    entryId: string
    status: VerificationStatus
    teacherVerified: boolean
    teacherComment: string
  }> => {
    const comment = teacherComment.trim()
    if (!comment) {
      throw new ApiError(422, '请先填写教师批注再提交核验结论。')
    }
    return req(`/api/wrong-notebook/${encodeURIComponent(entryId)}/teacher-verify`, {
      method: 'POST',
      headers: teacherHeaders(teacherKey),
      body: JSON.stringify({ teacherComment: comment, approved }),
    })
  },

  getMicroLectures: async (topic?: ProblemType, teacherKey?: string): Promise<MicroLectureItem[]> => {
    const qs = topic ? `?topic=${encodeURIComponent(topic)}` : ''
    const headers = teacherKey ? { 'X-Teacher-Key': teacherKey.trim() } : undefined
    return req<MicroLectureItem[]>(`/api/teacher/videos${qs}`, headers ? { headers } : undefined)
  },

  createExternalVideo: async (
    payload: {
      title: string
      topic: ProblemType
      videoUrl: string
      sourceType?: 'link' | 'upload'
      teacherVerified: boolean
    },
    teacherKey?: string,
  ): Promise<MicroLectureItem> => {
    return req<MicroLectureItem>('/api/teacher/videos', {
      method: 'POST',
      headers: teacherHeaders(teacherKey),
      body: JSON.stringify({
        title: payload.title.trim(),
        topic: payload.topic,
        videoUrl: payload.videoUrl.trim(),
        sourceType: payload.sourceType || 'link',
        teacherVerified: payload.teacherVerified,
      }),
    })
  },

  uploadMicroLectureFile: async (
    file: File,
    meta: { title: string; topic: ProblemType; teacherVerified: boolean },
    teacherKey?: string,
  ): Promise<MicroLectureItem> => {
    if (file.size > VIDEO_UPLOAD_MAX_BYTES) {
      throw new ApiError(413, '视频单文件最多 25 MB，请压缩后重新上传。')
    }
    const form = new FormData()
    form.append('file', file)
    form.append('title', meta.title.trim())
    form.append('topic', meta.topic)
    form.append('teacherVerified', meta.teacherVerified ? 'true' : 'false')
    return req<MicroLectureItem>('/api/teacher/videos', {
      method: 'POST',
      headers: teacherHeaders(teacherKey),
      body: form,
    })
  },

  publishMicroLecture: async (
    videoId: string,
    teacherVerified: boolean,
    teacherKey?: string,
  ): Promise<MicroLectureItem> => {
    return req<MicroLectureItem>('/api/teacher/videos', {
      method: 'POST',
      headers: teacherHeaders(teacherKey),
      body: JSON.stringify({ videoId, teacherVerified }),
    })
  },

  generateMicroLectureScript: async (
    topic: ProblemType,
    title: string,
    focusExpr: string,
    teacherKey?: string,
  ): Promise<MicroLectureItem> => {
    return req<MicroLectureItem>('/api/teacher/videos/generate-script', {
      method: 'POST',
      headers: teacherHeaders(teacherKey),
      body: JSON.stringify({ topic, title: title.trim(), focusExpr: focusExpr.trim() }),
    })
  },

  fetchProtectedVideoBlobUrl: async (videoUrl: string, teacherKey?: string): Promise<string> => {
    const fullUrl = resolveApiUrl(videoUrl)
    const res = await fetch(fullUrl, { headers: teacherHeaders(teacherKey) })
    if (!res.ok) {
      throw new ApiError(res.status, await parseErrorDetail(res))
    }
    const blob = await res.blob()
    return URL.createObjectURL(blob)
  },

  extractNotesImage: async (
    imageBase64: string,
    sourceDeclaration: string,
  ): Promise<ExtractNotesResponse> => {
    const res = await req<ExtractNotesResponse>('/api/vision/extract-notes', {
      method: 'POST',
      body: JSON.stringify({ imageBase64, sourceDeclaration }),
    })
    return { ...res, source: 'backend' }
  },

  getDemoNotesExtract: (): ExtractNotesResponse => buildDemoNotesExtract(),

  // ===== v6.0 Plan-B Teammate B Lightweight Sync Endpoints (Graceful 404/Offline Fallback) =====

  generateGameWithAi: async (payload: {
    topicPrompt: string
    subject: string
    templateId: string
    artStyle: string
    difficulty: string
    outputFormat?: 'dsl_json' | 'html5'
    refinementPrompt?: string
    previousHtml?: string
    previousDsl?: unknown
  }): Promise<{ title?: string; htmlCode?: string; dslSpec?: unknown; summary?: string }> => {
    return req('/api/ai/generate-game', {
      method: 'POST',
      body: JSON.stringify(payload),
    })
  },

  summarizeCoursewareWithAi: async (payload: {
    title: string
    subject: string
    rawText: string
    fileType: string
  }): Promise<{
    title?: string
    plainCards?: Array<{
      concept: string
      formalDefinition: string
      plainTranslation: string
      realLifeAnalogy: string
      examMnemonic: string
      pitfalls: string[]
      formulaLatex?: string
    }>
    podcastScript?: string
    flashcards?: Array<{
      frontQuestion: string
      backAnswer: string
      feynmanPrompt: string
    }>
    extractedKeywords?: string[]
  }> => {
    return req('/api/ai/summarize-courseware', {
      method: 'POST',
      body: JSON.stringify(payload),
    })
  },

  getTeaHousePosts: async (params?: {
    worldId?: string
    category?: string
    q?: string
  }): Promise<Array<Record<string, unknown>>> => {
    const qs = new URLSearchParams()
    if (params?.worldId && params.worldId !== 'all') qs.set('worldId', params.worldId)
    if (params?.category && params.category !== 'all') qs.set('category', params.category)
    if (params?.q?.trim()) qs.set('q', params.q.trim())
    const suffix = qs.toString() ? `?${qs.toString()}` : ''
    return req<Array<Record<string, unknown>>>(`/api/teahouse/posts${suffix}`)
  },

  createTeaHousePost: async (payload: {
    author: string
    worldId: string
    topic: string
    category: 'guide' | 'video' | 'game'
    title: string
    content: string
    formula?: string
    videoUrl?: string
    gameCode?: string
    tags?: string[]
  }): Promise<Record<string, unknown>> => {
    return req<Record<string, unknown>>('/api/teahouse/posts', {
      method: 'POST',
      body: JSON.stringify(payload),
    })
  },

  reactTeaHousePost: async (
    postId: string,
    action: 'like' | 'bookmark',
    active: boolean,
  ): Promise<{ likes?: number; bookmarks?: number }> => {
    return req<{ likes?: number; bookmarks?: number }>(
      `/api/teahouse/posts/${encodeURIComponent(postId)}/react`,
      {
        method: 'POST',
        body: JSON.stringify({ action, active }),
      },
    )
  },
}
