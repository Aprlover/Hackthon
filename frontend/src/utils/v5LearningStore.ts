import type {
  BattleMode,
  EndingType,
  ExtractedNotePoint,
  ExtractedProblemInput,
  ProblemType,
  TeacherTaskCode,
} from '../types'
import { clearAchievementStore } from './achievementStore'
import { clearByoAiConfig } from './aiClientConfig'
import { clearCoursewareArtifacts } from './coursewareSummarizer'
import { clearExamGoalStore } from './examGoalStore'
import { clearForgedGames } from './gameForgeStore'
import { clearReminderStore } from './reminderStore'
import { clearTeaHouseUserCache } from './teahouseStore'
import { clearAllLocalVideos } from './teahouseVideoDb'

const KEY_ARCHIVED_NOTES = 'axiom_v5_notes'
const KEY_STUDY_PLAN = 'axiom_v5_study_plan'
const KEY_LAB_RECORDS = 'axiom_v5_lab_records'
const KEY_BATTLE_HISTORY = 'axiom_v5_battle_history'
const KEY_STORY_STATE = 'axiom_v5_story_state'
const KEY_CROSS_LABS = 'axiom_v5_cross_labs'
const KEY_SUBJECT_PREFS = 'axiom_v5_subject_prefs'
const SESSION_TEACHER_TASKS = 'axiom_v5_teacher_tasks_session'

export interface ArchivedNoteRecord {
  id: string
  title: string
  keyPoints: ExtractedNotePoint[]
  suggestedProblems: ExtractedProblemInput[]
  notice: string
  createdAt: string
}

export interface StudyPlanConfig {
  examName: string
  examDate: string // YYYY-MM-DD
  dailyGoal: number
  checkedChapters: ProblemType[]
}

export interface LabExperimentRecord {
  id: string
  createdAt: string
  source: 'real' | 'simulated'
  peakA: number
  peakV: number
  peakT: number
  totalDisp: number
  polySummary: string
  reflection: string
}

export type MiniGameWorldId =
  | 'entropy'
  | 'elementia'
  | 'cybermatrix'
  | 'babel'
  | 'chronos'
  | 'eden'
  | 'terra'
  | 'ark'

export interface CrossSubjectLabRecord {
  id: string
  worldId: MiniGameWorldId
  subject: string
  title: string
  passedCount: number
  totalCount: number
  summary: string
  createdAt: string
}

export interface SubjectSelectionPrefs {
  grade?: number
  hasCompletedOnboarding: boolean
  selectedWorldIds: string[]
  customSubjectEnabled: boolean
  customSubjectName: string
}

export const ALL_DISCIPLINE_WORLD_IDS: string[] = [
  'axiom',
  'entropy',
  'cybermatrix',
  'elementia',
  'babel',
  'chronos',
  'eden',
  'terra',
  'ark',
]

export const DEFAULT_SELECTED_WORLD_IDS: string[] = ['axiom', 'entropy', 'elementia']

export interface BattleHistoryRecord {
  id: string
  battleId: string
  title: string
  mode: BattleMode
  stars: number
  verdict: string
  endingType: EndingType
  maxCombo: number
  totalProblems: number
  sourceType?: string
  homeworkChapterNo?: number
  isWorldBoss?: boolean
  taskCode?: string
  createdAt: string
}

export interface CustomFrontierDraft {
  id: string
  spotId: string
  subjectName: string
  regionName: string
  createdAt: string
}

export interface StoryProgressState {
  seenActs: ProblemType[]
  seenWorldBossIntro: boolean
  completedWorldBosses: string[]
  homeworkActBonus: Partial<Record<ProblemType, number>>
  /** Whether the Shattered Continent reunion climax & Uncharted Frontier fog reveal has been unlocked */
  continentUnified?: boolean
  /** Chosen ending stance from the 4-branch collaboration pact */
  chosenEndingId?: 'cooperate' | 'local_first' | 'two_logs' | 'own_dawn'
  /** Local preview pins placed by the player in the Uncharted Frontier (UGC map expansion preview) */
  frontierDrafts?: CustomFrontierDraft[]
  /** Whether the user has watched or dismissed the opening Prologue Cinema */
  prologueSeen?: boolean
  /** Battle IDs whose post-victory Galgame repair epilogue has already played */
  seenEpilogueBattleIds?: string[]
  /** Cumulative count of user-completed homework mini-chapters (each homework = +1 mini-chapter) */
  homeworkChaptersCompleted?: number
}

function readJson<T>(storage: Storage | undefined, key: string, fallback: T): T {
  if (!storage) return fallback
  try {
    const raw = storage.getItem(key)
    if (!raw) return fallback
    return JSON.parse(raw) as T
  } catch {
    return fallback
  }
}

