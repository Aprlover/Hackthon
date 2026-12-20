import { QuickTrial, MasteryPanel } from './MasteryPanel'
import {
  Activity,
  ArrowLeft,
  ArrowUpRight,
  Award,
  Bell,
  BookMarked,
  BookOpen,
  Calendar,
  Camera,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clapperboard,
  Coffee,
  Compass,
  Cpu,
  Download,
  FileUp,
  Gamepad2,
  Globe2,
  GraduationCap,
  History,
  KeyRound,
  MessageSquarePlus,
  Moon,
  Play,
  Printer,
  RotateCcw,
  ScanLine,
  Server,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Sun,
  Swords,
  User,
  X,
} from 'lucide-react'
import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { api, getApiBaseUrl } from '../api'
import { animateTabEntrance } from '../utils/animeMotion'
import { useBackHandler } from '../utils/backNavigation'
import { getInstalledAppVersion, triggerManualUpdateCheck } from '../utils/appUpdater'
import { AXIOMVERSE_DOMAINS, getDomainById, type DomainMapNode } from '../data/axiomverseDomains'
import { AXIOM_CAMPAIGN_ACTS, type UnchartedFrontierSpot } from '../data/storyScripts'
import {
  FINALE_CINEMA_SCRIPT,
  PROLOGUE_CINEMA_SCRIPT,
  VN_FINALE_BOUNDARY_REUNION,
  VN_MID_TOWER_CONFRONTATION,
  VN_PROLOGUE_BRIDGE,
  buildPostBattleRepairVNScene,
  type TheaterEpisodeKind,
  type VNSceneScript,
} from '../data/visualNovelScripts'
import type {
  BattleMode,
  BattleState,
  PresetSummary,
  ProblemType,
  ProfileSummary,
  WorldInfo,
  WrongNotebookItem,
} from '../types'
import { ReviewPrompt, ReviewModal } from './ReviewModal'
import {
  exportStudyGuideMarkdown,
  getMemoryRetention,
  openPrintableA4Guide,
} from '../utils/studyExport'
import { useAppTheme } from '../utils/theme'
import {
  clearLocalLearningCaches,
  loadBattleHistory,
  loadCrossSubjectLabs,
  loadLabRecords,
  loadStoryProgress,
  loadSubjectPrefs,
  markBattleEpilogueSeen,
  markPrologueSeen,
  recordContinentUnified,
  saveFrontierDraft,
  saveSubjectPrefs,
  unlockSubjectWorld,
  type MiniGameWorldId,
} from '../utils/v5LearningStore'
import { gameSfx } from '../utils/miniGameAudio'
import { exportPersonalDiagnosisReport } from '../utils/learningReportExport'
import {
  ACHIEVEMENT_CATALOG,
  getEquippedTitleMeta,
  getUnlockedAchievements,
  syncComputedAchievements,
} from '../utils/achievementStore'
import {
  clearByoAiConfig,
  loadByoAiConfig,
  saveByoAiConfig,
  type ByoAiConfig,
} from '../utils/aiClientConfig'
import {
  getCheckInSummary,
  getNearestUpcomingExam,
  loadExamGoals,
} from '../utils/examGoalStore'
import { loadForgedGames, type ForgedGameItem } from '../utils/gameForgeStore'
import { buildActiveReminders, checkDueDailyStudyReminder, loadReminderSettings } from '../utils/reminderStore'
import { loadTeaHousePosts } from '../utils/teahouseStore'
import { AchievementToast } from './achievements/AchievementToast'
import { AchievementWallCard } from './achievements/AchievementWallCard'
import { StudentInbox, useAssignmentInbox } from './ClassAssignments'
import { AnimatedModal } from './AnimatedModal'
import { CinemaAnimationOverlay } from './CinemaAnimationOverlay'
import { ComplianceAboutModal } from './ComplianceAboutModal'
import { ContinentReunionModal } from './ContinentReunionModal'
import { ARCADE_META } from '../data/arcadeMeta'
import { DomainMapCanvas } from './DomainMapCanvas'
import { DomainNodeDetailModal, WorldSwitcherModal } from './DomainModals'
import { EbbinghausCurveCard } from './EbbinghausCurveCard'
import { GalgameNovelOverlay } from './GalgameNovelOverlay'
import { HomeworkUploadModal } from './HomeworkUploadModal'

import { MicroTextbookContent } from './MicroTextbookContent'
import { MotionCalculusLabModal } from './MotionCalculusLabModal'
import { OnboardingTourModal, hasSeenOnboardingTour } from './OnboardingTourModal'
import { PrologueInvitationModal } from './PrologueInvitationModal'
import { RubberBandViewport } from './RubberBandViewport'
import { ShatteredContinentMap } from './ShatteredContinentMap'
import { StoryTheaterModal } from './StoryTheaterModal'
import { StudyPlanView } from './StudyPlanView'
import { grades, routes } from '../utils/gradePractice'
import { gradeStages, markGradeStage } from '../utils/v5LearningStore'
import { GradeBattle } from './GradeBattle'
import { SubjectSelectionModal } from './SubjectSelectionModal'
import { TeaHouseView } from './TeaHouseView'
import { TeacherDashboardModal } from './TeacherDashboardModal'

const CoursewareStudioModal = lazy(() =>
  import('./courseware/CoursewareStudioModal').then((m) => ({ default: m.CoursewareStudioModal })),
)
const DisciplineArcadeModal = lazy(() =>
  import('./DisciplineArcadeModal').then((m) => ({ default: m.DisciplineArcadeModal })),
)
const ReminderCenterModal = lazy(() =>
  import('./reminders/ReminderCenterModal').then((m) => ({ default: m.ReminderCenterModal })),
)
const WorkshopPreviewModal = lazy(() =>
  import('./WorkshopPreviewModal').then((m) => ({ default: m.WorkshopPreviewModal })),
)

interface Props {
  worlds: WorldInfo[]
  presets: PresetSummary[]
  profile: ProfileSummary | null
  openLibrary?: boolean
  wrongNotebook: WrongNotebookItem[]
  apiHealth?: {
    visionConfigured: boolean
    visionModel: string
    imageGenConfigured?: boolean
    imageModel?: string
  } | null
  lastExitedBattleId?: string | null
  onConsumedBattleEpilogue?: () => void
  onStartBattle: (battle: BattleState) => void
  onRefreshData: () => void
}

type MainTab = 'map' | 'teahouse' | 'library' | 'profile'
type MapViewLevel = 'atlas' | 'domain'
type LibrarySubTab = 'mistakes' | 'textbook' | 'plan'
type ProfileSubTab = 'overview' | 'honors' | 'settings'

const GOAL_TYPES: { id: ProblemType; label: string; shortLabel: string }[] = [
  { id: 'derivative', label: '一阶求导', shortLabel: '求导' },
  { id: 'higher_derivative', label: '高阶导数', shortLabel: '高阶导' },
  { id: 'extrema', label: '单调极值', shortLabel: '极值' },
  { id: 'inflection', label: '凹凸拐点', shortLabel: '拐点' },
  { id: 'definite_integral', label: '定积分', shortLabel: '定积分' },
  { id: 'indefinite_integral', label: '不定积分', shortLabel: '不定积分' },
  { id: 'limit', label: '极限计算', shortLabel: '极限' },
]

const TAB_META: { id: MainTab; label: string; headerTitle: string; icon: typeof Compass }[] = [
  { id: 'map', label: '裂陆', headerTitle: '万象裂陆', icon: Compass },
  { id: 'library', label: '典籍', headerTitle: '公理典籍', icon: BookMarked },
  { id: 'teahouse', label: '茶馆', headerTitle: '弈理茶馆', icon: Coffee },
  { id: 'profile', label: '档案', headerTitle: '校准师档案', icon: User },
]

