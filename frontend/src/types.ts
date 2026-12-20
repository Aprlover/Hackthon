export type ProblemType =
  | 'derivative'
  | 'higher_derivative'
  | 'extrema'
  | 'inflection'
  | 'definite_integral'
  | 'indefinite_integral'
  | 'limit'
export type BattleMode = 'practice' | 'challenge'
export type SpeedMode = '1x' | '2x' | 'skip'
export type ThemeId = 'obsidian_cyan' | 'black_gold' | 'crimson_flame'
export type EndingType = 'restored' | 'assisted' | 'unresolved'

export interface WorldInfo {
  worldId: string
  subject: string
  name: string
  subtitle: string
  playerRole: string
  gameplay: string
  playable: boolean
  accent: string
  facilities: string[]
}

export interface PresetSummary {
  presetId: string
  title: string
  subtitle: string
  problemCount: number
}

export interface ExtractedProblemInput {
  tempId: string
  problemType: ProblemType | 'unsupported'
  stem: string
  exprSympy: string
  variable: string
  lowerBound?: string | null
  upperBound?: string | null
  llmDifficultyEstimate: number
  openingTaunt: string
  unsupportedReason: string
  aiUnverifiedSolution: string
  standardDisplay?: string
  standardLatex?: string
  sympyVerified?: boolean
}

export interface ExtractImageResponse {
  supportedProblems: ExtractedProblemInput[]
  unsupportedProblems: ExtractedProblemInput[]
  privacyNotice: string
  modelUsed: string
}

export interface SolvedMathStep {
  stepTitle: string
  reasoning: string
  formulaLatex: string
}

export interface SolvedMathProblemItem {
  id: string
  category: string
  stem: string
  stemLatex: string
  keyConcept: string
  finalAnswer: string
  finalAnswerLatex: string
  steps: SolvedMathStep[]
  pitfallWarning: string
  sympyVerified: boolean
  verificationNote: string
  canEnterBattle: boolean
  battleCandidate?: ExtractedProblemInput | null
}

export interface SolveMathImageResponse {
  problems: SolvedMathProblemItem[]
  privacyNotice: string
  modelUsed: string
}

export interface TangentData {
  x0: number
  y0: number
  trueSlope: number
  xMin: number
  xMax: number
  curvePoints: [number, number][]
}

export interface TangentPreview {
  x0: number
  y0: number
  studentSlope: number
  trueSlope: number
  aligned: boolean
  deltaAngleDeg: number
}

export interface ComputedStandardAnswer {
  problemType: ProblemType
  exprSympy: string
  exprLatex: string
  standardDisplay: string
  standardLatex: string
  structured: Record<string, unknown>
  autoHints: string[]
  verifiedBySympy: boolean
  complexityScore: number
}

export interface BattleProblemItem {
  problemId: string
  orderIndex: number
  originalNumber: number
  problemType: ProblemType
  stem: string
  exprSympy: string
  variable: string
  lowerBound?: string | null
  upperBound?: string | null
  estimatedDifficulty: number
  timeLimitSec: number
  pieceName: string
  pieceRole: string
  attackStyle: string
  signatureDeath: string
  openingTaunt: string
  checkmateLine: string
  areaId: string
  mechanicId: 'chess_question' | 'tangent_calibration'
  tangentData?: TangentData | null
  hints: string[]
  hintsUnlocked: number
  status: 'pending' | 'active' | 'solved' | 'skipped'
  repairStatus: string
  wrongAttempts: number
  timeoutCount: number
  viewedAnswer: boolean
  redMark: boolean
  standardAnswer: ComputedStandardAnswer
  aiExplanation: string
  explanationNotice: string
}

export interface StoryMissionItem {
  problemId: string
  areaId: string
  title: string
  brief: string
  openingTaunt: string
}

export interface StoryPack {
  worldId: string
  episodeTitle: string
  opening: string
  missions: StoryMissionItem[]
  endings: Record<EndingType, string>
  source: 'llm' | 'preset_fallback'
}

export interface BattleState {
  trainingCoach?: string | null
  practiceFocus?: import('./utils/mastery').Skill
  battleId: string
  title: string
  sourceType: 'preset' | 'photo_homework' | 'goal_adventure'
  mode: BattleMode
  goalText: string
  hp: number
  maxHp: number
  combo: number
  maxCombo: number
  currentIndex: number
  totalProblems: number
  status: string
  stars?: number | null
  endingType?: EndingType | null
  selectedTheme: ThemeId
  storyPack?: StoryPack | null
  problems: BattleProblemItem[]
  /** Client-only session narrative & World Boss metadata (never breaks backend schema) */
  isWorldBoss?: boolean
  worldBossCode?: string
  campaignActTopic?: ProblemType
  playCutscene?: boolean
}

export interface SettlementData {
  stars: number
  verdict: string
  endingType: EndingType
  endingTitle: string
  endingNarrative: string
  maxCombo: number
  hpRemaining: number
  triggerFullExecution: boolean
  triggerFailureComic: boolean
  missedTopics: string[]
  newlyUnlockedThemes: ThemeId[]
}

export type CombatOutcome =
  | 'perfect_strike'
  | 'parry_riposte'
  | 'near_miss_blocked'
  | 'trap_punish'
  | 'timeout_overrun'