function writeJson(storage: Storage | undefined, key: string, value: unknown): void {
  if (!storage) return
  try {
    storage.setItem(key, JSON.stringify(value))
  } catch {
    // ignore quota / restricted WebView storage errors
  }
}

function getLocal(): Storage | undefined {
  return typeof window !== 'undefined' ? window.localStorage : undefined
}

function getSession(): Storage | undefined {
  return typeof window !== 'undefined' ? window.sessionStorage : undefined
}

// ===== 1. Archived Blackboard / Notes Cards =====

export function loadArchivedNotes(): ArchivedNoteRecord[] {
  return readJson<ArchivedNoteRecord[]>(getLocal(), KEY_ARCHIVED_NOTES, [])
}

export function saveArchivedNote(note: Omit<ArchivedNoteRecord, 'id' | 'createdAt'>): ArchivedNoteRecord[] {
  const existing = loadArchivedNotes()
  const record: ArchivedNoteRecord = {
    ...note,
    id: `note-${Date.now().toString(36)}`,
    createdAt: new Date().toLocaleString('zh-CN', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }),
  }
  const deduped = existing.filter((n) => n.title !== record.title)
  const next = [record, ...deduped].slice(0, 12)
  writeJson(getLocal(), KEY_ARCHIVED_NOTES, next)
  return next
}

export function deleteArchivedNote(id: string): ArchivedNoteRecord[] {
  const next = loadArchivedNotes().filter((n) => n.id !== id)
  writeJson(getLocal(), KEY_ARCHIVED_NOTES, next)
  return next
}

// ===== 2. Study Plan & Exam Countdown =====

function defaultExamDate(): string {
  const d = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000)
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

export function loadStudyPlan(): StudyPlanConfig {
  return readJson<StudyPlanConfig>(getLocal(), KEY_STUDY_PLAN, {
    examName: '高等数学期中 / 期末测验',
    examDate: defaultExamDate(),
    dailyGoal: 5,
    checkedChapters: [],
  })
}

export function saveStudyPlan(plan: StudyPlanConfig): StudyPlanConfig {
  writeJson(getLocal(), KEY_STUDY_PLAN, plan)
  return plan
}

// ===== 3. Physical Lab Experiment Records =====

export function loadLabRecords(): LabExperimentRecord[] {
  return readJson<LabExperimentRecord[]>(getLocal(), KEY_LAB_RECORDS, [])
}

export function saveLabRecord(rec: Omit<LabExperimentRecord, 'id' | 'createdAt'>): LabExperimentRecord[] {
  const record: LabExperimentRecord = {
    ...rec,
    id: `lab-${Date.now().toString(36)}`,
    createdAt: new Date().toLocaleString('zh-CN', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }),
  }
  const next = [record, ...loadLabRecords()].slice(0, 8)
  writeJson(getLocal(), KEY_LAB_RECORDS, next)
  return next
}

// ===== 4. Battle Process History =====

export function loadBattleHistory(): BattleHistoryRecord[] {
  return readJson<BattleHistoryRecord[]>(getLocal(), KEY_BATTLE_HISTORY, [])
}

export function saveBattleHistory(rec: Omit<BattleHistoryRecord, 'id' | 'createdAt'>): BattleHistoryRecord[] {
  const existing = loadBattleHistory().filter((r) => r.battleId !== rec.battleId)
  const record: BattleHistoryRecord = {
    ...rec,
    id: `hist-${Date.now().toString(36)}`,
    createdAt: new Date().toLocaleString('zh-CN', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }),
  }
  const next = [record, ...existing].slice(0, 10)
  writeJson(getLocal(), KEY_BATTLE_HISTORY, next)
  return next
}

// ===== 5. Teacher Session-Only Task Code Cache (NEVER stores X-Teacher-Key!) =====

export function loadSessionTeacherTasks(): TeacherTaskCode[] {
  return readJson<TeacherTaskCode[]>(getSession(), SESSION_TEACHER_TASKS, [])
}

export function saveSessionTeacherTasks(tasks: TeacherTaskCode[]): void {
  writeJson(getSession(), SESSION_TEACHER_TASKS, tasks.slice(0, 16))
}

// ===== 6. Campaign & Story Progress State =====

export function loadStoryProgress(): StoryProgressState {
  return readJson<StoryProgressState>(getLocal(), KEY_STORY_STATE, {
    seenActs: [],
    seenWorldBossIntro: false,
    completedWorldBosses: [],
    homeworkActBonus: {},
  })
}