export function WorldMapView({
  openLibrary,
  worlds: _worlds,
  presets,
  profile,
  wrongNotebook,
  apiHealth,
  lastExitedBattleId,
  onConsumedBattleEpilogue,
  onStartBattle,
  onRefreshData,
}: Props) {
  void _worlds
  const { theme, toggleTheme } = useAppTheme()
  const isDark = theme === 'dark'
  const [activeTab, setActiveTab] = useState<MainTab>(openLibrary ? 'library' : 'map')
  useEffect(() => {
    if (openLibrary) {
      setActiveTab('library')
      setLibrarySub('mistakes')
    }
  }, [openLibrary])
  const [mapViewLevel, setMapViewLevel] = useState<MapViewLevel>('atlas')
  const [activeWorldId, setActiveWorldId] = useState<string>('axiom')
  const [librarySub, setLibrarySub] = useState<LibrarySubTab>('mistakes')
  const [profileSub, setProfileSub] = useState<ProfileSubTab>('overview')
  const [showPrologueInvite, setShowPrologueInvite] = useState(false)
  const [showOnboardingTour, setShowOnboardingTour] = useState(false)
  const [mistakeFilter, setMistakeFilter] = useState<'active' | 'cleared'>('active')
  const [textbookTopic, setTextbookTopic] = useState<ProblemType>('derivative')
  const tabViewportRef = useRef<HTMLDivElement | null>(null)

  const [showWorldSwitcher, setShowWorldSwitcher] = useState(false)
  const [showWorkshop, setShowWorkshop] = useState(false)
  const [forgeTopicDraft, setForgeTopicDraft] = useState<{
    topicPrompt: string
    worldId?: string
    subject?: string
    seedKeywords?: string[]
  } | null>(null)
  const [forgePlayGame, setForgePlayGame] = useState<ForgedGameItem | null>(null)
  const [showCoursewareStudio, setShowCoursewareStudio] = useState(false)
  const [showReminderCenter, setShowReminderCenter] = useState(false)
  const [inAppBanner, setInAppBanner] = useState<{ title: string; body: string } | null>(null)
  const [activeFrontierSpot, setActiveFrontierSpot] = useState<UnchartedFrontierSpot | null>(null)
  const [showReunionModal, setShowReunionModal] = useState(false)
  const [showTheaterModal, setShowTheaterModal] = useState(false)
  const [activeCinema, setActiveCinema] = useState<'prologue' | 'finale' | null>(null)
  const [activeVnId, setActiveVnId] = useState<'vn-prologue' | 'vn-mid' | 'vn-finale' | null>(null)
  const [postBattleEpilogue, setPostBattleEpilogue] = useState<{
    scene: VNSceneScript
    triggersFinale: boolean
  } | null>(null)
  const [prologueRibbonDismissed, setPrologueRibbonDismissed] = useState(false)
  const [theaterSequenceMode, setTheaterSequenceMode] = useState(false)
  const [selectedMapNode, setSelectedMapNode] = useState<DomainMapNode | null>(null)
  const [selectedMapNodeNonce, setSelectedMapNodeNonce] = useState(0)
  const [schoolNode, setSchoolNode] = useState<DomainMapNode | null>(null)
  const [showQuickPractice, setShowQuickPractice] = useState(false)
  const [showRaidModal, setShowRaidModal] = useState(false)
  const inbox = useAssignmentInbox(showRaidModal)

  const [showUpload, setShowUpload] = useState(false)
  const [showMotionLab, setShowMotionLab] = useState(false)
  const [activeArcadeWorld, setActiveArcadeWorld] = useState<MiniGameWorldId | null>(null)
  const [showSubjectEditor, setShowSubjectEditor] = useState(false)
  const [introCompleted, setIntroCompleted] = useState(false)
  const [showTeacher, setShowTeacher] = useState(false)
  const [showCompliance, setShowCompliance] = useState(false)
  const [pendingQrJoinCode, setPendingQrJoinCode] = useState<string | null>(null)
  const [cacheVersion, setCacheVersion] = useState(0)

  // Study workbench state
  const [goalText, setGoalText] = useState('链式法则与极值判断')
  const [selectedTypes, setSelectedTypes] = useState<ProblemType[]>(['derivative', 'extrema'])
  const [minutes, setMinutes] = useState(15)
  const [mode, setMode] = useState<BattleMode>('challenge')
  const [taskCodeInput, setTaskCodeInput] = useState('')
  const [joiningTask, setJoiningTask] = useState(false)
  const [loading, setLoading] = useState(false)
  const [err, setErr] = useState<string | null>(null)

  // Library (mistakes + verify + interactive Ebbinghaus curve selection) state
  const [reviewItem, setReviewItem] = useState<WrongNotebookItem | null>(null)
  const [selectedMistakeId, setSelectedMistakeId] = useState<string | null>(null)
  const [askingVerifyId, setAskingVerifyId] = useState<string | null>(null)
  const [verifyQuestionDraft, setVerifyQuestionDraft] = useState('')
  const [submittingVerifyId, setSubmittingVerifyId] = useState<string | null>(null)
  const [libraryToast, setLibraryToast] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null)

  // Profile server config & optional BYO AI config state
  const [showServerConfig, setShowServerConfig] = useState(false)
  const [showByoAiConfig, setShowByoAiConfig] = useState(false)
  const [byoAiDraft, setByoAiDraft] = useState<ByoAiConfig>(() => loadByoAiConfig())
  const [apiBaseDraft, setApiBaseDraft] = useState(() => getApiBaseUrl())
  const [appVerLabel, setAppVerLabel] = useState('v5.2.0')
  const [profileToast, setProfileToast] = useState<string | null>(null)
  const hasHydratedAchievementsRef = useRef(false)

  useEffect(() => {
    void getInstalledAppVersion().then((v) => {
      setAppVerLabel(`v${v.versionName} (Build #${v.versionCode})`)
    })
  }, [])

  // Smooth Anime.js cross-fade entrance whenever switching primary or secondary tabs
  useEffect(() => {
    return animateTabEntrance(tabViewportRef.current)
  }, [activeTab, librarySub, profileSub, mapViewLevel])

  // Step-by-step mobile swipe-back navigation: non-map tab -> map tab; Level 2 domain map -> Level 1 atlas
  useBackHandler(activeTab !== 'map', () => {
    setActiveTab('map')
    return true
  })
  useBackHandler(activeTab === 'map' && mapViewLevel === 'domain', () => {
    setMapViewLevel('atlas')
    return true
  })

  // Parse ?join=XXXXXX scanned from Teacher's World Boss QR projection!
  useEffect(() => {
    if (typeof window === 'undefined') return
    const params = new URLSearchParams(window.location.search)
    const join = (params.get('join') || '').trim()
    if (/^\d{6}$/.test(join)) {
      setTaskCodeInput(join)
      setPendingQrJoinCode(join)
      setActiveTab('map')
      setActiveWorldId('axiom')
      // Keep the invitation through refresh. The gateway protects the bare site root.
    }
  }, [])

  const toggleType = (id: ProblemType) => {
    setSelectedTypes((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]))
  }

  const handleGoalStart = async () => {
    setLoading(true)
    setErr(null)
    try {
      const battle = await api.startGoalAdventure({
        goalText: goalText.trim() || '高数综合专项训练',
        selectedTypes,
        availableMinutes: minutes,
        mode,
      })
      onStartBattle(battle)
    } catch (e) {
      setErr(e instanceof Error ? e.message : '启动专项练习失败')
    } finally {
      setLoading(false)
    }
  }

  const handlePresetStart = async (presetId: string) => {
    setLoading(true)
    setErr(null)
    try {
      const battle = await api.startPreset(presetId, mode)
      onStartBattle(battle)
    } catch (e) {
      setErr(e instanceof Error ? e.message : '启动示范局失败')
    } finally {
      setLoading(false)
    }
  }

  const handleJoinTaskCode = async (overrideCode?: string) => {
    const code = (overrideCode ?? taskCodeInput).replace(/\s+/g, '')
    if (!/^\d{6}$/.test(code)) {
      setErr('请输入教师发布的 6 位数字课堂口令')
      return
    }
    setJoiningTask(true)
    setErr(null)
    try {
      const battle = await api.startTeacherTask(code)
      setPendingQrJoinCode(null)
      onStartBattle({
        ...battle,
        isWorldBoss: true,
        worldBossCode: code,
        playCutscene: true,
      })
    } catch (e) {
      setErr(e instanceof Error ? e.message : '无法加入该挑战口令')
    } finally {
      setJoiningTask(false)
    }
  }

  const handleStartCampaignAct = async (topic: ProblemType, actTitle: string) => {
    setLoading(true)
    setErr(null)
    try {
      const battle = await api.startGoalAdventure({
        goalText: actTitle,
        selectedTypes: [topic],
        availableMinutes: 15,
        mode,
      })
      onStartBattle({
        ...battle,
        campaignActTopic: topic,
        playCutscene: true,
      })
    } catch (e) {
      setErr(e instanceof Error ? e.message : '启动主线章节失败')
    } finally {
      setLoading(false)
    }
  }

  const handleSaveServerBase = async () => {
    try {
      const clean = apiBaseDraft.trim().replace(/\/+$/, '')
      if (clean && !/^https?:\/\//i.test(clean)) {
        setProfileToast('地址请以 http:// 或 https:// 开头，例如 https://your-domain.com')
        return
      }
      if (clean) window.localStorage.setItem('axiom_api_base', clean)
      else window.localStorage.removeItem('axiom_api_base')
      setProfileToast(clean ? `正在检测连通性：${clean}...` : '已恢复默认内置地址，正在检测连通性...')
      const health = await api.health()
      setProfileToast(
        `✅ 连通成功${health.version ? ` (v${health.version})` : ''} · ${health.sympyReady ? 'SymPy 已就绪' : '后端在线'}`,
      )
      onRefreshData()
    } catch {
      setProfileToast('⚠️ 已保存地址但暂未连上：请确认后端已启动，且手机与服务处于可访问网络')
    }
  }

  const activeRedMarks = wrongNotebook.filter((w) => w.redMark)
  const clearedMistakes = wrongNotebook.filter((w) => !w.redMark)
  const urgentRedMarks = activeRedMarks.filter((w, idx) => getMemoryRetention(w, idx).retentionPct < 60)
  const visibleMistakes = mistakeFilter === 'active' ? activeRedMarks : clearedMistakes
  const solvedCount = profile?.totalProblemsSolved ?? 0
  const masteryPct = Math.min(100, Math.round((solvedCount / Math.max(12, solvedCount + activeRedMarks.length)) * 100))
  const currentTabMeta = TAB_META.find((t) => t.id === activeTab) || TAB_META[0]
  const storyProgress = (() => {
    void cacheVersion
    return loadStoryProgress()
  })()
  const battleHistory = (() => {
    void cacheVersion
    return loadBattleHistory()
  })()
  const labRecords = (() => {
    void cacheVersion
    return loadLabRecords()
  })()
  const crossLabs = (() => {
    void cacheVersion
    return loadCrossSubjectLabs()
  })()
  const subjectPrefs = (() => {
    void cacheVersion
    return loadSubjectPrefs()
  })()
  const examGoals = (() => {
    void cacheVersion
    return loadExamGoals()
  })()
  const nearestExam = getNearestUpcomingExam(examGoals)
  const activeReminders = (() => {
    void cacheVersion
    return buildActiveReminders(examGoals, wrongNotebook, loadReminderSettings())
  })()
  const unreadReminderCount = activeReminders.filter((r) => r.unread).length
  const equippedTitleMeta = (() => {
    void cacheVersion
    return getEquippedTitleMeta()
  })()

  const grade = 13
  const route = routes[grade - 1]
  const passed = gradeStages().filter(id => id.startsWith('math-' + grade + '-'))
  const clearedNodeIds = route ? passed : AXIOM_CAMPAIGN_ACTS.filter(
    (act) => (profile?.specimenCabinet?.[act.topic] || 0) > 0 || (storyProgress.homeworkActBonus[act.topic] || 0) > 0,
  ).map((act) => `axiom-${act.topic}`)
  const repairedActsCount = clearedNodeIds.length
  const cityRepairPct = Math.round((repairedActsCount / AXIOM_CAMPAIGN_ACTS.length) * 100)
  // Trigger crisp 2-line post-battle Galgame repair epilogue immediately after winning a study battle!
  useEffect(() => {
    if (!lastExitedBattleId) return
    const history = loadBattleHistory()
    const rec = history.find((h) => h.battleId === lastExitedBattleId)
    const st = loadStoryProgress()
    if (rec && rec.stars >= 1 && !(st.seenEpilogueBattleIds || []).includes(rec.battleId)) {
      markBattleEpilogueSeen(rec.battleId)
      const triggersFinale = cityRepairPct >= 100 && !st.continentUnified
      setPostBattleEpilogue({
        scene: buildPostBattleRepairVNScene(rec, cityRepairPct, repairedActsCount, triggersFinale),
        triggersFinale,
      })
      setCacheVersion((v) => v + 1)
    }
    onConsumedBattleEpilogue?.()
  }, [lastExitedBattleId, onConsumedBattleEpilogue, cityRepairPct, repairedActsCount])

  // Active daily study reminder ticker (fires at most once per local calendar day when dailyTime arrives!)
  useEffect(() => {
    const tick = () => {
      const due = checkDueDailyStudyReminder()
      if (due) {
        setInAppBanner({ title: due.title, body: due.body })
        if (due.soundEnabled) gameSfx.playStepClear()
        setCacheVersion((v) => v + 1)
      }
    }
    const initTimer = window.setTimeout(tick, 3500)
    const id = window.setInterval(tick, 60000)
    return () => {
      window.clearTimeout(initTimer)
      window.clearInterval(id)
    }
  }, [])

  const suppressAchievementToast =
    !!schoolNode ||
    !subjectPrefs.hasCompletedOnboarding ||
    showPrologueInvite ||
    showOnboardingTour ||
    showSubjectEditor ||
    showUpload ||
    showWorkshop ||
    showCoursewareStudio ||
    showTeacher ||
    showMotionLab ||
    showReminderCenter ||
    showReunionModal ||
    showTheaterModal ||
    Boolean(activeArcadeWorld) ||
    Boolean(activeCinema) ||
    Boolean(activeVnId) ||
    Boolean(postBattleEpilogue)

  // Sync cross-module computed achievements whenever profile, wrong notebook, or local cache changes.
  // Hydrate initial backend baseline silently (zero historical badge toast storm on page load/reset!).
  useEffect(() => {
    const checkIn = getCheckInSummary()
    const forgedCount = loadForgedGames().length
    const bookmarkedCount = loadTeaHousePosts().filter((p) => p.bookmarkedByMe).length
    const userSubmittedGoals = examGoals.filter((g) => g.id !== 'goal-default-math')
    const distinctGoalSubjects = new Set(examGoals.map((g) => g.subject)).size
    const isInitialBaselineSync = !hasHydratedAchievementsRef.current
    if (profile !== null) {
      hasHydratedAchievementsRef.current = true
    }
    syncComputedAchievements(
      {
        solvedProblems: solvedCount,
        repairedMathActs: repairedActsCount,
        clearedMistakes: clearedMistakes.length,
        clearedCrossWorlds: crossLabs.length,
        physicsLabCount: labRecords.length,
        continentUnified: Boolean(storyProgress.continentUnified),
        examGoalCount: userSubmittedGoals.length > 0 ? Math.max(1, distinctGoalSubjects) : 0,
        checkInStreak: checkIn.currentStreak,
        forgedGameCount: forgedCount,
        bookmarkedPostsCount: bookmarkedCount,
      },
      { silent: isInitialBaselineSync || suppressAchievementToast },
    )
  }, [
    profile,
    solvedCount,
    repairedActsCount,
    clearedMistakes.length,
    crossLabs.length,
    labRecords.length,
    storyProgress.continentUnified,
    examGoals,
    cacheVersion,
    suppressAchievementToast,
  ])

  const baseDomain = getDomainById(activeWorldId)
  const activeDomain = route && baseDomain.worldId === 'axiom' ? {
    ...baseDomain,
    heroQuote: grades[grade - 1] + ' · 一步一步解题，点亮七座塔。',
    nodes: baseDomain.nodes.map((n,i) => ({
      ...n, id: 'math-' + grade + '-' + i, name: route[i], subtitle: grades[grade - 1],
      mathTopic: undefined, schoolStage: true, bossOrHazard: '谬误投影 · 第 ' + (i+1) + ' 关',
      loreSnippet: '汐在塔中发现了三道关于「' + route[i] + '」的谜题。解开它们，让星灯重新亮起。',
      mechanicPreview: '答对三道题即可修复。练习可反复尝试，挑战有三点生命。',
    })),
  } : baseDomain
  const isActiveWorldShrouded = !subjectPrefs.selectedWorldIds.includes(activeDomain.worldId)
  const activeChapterIndex = Math.max(0, AXIOMVERSE_DOMAINS.findIndex((d) => d.worldId === activeDomain.worldId))
  const chapterCnNames = ['一', '二', '三', '四', '五', '六', '七', '八', '九']
  const activeChapterCn = chapterCnNames[activeChapterIndex] || String(activeChapterIndex + 1)
  const clearedCrossSet = new Set(crossLabs.map((c) => c.worldId))
  const restorationByWorld: Record<string, number> = {
    axiom: cityRepairPct,
    entropy: clearedCrossSet.has('entropy')
      ? 100
      : labRecords.length > 0
        ? Math.min(100, 35 + labRecords.length * 25)
        : 20,
    elementia: clearedCrossSet.has('elementia') ? 100 : 20,
    cybermatrix: clearedCrossSet.has('cybermatrix') ? 100 : 20,
    babel: clearedCrossSet.has('babel') ? 100 : 20,
    chronos: clearedCrossSet.has('chronos') ? 100 : 20,
    eden: clearedCrossSet.has('eden') ? 100 : 20,
    terra: clearedCrossSet.has('terra') ? 100 : 20,
    ark: clearedCrossSet.has('ark') ? 100 : 20,
  }
  const activeWorldPct = restorationByWorld[activeDomain.worldId] ?? 0
  const continentUnified = Boolean(storyProgress.continentUnified)
  const tenthLetterCount = Math.min(
    10,
    repairedActsCount +
      (labRecords.length > 0 ? 1 : 0) +
      Math.min(5, clearedCrossSet.size) +
      Math.min(2, storyProgress.completedWorldBosses.length),
  )
  const isMapImmersive = activeTab === 'map'
  const isAtlasFullBleed = activeTab === 'map' && mapViewLevel === 'atlas'
  const recommendedNodeId =
    activeDomain.worldId === 'axiom'
      ? activeDomain.nodes.find((n) => !clearedNodeIds.includes(n.id))?.id || activeDomain.nodes[0]?.id
      : activeDomain.worldId === 'entropy'
        ? activeDomain.nodes[0]?.id
        : undefined

  return (
    <RubberBandViewport>
        {/* Unified Celestial Obsidian Shell across ALL 4 Tabs (Zero White-to-Dark Flash!) */}
      <div
        className={`${isMapImmersive ? 'rift-page' : ''} h-full md:h-auto max-w-[960px] w-full mx-auto flex flex-col justify-between md:min-h-screen relative ${
          isAtlasFullBleed
            ? 'px-0 md:px-6 pt-0 md:py-5'
            : 'px-3.5 md:px-6 pt-2 md:py-5 safe-top'
        }`}
      >
        {/* Top App Header: Transparent Floating on Mobile Full-Bleed Map, Unified Celestial Bar Elsewhere */}
        <header
          className={`shrink-0 flex items-center justify-between gap-1.5 ${
            isAtlasFullBleed
              ? 'absolute md:static top-0 inset-x-0 z-30 px-3.5 md:px-0 pt-2 md:pt-0 pb-2 md:pb-3.5 md:border-b md:border-[var(--border-subtle)] bg-gradient-to-b from-[#040a14]/90 via-[#040a14]/52 to-transparent md:bg-none safe-top'
              : 'pb-2.5 md:pb-3.5 border-b border-[var(--border-subtle)]'
          }`}
        >
          <div className="flex items-center gap-1.5 min-w-0">
            {activeTab === 'map' && mapViewLevel === 'domain' ? (
              <>
                <button
                  type="button"
                  onClick={() => setMapViewLevel('atlas')}
                  className="h-8 px-2.5 rounded-[10px] ui-surface-interactive flex items-center gap-1 text-xs font-bold ui-text-primary cursor-pointer shrink-0 whitespace-nowrap"
                  title="返回万象裂陆全屏地图" aria-label="返回万象裂陆全屏地图"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span className="hidden min-[420px]:inline">裂陆</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowWorldSwitcher(true)}
                  className="h-8 px-0.5 sm:px-2 rounded-[10px] hover:bg-[var(--bg-elevated)] flex items-center gap-1 min-w-0 cursor-pointer transition"
                  title="切换九界领域"
                >
                  <span
                    className="hidden min-[420px]:block w-2 h-2 rounded-full shrink-0"
                    style={{ background: activeDomain.accent }}
                  />
                  <span className="text-[13px] font-bold font-display ui-text-primary truncate max-w-[116px] sm:max-w-[170px]">
                    {activeDomain.subject}<span className="hidden sm:inline">·{activeDomain.name}</span>
                  </span>
                  <ChevronDown className="w-3 h-3 ui-text-muted shrink-0" />
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => {
                  if (activeTab === 'map') setShowWorldSwitcher(true)
                }}
                className={`flex items-center gap-1.5 min-w-0 px-1.5 py-1 -ml-1 rounded-[10px] transition group ${
                  activeTab === 'map' ? 'hover:bg-white/10 cursor-pointer' : 'cursor-default'
                }`}
                title={activeTab === 'map' ? '点击快速切换九界章节' : currentTabMeta.headerTitle}
              >
                <div
                  className="w-7 h-7 rounded-[9px] flex items-center justify-center shrink-0 shadow-xs"
                  style={{ background: 'linear-gradient(135deg, #12c4d6 0%, #0a8a9c 100%)', color: '#ffffff' }}
                >
                  <Globe2 className="w-3.5 h-3.5" strokeWidth={2.1} />
                </div>
                <span
                  className={`text-[15px] sm:text-[16px] md:text-[17px] font-bold font-display whitespace-nowrap ${
                    isAtlasFullBleed ? 'text-white md:text-[var(--text-primary)]' : 'ui-text-primary'
                  }`}
                >
                  {activeTab === 'map' && continentUnified ? '万象大陆' : currentTabMeta.headerTitle}
                </span>
                {activeTab === 'map' && (
                  <ChevronDown
                    className={`w-3.5 h-3.5 shrink-0 ${
                      isAtlasFullBleed
                        ? 'text-slate-300 group-hover:text-white md:text-[var(--text-muted)] md:group-hover:text-[var(--text-primary)]'
                        : 'ui-text-muted group-hover:ui-text-primary'
                    }`}
                  />
                )}
              </button>
            )}
          </div>

          {/* Desktop 4-Tab Segmented Navigation (Mirrors Mobile Bottom Bar 1:1) */}
          <nav
            className="hidden md:flex items-center gap-1 p-1 rounded-[11px] border border-[var(--border-subtle)]"
            style={{ background: 'var(--bg-elevated)' }}
          >
            {TAB_META.map((t) => {
              const Icon = t.icon
              const active = activeTab === t.id
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => {
                    setActiveTab(t.id)
                    setErr(null)
                    if (t.id === 'library') onRefreshData()
                  }}
                  className={`px-3.5 py-1.5 rounded-[8px] text-xs font-medium flex items-center gap-1.5 cursor-pointer transition whitespace-nowrap ${
                    active ? 'ui-pill-active' : 'ui-text-secondary hover:ui-text-primary'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" strokeWidth={1.9} />
                  <span>{t.label}</span>
                  {t.id === 'library' && activeRedMarks.length > 0 && (
                    <span
                      className="w-2 h-2 rotate-45 shrink-0"
                      title={`${activeRedMarks.length} 张待重燃的公理残页`}
                      style={{ background: 'var(--relic)' }}
                    />
                  )}
                </button>
              )
            })}
          </nav>

          {/* Right: Compact 3-Pill Strip on Continent Map (剧情 / 教师 / 拓荒 — fits 390px cleanly!) */}
          <div className="flex items-center gap-1 shrink-0">
            {activeTab === 'map' && (
              <>
                <button
                  type="button"
                  onClick={() => setShowTheaterModal(true)}
                  className={`h-8 px-1.5 sm:px-2 rounded-[9px] border flex items-center gap-1 text-[11px] font-semibold cursor-pointer shrink-0 whitespace-nowrap transition active:scale-95 ${
                    isAtlasFullBleed && isDark
                      ? 'bg-[#19150b]/80 border-[#e6c36a]/40 text-[#fef3c7] backdrop-blur-md hover:border-[#e6c36a]'
                      : isAtlasFullBleed
                        ? 'bg-[#19150b]/80 border-[#e6c36a]/40 text-[#fef3c7] backdrop-blur-md md:bg-[var(--bg-surface)] md:border-[var(--codex-line)] md:text-[var(--text-primary)] md:hover:border-[var(--relic)]'
                        : 'border-[var(--codex-line)] ui-surface-interactive ui-text-primary hover:border-[var(--relic)]'
                  }`}
                  title="万象剧情放映厅 · 序章动画 / 角色剧情 / 结局动画"
                >
                  <Clapperboard className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--relic)' }} />
                  <span>剧情</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowTeacher(true)}
                  className={`h-8 px-1.5 sm:px-2 rounded-[9px] border flex items-center gap-1 text-[11px] font-semibold cursor-pointer shrink-0 whitespace-nowrap transition active:scale-95 ${
                    isAtlasFullBleed && isDark
                      ? 'bg-[#071922]/82 border-[#3fe0ee]/40 text-[#cffafe] backdrop-blur-md hover:border-[#3fe0ee]'
                      : isAtlasFullBleed
                        ? 'bg-[#071922]/82 border-[#3fe0ee]/40 text-[#cffafe] backdrop-blur-md md:bg-[var(--bg-surface)] md:border-[var(--codex-line)] md:text-[var(--text-primary)] md:hover:border-[var(--accent)]'
                        : 'border-[var(--codex-line)] ui-surface-interactive ui-text-primary hover:border-[var(--accent)]'
                  }`}
                  title="教师教学与核验工作台（支持评审免密示范舱）"
                >
                  <GraduationCap className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--accent)' }} />
                  <span>教师</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setActiveFrontierSpot(null)
                    setForgeTopicDraft(null)
                    setForgePlayGame(null)
                    setShowWorkshop(true)
                  }}
                  className={`h-8 px-1.5 sm:px-2 rounded-[9px] border flex items-center gap-1 text-[11px] font-semibold cursor-pointer shrink-0 whitespace-nowrap transition active:scale-95 ${
                    isAtlasFullBleed && isDark
                      ? 'bg-[#050918]/72 border-cyan-300/25 text-slate-100 backdrop-blur-md hover:border-cyan-300/60'
                      : isAtlasFullBleed
                        ? 'bg-[#050918]/72 border-cyan-300/25 text-slate-100 backdrop-blur-md md:bg-[var(--bg-surface)] md:border-[var(--codex-line)] md:text-[var(--text-primary)] md:hover:border-[var(--accent)]'
                        : 'border-[var(--codex-line)] ui-surface-interactive ui-text-primary hover:border-[var(--accent)]'
                  }`}
                  title="万象游戏工坊 · 一句话自制学科学习游戏 & 远境拓荒"
                >
                  <Gamepad2 className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--order)' }} />
                  <span>工坊</span>
                </button>
              </>
            )}
            <button
              type="button"
              onClick={() => setShowUpload(true)}
              className={`hidden md:flex h-8 px-2.5 rounded-[9px] border text-[11px] font-bold items-center gap-1 cursor-pointer shrink-0 whitespace-nowrap transition active:scale-95 ${
                isDark
                  ? 'border-[#3fe0ee]/45 bg-[#08202c]/85 hover:bg-[#0c2d3d] text-[#cffafe]'
                  : 'ui-btn-accent border-transparent'
              }`}
              title="全大陆拍照识题与板书提炼"
            >
              <ScanLine className="w-3.5 h-3.5 shrink-0" style={{ color: isDark ? '#3fe0ee' : '#ffffff' }} />
              <span>拍题</span>
            </button>
            <button
              type="button"
              onClick={() => setShowReminderCenter(true)}
              aria-label="学习与复习提醒中心"
              title="学习与复习提醒中心"
              className={`relative w-8 h-8 rounded-[9px] border flex items-center justify-center cursor-pointer shrink-0 transition active:scale-95 ${
                isAtlasFullBleed && isDark
                  ? 'bg-[#050918]/72 border-white/20 text-slate-100 backdrop-blur-md hover:border-cyan-300/60'
                  : isAtlasFullBleed
                    ? 'bg-[#050918]/72 border-white/20 text-slate-100 backdrop-blur-md md:bg-[var(--bg-surface)] md:border-[var(--border-subtle)] md:text-[var(--text-primary)]'
                    : 'ui-surface-interactive ui-text-primary'
              }`}
            >
              <Bell className="w-3.5 h-3.5" strokeWidth={2} />
              {unreadReminderCount > 0 && (
                <span className="absolute -top-1 -right-1 min-w-[15px] h-[15px] px-1 rounded-full bg-rose-500 text-[9px] font-black text-white flex items-center justify-center tabular-nums shadow">
                  {unreadReminderCount > 9 ? '9+' : unreadReminderCount}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={theme === 'dark' ? '切换浅色模式' : '切换深色模式'}
              title={theme === 'dark' ? '切换浅色模式' : '切换深色模式'}
              className="hidden md:flex w-8 h-8 rounded-[10px] ui-surface-interactive items-center justify-center ui-text-primary cursor-pointer shrink-0"
            >
              {theme === 'dark' ? (
                <Sun className="w-4 h-4" strokeWidth={1.85} />
              ) : (
                <Moon className="w-4 h-4" strokeWidth={1.85} />
              )}
            </button>
          </div>
        </header>

        {inAppBanner && (
          <div
            className="shrink-0 mt-2 px-3 py-2 rounded-[11px] border flex items-center justify-between gap-2 text-xs z-30"
            style={{ background: 'var(--accent-soft)', borderColor: 'var(--accent)' }}
          >
            <div className="min-w-0">
              <div className="font-bold truncate" style={{ color: 'var(--accent)' }}>
                🔔 {inAppBanner.title}
              </div>
              <div className="text-[11px] ui-text-secondary truncate">{inAppBanner.body}</div>
            </div>
            <button
              type="button"
              onClick={() => setInAppBanner(null)}
              aria-label="关闭提醒横幅"
              className="p-1 rounded-full ui-text-muted hover:ui-text-primary cursor-pointer shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {err && (
          <div
            className="shrink-0 mt-2 px-3 py-2 rounded-[10px] text-xs font-medium"
            style={{ background: 'var(--semantic-err-soft)', color: 'var(--semantic-err)' }}
          >
            {err}
          </div>
        )}

        {/* MAIN VIEWPORT: Strictly 1 Focused Primary Page per Tab with Anime.js Tab Transition */}
        <main
          ref={tabViewportRef}
          className={`flex-1 min-h-0 flex flex-col overflow-hidden md:overflow-visible ${
            isAtlasFullBleed ? 'py-0 md:py-5 relative' : isMapImmersive ? 'pt-2 pb-4 md:py-5' : 'py-3 md:py-5'
          }`}
        >
          {/* ================= TAB 1: 星穹 (Full-Bleed 3D Deep-Space Atlas + Level 2 Ruin Climb) ================= */}
          {activeTab === 'map' && (
            <section className={`flex-1 min-h-0 flex flex-col ${isAtlasFullBleed ? 'gap-0 md:gap-3 relative' : 'gap-2.5'}`}>
              {inbox.unread > 0 && !pendingQrJoinCode && (
                <button type="button" onClick={() => setShowRaidModal(true)} aria-live="polite"
                  className={isAtlasFullBleed ? 'absolute z-20 inset-x-4 top-[calc(env(safe-area-inset-top,0px)+98px)] rounded-xl px-3 py-2 order-cta text-xs truncate' : 'shrink-0 rounded-xl px-3 py-2 order-cta text-xs truncate'}>
                  收到 {inbox.unread} 份新作业 · {inbox.data.tasks.find(t => !t.started)?.title} →
                </button>
              )}
              {/* Scanned QR World Boss Join Banner (?join=XXXXXX) */}
              {pendingQrJoinCode && (
                <div
                  className={`shrink-0 rounded-[13px] p-2.5 flex items-center justify-between gap-2.5 border ${
                    isAtlasFullBleed ? 'absolute md:static top-[calc(max(env(safe-area-inset-top,0px),6px)+90px)] inset-x-3 z-20 obsidian-glass' : ''
                  }`}
                  style={isAtlasFullBleed ? { borderColor: 'var(--order)' } : { background: 'var(--accent-soft)', borderColor: 'var(--accent)' }}
                >
                  <div className="min-w-0">
                    <div className="text-xs font-bold flex items-center gap-1.5" style={{ color: 'var(--order)' }}>
                      <Swords className="w-3.5 h-3.5 shrink-0" />
                      世界 Boss 联合作战令 · {pendingQrJoinCode}
                    </div>
                    <div className="text-[10px] ui-text-secondary truncate">点击立即进入全班同套题世界 Boss 攻坚战</div>
                  </div>
                  <button
                    type="button"
                    disabled={joiningTask}
                    onClick={() => void handleJoinTaskCode(pendingQrJoinCode)}
                    className="h-8 px-3 rounded-[8px] order-cta text-xs font-semibold cursor-pointer shrink-0 disabled:opacity-45"
                  >
                    {joiningTask ? '入局中...' : '立即讨伐'}
                  </button>
                  <button type="button" aria-label="关闭课堂邀请" className="p-1 shrink-0"
                    onClick={() => setPendingQrJoinCode(null)}>
                    <X className="w-4 h-4" />
                  </button>
                </div>
              )}

              {/* Compact Low-Noise Ebbinghaus Review Nudge (Only in Level 2 Axiom Map so Level 1 Cosmos stays pure!) */}
              {mapViewLevel === 'domain' && activeDomain.worldId === 'axiom' && urgentRedMarks.length > 0 && (
                <button
                  type="button"
                  disabled={loading}
                  onClick={async () => {
                    const topics = Array.from(new Set(urgentRedMarks.map((w) => w.problemType)))
                    setLoading(true)
                    setErr(null)
                    try {
                      const battle = await api.startGoalAdventure({
                        goalText: '记忆星轨临界残页定向重燃',
                        selectedTypes: topics.slice(0, 4),
                        availableMinutes: 15,
                        mode,
                      })
                      onStartBattle(battle)
                    } catch (e) {
                      setErr(e instanceof Error ? e.message : '启动定向复习失败')
                    } finally {
                      setLoading(false)
                    }
                  }}
                  className="shrink-0 w-full px-3 py-1.5 rounded-[10px] flex items-center justify-between gap-2 text-left cursor-pointer active:scale-[0.99] transition border"
                  style={{
                    background: 'rgba(230, 195, 106, 0.12)',
                    borderColor: 'rgba(230, 195, 106, 0.3)',
                  }}
                >
                  <span className="text-[11px] font-medium ui-text-primary truncate">
                    <strong style={{ color: 'var(--relic)' }}>记忆星轨黯淡：</strong>
                    {urgentRedMarks.length} 张残页留存低于 60%，3 分钟即可重燃
                  </span>
                  <span className="text-[11px] font-semibold shrink-0 flex items-center gap-0.5" style={{ color: 'var(--relic)' }}>
                    重燃 <ChevronRight className="w-3.5 h-3.5" />
                  </span>
                </button>
              )}

              {mapViewLevel === 'atlas' ? (
                <>
                  {/* LEVEL 1: Full-Screen Pan & Pinch-Zoom Shattered Continent Map (+ 《公理典籍》Book-Flip Intro) */}
                  <ShatteredContinentMap
                    focusedWorldId={activeWorldId}
                    onFocusWorld={(wid) => setActiveWorldId(wid)}
                    selectedWorldIds={subjectPrefs.selectedWorldIds}
                    restorationByWorld={restorationByWorld}
                    continentUnified={continentUnified}
                    frontierDrafts={storyProgress.frontierDrafts || []}
                    onOpenReunionFinale={() => {
                      setTheaterSequenceMode(false)
                      setActiveCinema('finale')
                    }}
                    onOpenFrontierSpot={(spot) => {
                      setActiveFrontierSpot(spot)
                      setShowWorkshop(true)
                    }}
                    onIntroComplete={() => setIntroCompleted(true)}
                    fullBleed
                  />

                  {/* Floating Obsidian Codex Chapter Drawer over lower continent coastline */}
                  <div className="shrink-0 absolute md:static bottom-4 inset-x-3 z-20 space-y-2">
                    {/* Lightweight First-Entry Prologue Nudge (Only after onboarding & invite dismissed) */}
                    {subjectPrefs.hasCompletedOnboarding && !showPrologueInvite && !storyProgress.prologueSeen && !continentUnified && !prologueRibbonDismissed && (
                      <div className="obsidian-glass rounded-[12px] px-3 py-2 border border-[#e6c36a]/45 flex items-center justify-between gap-2 shadow-xl">
                        <button
                          type="button"
                          onClick={() => {
                            markPrologueSeen()
                            setCacheVersion((v) => v + 1)
                            setTheaterSequenceMode(false)
                            setActiveCinema('prologue')
                          }}
                          className="min-w-0 flex-1 flex items-center gap-2 text-left cursor-pointer"
                        >
                          <Clapperboard className="w-3.5 h-3.5 text-[#e6c36a] shrink-0" />
                          <span className="text-[11px] font-semibold text-[#fef3c7] truncate">
                            序章未启封 · 观看《九盏不该亮起的灯》(25s)
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            markPrologueSeen()
                            setPrologueRibbonDismissed(true)
                            setCacheVersion((v) => v + 1)
                          }}
                          className="w-6 h-6 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-slate-300 cursor-pointer shrink-0"
                          aria-label="关闭序章引导"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                    )}

                  <div className="obsidian-glass rounded-[16px] p-2.5 space-y-2 shadow-2xl">
                    <div className="flex items-start gap-2.5">
                      {activeDomain.heroAvatarUrl ? (
                        <img
                          src={activeDomain.heroAvatarUrl}
                          alt={activeDomain.heroName}
                          className="w-12 h-12 rounded-[12px] object-cover object-top bg-[#0b1324] shrink-0"
                          style={{
                            border: `1.5px solid ${continentUnified ? '#e6c36a' : '#3fe0ee'}`,
                            boxShadow: continentUnified
                              ? '0 0 12px rgba(230,195,106,0.45)'
                              : '0 0 12px rgba(63,224,238,0.35)',
                          }}
                        />
                      ) : (
                        <div
                          className="w-12 h-12 rounded-[12px] shrink-0 overflow-hidden flex items-center justify-center"
                          style={{
                            background: 'radial-gradient(circle at 50% 40%, #12223a 0%, #05080f 75%)',
                            border: `1.5px solid ${continentUnified ? '#e6c36a' : activeDomain.status === 'upcoming' ? '#ff5a4e' : activeDomain.accent}`,
                          }}
                        >
                          <img
                            src={`/assets/islands/${activeDomain.worldId}.webp`}
                            alt={activeDomain.name}
                            className="w-[130%] max-w-none h-auto"
                          />
                        </div>
                      )}

                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span
                              className="chapter-status px-1.5 py-0.5 rounded text-[9.5px] font-bold font-display shrink-0"
                              style={{
                                background:
                                  continentUnified || activeWorldPct >= 100
                                    ? 'rgba(230,195,106,0.18)'
                                    : activeWorldPct > 0
                                      ? 'rgba(63,224,238,0.14)'
                                      : 'rgba(255,90,78,0.15)',
                                color:
                                  continentUnified || activeWorldPct >= 100
                                    ? '#e6c36a'
                                    : activeWorldPct > 0
                                      ? '#3fe0ee'
                                      : '#ff7b72',
                              }}
                            >
                              第{activeChapterCn}邦 · {activeDomain.subject}
                            </span>
                            <span className="text-[13.5px] font-bold font-display text-white truncate">
                              {activeDomain.name}
                            </span>
                          </div>
                          <span
                            className="chapter-status text-[10px] font-bold shrink-0 tabular-nums"
                            style={{
                              color: isActiveWorldShrouded
                                ? '#94a3b8'
                                : continentUnified || activeWorldPct >= 100
                                  ? '#e6c36a'
                                  : activeWorldPct > 0
                                    ? '#3fe0ee'
                                    : '#ff7b72',
                            }}
                          >
                            {isActiveWorldShrouded
                              ? '迷雾笼罩'
                              : continentUnified
                                ? '★ 群汐合陆'
                                : activeWorldPct >= 100
                                  ? '★ 本邦已复'
                                  : activeWorldPct > 0
                                    ? `实证 ${activeWorldPct}%`
                                    : '裂隙阻隔'}
                          </span>
                        </div>

                        <p className="text-[11px] text-[#b8c4d6] truncate">
                          {isActiveWorldShrouded ? (
                            <span>当前暂未加入修习学科 · 可一键驱散迷雾或在「档案」随时调整</span>
                          ) : (
                            <>
                              <span className="text-[#e6c36a] font-semibold">{activeDomain.testimonyTitle}</span>
                              <span> · {activeDomain.heroQuote}</span>
                            </>
                          )}
                        </p>

                        {/* Restoration Progress Bar */}
                        <div className="h-1.5 rounded-full overflow-hidden bg-white/10">
                          <div
                            className="h-full rounded-full transition-all duration-500"
                            style={{
                              width: `${
                                isActiveWorldShrouded
                                  ? 8
                                  : continentUnified
                                    ? 100
                                    : activeWorldPct > 0
                                      ? Math.max(8, activeWorldPct)
                                      : 6
                              }%`,
                              background: isActiveWorldShrouded
                                ? 'rgba(148,163,184,0.45)'
                                : continentUnified || activeWorldPct >= 100
                                  ? 'linear-gradient(90deg, #e6c36a, #fde68a)'
                                  : activeWorldPct > 0
                                    ? 'linear-gradient(90deg, #0fb5c8, #3fe0ee)'
                                    : 'rgba(255,90,78,0.55)',
                            }}
                          />
                        </div>
                      </div>
                    </div>

                    {activeDomain.worldId === 'axiom' && !isActiveWorldShrouded && (
                      <div className="grid grid-cols-3 gap-1.5 text-xs font-semibold">
                        <button type="button" className="ui-surface-interactive rounded-lg min-h-8 ui-text-primary"
                          onClick={() => setShowUpload(true)}>拍照解题</button>
                        <button type="button" className="ui-surface-interactive rounded-lg min-h-8 ui-text-primary"
                          onClick={() => { setLibrarySub('mistakes'); setActiveTab('library'); onRefreshData() }}>复习错题</button>
                        {route ? <button type="button" className="ui-surface-interactive rounded-lg min-h-8 ui-text-primary"
                          onClick={() => { setMode('practice'); setSchoolNode(activeDomain.nodes.find(n => n.id === recommendedNodeId) || activeDomain.nodes[0]) }}>年级练习</button>
                          : <QuickTrial onStart={onStartBattle} />}
                      </div>
                    )}
                    <div className="flex items-center gap-2">
                      {isActiveWorldShrouded ? (
                        <button
                          type="button"
                          onClick={() => {
                            unlockSubjectWorld(activeDomain.worldId)
                            gameSfx.playStepClear()
                            setCacheVersion((v) => v + 1)
                          }}
                          className="flex-1 min-w-0 h-10 px-3 rounded-[11px] font-display text-[12.5px] font-bold tracking-wide flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap border border-slate-300/45 bg-slate-700/80 hover:bg-slate-600 text-white transition active:scale-[0.98]"
                        >
                          <Sparkles className="w-4 h-4 shrink-0 text-[#e6c36a]" />
                          <span className="sm:hidden">驱散迷雾 · 开启{activeDomain.subject}</span>
                          <span className="hidden sm:inline truncate">驱散迷雾 · 加入我的修习学科</span>
                        </button>
                      ) : activeDomain.worldId === 'axiom' ? (
                        <button
                          type="button"
                          onClick={() => setMapViewLevel('domain')}
                          className="flex-1 min-w-0 h-10 px-3 rounded-[11px] order-cta font-display text-[12.5px] font-bold tracking-wide flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
                        >
                          <BookOpen className="w-4 h-4 shrink-0" />
                          <span className="sm:hidden">继续学习 · 数学 →</span>
                          <span className="hidden sm:inline truncate">
                            踏入「{activeDomain.name}」· {activeDomain.testimonyTitle} →
                          </span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setActiveArcadeWorld(activeDomain.worldId as MiniGameWorldId)}
                          className="flex-1 min-w-0 h-10 px-3 rounded-[11px] order-cta font-display text-[12.5px] font-bold tracking-wide flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
                        >
                          <Sparkles className="w-4 h-4 shrink-0" />
                          <span className="sm:hidden">开启{activeDomain.subject}实证挑战 →</span>
                          <span className="hidden sm:inline truncate">
                            开启{activeDomain.subject}小游戏 · 《{ARCADE_META[activeDomain.worldId as MiniGameWorldId].gameTitle}》 →
                          </span>
                        </button>
                      )}
                      {!isActiveWorldShrouded && activeDomain.worldId !== 'axiom' && (
                        <button type="button" className="atlas-route h-10 rounded-[11px] px-2.5 text-xs font-bold shrink-0 cursor-pointer"
                          onClick={() => setMapViewLevel('domain')}>关卡</button>
                      )}
                      {!isActiveWorldShrouded && activeDomain.worldId === 'entropy' ? (
                        <button
                          type="button"
                          onClick={() => setShowMotionLab(true)}
                          title="切换至 3 秒真机加速度传感微积分实验"
                          className="h-10 px-2.5 rounded-[11px] border border-orange-400/50 bg-[#23140b]/85 hover:bg-[#341d0f] text-orange-200 text-[11px] font-bold flex items-center gap-1 cursor-pointer shrink-0 whitespace-nowrap transition active:scale-95"
                        >
                          <Activity className="w-3.5 h-3.5 text-orange-400 shrink-0" />
                          <span>3s传感</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setShowRaidModal(true)}
                          title="输入教师 6 位课堂挑战口令（世界 Boss 联合作战）"
                          className="h-10 px-2.5 rounded-[11px] border border-[#e6c36a]/45 bg-[#1b160c]/85 hover:bg-[#2a2110] text-[#fef3c7] text-[11px] font-bold flex items-center gap-1 cursor-pointer shrink-0 whitespace-nowrap transition active:scale-95"
                        >
                          <KeyRound className="w-3.5 h-3.5 text-[#e6c36a] shrink-0" />
                          <span>课堂码</span>
                        </button>
                      )}
                    </div>
                  </div>
                  </div>
                </>
              ) : (
                <>
                  {/* LEVEL 2: Entered Domain-Specific Interactive Map Canvas */}
                  <DomainMapCanvas
                    domain={activeDomain}
                    isDark={isDark}
                    clearedNodeIds={clearedNodeIds}
                    recommendedNodeId={recommendedNodeId}
                    onSelectNode={(node) => {
                      setSelectedMapNode(node)
                      setSelectedMapNodeNonce((n) => n + 1)
                    }}
                  />

                  {/* Floating Obsidian Action Dock */}
                  <div className="shrink-0 obsidian-glass rounded-[16px] p-2.5 flex items-center gap-2 shadow-sm">
                    {activeDomain.worldId === 'axiom' ? (
                      <>
                        <button
                          type="button"
                          onClick={() => setShowUpload(true)}
                          className="flex-1 h-10 px-3 rounded-[11px] order-cta font-display text-[12.5px] font-bold flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
                        >
                          <Camera className="w-4 h-4 shrink-0" strokeWidth={2.1} />
                          <span>裂隙扫描 · 拍题</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            if (!route) return setShowQuickPractice(true)
                            setMode('practice')
                            setSchoolNode(activeDomain.nodes.find(n => n.id === recommendedNodeId) || activeDomain.nodes[0])
                          }}
                          className="h-10 px-3 rounded-[11px] text-xs font-semibold text-slate-100 border border-cyan-300/20 flex items-center justify-center gap-1.5 cursor-pointer active:scale-[0.98] transition whitespace-nowrap bg-white/6 hover:bg-white/10"
                        >
                          <SlidersHorizontal className="w-3.5 h-3.5 shrink-0 text-[#3fe0ee]" />
                          <span>练习场</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setShowRaidModal(true)}
                          className="h-10 px-2.5 rounded-[11px] text-xs font-semibold text-slate-200 border border-white/15 flex items-center justify-center gap-1 cursor-pointer active:scale-[0.98] transition whitespace-nowrap bg-white/6 hover:bg-white/10"
                          title="输入6位班级世界Boss口令"
                        >
                          <KeyRound className="w-3.5 h-3.5 shrink-0 text-[#e6c36a]" />
                          <span>课堂码</span>
                        </button>
                      </>
                    ) : route ? (
                      <>
                        <button type="button" className="order-cta h-10 flex-1 rounded-xl text-xs font-bold" onClick={() => {
                          setForgePlayGame(null)
                          setActiveFrontierSpot(null)
                          setForgeTopicDraft({ worldId: activeDomain.worldId, subject: activeDomain.subject,
                            topicPrompt: grades[grade-1] + ' · ' + activeDomain.subject + '基础知识，设计三个由浅入深的生活情境题，逐题解释。' })
                          setShowWorkshop(true)
                        }}>{grades[grade-1]} · AI 出题</button>
                        <button type="button" className="ui-btn-accent h-10 px-3 rounded-xl text-xs"
                          onClick={() => setActiveArcadeWorld(activeDomain.worldId as MiniGameWorldId)}>学科游戏</button>
                        {activeDomain.worldId === 'entropy' && <button type="button" className="ui-btn-accent h-10 px-2 rounded-xl text-xs" onClick={() => setShowMotionLab(true)}>传感</button>}
                      </>
                    ) : activeDomain.worldId === 'entropy' ? (
                      <>
                        <button
                          type="button"
                          onClick={() => setActiveArcadeWorld('entropy')}
                          className="flex-1 h-10 px-3 rounded-[11px] order-cta font-display text-[12.5px] font-bold flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
                        >
                          <Sparkles className="w-4 h-4 shrink-0" />
                          <span className="sm:hidden">开启物理实证挑战</span>
                          <span className="hidden sm:inline">开启物理小游戏 · 《熵火能量弹射》</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setShowMotionLab(true)}
                          className="h-10 px-3 rounded-[11px] text-xs font-semibold text-slate-100 border border-white/15 flex items-center justify-center gap-1 cursor-pointer whitespace-nowrap bg-white/6"
                        >
                          <Activity className="w-3.5 h-3.5 text-orange-400" />
                          <span>3s传感</span>
                        </button>
                      </>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={() => setActiveArcadeWorld(activeDomain.worldId as MiniGameWorldId)}
                          className="flex-1 h-10 px-3 rounded-[11px] order-cta font-display text-[12.5px] font-bold flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
                        >
                          <Sparkles className="w-4 h-4 shrink-0" />
                          <span>开启{activeDomain.subject}专属视觉小游戏</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setMapViewLevel('atlas')}
                          className="h-10 px-3 rounded-[11px] text-xs font-semibold text-slate-100 border border-white/15 flex items-center justify-center gap-1 cursor-pointer whitespace-nowrap bg-white/6"
                        >
                          <Globe2 className="w-3.5 h-3.5 text-[#3fe0ee]" />
                          <span>回裂陆</span>
                        </button>
                      </>
                    )}
                  </div>
                </>
              )}
            </section>
          )}

          {/* ================= TAB 2: 茶馆 (全科高分秘籍、视频与自制游戏) ================= */}
          {activeTab === 'teahouse' && (
            <section className="flex-1 min-h-0 flex flex-col gap-3">
              <TeaHouseView
                versionNonce={cacheVersion}
                onJumpToWorkshopSlot={() => {
                  setForgeTopicDraft(null)
                  setForgePlayGame(null)
                  setShowWorkshop(true)
                }}
                onPlayForgedGame={(game) => {
                  setForgeTopicDraft(null)
                  setForgePlayGame(game)
                  setShowWorkshop(true)
                }}
                onEngagementChanged={() => setCacheVersion((v) => v + 1)}
              />
            </section>
          )}

          {/* ================= TAB 3: 资料 (Native Embedded Mistake Book + Original Micro-Textbook + Study Plan) ================= */}
          {activeTab === 'library' && (
            <section className="flex-1 min-h-0 flex flex-col gap-3">
              {/* Compact Top Strip: 3-Segment Switcher + Courseware Studio Entry + Nearest Exam Countdown Pill */}
              <div className="shrink-0 flex flex-wrap items-center justify-between gap-2">
                <div
                  className="p-0.5 rounded-[10px] grid grid-cols-3 border border-[var(--border-subtle)] flex-1 min-w-[230px] max-w-md"
                  style={{ background: 'var(--bg-elevated)' }}
                >
                  <button
                    type="button"
                    onClick={() => {
                      setLibrarySub('mistakes')
                      onRefreshData()
                    }}
                    className={`py-1.5 rounded-[8px] text-xs font-medium transition cursor-pointer flex items-center justify-center gap-1 whitespace-nowrap ${
                      librarySub === 'mistakes' ? 'ui-pill-active' : 'ui-text-secondary hover:ui-text-primary'
                    }`}
                  >
                    <span>公理残页</span>
                    {activeRedMarks.length > 0 && (
                      <span className="text-[10px] tabular-nums opacity-85">({activeRedMarks.length})</span>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => setLibrarySub('textbook')}
                    className={`py-1.5 rounded-[8px] text-xs font-medium transition cursor-pointer whitespace-nowrap ${
                      librarySub === 'textbook' ? 'ui-pill-active' : 'ui-text-secondary hover:ui-text-primary'
                    }`}
                  >
                    典籍讲义
                  </button>
                  <button
                    type="button"
                    onClick={() => setLibrarySub('plan')}
                    className={`py-1.5 rounded-[8px] text-xs font-medium transition cursor-pointer whitespace-nowrap ${
                      librarySub === 'plan' ? 'ui-pill-active' : 'ui-text-secondary hover:ui-text-primary'
                    }`}
                  >
                    备考计划
                  </button>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  {nearestExam && (
                    <button
                      type="button"
                      onClick={() => setLibrarySub('plan')}
                      className="h-8 px-2.5 rounded-[9px] border text-[10.5px] font-bold flex items-center gap-1 cursor-pointer tabular-nums whitespace-nowrap"
                      style={{
                        background: `${nearestExam.info.phaseColor}14`,
                        borderColor: `${nearestExam.info.phaseColor}44`,
                        color: nearestExam.info.phaseColor,
                      }}
                      title={`${nearestExam.goal.subject} · ${nearestExam.goal.examName}`}
                    >
                      <Calendar className="w-3 h-3 shrink-0" />
                      <span>
                        {nearestExam.goal.subject} {nearestExam.info.isPast ? '已开考' : `剩${nearestExam.info.daysLeft}天`}
                      </span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setShowCoursewareStudio(true)}
                    className="h-8 px-2.5 rounded-[9px] ui-btn-accent text-[11px] font-bold flex items-center gap-1 cursor-pointer whitespace-nowrap"
                    title="上传 PPTX / PDF / DOCX / MD 课件，生成大白话解读卡与语音播客"
                  >
                    <FileUp className="w-3.5 h-3.5" />
                    <span>课件精讲</span>
                  </button>
                </div>
              </div>

              {librarySub === 'mistakes' ? (
                <div data-no-rubber="true" className="flex-1 min-h-0 overflow-y-auto no-scrollbar space-y-3">
                  {!route && <MasteryPanel onStart={onStartBattle} />}
                  {/* Direct Visual Ebbinghaus Forgetting Curve (Zero Downloads!) */}
                  {reviewItem && <ReviewModal key={reviewItem.entryId} item={reviewItem} close={() => setReviewItem(null)} refresh={onRefreshData} />}
                  <EbbinghausCurveCard
                    items={visibleMistakes}
                    selectedEntryId={selectedMistakeId}
                    onSelectEntry={id => {
                      setSelectedMistakeId(id)
                      document.getElementById('mistake-' + id)?.scrollIntoView({block: 'center'})
                    }}
                  />

                  {/* Mistake Filter + Study Guide Export Row (Stops endless 25+ cleared item scroll!) */}
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div
                      className="p-0.5 rounded-[9px] flex items-center border border-[var(--border-subtle)]"
                      style={{ background: 'var(--bg-elevated)' }}
                    >
                      <button
                        type="button"
                        onClick={() => setMistakeFilter('active')}
                        className={`px-2.5 py-1 rounded-[7px] text-[11px] font-medium cursor-pointer transition tabular-nums ${
                          mistakeFilter === 'active' ? 'ui-pill-active' : 'ui-text-secondary hover:ui-text-primary'
                        }`}
                      >
                        待复盘 ({activeRedMarks.length})
                      </button>
                      <button
                        type="button"
                        onClick={() => setMistakeFilter('cleared')}
                        className={`px-2.5 py-1 rounded-[7px] text-[11px] font-medium cursor-pointer transition tabular-nums ${
                          mistakeFilter === 'cleared' ? 'ui-pill-active' : 'ui-text-secondary hover:ui-text-primary'
                        }`}
                      >
                        已巩固 ({clearedMistakes.length})
                      </button>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          const ok = openPrintableA4Guide(wrongNotebook)
                          if (!ok) {
                            exportStudyGuideMarkdown(wrongNotebook)
                            setLibraryToast({ kind: 'ok', text: '打印窗口被拦截，已自动下载 Markdown 错题讲义。' })
                          }
                        }}
                        className="h-8 px-2.5 rounded-[8px] ui-surface-interactive text-[11px] font-medium ui-text-primary flex items-center gap-1.5 cursor-pointer"
                      >
                        <Printer className="w-3.5 h-3.5" style={{ color: 'var(--accent)' }} />
                        图文 A4 讲义
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          exportStudyGuideMarkdown(wrongNotebook)
                          setLibraryToast({ kind: 'ok', text: '已导出个人错题微讲义（.md）' })
                        }}
                        className="h-8 px-2 rounded-[8px] ui-elevated text-[11px] font-medium ui-text-secondary hover:ui-text-primary flex items-center gap-1 cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" />
                        MD
                      </button>
                    </div>
                  </div>

                  {libraryToast && (
                    <div
                      className="px-3 py-2 rounded-[9px] text-[11px] font-medium"
                      style={
                        libraryToast.kind === 'err'
                          ? { background: 'var(--semantic-err-soft)', color: 'var(--semantic-err)' }
                          : { background: 'var(--semantic-ok-soft)', color: 'var(--semantic-ok)' }
                      }
                    >
                      {libraryToast.text}
                    </div>
                  )}

                  {visibleMistakes.length === 0 ? (
                    <div className="flex flex-col items-center justify-center gap-2 ui-surface rounded-[14px] p-8 text-center">
                      <BookOpen className="w-6 h-6 ui-text-muted" strokeWidth={1.6} />
                      <p className="text-xs ui-text-muted">
                        {mistakeFilter === 'active' ? '所有红印已清空，继续保持！' : '暂无已巩固的错题记录'}
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-2.5 pb-1">
                      {visibleMistakes.map((item, idx) => {
                        const mem = getMemoryRetention(item, idx)
                        const vStatus =
                          item.verificationStatus || (item.teacherVerified ? 'approved' : 'not_requested')
                        const isAsking = askingVerifyId === item.entryId
                        const isHighlighted = selectedMistakeId === item.entryId || (idx === 0 && !visibleMistakes.some(q => q.entryId === selectedMistakeId))
                        const barColor =
                          mem.urgency === 'danger'
                            ? 'var(--semantic-err)'
                            : mem.urgency === 'warn'
                              ? 'var(--semantic-warn)'
                              : 'var(--semantic-ok)'
                        return (
                          <div
                            key={item.entryId}
                            id={'mistake-' + item.entryId}
                            className="p-3.5 rounded-[15px] ui-surface space-y-2 text-xs transition"
                            style={
                              isHighlighted
                                ? { borderColor: 'var(--accent)', boxShadow: '0 0 0 1px var(--accent)' }
                                : undefined
                            }
                          >
                            <div className="flex flex-wrap items-center justify-between gap-1.5">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span
                                  className="px-1.5 py-0.5 rounded-[6px] font-medium text-[10px]"
                                  style={
                                    item.redMark
                                      ? { background: 'var(--semantic-err-soft)', color: 'var(--semantic-err)' }
                                      : { background: 'var(--semantic-ok-soft)', color: 'var(--semantic-ok)' }
                                  }
                                >
                                  {item.redMark ? '待复盘' : '已巩固'}
                                </span>
                                {vStatus === 'approved' && (
                                  <span
                                    className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-[6px] font-semibold text-[10px]"
                                    style={{ background: 'var(--semantic-ok-soft)', color: 'var(--semantic-ok)' }}
                                  >
                                    <CheckCircle2 className="w-3 h-3" />
                                    教师已核验
                                  </span>
                                )}
                                {vStatus === 'pending' && (
                                  <span
                                    className="px-1.5 py-0.5 rounded-[6px] font-medium text-[10px]"
                                    style={{ background: 'var(--semantic-warn-soft)', color: 'var(--semantic-warn)' }}
                                  >
                                    待教师核验
                                  </span>
                                )}
                                {vStatus === 'needs_revision' && (
                                  <span
                                    className="px-1.5 py-0.5 rounded-[6px] font-medium text-[10px]"
                                    style={{ background: 'var(--semantic-err-soft)', color: 'var(--semantic-err)' }}
                                  >
                                    教师建议修改
                                  </span>
                                )}
                              </div>
                              <span className="text-[11px] font-semibold tabular-nums" style={{ color: barColor }}>
                                第 {idx + 1} 题 · 估计记忆度 {mem.retentionPct}%
                              </span>
                            </div>

                            {/* Visual Memory Retention Bar */}
                            <div className="h-1.5 rounded-full overflow-hidden" style={{ background: 'var(--bg-elevated)' }}>
                              <div
                                className="h-full rounded-full transition-all duration-300"
                                style={{ width: `${mem.retentionPct}%`, background: barColor }}
                              />
                            </div>

                            <button type="button" className="block w-full ui-text-primary text-left"
                              onClick={() => {setSelectedMistakeId(item.entryId); setReviewItem(item)}}>
                              <ReviewPrompt item={item}/>
                              <span className="block pt-2 font-semibold" style={{color:'var(--accent)'}}>重新作答 →</span>
                            </button>

                            {isAsking && (
                              <div
                                onClick={(e) => e.stopPropagation()}
                                className="flex flex-col sm:flex-row gap-1.5 pt-1"
                              >
                                <input
                                  type="text"
                                  value={verifyQuestionDraft}
                                  onChange={(e) => setVerifyQuestionDraft(e.target.value)}
                                  placeholder="写下疑问，如：这里为什么需要乘内层导数？"
                                  className="flex-1 px-2.5 py-1.5 rounded-[8px] ui-input text-[16px] md:text-[11px]"
                                />
                                <div className="flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    disabled={submittingVerifyId === item.entryId}
                                    onClick={async () => {
                                      setSubmittingVerifyId(item.entryId)
                                      setLibraryToast(null)
                                      try {
                                        await api.requestWrongVerify(item.entryId, verifyQuestionDraft)
                                        onRefreshData()
                                        setAskingVerifyId(null)
                                        setVerifyQuestionDraft('')
                                        setLibraryToast({
                                          kind: 'ok',
                                          text: '已提交教师核验请求，教师在工作台批注后将自动同步到此处。',
                                        })
                                      } catch (e) {
                                        setLibraryToast({
                                          kind: 'err',
                                          text: e instanceof Error ? e.message : '提交核验请求失败',
                                        })
                                      } finally {
                                        setSubmittingVerifyId(null)
                                      }
                                    }}
                                    className="h-8 px-3 rounded-[7px] ui-btn-accent text-[11px] font-semibold cursor-pointer disabled:opacity-45"
                                  >
                                    {submittingVerifyId === item.entryId ? '提交中...' : '提交核验'}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setAskingVerifyId(null)}
                                    className="h-8 px-2.5 rounded-[7px] ui-elevated text-[11px] ui-text-muted cursor-pointer"
                                  >
                                    取消
                                  </button>
                                </div>
                              </div>
                            )}

                            {/* De-noised Card Footer: Clean Ghost Links Left + Single Action Pill Right */}
                            <div
                              onClick={(e) => e.stopPropagation()}
                              className="flex items-center justify-between gap-2 pt-1.5 border-t border-[var(--border-subtle)]"
                            >
                              <div className="flex items-center gap-3">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setTextbookTopic(item.problemType)
                                    setLibrarySub('textbook')
                                  }}
                                  className="text-[11px] font-medium flex items-center gap-1 cursor-pointer hover:opacity-80"
                                  style={{ color: 'var(--accent)' }}
                                >
                                  <BookMarked className="w-3.5 h-3.5" />
                                  微教材
                                </button>
                                {(vStatus === 'not_requested' || vStatus === 'needs_revision') && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setAskingVerifyId(item.entryId)
                                      setVerifyQuestionDraft('')
                                    }}
                                    className="text-[11px] font-medium ui-text-secondary hover:ui-text-primary flex items-center gap-1 cursor-pointer"
                                  >
                                    <MessageSquarePlus className="w-3.5 h-3.5" />
                                    {vStatus === 'needs_revision' ? '重新问老师' : '问老师'}
                                  </button>
                                )}
                              </div>

                            </div>
                          </div>
                        )
                      })}
                    </div>
                  )}
                </div>
              ) : librarySub === 'textbook' ? (
                <MicroTextbookContent
                  topic={textbookTopic}
                  onTopicChange={setTextbookTopic}
                  mode={mode}
                  wrongNotebook={wrongNotebook}
                  onStartBattle={onStartBattle}
                />
              ) : (
                <StudyPlanView
                  profile={profile}
                  wrongNotebook={wrongNotebook}
                  mode={mode}
                  versionNonce={cacheVersion}
                  onOpenTextbookTopic={(t) => {
                    setTextbookTopic(t)
                    setLibrarySub('textbook')
                  }}
                  onOpenDisciplineArcade={(wid) => setActiveArcadeWorld(wid)}
                  onOpenCoursewareStudio={() => setShowCoursewareStudio(true)}
                  onOpenReminderCenter={() => setShowReminderCenter(true)}
                  onStartBattle={onStartBattle}
                  onDataChanged={() => setCacheVersion((v) => v + 1)}
                />
              )}
            </section>
          )}

          {/* ================= TAB 4: 档案 (Decluttered 3-Segment Obsidian Calibrator Profile) ================= */}
          {activeTab === 'profile' && (
            <section data-no-rubber="true" className="flex-1 min-h-0 overflow-y-auto no-scrollbar space-y-3.5 pb-2">
              {/* Compact 3-Segment Sub-Tab Switcher so Profile Never Feels Like a Cluttered Wall */}
              <div
                className="p-0.5 rounded-[11px] grid grid-cols-3 border border-[var(--border-subtle)] max-w-md"
                style={{ background: 'var(--bg-elevated)' }}
              >
                {(
                  [
                    { id: 'overview' as const, label: '总览与学科' },
                    { id: 'honors' as const, label: '勋章与战绩' },
                    { id: 'settings' as const, label: '系统与导师' },
                  ] as const
                ).map((sub) => (
                  <button
                    key={sub.id}
                    type="button"
                    onClick={() => setProfileSub(sub.id)}
                    className={`py-1.5 rounded-[9px] text-xs font-semibold cursor-pointer transition whitespace-nowrap ${
                      profileSub === sub.id ? 'ui-pill-active' : 'ui-text-secondary hover:ui-text-primary'
                    }`}
                  >
                    {sub.label}
                  </button>
                ))}
              </div>

              {profileToast && (
                <div
                  role="status"
                  className="px-3 py-2 rounded-[11px] text-[11px] font-medium flex items-center justify-between gap-2 border"
                  style={{
                    background: 'var(--semantic-ok-soft)',
                    borderColor: 'rgba(52, 211, 153, 0.3)',
                    color: 'var(--semantic-ok)',
                  }}
                >
                  <span className="min-w-0 break-words">{profileToast}</span>
                  <button
                    type="button"
                    onClick={() => setProfileToast(null)}
                    aria-label="关闭档案提示"
                    className="p-0.5 rounded-full opacity-75 hover:opacity-100 cursor-pointer shrink-0"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              {profileSub === 'overview' && (
                <>
              {/* Calibrator ID Card (「校准师证件卡」with 9-Segment Nine-Realm Restoration Ring!) */}
              <div className="codex-page p-4 md:p-5 space-y-4">
                <div className="flex items-center gap-3">
                  <div
                    className="w-14 h-14 rounded-[14px] overflow-hidden shrink-0"
                    style={{ border: '1.5px solid var(--order)', boxShadow: '0 0 12px var(--order-glow)' }}
                  >
                    <img
                      src="/assets/vn/xi_calm.webp"
                      alt="汐 · 秩序校准师"
                      className="w-full h-full object-cover object-top bg-[#0b1324]"
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="text-[15px] md:text-base font-bold font-display ui-text-primary">
                        汐 · 秩序校准师
                      </span>
                      <span
                        className="px-1.5 py-0.5 rounded text-[9px] font-mono font-bold"
                        style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}
                      >
                        CODEX AX-01
                      </span>
                      {equippedTitleMeta && (
                        <span
                          className="px-1.5 py-0.5 rounded text-[9.5px] font-bold inline-flex items-center gap-0.5"
                          style={{ background: 'var(--relic-soft)', color: 'var(--relic)' }}
                        >
                          <Award className="w-2.5 h-2.5" />
                          {equippedTitleMeta.titleReward}
                        </span>
                      )}
                    </div>
                    <div className="text-xs ui-text-muted mt-0.5">
                      《万象公理典》执卷人 · {continentUnified ? '九陆重聚 · 未知远境已显形' : `阿克西姆实证 ${cityRepairPct}%`}
                    </div>
                  </div>
                  {/* 9-Segment Nine-Nation Restoration Ring */}
                  <div className="shrink-0 relative w-12 h-12" title={`九邦修复总览：${continentUnified ? '九陆已重聚' : `阿克西姆 ${cityRepairPct}%`}`}>
                    <svg viewBox="0 0 44 44" className="w-full h-full -rotate-90">
                      {AXIOMVERSE_DOMAINS.map((d, idx) => {
                        const r = 18
                        const c = 2 * Math.PI * r
                        const segLen = c / 9 - 2.4
                        const offset = -(idx * (c / 9))
                        const pct = continentUnified ? 100 : restorationByWorld[d.worldId] ?? 0
                        const stroke =
                          pct >= 100
                            ? 'var(--relic)'
                            : pct > 0
                              ? 'var(--order)'
                              : 'rgba(217, 68, 58, 0.32)'
                        return (
                          <circle
                            key={d.worldId}
                            cx="22"
                            cy="22"
                            r={r}
                            fill="none"
                            stroke={stroke}
                            strokeWidth="3.2"
                            strokeLinecap="round"
                            strokeDasharray={`${segLen.toFixed(2)} ${(c - segLen).toFixed(2)}`}
                            strokeDashoffset={offset.toFixed(2)}
                          />
                        )
                      })}
                    </svg>
                    <div className="absolute inset-0 flex flex-col items-center justify-center leading-none">
                      <span className="text-[11px] font-black tabular-nums ui-text-primary">
                        {continentUnified
                          ? '9/9'
                          : `${AXIOMVERSE_DOMAINS.filter((d) => (restorationByWorld[d.worldId] ?? 0) > 0).length}/9`}
                      </span>
                      <span className="text-[7.5px] ui-text-muted mt-0.5">九邦</span>
                    </div>
                  </div>
                </div>

                {/* Hidden Achievement: 《第十封回信》 10 Verified Goals Tracker (PDF Page 7) */}
                <button
                  type="button"
                  onClick={() => setShowReunionModal(true)}
                  className="w-full text-left rounded-[12px] px-3 py-2.5 border flex items-center justify-between gap-2 cursor-pointer transition hover:opacity-95"
                  style={{
                    background: 'var(--relic-soft)',
                    borderColor: 'rgba(184, 144, 47, 0.35)',
                  }}
                >
                  <div className="min-w-0">
                    <div className="text-[11px] font-bold font-display" style={{ color: 'var(--relic)' }}>
                      ✦ 《第十封回信》· 岑舟邮槽 ({tenthLetterCount}/10)
                    </div>
                    <div className="text-[10px] ui-text-secondary truncate mt-0.5">
                      {continentUnified
                        ? '九陆已重聚 · 点击随时重温「群汐共鸣」与岑舟回信'
                        : '累计完成 10 个独立验证目标即可揭开岑舟专属回信与九陆终章'}
                    </div>
                  </div>
                  <ChevronRight className="w-4 h-4 shrink-0" style={{ color: 'var(--relic)' }} />
                </button>

                <div className="grid grid-cols-2 gap-2.5">
                  <div className="rounded-[12px] ui-elevated p-3 space-y-0.5">
                    <div className="text-[11px] ui-text-muted">已攻克题数</div>
                    <div className="text-xl font-bold tabular-nums ui-text-primary">{solvedCount}</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setLibrarySub('mistakes')
                      setMistakeFilter('active')
                      setActiveTab('library')
                    }}
                    className="text-left rounded-[12px] ui-elevated p-3 space-y-0.5 cursor-pointer hover:opacity-90 flex items-center justify-between"
                  >
                    <div>
                      <div className="text-[11px] ui-text-muted">待复盘红印</div>
                      <div
                        className="text-xl font-bold tabular-nums"
                        style={{ color: activeRedMarks.length > 0 ? 'var(--semantic-warn)' : 'var(--semantic-ok)' }}
                      >
                        {activeRedMarks.length}
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 ui-text-muted shrink-0" />
                  </button>
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs tabular-nums">
                    <span className="ui-text-secondary font-medium">微积分核心掌握度</span>
                    <span className="font-bold" style={{ color: 'var(--accent)' }}>{masteryPct}%</span>
                  </div>
                  <div className="h-2 rounded-full overflow-hidden" style={{ background: 'var(--bg-elevated)' }}>
                    <div
                      className="h-full rounded-full transition-all duration-300"
                      style={{ width: `${Math.max(8, masteryPct)}%`, background: 'var(--accent)' }}
                    />
                  </div>
                </div>

                {/* 7-Type Mastery Breakdown */}
                <div className="pt-2 border-t border-[var(--border-subtle)] space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold ui-text-secondary">7 大微积分题型能力分布</span>
                    <button
                      type="button"
                      onClick={() => {
                        const unlocked = getUnlockedAchievements()
                        const file = exportPersonalDiagnosisReport({
                          profile,
                          wrongNotebook,
                          battleHistory,
                          labRecords,
                          crossLabs,
                          cityRepairPct,
                          achievements: {
                            unlocked: unlocked.map((a) => ({
                              name: a.name,
                              titleReward: a.titleReward,
                              tier: a.tier,
                              unlockedAt: a.unlockedAt,
                            })),
                            totalCount: ACHIEVEMENT_CATALOG.length,
                            equippedTitle: equippedTitleMeta?.titleReward || null,
                          },
                        })
                        setProfileToast(`✅ 已导出 A4 学习诊断报告（含勋章墙）：${file}`)
                      }}
                      className="px-2.5 py-1 rounded-[8px] text-[10.5px] font-bold flex items-center gap-1 cursor-pointer transition hover:opacity-90"
                      style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}
                    >
                      <Download className="w-3 h-3" />
                      导出学习诊断报告
                    </button>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1.5">
                    {GOAL_TYPES.map((gt) => {
                      const sCount = profile?.specimenCabinet?.[gt.id] || 0
                      const rCount = activeRedMarks.filter((w) => w.problemType === gt.id).length
                      const pct = sCount + rCount > 0 ? Math.round((sCount / (sCount + rCount)) * 100) : 0
                      return (
                        <div key={gt.id} className="space-y-0.5 text-[11px] tabular-nums">
                          <div className="flex items-center justify-between">
                            <span className="ui-text-primary font-medium">{gt.label}</span>
                            <span className="ui-text-muted">
                              破 {sCount} · 红印 {rCount}
                            </span>
                          </div>
                          <div className="h-1.5 rounded-full overflow-hidden" style={{ background: 'var(--bg-elevated)' }}>
                            <div
                              className="h-full rounded-full"
                              style={{
                                width: `${sCount > 0 ? Math.max(12, pct) : 0}%`,
                                background: rCount > 0 ? 'var(--semantic-warn)' : 'var(--accent)',
                              }}
                            />
                          </div>
                        </div>
                      )
                    })}
                  </div>
                </div>
              </div>

              {/* My Study Disciplines & Mist Control Card (Editable Anytime from Profile!) */}
              <div className="ui-surface rounded-[18px] p-4 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-sm font-bold font-display ui-text-primary flex items-center gap-1.5">
                      <Compass className="w-4 h-4 shrink-0" style={{ color: 'var(--accent)' }} />
                      <span>我的修习学科（裂陆迷雾管理）</span>
                    </div>
                    <div className="text-[11px] ui-text-muted mt-0.5">
                      已开启 {subjectPrefs.selectedWorldIds.length}/9 大学科
                      {subjectPrefs.customSubjectEnabled && subjectPrefs.customSubjectName
                        ? ` · 含自定义「${subjectPrefs.customSubjectName}」`
                        : ' · 未选学科在裂陆地图呈迷雾态'}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowSubjectEditor(true)}
                    className="h-8 px-3 rounded-[9px] ui-btn-accent text-xs font-bold shrink-0 cursor-pointer"
                  >
                    大一及以上 · 修改学科
                  </button>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {AXIOMVERSE_DOMAINS.map((d) => {
                    const active = subjectPrefs.selectedWorldIds.includes(d.worldId)
                    return (
                      <span
                        key={d.worldId}
                        className="px-2 py-0.5 rounded-full text-[10.5px] font-semibold border"
                        style={
                          active
                            ? {
                                background: `${d.accent}1c`,
                                borderColor: `${d.accent}66`,
                                color: d.accent,
                              }
                            : {
                                background: 'var(--bg-elevated)',
                                borderColor: 'var(--border-subtle)',
                                color: 'var(--text-muted)',
                                opacity: 0.65,
                              }
                        }
                      >
                        {active ? '✓ ' : '雾 '}
                        {d.subject}
                      </span>
                    )
                  })}
                  {subjectPrefs.customSubjectEnabled && subjectPrefs.customSubjectName && (
                    <span className="px-2 py-0.5 rounded-full text-[10.5px] font-bold border border-amber-400/50 bg-amber-500/15 text-amber-300">
                      + 其他：{subjectPrefs.customSubjectName}
                    </span>
                  )}
                </div>
              </div>
                </>
              )}

              {profileSub === 'honors' && (
                <>
              {/* Learning Process Timeline: Recent Battles, Physics Labs & Cross-Subject Trials */}
              {(battleHistory.length > 0 || labRecords.length > 0 || crossLabs.length > 0) ? (
                <div className="ui-surface rounded-[18px] p-4 space-y-2.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold font-display ui-text-primary flex items-center gap-1.5">
                      <History className="w-3.5 h-3.5" style={{ color: 'var(--accent)' }} />
                      学习过程记录（战局 · 物理 · 跨学科实验）
                    </span>
                    <span className="text-[11px] ui-text-muted tabular-nums">
                      {battleHistory.length} 局 · {labRecords.length + crossLabs.length} 次实验
                    </span>
                  </div>
                  <div className="space-y-1.5">
                    {battleHistory.slice(0, 4).map((b) => (
                      <div key={b.id} className="px-3 py-2 rounded-[10px] ui-elevated flex items-center justify-between gap-2 text-xs">
                        <div className="min-w-0">
                          <div className="font-semibold ui-text-primary truncate flex items-center gap-1.5">
                            {b.isWorldBoss && (
                              <span
                                className="px-1.5 py-0.2 rounded-[4px] text-[10px] font-bold shrink-0"
                                style={{ background: 'var(--semantic-err-soft)', color: 'var(--semantic-err)' }}
                              >
                                世界Boss
                              </span>
                            )}
                            <span className="truncate">{b.title}</span>
                          </div>
                          <div className="text-[10px] ui-text-muted tabular-nums">
                            {b.createdAt} · {b.totalProblems} 题 · 最高连击 {b.maxCombo}
                          </div>
                        </div>
                        <span className="text-[11px] font-bold shrink-0" style={{ color: 'var(--semantic-warn)' }}>
                          {'★'.repeat(b.stars)}
                        </span>
                      </div>
                    ))}
                    {labRecords.slice(0, 2).map((lab) => (
                      <div key={lab.id} className="px-3 py-2 rounded-[10px] ui-elevated flex items-center justify-between gap-2 text-xs">
                        <div className="min-w-0">
                          <div className="font-semibold ui-text-primary truncate">
                            物理实感实验 · {lab.polySummary}
                          </div>
                          <div className="text-[10px] ui-text-muted tabular-nums">
                            {lab.createdAt} · a_max={lab.peakA.toFixed(1)} · 位移={lab.totalDisp.toFixed(2)}m
                          </div>
                        </div>
                        <span
                          className="px-1.5 py-0.5 rounded-[5px] text-[10px] font-semibold shrink-0"
                          style={{ background: 'var(--semantic-ok-soft)', color: 'var(--semantic-ok)' }}
                        >
                          已归档
                        </span>
                      </div>
                    ))}
                    {crossLabs.map((cl) => (
                      <div key={cl.id} className="px-3 py-2 rounded-[10px] ui-elevated flex items-center justify-between gap-2 text-xs">
                        <div className="min-w-0">
                          <div className="font-semibold ui-text-primary truncate">
                            {cl.subject}实证原型 · {cl.title}
                          </div>
                          <div className="text-[10px] ui-text-muted truncate">
                            {cl.createdAt} · {cl.summary}
                          </div>
                        </div>
                        <span
                          className="px-1.5 py-0.5 rounded-[5px] text-[10px] font-semibold shrink-0"
                          style={{ background: 'var(--semantic-ok-soft)', color: 'var(--semantic-ok)' }}
                        >
                          {cl.passedCount}/{cl.totalCount} 通过
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="ui-surface rounded-[16px] p-5 text-center text-xs ui-text-muted">
                  完成首场棋局或学科小游戏后，你的学习过程战绩将自动沉淀在此。
                </div>
              )}

              {/* Order Achievement Medal Wall & Equippable Honor Titles */}
              <AchievementWallCard
                versionNonce={cacheVersion}
                onTitleChanged={() => setCacheVersion((v) => v + 1)}
              />
                </>
              )}

              {profileSub === 'settings' && (
                <>
              {/* Prominent Role Switcher Card: Teacher Dashboard */}
              <button
                type="button"
                onClick={() => setShowTeacher(true)}
                className="w-full text-left ui-hero-surface rounded-[18px] p-4 flex items-center justify-between gap-3 cursor-pointer active:scale-[0.99] transition"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    className="w-10 h-10 rounded-[12px] flex items-center justify-center shrink-0"
                    style={{ background: 'var(--accent)', color: 'var(--accent-fg)' }}
                  >
                    <GraduationCap className="w-5 h-5" strokeWidth={2} />
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm font-bold font-display ui-text-primary">导师通道 · 教师教学工作台</div>
                    <div className="text-xs ui-text-secondary mt-0.5">
                      学情分析、课堂口令、错题核验与微课发布
                    </div>
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 ui-text-muted shrink-0" />
              </button>

              {/* Native Grouped Settings Card (Consistent iOS Right-Side Controls) */}
              <div className="ui-surface rounded-[18px] divide-y divide-[var(--border-subtle)] overflow-hidden">
                {/* Appearance Setting with Native Toggle Switch */}
                <button
                  type="button"
                  onClick={toggleTheme}
                  className="w-full px-4 py-3.5 flex items-center justify-between gap-3 cursor-pointer text-left"
                >
                  <div className="flex items-center gap-3">
                    {theme === 'dark' ? (
                      <Moon className="w-4 h-4 ui-text-secondary" />
                    ) : (
                      <Sun className="w-4 h-4 ui-text-secondary" />
                    )}
                    <div>
                      <div className="text-xs font-semibold ui-text-primary">阅读页外观</div>
                      <div className="text-[11px] ui-text-muted">
                        当前：{theme === 'dark' ? '黑曜星穹（全站统一深色）' : '羊皮典籍（日间浅色）'}
                      </div>
                    </div>
                  </div>
                  <span
                    className="w-11 h-6 rounded-full p-0.5 transition-colors flex items-center shrink-0"
                    style={{ background: theme === 'dark' ? 'var(--accent)' : 'var(--border-strong)' }}
                  >
                    <span
                      className={`w-5 h-5 rounded-full bg-white shadow-xs transition-transform ${
                        theme === 'dark' ? 'translate-x-5' : 'translate-x-0'
                      }`}
                    />
                  </span>
                </button>

                {/* Vision Engine Status (Human-readable copy, no internal jargon) */}
                <div className="px-4 py-3.5 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                      style={{ background: apiHealth?.visionConfigured ? 'var(--semantic-ok)' : 'var(--text-muted)' }}
                    />
                    <div className="min-w-0">
                      <div className="text-xs font-semibold ui-text-primary">智能识图与符号验算</div>
                      <div className="text-[11px] ui-text-muted truncate">
                        {apiHealth?.visionConfigured ? '拍照拆题与手写识别已就绪' : '当前为离线示范模式'}
                      </div>
                    </div>
                  </div>
                  <span
                    className="text-xs font-medium shrink-0"
                    style={{ color: apiHealth?.visionConfigured ? 'var(--semantic-ok)' : 'var(--text-muted)' }}
                  >
                    {apiHealth?.visionConfigured ? '在线' : '离线'}
                  </span>
                </div>

                {/* Server Address Setting */}
                <div className="px-4 py-3.5 space-y-2.5">
                  <button
                    type="button"
                    onClick={() => setShowServerConfig((v) => !v)}
                    className="w-full flex items-center justify-between gap-3 cursor-pointer text-left"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <Server className="w-4 h-4 ui-text-secondary shrink-0" />
                      <div className="min-w-0">
                        <div className="text-xs font-semibold ui-text-primary">自定义服务连接</div>
                        <div className="text-[11px] ui-text-muted truncate font-mono">
                          {getApiBaseUrl() || '默认自动连接'}
                        </div>
                      </div>
                    </div>
                    <ChevronRight
                      className={`w-4 h-4 ui-text-muted shrink-0 transition-transform ${showServerConfig ? 'rotate-90' : ''}`}
                    />
                  </button>

                  {showServerConfig && (
                    <div className="space-y-2 pt-1">
                      <input
                        type="url"
                        autoCapitalize="off"
                        autoCorrect="off"
                        spellCheck={false}
                        value={apiBaseDraft}
                        onChange={(e) => setApiBaseDraft(e.target.value)}
                        placeholder="留空默认自动连接，或填公网服务地址"
                        className="w-full px-3 py-2 rounded-[9px] ui-input font-mono text-[16px] md:text-xs"
                      />
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setApiBaseDraft('')
                            window.localStorage.removeItem('axiom_api_base')
                            setProfileToast('已恢复默认连接')
                            onRefreshData()
                          }}
                          className="h-8 px-3 rounded-[8px] ui-elevated text-xs ui-text-secondary cursor-pointer"
                        >
                          恢复默认
                        </button>
                        <button
                          type="button"
                          onClick={handleSaveServerBase}
                          className="h-8 px-3.5 rounded-[8px] ui-btn-accent text-xs font-semibold cursor-pointer"
                        >
                          保存并重连
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                {/* Optional BYO OpenAI-Compatible AI Key (Strictly Local Browser Storage, Zero Hardcoded Keys!) */}
                <div className="px-4 py-3.5 space-y-2.5">
                  <button
                    type="button"
                    onClick={() => setShowByoAiConfig((v) => !v)}
                    className="w-full flex items-center justify-between gap-3 cursor-pointer text-left"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <Cpu className="w-4 h-4 shrink-0" style={{ color: 'var(--accent)' }} />
                      <div className="min-w-0">
                        <div className="text-xs font-semibold ui-text-primary">
                          可选自定义 AI 接口（BYO OpenAI 兼容 Key）
                        </div>
                        <div className="text-[11px] ui-text-muted truncate">
                          {byoAiDraft.enabled && byoAiDraft.apiKey
                            ? `已启用本地自带模型：${byoAiDraft.model}`
                            : '未配置时自动使用后端接口或零配置离线引擎'}
                        </div>
                      </div>
                    </div>
                    <ChevronRight
                      className={`w-4 h-4 ui-text-muted shrink-0 transition-transform ${showByoAiConfig ? 'rotate-90' : ''}`}
                    />
                  </button>

                  {showByoAiConfig && (
                    <div className="space-y-2 pt-1 text-xs">
                      <p className="text-[10.5px] ui-text-muted leading-relaxed">
                        仅保存在你的浏览器本地存储，用于增强课件大白话总结与万象游戏工坊自由 HTML5 生成，绝不上传至第三方服务器。
                      </p>
                      <input
                        type="url"
                        value={byoAiDraft.baseUrl}
                        onChange={(e) => setByoAiDraft((p) => ({ ...p, baseUrl: e.target.value }))}
                        placeholder="OpenAI 兼容 Base URL，如 https://api.openai.com/v1"
                        className="w-full px-3 py-1.5 rounded-[9px] ui-input font-mono text-xs"
                      />
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <input
                          type="password"
                          value={byoAiDraft.apiKey}
                          onChange={(e) => setByoAiDraft((p) => ({ ...p, apiKey: e.target.value }))}
                          placeholder="API Key (sk-...)"
                          className="w-full px-3 py-1.5 rounded-[9px] ui-input font-mono text-xs"
                        />
                        <input
                          type="text"
                          value={byoAiDraft.model}
                          onChange={(e) => setByoAiDraft((p) => ({ ...p, model: e.target.value }))}
                          placeholder="模型名，如 gpt-4o-mini / qwen-plus"
                          className="w-full px-3 py-1.5 rounded-[9px] ui-input font-mono text-xs"
                        />
                      </div>
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            clearByoAiConfig()
                            setByoAiDraft(loadByoAiConfig())
                            setProfileToast('已清除本机自定义 AI Key 配置')
                          }}
                          className="h-8 px-3 rounded-[8px] ui-elevated text-xs ui-text-secondary cursor-pointer"
                        >
                          清空配置
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const saved = saveByoAiConfig({ ...byoAiDraft, enabled: true })
                            setByoAiDraft(saved)
                            setProfileToast(
                              saved.enabled
                                ? `✅ 已保存本地 BYO AI 配置（${saved.model}）`
                                : '请填写完整 Base URL（以 https:// 开头）与 API Key',
                            )
                          }}
                          className="h-8 px-3.5 rounded-[8px] ui-btn-accent text-xs font-semibold cursor-pointer"
                        >
                          保存并启用
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                {/* In-App APK Auto-Update Check */}
                <button
                  type="button"
                  onClick={() => triggerManualUpdateCheck()}
                  className="w-full px-4 py-3.5 flex items-center justify-between gap-3 cursor-pointer text-left"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <Download className="w-4 h-4 shrink-0" style={{ color: 'var(--accent)' }} />
                    <div className="min-w-0">
                      <div className="text-xs font-semibold ui-text-primary">检查 APK 新版本 · 一键更新</div>
                      <div className="text-[11px] ui-text-muted truncate">
                        当前 {appVerLabel} · 有新版自动弹窗推送
                      </div>
                    </div>
                  </div>
                  <ChevronRight className="w-4 h-4 ui-text-muted shrink-0" />
                </button>

                {/* Interactive 5-Step Guided Tour Replay */}
                <button
                  type="button"
                  onClick={() => setShowOnboardingTour(true)}
                  className="w-full px-4 py-3.5 flex items-center justify-between gap-3 cursor-pointer text-left"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <Compass className="w-4 h-4 shrink-0" style={{ color: 'var(--accent)' }} />
                    <div className="min-w-0">
                      <div className="text-xs font-semibold ui-text-primary">新手引导 · 5 步快速上手</div>
                      <div className="text-[11px] ui-text-muted truncate">
                        重温裂陆地图、全题型拍题、错题复练与游戏工坊核心用法
                      </div>
                    </div>
                  </div>
                  <ChevronRight className="w-4 h-4 ui-text-muted shrink-0" />
                </button>

                {/* Compliance, Prototype Scope & Open-Source Licenses */}
                <button
                  type="button"
                  onClick={() => setShowCompliance(true)}
                  className="w-full px-4 py-3.5 flex items-center justify-between gap-3 cursor-pointer text-left"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <ShieldCheck className="w-4 h-4 shrink-0" style={{ color: 'var(--semantic-ok)' }} />
                    <div className="min-w-0">
                      <div className="text-xs font-semibold ui-text-primary">合规边界、原型范围与开源许可</div>
                      <div className="text-[11px] ui-text-muted truncate">
                        AI 核验边界 · 实装与路线图说明 · 开源清单
                      </div>
                    </div>
                  </div>
                  <ChevronRight className="w-4 h-4 ui-text-muted shrink-0" />
                </button>

                {/* One-Click Demo Cache Reset (Clean Judge Presentation Helper) */}
                <button
                  type="button"
                  onClick={() => {
                    hasHydratedAchievementsRef.current = false
                    clearLocalLearningCaches()
                    setPrologueRibbonDismissed(false)
                    setCacheVersion((v) => v + 1)
                    setProfileToast('已清空本地复习计划、笔记归档、实验与剧情缓存（保留外观与服务地址）')
                  }}
                  className="w-full px-4 py-3.5 flex items-center justify-between gap-3 cursor-pointer text-left"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <RotateCcw className="w-4 h-4 ui-text-secondary shrink-0" />
                    <div className="min-w-0">
                      <div className="text-xs font-semibold ui-text-primary">重置本地演示缓存</div>
                      <div className="text-[11px] ui-text-muted truncate">
                        清理本地笔记、计划与剧情记录，便于答辩前重置
                      </div>
                    </div>
                  </div>
                  <ChevronRight className="w-4 h-4 ui-text-muted shrink-0" />
                </button>
              </div>
                </>
              )}
            </section>
          )}
        </main>

        {/* Unified Obsidian Mobile Bottom 4-Tab Bar + Center Diamond Rift Scan FAB */}
        <nav
          className={`md:hidden relative shrink-0 ${
            isAtlasFullBleed ? 'mx-0' : '-mx-3.5'
          } px-2 pt-1.5 border-t backdrop-blur-md grid grid-cols-5 gap-0.5 safe-bottom`}
          style={{ background: 'var(--bg-nav)', borderColor: 'var(--codex-line)' }}
        >
          {TAB_META.flatMap((t, idx) => {
            const Icon = t.icon
            const active = activeTab === t.id
            const fab =
              idx === 2
                ? [
                    <button
                      key="rift-scan"
                      type="button"
                      onClick={() => setShowUpload(true)}
                      aria-label="裂隙扫描：拍照拆题"
                      className="relative flex flex-col items-center justify-end gap-0.5 cursor-pointer active:scale-95 transition"
                    >
                      <span
                        className="absolute -top-[14px] w-[42px] h-[42px] rounded-[12px] rotate-45 flex items-center justify-center animate-order-pulse"
                        style={{
                          background: 'linear-gradient(135deg, #12c4d6 0%, #0a8a9c 100%)',
                          boxShadow: '0 4px 14px rgba(15,181,200,0.45), inset 0 1px 0 rgba(255,255,255,0.35)',
                          border: '2px solid var(--bg-canvas)',
                        }}
                      >
                        <ScanLine className="-rotate-45 w-[19px] h-[19px] text-white" strokeWidth={2.2} />
                      </span>
                      <span className="text-[10px] leading-tight font-bold pb-1.5" style={{ color: 'var(--accent)' }}>
                        裂隙扫描
                      </span>
                    </button>,
                  ]
                : []
            return [
              ...fab,
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  setActiveTab(t.id)
                  setErr(null)
                  if (t.id === 'library') onRefreshData()
                }}
                className="py-1.5 flex flex-col items-center justify-center gap-0.5 cursor-pointer transition active:scale-95"
                style={{ color: active ? 'var(--accent)' : 'var(--text-muted)' }}
              >
                <span
                  className="relative w-12 h-7 rounded-full flex items-center justify-center transition-colors"
                  style={active ? { background: 'var(--accent-soft)' } : undefined}
                >
                  <Icon className="w-[18px] h-[18px]" strokeWidth={active ? 2.25 : 1.75} />
                  {t.id === 'library' && activeRedMarks.length > 0 && (
                    <span
                      className="absolute top-0 right-2.5 w-[7px] h-[7px] rotate-45"
                      title={`${activeRedMarks.length} 张待重燃的公理残页`}
                      style={{ background: 'var(--relic)', boxShadow: '0 0 6px var(--relic)' }}
                    />
                  )}
                </span>
                <span className={`text-[10px] leading-tight ${active ? 'font-bold' : 'font-medium'}`}>
                  {t.label}
                </span>
              </button>,
            ]
          })}
        </nav>
      </div>

      {showWorldSwitcher && (
        <WorldSwitcherModal
          activeWorldId={activeWorldId}
          isDark={isDark}
          onSelectWorld={(wid) => {
            setActiveWorldId(wid)
            setActiveTab('map')
            setMapViewLevel('domain')
          }}
          onClose={() => setShowWorldSwitcher(false)}
        />
      )}

      {showWorkshop && (
        <Suspense fallback={null}>
          <WorkshopPreviewModal
            selectedSpot={activeFrontierSpot}
            continentUnified={continentUnified}
            wrongNotebook={wrongNotebook}
            initialTopicDraft={forgeTopicDraft}
            initialPlayGame={forgePlayGame}
            onPinFrontierDraft={(spotId, subjectName, regionName) => {
              saveFrontierDraft(spotId, subjectName, regionName)
              setCacheVersion((v) => v + 1)
            }}
            onGoTeaHouse={() => setActiveTab('teahouse')}
            onLibraryChanged={() => setCacheVersion((v) => v + 1)}
            onClose={() => {
              setShowWorkshop(false)
              setActiveFrontierSpot(null)
              setForgeTopicDraft(null)
              setForgePlayGame(null)
            }}
          />
        </Suspense>
      )}

      {showCoursewareStudio && (
        <Suspense fallback={null}>
          <CoursewareStudioModal
            initialWorldId={activeDomain.worldId}
            onSendToGameForge={(draft) => {
              setForgeTopicDraft(draft)
              setForgePlayGame(null)
              setActiveFrontierSpot(null)
              setShowWorkshop(true)
            }}
            onJumpTeaHouse={() => setActiveTab('teahouse')}
            onArchived={() => setCacheVersion((v) => v + 1)}
            onClose={() => setShowCoursewareStudio(false)}
          />
        </Suspense>
      )}

      {showReminderCenter && (
        <Suspense fallback={null}>
          <ReminderCenterModal
            wrongNotebook={wrongNotebook}
            onNavigateTarget={(target) => {
              if (target === 'mistakes') {
                setActiveTab('library')
                setLibrarySub('mistakes')
                setMistakeFilter('active')
              } else if (target === 'plan') {
                setActiveTab('library')
                setLibrarySub('plan')
              } else {
                setActiveTab('map')
              }
            }}
            onTriggerInAppBanner={(title, body) => {
              setInAppBanner({ title, body })
              window.setTimeout(() => setInAppBanner((cur) => (cur?.title === title ? null : cur)), 6000)
            }}
            onSettingsChanged={() => setCacheVersion((v) => v + 1)}
            onClose={() => setShowReminderCenter(false)}
          />
        </Suspense>
      )}

      {showReunionModal && (
        <ContinentReunionModal
          alreadyUnified={continentUnified}
          chosenEndingId={storyProgress.chosenEndingId}
          onCompleteReunion={(endingId) => {
            recordContinentUnified(endingId)
            setCacheVersion((v) => v + 1)
            setShowReunionModal(false)
            setActiveTab('map')
            setMapViewLevel('atlas')
          }}
          onClose={() => setShowReunionModal(false)}
        />
      )}

      {/* Story Theater Catalog Modal (One-Tap Full Showcase or Episode Picker) */}
      <StoryTheaterModal
        open={showTheaterModal}
        onClose={() => setShowTheaterModal(false)}
        onPlayFullSequence={() => {
          setTheaterSequenceMode(true)
          setActiveCinema('prologue')
        }}
        onSelectEpisode={(episode: TheaterEpisodeKind) => {
          setTheaterSequenceMode(false)
          if (episode === 'cinema-prologue') setActiveCinema('prologue')
          else if (episode === 'cinema-finale') setActiveCinema('finale')
          else if (episode === 'vn-prologue') setActiveVnId('vn-prologue')
          else if (episode === 'vn-mid') setActiveVnId('vn-mid')
          else if (episode === 'vn-finale') setActiveVnId('vn-finale')
        }}
      />

      {/* 16:9 Cinema Animation Overlay (Prologue 6-Shot / Finale 6-Shot) */}
      {activeCinema && (
        <CinemaAnimationOverlay
          film={activeCinema === 'prologue' ? PROLOGUE_CINEMA_SCRIPT : FINALE_CINEMA_SCRIPT}
          onComplete={() => {
            const finishedKind = activeCinema
            setActiveCinema(null)
            if (finishedKind === 'prologue') {
              setActiveVnId('vn-prologue')
            } else {
              setActiveVnId('vn-finale')
            }
          }}
          onSkip={() => {
            const skippedKind = activeCinema
            setActiveCinema(null)
            if (skippedKind === 'finale') {
              setShowReunionModal(true)
            } else if (theaterSequenceMode) {
              setActiveVnId('vn-prologue')
            }
          }}
        />
      )}

      {/* Full-Screen Galgame Visual Novel Chapters */}
      {activeVnId && (
        <GalgameNovelOverlay
          scene={
            activeVnId === 'vn-prologue'
              ? VN_PROLOGUE_BRIDGE
              : activeVnId === 'vn-mid'
                ? VN_MID_TOWER_CONFRONTATION
                : VN_FINALE_BOUNDARY_REUNION
          }
          onComplete={() => {
            const finishedVn = activeVnId
            setActiveVnId(null)
            if (finishedVn === 'vn-prologue') {
              markPrologueSeen()
              setCacheVersion((v) => v + 1)
              if (theaterSequenceMode) setActiveVnId('vn-mid')
            } else if (finishedVn === 'vn-mid' && theaterSequenceMode) {
              setActiveCinema('finale')
            } else if (finishedVn === 'vn-finale') {
              setTheaterSequenceMode(false)
              setShowReunionModal(true)
            }
          }}
        />
      )}

      {/* Post-Battle 2-Line Galgame Facility Repair Feedback (Closes Study -> Story Progress Loop!) */}
      {postBattleEpilogue && (
        <GalgameNovelOverlay
          scene={postBattleEpilogue.scene}
          onComplete={() => {
            const shouldTriggerFinale = postBattleEpilogue.triggersFinale
            setPostBattleEpilogue(null)
            if (shouldTriggerFinale) {
              setTheaterSequenceMode(false)
              setActiveCinema('finale')
            }
          }}
        />
      )}

      {selectedMapNode && (
        <DomainNodeDetailModal
          key={`${selectedMapNode.id}-${selectedMapNodeNonce}`}
          domain={activeDomain}
          node={selectedMapNode}
          isDark={isDark}
          mode={mode}
          loading={loading}
          isCleared={clearedNodeIds.includes(selectedMapNode.id)}
          onModeChange={setMode}
          onStartMathAct={(node) => {
            if (node.schoolStage) {
              setSelectedMapNode(null)
              setSchoolNode(node)
              return
            }
            if (!node.mathTopic) return
            setSelectedMapNode(null)
            void handleStartCampaignAct(node.mathTopic, `${node.subtitle} · ${node.name}`)
          }}
          onOpenMotionLab={() => setShowMotionLab(true)}
          onReturnToAxiom={() => setActiveWorldId('axiom')}
          onClose={() => setSelectedMapNode(null)}
        />
      )}

      {/* Floating Quick Practice & Presets Drawer (Anime.js Powered) */}
      {schoolNode && (
        <GradeBattle topic={schoolNode.name} grade={grade} mode={mode}
          onExit={() => setSchoolNode(null)}
          onWin={() => {
            markGradeStage(schoolNode.id)
            setCacheVersion(v => v + 1)
          }} />
      )}
      {showQuickPractice && (
        <AnimatedModal
          onClose={() => setShowQuickPractice(false)}
          zIndexClass="z-[80]"
          staggerMs={38}
          panelClassName="theme-adaptive-modal obsidian-glass w-full sm:max-w-lg rounded-t-[24px] sm:rounded-[24px] border border-[#e6c36a]/30 p-4 md:p-5 max-h-[calc(var(--vh,1vh)*86)] overflow-y-auto no-scrollbar space-y-4 shadow-2xl"
        >
          {(requestClose) => (
            <>
            <div data-anime-stagger className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <SlidersHorizontal className="w-4 h-4" style={{ color: 'var(--accent)' }} />
                <h3 className="text-sm font-bold font-display ui-text-primary">专项速刷与示范局</h3>
              </div>
              <button
                type="button"
                onClick={requestClose}
                className="p-1.5 rounded-full ui-text-muted hover:ui-text-primary cursor-pointer"
                aria-label="关闭速刷抽屉"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold ui-text-secondary">对局模式</span>
              <div
                className="p-0.5 rounded-[9px] flex items-center border border-[var(--border-subtle)]"
                style={{ background: 'var(--bg-elevated)' }}
              >
                <button
                  type="button"
                  onClick={() => setMode('practice')}
                  className={`px-3 py-1 rounded-[7px] text-xs font-medium cursor-pointer transition ${
                    mode === 'practice' ? 'ui-pill-active' : 'ui-text-secondary'
                  }`}
                >
                  练习
                </button>
                <button
                  type="button"
                  onClick={() => setMode('challenge')}
                  className={`px-3 py-1 rounded-[7px] text-xs font-medium cursor-pointer transition ${
                    mode === 'challenge' ? 'ui-pill-active' : 'ui-text-secondary'
                  }`}
                >
                  挑战 · 5血
                </button>
              </div>
            </div>

            <div className="space-y-2.5">
              <input
                type="text"
                value={goalText}
                onChange={(e) => setGoalText(e.target.value)}
                placeholder="输入学习目标，如：链式法则与极值判断"
                className="w-full px-3 py-2 rounded-[10px] ui-input text-[16px] md:text-xs"
              />
              <div className="flex flex-wrap gap-1.5">
                {GOAL_TYPES.map((gt) => {
                  const active = selectedTypes.includes(gt.id)
                  return (
                    <button
                      key={gt.id}
                      type="button"
                      onClick={() => toggleType(gt.id)}
                      className="px-2.5 py-1.5 rounded-[8px] text-xs font-medium cursor-pointer transition border"
                      style={
                        active
                          ? { background: 'var(--accent-soft)', borderColor: 'var(--accent)', color: 'var(--accent)' }
                          : { background: 'var(--bg-elevated)', borderColor: 'transparent', color: 'var(--text-secondary)' }
                      }
                    >
                      {gt.label}
                    </button>
                  )
                })}
              </div>
              <div className="flex items-center justify-between gap-2">
                <div
                  className="p-0.5 rounded-[9px] flex items-center gap-0.5 border border-[var(--border-subtle)]"
                  style={{ background: 'var(--bg-elevated)' }}
                >
                  {[15, 25, 40].map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setMinutes(m)}
                      className={`px-2.5 py-1 rounded-[7px] text-xs font-medium tabular-nums cursor-pointer ${
                        minutes === m ? 'ui-pill-active' : 'ui-text-secondary'
                      }`}
                    >
                      {m}分
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  disabled={loading}
                  onClick={async () => {
                    setShowQuickPractice(false)
                    await handleGoalStart()
                  }}
                  className="h-9 px-4 rounded-[10px] text-xs font-bold ui-btn-accent flex items-center gap-1.5 cursor-pointer disabled:opacity-45"
                >
                  <Play className="w-3.5 h-3.5 fill-current" />
                  <span>{loading ? '生成中' : '开始专项开局'}</span>
                </button>
              </div>
            </div>

            {presets.length > 0 && (
              <div className="space-y-2 pt-2 border-t border-[var(--border-subtle)]">
                <div className="text-xs font-semibold ui-text-secondary">示范局精选（联网判题）</div>
                <div className="space-y-2">
                  {presets.map((pr, idx) => (
                    <button
                      key={pr.presetId}
                      type="button"
                      disabled={loading}
                      onClick={() => {
                        setShowQuickPractice(false)
                        void handlePresetStart(pr.presetId)
                      }}
                      className="w-full text-left ui-elevated rounded-[12px] p-3 flex items-center justify-between gap-2.5 cursor-pointer hover:border-[var(--accent)] border border-transparent transition"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span
                          className="w-7 h-7 rounded-[8px] flex items-center justify-center text-[11px] font-bold shrink-0"
                          style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}
                        >
                          0{idx + 1}
                        </span>
                        <div className="min-w-0">
                          <div className="text-xs font-bold ui-text-primary truncate">{pr.title}</div>
                          <div className="text-[10px] ui-text-muted truncate">{pr.subtitle}</div>
                        </div>
                      </div>
                      <ArrowUpRight className="w-4 h-4 ui-text-muted shrink-0" />
                    </button>
                  ))}
                </div>
              </div>
            )}
            </>
          )}
        </AnimatedModal>
      )}

      {/* Classroom 6-Digit World Boss Raid Code Modal (Anime.js Powered) */}
      {showRaidModal && (
        <AnimatedModal
          onClose={() => setShowRaidModal(false)}
          zIndexClass="z-[80]"
          staggerMs={42}
          panelClassName="theme-adaptive-modal obsidian-glass w-full sm:max-w-sm max-h-[calc(var(--vh,1vh)*82)] overflow-y-auto rounded-t-[22px] sm:rounded-[22px] border border-[#e6c36a]/30 p-5 space-y-3.5 shadow-2xl"
        >
          {(requestClose) => (
            <>
            <div data-anime-stagger className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <KeyRound className="w-4 h-4 text-[#e6c36a]" />
                <h3 className="text-sm font-bold font-display ui-text-primary">课堂码与班级作业</h3>
              </div>
              <button
                type="button"
                onClick={requestClose}
                className="p-1.5 rounded-full ui-text-muted hover:ui-text-primary cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p data-anime-stagger className="text-[11px] ui-text-muted">输入老师在黑板或大屏投影的 6 位数字口令，全班同步讨伐同一套微积分世界 Boss。</p>
            <div data-anime-stagger className="flex items-center gap-2">
              <input
                type="text"
                inputMode="numeric"
                maxLength={6}
                value={taskCodeInput}
                onChange={(e) => setTaskCodeInput(e.target.value.replace(/\D/g, '').slice(0, 6))}
                placeholder="输入 6 位数字口令"
                className="flex-1 min-w-0 px-3 py-2 rounded-[10px] ui-input font-mono text-[16px] tracking-widest"
              />
              <button
                type="button"
                disabled={joiningTask}
                onClick={async () => {
                  setShowRaidModal(false)
                  await handleJoinTaskCode()
                }}
                className="h-10 px-4 rounded-[10px] text-xs font-bold order-cta cursor-pointer disabled:opacity-45"
              >
                {joiningTask ? '入局' : '立即进入'}
              </button>
            </div>
            <StudentInbox inbox={inbox} busy={joiningTask} onStart={code => {
              setShowRaidModal(false)
              void handleJoinTaskCode(code)
            }} />
            </>
          )}
        </AnimatedModal>
      )}

      {showUpload && (
        <HomeworkUploadModal
          initialMode={mode}
          initialWorldId={activeDomain.worldId}
          onOpenMotionLab={() => setShowMotionLab(true)}
          onOpenCoursewareStudio={() => setShowCoursewareStudio(true)}
          onJumpTeaHouse={() => setActiveTab('teahouse')}
          onDataChanged={() => setCacheVersion((v) => v + 1)}
          onClose={() => setShowUpload(false)}
          onBattleCreated={(b) => {
            setShowUpload(false)
            onStartBattle(b)
          }}
        />
      )}

      {showMotionLab && (
        <MotionCalculusLabModal
          mode={mode}
          onClose={() => setShowMotionLab(false)}
          onBattleCreated={(b) => {
            setShowMotionLab(false)
            onStartBattle(b)
          }}
        />
      )}

      {activeArcadeWorld && (
        <Suspense fallback={null}>
          <DisciplineArcadeModal
            worldId={activeArcadeWorld}
            onClose={() => setActiveArcadeWorld(null)}
            onCompleted={() => setCacheVersion((v) => v + 1)}
            onSwitchToPhysicsSensor={() => setShowMotionLab(true)}
          />
        </Suspense>
      )}

      {(!subjectPrefs.hasCompletedOnboarding && introCompleted && !pendingQrJoinCode) && (
        <SubjectSelectionModal
          mode="onboarding"
          onTrial={onStartBattle}
          initialPrefs={subjectPrefs}
          onConfirm={(nextPrefs) => {
            saveSubjectPrefs(nextPrefs)
            if (nextPrefs.selectedWorldIds.length > 0 && !nextPrefs.selectedWorldIds.includes(activeWorldId)) {
              setActiveWorldId(nextPrefs.selectedWorldIds[0])
            }
            gameSfx.playStepClear()
            setCacheVersion((v) => v + 1)
            if (!loadStoryProgress().prologueSeen) {
              setShowPrologueInvite(true)
            }
          }}
        />
      )}

      {showPrologueInvite && (
        <PrologueInvitationModal
          selectedWorldIds={subjectPrefs.selectedWorldIds}
          customSubjectName={subjectPrefs.customSubjectEnabled ? subjectPrefs.customSubjectName : undefined}
          onPlayPrologue={() => {
            markPrologueSeen()
            setPrologueRibbonDismissed(true)
            setShowPrologueInvite(false)
            setActiveTab('map')
            setMapViewLevel('atlas')
            setCacheVersion((v) => v + 1)
            setTheaterSequenceMode(false)
            setActiveCinema('prologue')
          }}
          onSkipToMap={() => {
            markPrologueSeen()
            setPrologueRibbonDismissed(true)
            setShowPrologueInvite(false)
            setActiveTab('map')
            setMapViewLevel('atlas')
            setCacheVersion((v) => v + 1)
            if (!hasSeenOnboardingTour()) {
              setShowOnboardingTour(true)
            }
          }}
        />
      )}

      {showOnboardingTour && (
        <OnboardingTourModal
          onClose={() => setShowOnboardingTour(false)}
          onQuickJump={(target) => {
            if (target === 'upload') setShowUpload(true)
            else if (target === 'library') {
              setActiveTab('library')
              setLibrarySub('mistakes')
              onRefreshData()
            } else if (target === 'forge') setShowWorkshop(true)
            else if (target === 'teacher') setShowTeacher(true)
          }}
        />
      )}

      {showSubjectEditor && (
        <SubjectSelectionModal
          mode="edit"
          initialPrefs={subjectPrefs}
          onConfirm={(nextPrefs) => {
            saveSubjectPrefs(nextPrefs)
            gameSfx.playStepClear()
            setShowSubjectEditor(false)
            setCacheVersion((v) => v + 1)
          }}
          onClose={() => setShowSubjectEditor(false)}
        />
      )}

      {showTeacher && (
        <TeacherDashboardModal
          onClose={() => setShowTeacher(false)}
          onVerifyUpdated={onRefreshData}
        />
      )}

      {showCompliance && <ComplianceAboutModal onClose={() => setShowCompliance(false)} />}

      <AchievementToast suppressed={suppressAchievementToast} />
    </RubberBandViewport>
  )
}