export interface AnimationEvent {
  type: 'white_advance_attack' | 'black_counter' | 'black_timeout_strike' | 'practice_pace_nudge' | 'none'
  combatOutcome?: CombatOutcome
  moveVariant?: string
  attackVariant?: string
  deathVariant?: string
  counterVariant?: string
  timeoutVariant?: string
  comboTier?: number
  isCheckmate?: boolean
  hpRemaining?: number
}

export interface SubmitAnswerResponse {
  correct: boolean
  awaitingConfirmation: boolean
  normalizedStudent: string
  feedbackTitle: string
  feedbackDetail: string
  ruleMistakeHint?: string | null
  aiSuspectedMistake?: string | null
  aiMistakeNotice: string
  hpRemaining: number
  combo: number
  redMarkAdded: boolean
  nextHint?: string | null
  tangentPreview?: TangentPreview | null
  animationEvent: AnimationEvent
  battleCompleted: boolean
  settlement?: SettlementData | null
}

export interface FailureComicPanel {
  panelIndex: number
  caption: string
  speaker: string
  bubble: string
  imageUrl: string
  promptSummary: string
  source: 'ai_generated' | 'preset_fallback'
}

export interface FailureComicPack {
  battleId: string
  status: 'ready' | 'generating' | 'fallback'
  source: 'ai_generated' | 'preset_fallback'
  modelUsed: string
  episodeTitle: string
  panels: FailureComicPanel[]
}

export interface TimeoutResponse {
  hpRemaining: number
  combo: number
  resetTimeSec: number
  unlockedHint?: string | null
  redMarkAdded: boolean
  animationEvent: AnimationEvent
}

export type VerificationStatus = 'not_requested' | 'pending' | 'approved' | 'needs_revision'

export interface WrongNotebookItem {
  reviewReady?: boolean
  exprLatex?: string
  standardLatex?: string
  entryId: string
  battleId: string
  problemType: ProblemType
  stem: string
  exprSympy: string
  standardDisplay: string
  reason: string
  redMark: boolean
  createdAt: string
  teacherVerified?: boolean
  teacherComment?: string
  verificationStatus?: VerificationStatus
}

export interface ProfileSummary {
  totalBattlesCompleted: number
  realHomeworkCompleted: number
  totalProblemsSolved: number
  specimenCabinet: Record<string, number>
  unlockedThemes: ThemeId[]
  selectedTheme: ThemeId
  redMarkCount: number
}

// ===== v4.0 Pedagogical Loop & Track-1 Addon Types =====

export interface TextbookExample {
  questionLatex: string
  questionText: string
  steps: { label: string; latex: string }[]
  answerLatex: string
}

export interface TextbookCard {
  id: string
  topic: ProblemType
  chapterNo: string
  title: string
  subtitle: string
  theoremName: string
  formulaLatex: string
  intuition: string
  diagramCaption: string
  steps: string[]
  workedExample: TextbookExample
  redTrapTitle: string
  redTrapLatex: string
  blackFixTitle: string
  blackFixLatex: string
  goalText: string
}

export interface TeacherAnalyticsByType {
  problemType: ProblemType
  label: string
  accuracy: number
  redMarkCount: number
}

export interface TeacherTopMistake {
  tag: string
  count: number
  ratio: number
}

export interface TeacherAnalytics {
  totalAttempts: number
  activeStudentsMock: number
  activeStudents?: number
  overallAccuracy: number
  byProblemType: TeacherAnalyticsByType[]
  topMistakes: TeacherTopMistake[]
  aiTeachingSuggestion: string
  dataNotice: string
  source?: 'backend' | 'demo_fallback'
}

export interface SchoolClass {
  classCode: string
  name: string
  members: number
}

export interface AssignmentInbox {
  classes: Pick<SchoolClass, 'classCode' | 'name'>[]
  tasks: {
    taskCode: string
    title: string
    className: string
    teacherNote: string
    count: number
    started: number
    solved: number
  }[]
}

export interface AssignmentStats {
  taskCode: string
  total: number
  started: number
  completed: number
  questions: {
    number: number
    stem: string
    problemType: ProblemType
    answered: number
    unanswered: number
    wrong: number
    corrected: number
    errorRate: number | null
  }[]
}

export interface TeacherTaskCode {
  className?: string | null
  delivered?: number
  taskCode: string
  title: string
  problemTypes: ProblemType[]
  count: number
  mode: BattleMode
  teacherNote: string
  createdAt: string
}

export interface VerifyQueueItem {
  entryId: string
  stem: string
  problemType: ProblemType
  standardDisplay: string
  studentQuestion: string
  status: 'pending' | 'approved' | 'needs_revision' | 'verified'
  teacherVerified?: boolean
  teacherComment?: string
  requestedAt?: string
  reviewedAt?: string | null
  updatedAt?: string
}

export interface MicroLectureScene {
  durationSec: number
  heading: string
  latex: string
  narration: string
  callout?: string
}

export interface MicroLectureItem {
  videoId: string
  title: string
  topic: ProblemType
  sourceType: 'upload' | 'link' | 'ai_storyboard'
  videoUrl?: string
  teacherVerified: boolean
  scenes?: MicroLectureScene[]
  hideMathDiagram?: boolean
  notice?: string
  updatedAt?: string
}

export interface ExtractedNotePoint {
  heading: string
  formulaLatex: string
  summary: string
  commonTrap: string
}

export interface ExtractNotesResponse {
  title: string
  keyPoints: ExtractedNotePoint[]
  suggestedProblems: ExtractedProblemInput[]
  notice: string
  source?: 'backend' | 'demo_fallback'
}