export function markActSeen(topic: ProblemType): StoryProgressState {
  const cur = loadStoryProgress()
  if (!cur.seenActs.includes(topic)) {
    cur.seenActs = [...cur.seenActs, topic]
    writeJson(getLocal(), KEY_STORY_STATE, cur)
  }
  return cur
}

const ORDERED_CAMPAIGN_TOPICS: ProblemType[] = [
  'derivative',
  'higher_derivative',
  'extrema',
  'inflection',
  'definite_integral',
  'indefinite_integral',
  'limit',
]

export function recordHomeworkStoryContribution(topics: ProblemType[]): StoryProgressState {
  const cur = loadStoryProgress()
  const bonus: Partial<Record<ProblemType, number>> = { ...cur.homeworkActBonus }
  const uniqueTopics = Array.from(new Set(topics))
  let unlockedNewAct = false
  uniqueTopics.forEach((t) => {
    if (!(bonus[t] && (bonus[t] || 0) > 0)) unlockedNewAct = true
    bonus[t] = (bonus[t] || 0) + 1
  })
  // Guarantee every completed homework advances 1 mini-chapter on the 7-act map even on repeated topics
  if (!unlockedNewAct) {
    const nextLocked = ORDERED_CAMPAIGN_TOPICS.find((t) => !(bonus[t] && (bonus[t] || 0) > 0))
    if (nextLocked) {
      bonus[nextLocked] = (bonus[nextLocked] || 0) + 1
    }
  }
  const next: StoryProgressState = {
    ...cur,
    homeworkActBonus: bonus,
    homeworkChaptersCompleted: (cur.homeworkChaptersCompleted || 0) + 1,
  }
  writeJson(getLocal(), KEY_STORY_STATE, next)
  return next
}

export function recordWorldBossCleared(codeOrTitle: string): StoryProgressState {
  const cur = loadStoryProgress()
  const next: StoryProgressState = {
    ...cur,
    seenWorldBossIntro: true,
    completedWorldBosses: [codeOrTitle, ...cur.completedWorldBosses.filter((x) => x !== codeOrTitle)].slice(0, 12),
  }
  writeJson(getLocal(), KEY_STORY_STATE, next)
  return next
}

export function recordContinentUnified(
  endingId?: 'cooperate' | 'local_first' | 'two_logs' | 'own_dawn',
): StoryProgressState {
  const cur = loadStoryProgress()
  const next: StoryProgressState = {
    ...cur,
    continentUnified: true,
    chosenEndingId: endingId || cur.chosenEndingId,
  }
  writeJson(getLocal(), KEY_STORY_STATE, next)
  return next
}

export function saveFrontierDraft(spotId: string, subjectName: string, regionName: string): StoryProgressState {
  const cur = loadStoryProgress()
  const existing = (cur.frontierDrafts || []).filter((d) => d.spotId !== spotId)
  const draft: CustomFrontierDraft = {
    id: `fr-${Date.now().toString(36)}`,
    spotId,
    subjectName: subjectName.trim().slice(0, 12),
    regionName: regionName.trim().slice(0, 16),
    createdAt: new Date().toLocaleString('zh-CN', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }),
  }
  const next: StoryProgressState = {
    ...cur,
    frontierDrafts: [draft, ...existing].slice(0, 6),
  }
  writeJson(getLocal(), KEY_STORY_STATE, next)
  return next
}

export function markPrologueSeen(): StoryProgressState {
  const cur = loadStoryProgress()
  const next: StoryProgressState = { ...cur, prologueSeen: true }
  writeJson(getLocal(), KEY_STORY_STATE, next)
  return next
}

export function markBattleEpilogueSeen(battleId: string): StoryProgressState {
  const cur = loadStoryProgress()
  const existing = cur.seenEpilogueBattleIds || []
  const next: StoryProgressState = {
    ...cur,
    seenEpilogueBattleIds: [battleId, ...existing.filter((id) => id !== battleId)].slice(0, 30),
  }
  writeJson(getLocal(), KEY_STORY_STATE, next)
  return next
}

export function loadCrossSubjectLabs(): CrossSubjectLabRecord[] {
  return readJson<CrossSubjectLabRecord[]>(getLocal(), KEY_CROSS_LABS, [])
}

export function saveCrossSubjectLab(
  rec: Omit<CrossSubjectLabRecord, 'id' | 'createdAt'>,
): CrossSubjectLabRecord[] {
  const existing = loadCrossSubjectLabs().filter((r) => r.worldId !== rec.worldId)
  const record: CrossSubjectLabRecord = {
    ...rec,
    id: `cross-${rec.worldId}-${Date.now().toString(36)}`,
    createdAt: new Date().toLocaleString('zh-CN', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }),
  }
  const next = [record, ...existing].slice(0, 12)
  writeJson(getLocal(), KEY_CROSS_LABS, next)
  return next
}

// ===== 6.5 First-Launch Subject Onboarding & Fog Selection =====

export function gradeStages(): string[] {
  const saved = readJson<string[]>(getLocal(), 'axiom_grade_stages', [])
  return Array.isArray(saved) ? saved.filter(id => typeof id === 'string') : []
}

export function markGradeStage(id: string) {
  writeJson(getLocal(), 'axiom_grade_stages', [...new Set([...gradeStages(), id])])
}

export function loadSubjectPrefs(): SubjectSelectionPrefs {
  const raw = readJson<Partial<SubjectSelectionPrefs>>(getLocal(), KEY_SUBJECT_PREFS, {})
  const selectedWorldIds = Array.isArray(raw.selectedWorldIds)
    ? raw.selectedWorldIds.filter((id): id is string => typeof id === 'string' && ALL_DISCIPLINE_WORLD_IDS.includes(id))
    : DEFAULT_SELECTED_WORLD_IDS
  return {
    grade: typeof raw.grade === 'number' && Number.isInteger(raw.grade) && raw.grade >= 1 && raw.grade <= 13 ? raw.grade : 13,
    hasCompletedOnboarding: Boolean(raw.hasCompletedOnboarding),
    selectedWorldIds: selectedWorldIds.length > 0 ? selectedWorldIds : DEFAULT_SELECTED_WORLD_IDS,
    customSubjectEnabled: Boolean(raw.customSubjectEnabled),
    customSubjectName: typeof raw.customSubjectName === 'string' ? raw.customSubjectName : '',
  }
}

export function saveSubjectPrefs(prefs: SubjectSelectionPrefs): SubjectSelectionPrefs {
  const cleanIds = Array.from(
    new Set(prefs.selectedWorldIds.filter((id) => ALL_DISCIPLINE_WORLD_IDS.includes(id))),
  )
  const cleanCustomName = prefs.customSubjectName.trim().slice(0, 14)
  const next: SubjectSelectionPrefs = {
    grade: prefs.grade ?? 13,
    hasCompletedOnboarding: true,
    selectedWorldIds: cleanIds.length > 0 ? cleanIds : ['axiom'],
    customSubjectEnabled: Boolean(prefs.customSubjectEnabled && cleanCustomName),
    customSubjectName: cleanCustomName,
  }
  writeJson(getLocal(), KEY_SUBJECT_PREFS, next)

  // Link custom "Other" discipline seamlessly into the Uncharted Frontier map anchor!
  if (next.customSubjectEnabled && next.customSubjectName) {
    saveFrontierDraft('frontier-nw', next.customSubjectName, `${next.customSubjectName}远境`)
  }
  return next
}

export function unlockSubjectWorld(worldId: string): SubjectSelectionPrefs {
  const cur = loadSubjectPrefs()
  if (!ALL_DISCIPLINE_WORLD_IDS.includes(worldId)) return cur
  const nextIds = cur.selectedWorldIds.includes(worldId)
    ? cur.selectedWorldIds
    : [...cur.selectedWorldIds, worldId]
  return saveSubjectPrefs({
    ...cur,
    hasCompletedOnboarding: true,
    selectedWorldIds: nextIds,
  })
}

// ===== 7. Clean Judge-Demo Reset (Preserves Theme & Custom Server URL) =====

export function clearLocalLearningCaches(): void {
  const ls = getLocal()
  const ss = getSession()
  ;[
    KEY_ARCHIVED_NOTES,
    KEY_STUDY_PLAN,
    KEY_LAB_RECORDS,
    KEY_BATTLE_HISTORY,
    KEY_STORY_STATE,
    KEY_CROSS_LABS,
    KEY_SUBJECT_PREFS,
    'axiom_grade_stages',
    'axiom_mastery_v1', 'axiom_review_v1',
    'axiom_guide_tour_v1',
    'axiom_intro_seen_v2',
  ].forEach((k) => {
    try {
      ls?.removeItem(k)
    } catch {
      // ignore
    }
  })
  try {
    ss?.removeItem(SESSION_TEACHER_TASKS)
  } catch {
    // ignore
  }
  clearAchievementStore()
  clearExamGoalStore()
  clearReminderStore()
  clearForgedGames()
  clearCoursewareArtifacts()
  clearTeaHouseUserCache()
  clearByoAiConfig()
  void clearAllLocalVideos()
}
