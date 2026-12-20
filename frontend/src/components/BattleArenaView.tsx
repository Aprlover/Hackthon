import { MasteryPanel } from './MasteryPanel'
import { recordEvidence } from '../utils/mastery'
import {
  Activity,
  ArrowLeft,
  BookMarked,
  Check,
  CheckCircle2,
  Compass,
  Copy,
  Eye,
  EyeOff,
  Flame,
  HelpCircle,
  Pause,
  Play,
  ShieldAlert,
  Sparkles,
  Swords,
  Trophy,
  X,
} from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { api } from '../api'
import { getDomainById } from '../data/axiomverseDomains'
import { AXIOM_CAMPAIGN_ACTS, buildActCutscene, buildWorldBossCutscene, type CutsceneScript } from '../data/storyScripts'
import type {
  AnimationEvent,
  BattleState,
  FailureComicPack,
  SettlementData,
  SpeedMode,
  StoryPack,
  TangentPreview,
} from '../types'
import { animateFeedbackPop, animateProblemCardTransition } from '../utils/animeMotion'
import { getDomainBackdropUrl } from '../utils/coverCapture'
import { formatHumanMathText, normalizeHumanInputToSympy, sympyToHumanLatex } from '../utils/mathFormat'
import {
  markActSeen,
  recordHomeworkStoryContribution,
  recordWorldBossCleared,
  saveBattleHistory,
} from '../utils/v5LearningStore'
import type { HeroMood, InGameDialogueData, RivalMood } from './AnimeDialogueBox'
import { AnimatedModal } from './AnimatedModal'
import { AxiomBoard3D } from './AxiomBoard3D'
import { ExecutionFinisher } from './ExecutionFinisher'
import { FailureComicModal } from './FailureComicModal'
import { FormulaKeyboard } from './FormulaKeyboard'
import { ProblemFolio } from './ProblemFolio'
import { MathLatex } from './MathLatex'
import { MicroTextbookModal } from './MicroTextbookModal'
import { RubberBandViewport } from './RubberBandViewport'
import { StoryCutsceneOverlay } from './StoryCutsceneOverlay'
import { TangentCalibrator } from './TangentCalibrator'

interface Props {
  initialBattle: BattleState
  onPractice: (battle: BattleState) => void
  onExit: () => void
}

/** 战斗气泡只播角色台词：按题型匹配七幕剧本的汐开场白 */
function campaignHeroLine(topic: string, index: number): string | null {
  const act = AXIOM_CAMPAIGN_ACTS.find((a) => a.topic === topic)
  if (!act || act.heroOpenings.length === 0) return null
  return act.heroOpenings[index % act.heroOpenings.length]
}

export function BattleArenaView({ initialBattle, onExit, onPractice }: Props) {
  const helped = useRef(new Set<string>())
  const [battle, setBattle] = useState<BattleState>(initialBattle)
  const [story, setStory] = useState<StoryPack | null>(initialBattle.storyPack || null)
  const [comicPack, setComicPack] = useState<FailureComicPack | null>(null)
  const [answerInput, setAnswerInput] = useState('')
  const [processSummary, setProcessSummary] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [recognizingPhoto, setRecognizingPhoto] = useState(false)
  const [animatingAdvance, setAnimatingAdvance] = useState(false)
  const [enteringScene, setEnteringScene] = useState(false)

  const [speedMode, setSpeedMode] = useState<SpeedMode>('1x')
  const [paused, setPaused] = useState(false)
  const [focusMode, setFocusMode] = useState(false)
  const [theaterMode, setTheaterMode] = useState(false)

  // Skippable opening visual-novel cutscene for World Boss Raid & Campaign Acts
  const introScript = useMemo<CutsceneScript | null>(() => {
    if (initialBattle.isWorldBoss && initialBattle.worldBossCode) {
      return buildWorldBossCutscene(
        initialBattle.worldBossCode,
        initialBattle.title,
        initialBattle.goalText,
        initialBattle.totalProblems,
        initialBattle.problems[0]?.problemType || 'derivative',
      )
    }
    if (initialBattle.playCutscene) {
      const topic = initialBattle.campaignActTopic || initialBattle.problems[0]?.problemType || 'derivative'
      return buildActCutscene(topic)
    }
    return null
  }, [initialBattle])
  const [showIntroCutscene, setShowIntroCutscene] = useState<boolean>(() => Boolean(introScript))
  const [insightBuffWon, setInsightBuffWon] = useState(false)
  const [isMobile, setIsMobile] = useState(() => (typeof window !== 'undefined' ? window.innerWidth < 768 : false))
  const [showScaffold, setShowScaffold] = useState(false)
  const [showTextbook, setShowTextbook] = useState(false)
  const [mobileSheet, setMobileSheet] = useState<null | 'tangent' | 'intel'>(null)

  useEffect(() => {
    const onResize = () => setIsMobile(window.innerWidth < 768)
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [])

  const [animEvent, setAnimEvent] = useState<AnimationEvent | null>(null)
  const [eventNonce, setEventNonce] = useState(0)
  const [dialogueState, setDialogueState] = useState<{
    heroMood: HeroMood
    heroLine: string
    heroUrgent: boolean
    rivalMood: RivalMood
    rivalLine: string
    rivalUrgent: boolean
    key: string
  } | null>(null)
  const [tangentPreview, setTangentPreview] = useState<TangentPreview | null>(null)
  const [feedbackBanner, setFeedbackBanner] = useState<{
    kind: 'ok' | 'err' | 'warn'
    title: string
    detail: string
    ruleHint?: string | null
    aiMistake?: string | null
  } | null>(null)
  const [revealedInfo, setRevealedInfo] = useState<{ display: string; explanation: string; notice: string } | null>(null)

  const [settlement, setSettlement] = useState<SettlementData | null>(null)
  const [battleMistakes, setBattleMistakes] = useState<Array<{
    problemId: string
    stem: string
    pieceName: string
    userAnswer?: string
    reason: string
    standardDisplay: string
  }>>([])
  const [copiedSummary, setCopiedSummary] = useState(false)
  const [showFinisher, setShowFinisher] = useState(false)
  const [showFailureComic, setShowFailureComic] = useState(false)

  // Deferred advance refs: keep CURRENT problem & green tangent & defeated enemy visible until 3D capture completes!
  const pendingBattleRef = useRef<BattleState | null>(null)
  const pendingSettlementRef = useRef<SettlementData | null>(null)
  const submitLockRef = useRef(false)
  const timeoutInFlightRef = useRef(false)
  const comicPreparedRef = useRef(false)
  const problemCardRef = useRef<HTMLDivElement | null>(null)
  const feedbackDesktopRef = useRef<HTMLDivElement | null>(null)

  const currentProb = battle.problems[battle.currentIndex] || battle.problems[battle.problems.length - 1]
  const [timeLeft, setTimeLeft] = useState<number>(currentProb?.timeLimitSec || 300)
  const activeRegionId = story?.worldId || 'axiom'
  const arenaDomain = getDomainById(activeRegionId)
  const arenaBackdropUrl = getDomainBackdropUrl(activeRegionId)

  useEffect(() => {
    return animateProblemCardTransition(problemCardRef.current)
  }, [currentProb?.problemId])

  useEffect(() => {
    if (!feedbackBanner) return
    return animateFeedbackPop(feedbackDesktopRef.current, feedbackBanner.kind)
  }, [feedbackBanner])

  // Async Story Director + early Failure Comic pre-warming for Challenge Mode
  useEffect(() => {
    let active = true
    api
      .generateStoryAsync(initialBattle.battleId, initialBattle.goalText)
      .then((sp) => {
        if (!active) return
        setStory(sp)
        // Pre-prepare story-aware failure comic in advance so GPT image generation finishes before 0 HP!
        if (initialBattle.mode === 'challenge' && !comicPreparedRef.current) {
          comicPreparedRef.current = true
          api
            .prepareFailureComic(initialBattle.battleId)
            .then((pack) => {
              if (active) setComicPack(pack)
            })
            .catch(() => {})
        }
      })
      .catch(() => {
        // Silent fallback: already initialized with preset_fallback story
      })
    return () => {
      active = false
    }
  }, [initialBattle.battleId, initialBattle.goalText, initialBattle.mode])

  // Sync timer & reset per-problem transient UI ONLY when problemId actually changes
  useEffect(() => {
    if (!currentProb) return
    setTimeLeft(currentProb.timeLimitSec)
    setAnswerInput('')
    setProcessSummary('')
    setShowScaffold(false)
    setTangentPreview(null)
    setRevealedInfo(null)
    setDialogueState(null)
    timeoutInFlightRef.current = false
  }, [currentProb?.problemId, currentProb?.timeLimitSec])

  // Pure countdown tick (freezes cleanly during entrance animation, intro cutscene, pause, textbook review, recognition, or advance!)
  useEffect(() => {
    if (
      paused || showFinisher ||
      showTextbook ||
      showIntroCutscene ||
      enteringScene ||
      submitting ||
      recognizingPhoto ||
      animatingAdvance ||
      settlement ||
      !currentProb
    ) {
      return
    }
    const timer = window.setInterval(() => {
      setTimeLeft((prev) => (prev > 0 ? prev - 1 : 0))
    }, 1000)
    return () => clearInterval(timer)
  }, [paused, showFinisher, showTextbook, showIntroCutscene, enteringScene, submitting, recognizingPhoto, animatingAdvance, settlement, currentProb?.problemId])

  const handleTimeout = useCallback(async () => {
    if (!currentProb || settlement || timeoutInFlightRef.current) return
    helped.current.add(currentProb.problemId)
    timeoutInFlightRef.current = true
    try {
      const res = await api.reportTimeout(battle.battleId, currentProb.problemId)
      const fresh = await api.getBattle(battle.battleId)
      setBattle(fresh)
      setTimeLeft(res.resetTimeSec)
      setAnimEvent(res.animationEvent)
      setEventNonce((n) => n + 1)
      setDialogueState({
        heroMood: 'sweat',
        heroLine: '糟了，时间居然归零了……先深呼吸看提示，稳住就能追回来！',
        heroUrgent: true,
        rivalMood: 'angry',
        rivalLine: '发什么呆呢！本君的棋盘可不会白白等你——接招吧！',
        rivalUrgent: true,
        key: `timeout-${Date.now()}`,
      })
      setFeedbackBanner({
        kind: 'warn',
        title: battle.mode === 'challenge' ? '倒计时归零 · 黑棋发动行动（-1 生命）' : '节奏提醒（练习模式不扣血）',
        detail: res.unlockedHint ? `已自动解锁提示：${res.unlockedHint}` : '计时已重置为原时长的一半，请继续完成本题。',
      })
    } catch {
      // ignore transient timeout error
    } finally {
      timeoutInFlightRef.current = false
    }
  }, [battle.battleId, battle.mode, currentProb, settlement])

  // Trigger timeout cleanly when timeLeft reaches 0
  useEffect(() => {
    if (
      timeLeft === 0 &&
      !paused && !showFinisher &&
      !showIntroCutscene &&
      !enteringScene &&
      !submitting &&
      !animatingAdvance &&
      !settlement &&
      currentProb
    ) {
      void handleTimeout()
    }
  }, [timeLeft, paused, showFinisher, showIntroCutscene, enteringScene, submitting, animatingAdvance, settlement, currentProb, handleTimeout])

  // Called by AxiomBoard3D strictly AFTER the 3D capture/shatter animation completes!
  const handleCutsceneComplete = useCallback(() => {
    const nextBattle = pendingBattleRef.current
    const nextSettlement = pendingSettlementRef.current
    pendingBattleRef.current = null
    pendingSettlementRef.current = null
    submitLockRef.current = false
    setAnimatingAdvance(false)

    if (nextBattle) {
      setBattle(nextBattle)
    }
    if (nextSettlement) {
      setSettlement(nextSettlement)
      const resolvedBattle = nextBattle || battle
      let homeworkChapterNo: number | undefined
      if (resolvedBattle.sourceType === 'photo_homework') {
        const solvedTopics = resolvedBattle.problems
          .filter((p) => p.status === 'solved')
          .map((p) => p.problemType)
        const topicsToRecord = solvedTopics.length > 0
          ? solvedTopics
          : resolvedBattle.problems.map((p) => p.problemType)
        if (topicsToRecord.length > 0) {
          const updatedStory = recordHomeworkStoryContribution(topicsToRecord)
          homeworkChapterNo = updatedStory.homeworkChaptersCompleted
        }
      }
      saveBattleHistory({
        battleId: resolvedBattle.battleId,
        title: resolvedBattle.title,
        mode: resolvedBattle.mode,
        stars: nextSettlement.stars,
        verdict: nextSettlement.verdict,
        endingType: nextSettlement.endingType,
        maxCombo: nextSettlement.maxCombo,
        totalProblems: resolvedBattle.totalProblems,
        sourceType: resolvedBattle.sourceType,
        homeworkChapterNo,
        isWorldBoss: initialBattle.isWorldBoss,
        taskCode: initialBattle.worldBossCode,
      })
      if (initialBattle.isWorldBoss) {
        recordWorldBossCleared(initialBattle.worldBossCode || resolvedBattle.title)
      }
      if (nextSettlement.triggerFullExecution) {
        setShowFinisher(true)
      } else if (nextSettlement.triggerFailureComic) {
        // Refresh pre-generated comic with exact missedTopics before opening
        api
          .prepareFailureComic(battle.battleId, nextSettlement.missedTopics)
          .then((pack) => setComicPack(pack))
          .catch(() => {})
          .finally(() => setShowFailureComic(true))
      }
    }
  }, [battle, initialBattle.isWorldBoss, initialBattle.worldBossCode])

  const handleSubmit = async () => {
    if (!currentProb || !answerInput.trim() || submitting || animatingAdvance || submitLockRef.current) return
    submitLockRef.current = true
    setSubmitting(true)
    try {
      const res = await api.submitAnswer(battle.battleId, {
        problemId: currentProb.problemId,
        studentAnswer: normalizeHumanInputToSympy(answerInput),
        processSummary,
        inputSource: processSummary ? 'photo_confirmed' : 'formula_keyboard',
      })
      const fresh = await api.getBattle(battle.battleId)

      if (res.tangentPreview) {
        setTangentPreview(res.tangentPreview)
      }

      if (res.awaitingConfirmation) {
        setBattle(fresh)
        setFeedbackBanner({ kind: 'warn', title: res.feedbackTitle, detail: res.feedbackDetail })
        return
      }

      recordEvidence(currentProb, res.correct, helped.current.has(currentProb.problemId),
        res.ruleMistakeHint ?? '', initialBattle.practiceFocus)
      setFeedbackBanner({
        kind: res.correct ? 'ok' : 'err',
        title: res.feedbackTitle,
        detail: res.feedbackDetail,
        ruleHint: res.ruleMistakeHint,
        aiMistake: res.aiSuspectedMistake,
      })

      if (res.correct) {
        const isParry = res.animationEvent?.combatOutcome === 'parry_riposte'
        const isFinal = battle.currentIndex === battle.totalProblems - 1
        setDialogueState({
          heroMood: 'smug',
          heroLine: isFinal
            ? '推导完毕，公理归位！这一步——就是彻底将死！'
            : isParry
              ? '抓到破绽了！刚才那一手反击——完美弹反！'
              : '推导完毕，公理归位。这一步，看你怎么挡！',
          heroUrgent: isFinal,
          rivalMood: isFinal ? 'defeat' : 'panic',
          rivalLine: isFinal
            ? '什、什么？！连最后的铁笼都被你一刀劈开了……本君才没输呢！'
            : '什、什么？！居然连内层陷阱都被你一眼看穿了？！不可能！',
          rivalUrgent: true,
          key: `ok-${Date.now()}`,
        })
        // DEFERRED ADVANCE: keep current problem, aligned green tangent, and target enemy on screen
        // while the White Rook captures & shatters THIS enemy on the 8x8 board!
        pendingBattleRef.current = fresh
        pendingSettlementRef.current = res.battleCompleted && res.settlement ? res.settlement : null
        setAnimatingAdvance(true)
        setAnimEvent(res.animationEvent)
        setEventNonce((n) => n + 1)
      } else {
        const reasonText = res.aiSuspectedMistake || res.ruleMistakeHint || res.feedbackDetail || '推导步骤或符号化简存在偏差'
        const submittedText = answerInput.trim()
        setBattleMistakes((prev) => [
          ...prev,
          {
            problemId: currentProb.problemId,
            stem: currentProb.stem,
            pieceName: currentProb.pieceName,
            userAnswer: submittedText || undefined,
            reason: reasonText,
            standardDisplay: currentProb.standardAnswer.standardDisplay,
          },
        ])
        const isNear = res.animationEvent?.combatOutcome === 'near_miss_blocked'
        setDialogueState({
          heroMood: isNear ? 'sweat' : 'angry',
          heroLine: isNear
            ? '呜哇差一点就被格挡弹开了……没事，思路很近，微调一下立刻翻盘！'
            : '又是这种刁钻陷阱？！……别慌，错因已经抓到了，下一手一定打回去！',
          heroUrgent: !isNear,
          rivalMood: 'smug',
          rivalLine: isNear
            ? '哼，差点让你蒙混过关——不过差一点也是差，回去重算！'
            : '哈哈，果然踩进我设好的陷阱里了吧？乖乖接下反击！',
          rivalUrgent: false,
          key: `err-${Date.now()}`,
        })
        // Wrong answer: stay on same problem, update HP/hints/redMark immediately & play block/counter animation
        setBattle(fresh)
        setAnimEvent(res.animationEvent)
        setEventNonce((n) => n + 1)
        // If Challenge HP is getting low, refresh pre-generated story failure comic with real missed topics!
        if (fresh.mode === 'challenge' && fresh.hp <= 2) {
          const missed = Array.from(new Set(fresh.problems.filter((p) => p.redMark).map((p) => p.pieceName)))
          api
            .prepareFailureComic(fresh.battleId, missed)
            .then((pack) => setComicPack(pack))
            .catch(() => {})
        }
      }
    } catch (e) {
      setFeedbackBanner({
        kind: 'warn',
        title: '提交失败',
        detail: e instanceof Error ? e.message : '网络异常，请重试',
      })
    } finally {
      setSubmitting(false)
      // Keep submitLockRef locked across deferred 3D advance cutscene until handleCutsceneComplete fires
      if (!pendingBattleRef.current && !pendingSettlementRef.current) {
        submitLockRef.current = false
      }
    }
  }

  const handlePhotoAnswer = async (base64: string) => {
    if (!currentProb) return
    setRecognizingPhoto(true)
    try {
      const res = await api.recognizeAnswerImage(base64, currentProb.problemType)
      setAnswerInput(res.recognizedSympy || res.recognizedText)
      setProcessSummary(res.processSummary)
      setFeedbackBanner({
        kind: 'warn',
        title: '已识别手写答案（请确认后提交）',
        detail: `识别结果：${res.recognizedSympy || res.recognizedText}。如有误可直接在输入框修改。`,
      })
    } catch (e) {
      setFeedbackBanner({
        kind: 'warn',
        title: '答案照片识别不可用',
        detail: e instanceof Error ? e.message : '请改用下方公式键盘直接输入最终答案。',
      })
    } finally {
      setRecognizingPhoto(false)
    }
  }

  const handleReveal = async () => {
    if (!currentProb) return
    helped.current.add(currentProb.problemId)
    const res = await api.revealAnswer(battle.battleId, currentProb.problemId)
    setRevealedInfo({ display: res.standardDisplay, explanation: res.explanation, notice: res.notice })
    setBattleMistakes((prev) => {
      if (prev.some((m) => m.problemId === currentProb.problemId)) return prev
      return [
        ...prev,
        {
          problemId: currentProb.problemId,
          stem: currentProb.stem,
          pieceName: currentProb.pieceName,
          reason: '本题借助了完整解析提示，建议遮住步骤独立复推一遍',
          standardDisplay: res.standardDisplay,
        },
      ]
    })
    const fresh = await api.getBattle(battle.battleId)
    setBattle(fresh)
  }

  // Demo helper: fill standard answer in natural human math style (e.g. `2x+2`, `2xcos(x^2)`)
  const handleDemoAutoFill = () => {
    if (!currentProb) return
    helped.current.add(currentProb.problemId)
    const st = currentProb.standardAnswer.structured
    const cleanHuman = (raw: string) =>
      raw.replace(/\*\*/g, '^').replace(/(\d)\*([a-zA-Z(])/g, '$1$2').replace(/([a-zA-Z)])\*([a-zA-Z(])/g, '$1$2')
    if (currentProb.problemType === 'derivative' || currentProb.problemType === 'higher_derivative') {
      setAnswerInput(cleanHuman(String(st.derivativeSympy || '')))
    } else if (currentProb.problemType === 'indefinite_integral') {
      setAnswerInput(cleanHuman(String(st.antiderivativeSympy || '')))
    } else if (currentProb.problemType === 'limit') {
      setAnswerInput(cleanHuman(String(st.limitSympy || '')))
    } else if (currentProb.problemType === 'definite_integral') {
      setAnswerInput(String(st.exactSympy || ''))
    } else {
      const key = currentProb.problemType === 'extrema' ? 'extremaPoints' : 'inflectionPoints'
      const pts = (st[key] as Array<{ x: string }>) || []
      setAnswerInput(pts.length > 0 ? pts.map((p) => p.x).join(', ') : 'none')
    }
  }

  const formatSec = (sec: number) => {
    const m = Math.floor(sec / 60)
    const s = sec % 60
    return `${m}:${s.toString().padStart(2, '0')}`
  }

  const urgencyRatio =
    currentProb && currentProb.timeLimitSec > 0 && timeLeft < currentProb.timeLimitSec * 0.2
      ? 1 - timeLeft / (currentProb.timeLimitSec * 0.2)
      : 0

  const problemRoles = battle.problems.map((p) => p.pieceRole)

  const inGameDialogue: InGameDialogueData | null =
    !settlement && currentProb
      ? {
          heroMood:
            dialogueState?.heroMood ||
            (urgencyRatio > 0.25 && !focusMode ? 'sweat' : battle.currentIndex === battle.totalProblems - 1 ? 'angry' : 'calm'),
          heroLine:
            dialogueState?.heroLine ||
            (battle.currentIndex === battle.totalProblems - 1
              ? '最后一枚铁笼黑王就在眼前——稳住思路，这一步彻底收官！'
              : campaignHeroLine(currentProb.problemType, battle.currentIndex) ||
                `第 ${battle.currentIndex + 1} 关……让我看看这题藏了什么规律。`),
          heroUrgent: dialogueState?.heroUrgent ?? (urgencyRatio > 0.45 && !focusMode),
          rivalMood: dialogueState?.rivalMood || 'smug',
          rivalLine: dialogueState?.rivalLine || `「${currentProb.openingTaunt}」`,
          rivalUrgent: dialogueState?.rivalUrgent ?? false,
          dialogueKey: dialogueState?.key || currentProb.problemId,
        }
      : null

  const displayFormulaLatex = currentProb
    ? ['definite_integral', 'indefinite_integral', 'limit', 'higher_derivative'].includes(currentProb.problemType)
      ? currentProb.standardAnswer.exprLatex
      : `f(${currentProb.variable}) = ${currentProb.standardAnswer.exprLatex}`
    : ''

  const cycleSpeedMode = () => {
    setSpeedMode((prev) => (prev === '1x' ? '2x' : prev === '2x' ? 'skip' : '1x'))
  }

  const compactInstruction = currentProb
    ? currentProb.problemType === 'derivative'
      ? `求下方函数的一阶导数 f'(${currentProb.variable})`
      : currentProb.problemType === 'higher_derivative'
        ? `求下方函数的 ${String(currentProb.standardAnswer.structured.order || 2)} 阶导数`
        : currentProb.problemType === 'extrema'
          ? `求下方函数的极值点 ${currentProb.variable}`
          : currentProb.problemType === 'inflection'
            ? `求下方函数的凹凸拐点 ${currentProb.variable}`
            : currentProb.problemType === 'indefinite_integral'
              ? '求下方不定积分的一个原函数（+C 可省略）'
              : currentProb.problemType === 'limit'
                ? '求极限（无穷填 ±oo，不存在填 none）'
                : '计算下方定积分的精确值'
    : ''

  const problemTypeBadge = currentProb
    ? currentProb.problemType === 'derivative'
      ? { label: '一阶求导', color: '#22d3ee' }
      : currentProb.problemType === 'higher_derivative'
        ? { label: '高阶导数', color: '#38bdf8' }
        : currentProb.problemType === 'extrema'
          ? { label: '单调极值', color: '#e6c36a' }
          : currentProb.problemType === 'inflection'
            ? { label: '凹凸拐点', color: '#f59e0b' }
            : currentProb.problemType === 'indefinite_integral'
              ? { label: '不定积分', color: '#c084fc' }
              : currentProb.problemType === 'limit'
                ? { label: '极限计算', color: '#34d399' }
                : { label: '定积分', color: '#a855f7' }
    : { label: '微积分', color: '#22d3ee' }

  return (
    <RubberBandViewport>
      <div className="force-dark relative min-h-full w-full overflow-x-hidden">
        {/* Continent-Matched Atmospheric Backdrop Layer */}
        <img
          src={arenaBackdropUrl}
          alt=""
          aria-hidden="true"
          className="pointer-events-none select-none fixed inset-0 w-full h-full object-cover opacity-90 scale-[1.02] transition-opacity duration-500"
          style={{ filter: 'saturate(1.1) brightness(1.06) contrast(1.05)' }}
        />
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-0"
          style={{
            background: `radial-gradient(88% 58% at 50% 22%, ${arenaDomain.accent}1c 0%, rgba(5, 10, 19, 0.28) 46%, rgba(4, 8, 15, 0.62) 100%), linear-gradient(180deg, rgba(4, 9, 18, 0.20) 0%, rgba(4, 9, 18, 0.36) 55%, rgba(4, 8, 15, 0.68) 100%)`,
          }}
        />

      <div
        className={`relative z-10 h-full md:h-auto w-full max-w-full min-w-0 overflow-x-hidden ${
          theaterMode ? 'md:max-w-7xl' : 'md:max-w-5xl'
        } mx-auto px-2.5 md:px-5 pt-1.5 pb-1 md:py-4 flex flex-col md:block gap-2 md:space-y-3.5 transition-all duration-300 safe-top safe-bottom`}
      >
        {/* Top Minimalist HUD Bar (Refined SaaS style, tabular-nums, Dark/Light switch) */}
        <div className="shrink-0 ui-surface rounded-[14px] px-2.5 py-1.5 md:px-3.5 md:py-2 flex items-center justify-between gap-1.5 md:gap-2 text-xs">
          <div className="flex items-center gap-1.5 md:gap-2.5 min-w-0">
            <button
              type="button"
              onClick={onExit}
              className="w-8 h-8 rounded-[9px] ui-elevated hover:border-[var(--border-strong)] ui-text-secondary hover:ui-text-primary flex items-center justify-center cursor-pointer shrink-0 transition"
              title="返回工作台"
            >
              <ArrowLeft className="w-4 h-4" strokeWidth={1.8} />
            </button>
            {initialBattle.isWorldBoss && (
              <span
                className="md:hidden inline-flex items-center gap-1 px-2 py-1 rounded-[8px] text-[10px] font-bold shrink-0"
                style={{ background: 'var(--semantic-err-soft)', color: 'var(--semantic-err)' }}
              >
                <Swords className="w-3 h-3" />
                世界Boss
              </span>
            )}
            <div className="hidden md:block min-w-0">
              <div className="flex items-center gap-1.5 min-w-0">
                {initialBattle.isWorldBoss && (
                  <span
                    className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-[6px] text-[10px] font-bold shrink-0"
                    style={{ background: 'var(--semantic-err-soft)', color: 'var(--semantic-err)' }}
                  >
                    <Swords className="w-3 h-3" />
                    世界Boss{initialBattle.worldBossCode ? ` · ${initialBattle.worldBossCode}` : ''}
                  </span>
                )}
                <span className="font-semibold ui-text-primary truncate">{story?.episodeTitle || battle.title}</span>
              </div>
              <div className="text-[11px] ui-text-muted">
                {battle.mode === 'challenge' ? '挑战模式 · 无伤通关解锁处决' : '练习模式 · 超时不扣血'}
                {insightBuffWon ? ' · ✨ 洞察加护生效中' : ''}
              </div>
            </div>
          </div>

          {/* HP, Combo, Timer & Controls */}
          <div className="flex items-center gap-1.5 md:gap-2 shrink-0 tabular-nums">
            {battle.mode === 'challenge' && (
              <div
                className="flex items-center gap-[3px] px-1.5 py-1 rounded-[8px]"
                title={`秩序水晶 ${battle.hp}/${battle.maxHp}`}
                aria-label={`秩序水晶 ${battle.hp}/${battle.maxHp}`}
                style={{ background: 'rgba(63,224,238,0.07)', border: '1px solid rgba(63,224,238,0.18)' }}
              >
                {Array.from({ length: battle.maxHp }).map((_, i) => {
                  const alive = i < battle.hp
                  return (
                    <span
                      key={i}
                      className="block w-[7px] h-[11px] transition-all duration-300"
                      style={{
                        clipPath: 'polygon(50% 0, 100% 40%, 50% 100%, 0 40%)',
                        background: alive
                          ? 'linear-gradient(180deg, #b8fbff 0%, #22c7d9 55%, #0a7f90 100%)'
                          : 'rgba(255,90,78,0.28)',
                        filter: alive ? 'drop-shadow(0 0 3px rgba(63,224,238,0.8))' : 'none',
                        transform: alive ? 'scale(1)' : 'scale(0.82)',
                      }}
                    />
                  )
                })}
              </div>
            )}

            {battle.combo > 0 && (
              <div
                className="flex items-center gap-0.5 px-2 py-1 md:px-2.5 rounded-[8px] font-semibold text-[11px] md:text-xs"
                style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}
              >
                <Flame className="w-3 h-3 md:w-3.5 md:h-3.5" />
                x{battle.combo}
              </div>
            )}

            <div
              className="px-2 py-1 md:px-2.5 rounded-[8px] font-semibold text-[11px] md:text-xs ui-elevated ui-text-primary"
              style={
                urgencyRatio > 0 && !focusMode
                  ? { background: 'var(--semantic-err-soft)', color: 'var(--semantic-err)', borderColor: 'transparent' }
                  : undefined
              }
            >
              {formatSec(timeLeft)}
            </div>

            <button
              type="button"
              onClick={() => setPaused((p) => !p)}
              className="h-7 md:h-8 px-2 md:px-2.5 rounded-[8px] ui-elevated ui-text-secondary hover:ui-text-primary flex items-center gap-1 cursor-pointer transition"
              title={paused ? '继续' : '暂停'}
            >
              {paused ? <Play className="w-3.5 h-3.5" style={{ color: 'var(--semantic-ok)' }} /> : <Pause className="w-3.5 h-3.5" />}
              <span className="hidden md:inline">{paused ? '继续' : '暂停'}</span>
            </button>

            <button
              type="button"
              onClick={() => setFocusMode((f) => !f)}
              className="hidden sm:flex h-8 w-8 items-center justify-center rounded-[8px] ui-elevated ui-text-secondary hover:ui-text-primary cursor-pointer transition"
              style={focusMode ? { background: 'var(--semantic-ok-soft)', color: 'var(--semantic-ok)' } : undefined}
              title="专注模式"
            >
              {focusMode ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
            </button>

            {/* Mobile Compact Single-Tap Speed Cycle */}
            <button
              type="button"
              onClick={cycleSpeedMode}
              className="md:hidden h-7 px-2 rounded-[8px] ui-pill-active font-semibold text-[11px] cursor-pointer whitespace-nowrap"
              title="切换动画倍速"
            >
              {speedMode === 'skip' ? '速通' : speedMode}
            </button>

            {/* Desktop 3-Way Animation Speed Toggle */}
            <div
              className="hidden md:flex p-0.5 rounded-[9px] border border-[var(--border-subtle)]"
              style={{ background: 'var(--bg-elevated)' }}
            >
              {(['1x', '2x', 'skip'] as SpeedMode[]).map((sm) => (
                <button
                  key={sm}
                  type="button"
                  onClick={() => setSpeedMode(sm)}
                  className={`px-2 py-1 rounded-[7px] text-[11px] font-medium cursor-pointer transition ${
                    speedMode === sm ? 'ui-pill-active' : 'ui-text-secondary hover:ui-text-primary'
                  }`}
                >
                  {sm === 'skip' ? '速通' : sm}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Standard 8x8 Luxury 3D Axiom Chessboard (Defer heavy WebGL init until opening cutscene completes so mobile never stalls!) */}
        <div className="w-full max-w-full min-w-0 flex-1 min-h-[230px] md:flex-none md:min-h-0 overflow-hidden">
          {showIntroCutscene && introScript ? (
            <div className="w-full h-full min-h-[220px] md:h-[350px] sm:md:h-[460px] rounded-[14px] border border-[var(--border-strong)] bg-[#060d18] flex items-center justify-center text-xs text-slate-400">
              正在展开战前剧情……
            </div>
          ) : (
            <AxiomBoard3D
              battleId={battle.battleId}
              regionId={story?.worldId || 'axiom'}
              mode={battle.mode}
              hp={battle.hp}
              maxHp={battle.maxHp}
              combo={battle.combo}
              currentIndex={settlement ? battle.totalProblems : battle.currentIndex}
              totalProblems={battle.totalProblems}
              problemRoles={problemRoles}
              activePieceRole={currentProb?.pieceRole || 'knight'}
              activePieceName={currentProb?.pieceName || '黑棋'}
              activeProblemType={currentProb?.problemType || 'derivative'}
              animationEvent={animEvent}
              eventNonce={eventNonce}
              speedMode={speedMode}
              urgencyRatio={urgencyRatio}
              focusMode={focusMode}
              paused={paused || showFinisher}
              theaterMode={theaterMode}
              fillHeight={isMobile}
              inGameDialogue={inGameDialogue}
              onToggleTheater={() => setTheaterMode((v) => !v)}
              onEntranceStateChange={setEnteringScene}
              onCutsceneComplete={handleCutsceneComplete}
              onDemoAutoFill={!settlement && !initialBattle.isWorldBoss && !initialBattle.practiceFocus ? handleDemoAutoFill : undefined}
              onDemoFinisher={() => setShowFinisher(true)}
              onDemoComic={() => {
                const missed = Array.from(
                  new Set(
                    battle.problems
                      .filter((p) => p.redMark)
                      .map((p) => p.pieceName)
                      .concat(currentProb ? [currentProb.pieceName] : []),
                  ),
                )
                api
                  .prepareFailureComic(battle.battleId, missed.slice(0, 2))
                  .then((pack) => setComicPack(pack))
                  .catch(() => {})
                  .finally(() => setShowFailureComic(true))
              }}
            />
          )}
        </div>

        {/* Active Problem Incantation Deck OR Streamlined Settlement Screen */}
        {!settlement && currentProb ? (
          <div
            ref={problemCardRef}
            className="shrink-0 codex-page rounded-[18px] p-3 md:p-4 space-y-2.5 md:space-y-3"
          >
            {/* Boss Nameplate + Diamond Problem Stepper + Codex Bookmark Helpers */}
            <div className="flex items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-1.5 min-w-0 tabular-nums flex-wrap">
                <span
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[7px] font-bold font-display text-[11px] md:text-xs truncate"
                  style={{
                    background: 'rgba(255,90,78,0.14)',
                    color: '#ffd1cc',
                    border: '1px solid rgba(255,90,78,0.34)',
                  }}
                >
                  <span className="text-[#ff5a4e]">♚</span>
                  <span className="truncate">{currentProb.pieceName}</span>
                </span>

                <span
                  className="px-2 py-0.5 rounded-full text-[10px] font-bold border shrink-0"
                  style={{
                    background: `${problemTypeBadge.color}1e`,
                    borderColor: `${problemTypeBadge.color}55`,
                    color: problemTypeBadge.color,
                  }}
                >
                  {problemTypeBadge.label}
                </span>

                {battle.sourceType === 'photo_homework' && (
                  <span className="hidden sm:inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#e6c36a]/16 border border-[#e6c36a]/40 text-[#fef08a] shrink-0">
                    {arenaDomain.name} · 拍照题卷
                  </span>
                )}

                {/* Diamond Progress Stepper */}
                <div
                  className="flex items-center gap-1.5 shrink-0 pl-0.5"
                  title={`当前第 ${battle.currentIndex + 1} / ${battle.totalProblems} 题`}
                >
                  {Array.from({ length: Math.min(8, battle.totalProblems) }).map((_, i) => {
                    const isClearedNode = i < battle.currentIndex
                    const isCurrentNode = i === battle.currentIndex
                    return (
                      <span
                        key={i}
                        className="block w-2 h-2 rotate-45 rounded-[2px] transition-all duration-300"
                        style={
                          isClearedNode
                            ? {
                                background: '#e6c36a',
                                boxShadow: '0 0 6px rgba(230,195,106,0.65)',
                              }
                            : isCurrentNode
                              ? {
                                  background: '#3fe0ee',
                                  boxShadow: '0 0 9px rgba(63,224,238,0.85)',
                                  transform: 'scale(1.25)',
                                }
                              : {
                                  background: 'rgba(148,179,209,0.25)',
                                  border: '1px solid rgba(148,179,209,0.35)',
                                }
                        }
                      />
                    )
                  })}
                  <span className="text-[10px] font-mono text-slate-300 ml-0.5">
                    {battle.currentIndex + 1}/{battle.totalProblems}
                  </span>
                </div>
                {animatingAdvance && (
                  <span
                    className="px-1.5 py-0.5 rounded-[5px] text-[10px] font-semibold animate-pulse whitespace-nowrap"
                    style={{ background: 'rgba(230,195,106,0.16)', color: '#e6c36a' }}
                  >
                    推进中
                  </span>
                )}
              </div>

              {/* Mobile Codex Bookmark Helpers (Subtle hairline tags — keeps focus on CTA!) */}
              <div className="flex md:hidden items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => { helped.current.add(currentProb.problemId); setShowScaffold((v) => !v) }}
                  className="px-2 py-0.5 rounded-[6px] text-[10.5px] font-medium flex items-center gap-1 cursor-pointer whitespace-nowrap border transition"
                  style={
                    showScaffold
                      ? { background: 'rgba(63,224,238,0.18)', borderColor: '#3fe0ee', color: '#e8fbfd' }
                      : { background: 'rgba(255,255,255,0.04)', borderColor: 'rgba(255,255,255,0.12)', color: '#b3bccb' }
                  }
                  title="零扣血第一步思路"
                >
                  <Compass className="w-3 h-3 text-[#3fe0ee]" />
                  思路
                </button>
                {currentProb.mechanicId === 'tangent_calibration' && currentProb.tangentData && (
                  <button
                    type="button"
                    onClick={() => setMobileSheet('tangent')}
                    className="px-2 py-0.5 rounded-[6px] text-[10.5px] font-medium flex items-center gap-1 cursor-pointer whitespace-nowrap border transition"
                    style={
                      tangentPreview?.aligned
                        ? { background: 'rgba(63,224,238,0.18)', borderColor: '#3fe0ee', color: '#e8fbfd' }
                        : tangentPreview
                          ? { background: 'rgba(255,90,78,0.18)', borderColor: '#ff5a4e', color: '#ffd1cc' }
                          : { background: 'rgba(255,255,255,0.04)', borderColor: 'rgba(255,255,255,0.12)', color: '#b3bccb' }
                    }
                  >
                    <Activity className="w-3 h-3 text-[#3fe0ee]" />
                    切线
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => { helped.current.add(currentProb.problemId); setMobileSheet('intel') }}
                  className="px-2 py-0.5 rounded-[6px] text-[10.5px] font-medium flex items-center gap-1 cursor-pointer whitespace-nowrap border transition"
                  style={
                    currentProb.hintsUnlocked > 0 || revealedInfo || feedbackBanner?.kind === 'err'
                      ? { background: 'rgba(230,195,106,0.18)', borderColor: '#e6c36a', color: '#f3e2b0' }
                      : { background: 'rgba(255,255,255,0.04)', borderColor: 'rgba(255,255,255,0.12)', color: '#b3bccb' }
                  }
                >
                  <HelpCircle className="w-3 h-3" />
                  提示{currentProb.hintsUnlocked > 0 ? `(${currentProb.hintsUnlocked})` : ''}
                </button>
              </div>

              {/* Desktop Difficulty Selector */}
              <div className="hidden md:flex items-center gap-1.5 ui-text-muted shrink-0 tabular-nums">
                <span>难度</span>
                {[1, 2, 3, 4, 5].map((lvl) => (
                  <button
                    key={lvl}
                    type="button"
                    onClick={async () => {
                      const updated = await api.adjustDifficulty(battle.battleId, currentProb.problemId, lvl)
                      setBattle(updated)
                    }}
                    className={`w-6 h-6 rounded-[6px] text-[11px] font-semibold cursor-pointer transition ${
                      currentProb.estimatedDifficulty === lvl ? 'ui-pill-active' : 'ui-elevated ui-text-muted hover:ui-text-primary'
                    }`}
                  >
                    {lvl}
                  </button>
                ))}
              </div>
            </div>

            {initialBattle.practiceFocus && (
              <div className="text-xs text-cyan-100 bg-cyan-950/50 border border-cyan-300/20 rounded-xl px-3 py-2 leading-relaxed">
                <strong>{['基础', '应用', '迁移'][battle.currentIndex] ?? '变式'} · {initialBattle.trainingCoach ? 'AI 建议，需核验' : '规则选题'}</strong>
                <span className="ml-2">{initialBattle.trainingCoach || initialBattle.goalText}</span>
              </div>
            )}
            <ProblemFolio
              domain={arenaDomain}
              stem={formatHumanMathText(currentProb.stem)}
              directive={compactInstruction}
            >
              <div className="formula-stage">
                <MathLatex latex={displayFormulaLatex} displayMode />
              </div>
            </ProblemFolio>

            {/* Zero-Penalty First-Step Thinking Scaffold */}
            {showScaffold && currentProb.hints[0] && (
              <div
                className="px-3 py-2 rounded-[10px] text-[11px] md:text-xs flex items-start justify-between gap-2"
                style={{ background: 'var(--semantic-ok-soft)', color: 'var(--semantic-ok)' }}
              >
                <div className="leading-relaxed">
                  <span className="font-semibold">第一步思路（不扣血）：</span>
                  <span className="ui-text-primary">{currentProb.hints[0]}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setShowScaffold(false)}
                  className="shrink-0 ui-text-muted hover:ui-text-primary cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {/* Desktop Inline Change Tower Tangent Calibrator */}
            {currentProb.mechanicId === 'tangent_calibration' && currentProb.tangentData && (
              <div className="hidden md:block">
                <TangentCalibrator data={currentProb.tangentData} preview={tangentPreview} />
              </div>
            )}

            {/* Mobile 1-Line Compact Feedback Pill */}
            {feedbackBanner && (
              <button
                type="button"
                onClick={() => { helped.current.add(currentProb.problemId); setMobileSheet('intel') }}
                className="md:hidden w-full text-left px-3 py-1.5 rounded-[9px] text-[11px] flex items-center justify-between gap-2 cursor-pointer font-medium"
                style={
                  feedbackBanner.kind === 'ok'
                    ? { background: 'var(--semantic-ok-soft)', color: 'var(--semantic-ok)' }
                    : feedbackBanner.kind === 'err'
                      ? { background: 'var(--semantic-err-soft)', color: 'var(--semantic-err)' }
                      : { background: 'var(--semantic-warn-soft)', color: 'var(--semantic-warn)' }
                }
              >
                <span className="truncate">{feedbackBanner.title} · {feedbackBanner.detail}</span>
                <span className="shrink-0 underline">详情</span>
              </button>
            )}

            {/* Desktop Full Feedback Banner */}
            {feedbackBanner && (
              <div
                ref={feedbackDesktopRef}
                className="hidden md:block p-3.5 rounded-[12px] text-xs space-y-1.5 border"
                style={
                  feedbackBanner.kind === 'ok'
                    ? {
                        background: 'var(--semantic-ok-soft)',
                        borderColor: 'rgba(52, 211, 153, 0.35)',
                        color: 'var(--semantic-ok)',
                      }
                    : feedbackBanner.kind === 'err'
                      ? {
                          background: 'var(--semantic-err-soft)',
                          borderColor: 'rgba(251, 113, 133, 0.38)',
                          color: 'var(--semantic-err)',
                        }
                      : {
                          background: 'var(--semantic-warn-soft)',
                          borderColor: 'rgba(245, 192, 78, 0.35)',
                          color: 'var(--semantic-warn)',
                        }
                }
              >
                <div className="font-semibold">{feedbackBanner.title}</div>
                <div className="ui-text-primary">{feedbackBanner.detail}</div>
                {feedbackBanner.ruleHint && (
                  <div className="pt-1.5 border-t border-[var(--border-subtle)] ui-text-primary">
                    <span className="font-semibold" style={{ color: 'var(--semantic-warn)' }}>SymPy 规则错因：</span>
                    {feedbackBanner.ruleHint}
                  </div>
                )}
                {feedbackBanner.aiMistake && (
                  <div className="pt-1 border-t border-[var(--border-subtle)] ui-text-secondary">
                    <span className="font-semibold" style={{ color: 'var(--accent)' }}>AI 错因推测（未验算）：</span>
                    {feedbackBanner.aiMistake}
                  </div>
                )}
              </div>
            )}

            {/* Dual Answer Input */}
            <FormulaKeyboard
              value={answerInput}
              onChange={setAnswerInput}
              onSubmit={handleSubmit}
              onPhotoSelect={handlePhotoAnswer}
              submitting={submitting || animatingAdvance}
              recognizingPhoto={recognizingPhoto}
              compactMobile
              placeholder={
                currentProb.problemType === 'derivative' || currentProb.problemType === 'higher_derivative'
                  ? '输入导函数，如 2xcos(x^2)'
                  : currentProb.problemType === 'indefinite_integral'
                    ? '输入原函数（+C可省），如 sin(x^2)'
                    : currentProb.problemType === 'limit'
                      ? '输入极限，如 -1/6、oo 或 none'
                      : currentProb.problemType === 'definite_integral'
                        ? '输入积分值，如 pi 或 16/3'
                        : '输入 x 值，例 0, 2（无填 none）'
              }
            />

            {/* Desktop Inline Hints & Reveal Answer */}
            <div className="hidden md:flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[var(--border-subtle)] text-xs">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => { helped.current.add(currentProb.problemId); setShowScaffold((v) => !v) }}
                  className="px-2.5 py-1 rounded-[8px] ui-elevated ui-text-primary hover:border-[var(--border-strong)] flex items-center gap-1.5 cursor-pointer transition"
                >
                  <Compass className="w-3.5 h-3.5" style={{ color: 'var(--semantic-ok)' }} />
                  {showScaffold ? '收起思路' : '第一步思路（不扣血）'}
                </button>
                <button
                  type="button"
                  onClick={() => { if (currentProb) helped.current.add(currentProb.problemId); setShowTextbook(true) }}
                  className="px-2.5 py-1 rounded-[8px] ui-elevated ui-text-primary hover:border-[var(--border-strong)] flex items-center gap-1.5 cursor-pointer transition"
                >
                  <BookMarked className="w-3.5 h-3.5" style={{ color: 'var(--accent)' }} />
                  微教材与微课
                </button>
                {currentProb.hintsUnlocked > 0 && (
                  <span className="flex items-center gap-1 tabular-nums" style={{ color: 'var(--semantic-warn)' }}>
                    <HelpCircle className="w-3.5 h-3.5" />
                    已解锁 {currentProb.hintsUnlocked}/3 级提示
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={handleReveal}
                className="px-3 py-1 rounded-[8px] ui-elevated ui-text-secondary hover:ui-text-primary cursor-pointer transition"
              >
                查看完整解析（记红印）
              </button>
            </div>

            {currentProb.hintsUnlocked > 0 && (
              <div className="hidden md:block space-y-1.5">
                {currentProb.hints.slice(0, currentProb.hintsUnlocked).map((h, i) => (
                  <div
                    key={i}
                    className="px-3 py-2 rounded-[9px] text-xs ui-text-primary"
                    style={{ background: 'var(--semantic-warn-soft)' }}
                  >
                    {formatHumanMathText(h)}
                  </div>
                ))}
              </div>
            )}

            {revealedInfo && (
              <div className="hidden md:block p-3.5 rounded-[12px] ui-elevated space-y-1.5 text-xs">
                <div className="font-semibold flex flex-wrap items-center gap-2" style={{ color: 'var(--accent)' }}>
                  <span>SymPy 验算结果：</span>
                  <span className="ui-text-primary text-sm">
                    <MathLatex latex={sympyToHumanLatex(revealedInfo.display)} />
                  </span>
                </div>
                <pre className="whitespace-pre-wrap font-sans ui-text-primary leading-relaxed">
                  {formatHumanMathText(revealedInfo.explanation)}
                </pre>
                <div className="text-[11px] ui-text-muted">{revealedInfo.notice}</div>
              </div>
            )}
          </div>
        ) : (
          /* Streamlined Settlement Screen */
          settlement && (
            <div className="shrink-0 max-h-[calc(var(--vh,1vh)*48)] md:max-h-none overflow-y-auto md:overflow-visible ui-surface rounded-[16px] p-4 md:p-6 space-y-4 md:space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--border-subtle)] pb-3 md:pb-4">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <Trophy className="w-4 h-4 md:w-5 md:h-5" style={{ color: 'var(--semantic-warn)' }} />
                    <span className="text-xs font-semibold tracking-wider uppercase" style={{ color: 'var(--semantic-warn)' }}>
                      {'★'.repeat(settlement.stars)}{'☆'.repeat(Math.max(0, 3 - settlement.stars))} · {settlement.verdict}
                    </span>
                  </div>
                  <h2 className="text-lg md:text-2xl font-bold ui-text-primary">{settlement.endingTitle}</h2>
                  <p className="text-xs md:text-sm ui-text-secondary">{settlement.endingNarrative}</p>
                  {initialBattle.isWorldBoss && (
                    <div
                      className="inline-flex items-center gap-1.5 mt-1 px-2.5 py-1 rounded-[8px] text-[11px] font-semibold"
                      style={{ background: 'var(--semantic-ok-soft)', color: 'var(--semantic-ok)' }}
                    >
                      <Swords className="w-3.5 h-3.5" />
                      世界 Boss 联合作战捷报已收录（口令 {initialBattle.worldBossCode}）
                    </div>
                  )}
                  {battle.sourceType === 'photo_homework' && (
                    <div
                      className="inline-flex items-center gap-1.5 mt-1 px-2.5 py-1 rounded-[8px] text-[11px] font-semibold"
                      style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      本次日常作业已自动计入《阿克西姆文明修复录》主线修复度！
                    </div>
                  )}
                </div>
                <div className="flex flex-wrap gap-2">
                  {settlement.triggerFullExecution && (
                    <button
                      type="button"
                      onClick={() => setShowFinisher(true)}
                      className="px-3 py-2 rounded-[9px] ui-surface-interactive ui-text-primary text-xs font-medium flex items-center gap-1.5 cursor-pointer"
                    >
                      <Sparkles className="w-3.5 h-3.5" style={{ color: 'var(--semantic-warn)' }} /> 重放处决
                    </button>
                  )}
                  {settlement.triggerFailureComic && (
                    <button
                      type="button"
                      onClick={() => setShowFailureComic(true)}
                      className="px-3 py-2 rounded-[9px] ui-surface-interactive ui-text-primary text-xs font-medium flex items-center gap-1.5 cursor-pointer"
                    >
                      <ShieldAlert className="w-3.5 h-3.5" style={{ color: 'var(--semantic-err)' }} /> 重看漫画
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => { if (currentProb) helped.current.add(currentProb.problemId); setShowTextbook(true) }}
                    className="px-3 py-2 rounded-[9px] ui-surface-interactive ui-text-primary text-xs font-medium flex items-center gap-1.5 cursor-pointer"
                  >
                    <BookMarked className="w-3.5 h-3.5" style={{ color: 'var(--accent)' }} />
                    微教材与讲义
                  </button>
                  <button
                    type="button"
                    onClick={onExit}
                    className="px-4 py-2 rounded-[9px] ui-btn-accent font-semibold text-xs cursor-pointer"
                  >
                    返回工作台
                  </button>
                </div>
              </div>

              {/* Dedicated Per-Battle Wrong-Answer Review Summary Card */}
              {(() => {
                const redMarkProblems = battle.problems.filter((p) => p.redMark || (p.wrongAttempts ?? 0) > 0)
                const mistakeMap = new Map<string, {
                  problemId: string
                  stem: string
                  pieceName: string
                  userAnswers: string[]
                  reasons: string[]
                  standardDisplay: string
                }>()
                for (const m of battleMistakes) {
                  const cur = mistakeMap.get(m.problemId)
                  if (cur) {
                    if (m.userAnswer && !cur.userAnswers.includes(m.userAnswer)) cur.userAnswers.push(m.userAnswer)
                    if (m.reason && !cur.reasons.includes(m.reason)) cur.reasons.push(m.reason)
                  } else {
                    mistakeMap.set(m.problemId, {
                      problemId: m.problemId,
                      stem: m.stem,
                      pieceName: m.pieceName,
                      userAnswers: m.userAnswer ? [m.userAnswer] : [],
                      reasons: m.reason ? [m.reason] : [],
                      standardDisplay: m.standardDisplay,
                    })
                  }
                }
                for (const p of redMarkProblems) {
                  if (!mistakeMap.has(p.problemId)) {
                    mistakeMap.set(p.problemId, {
                      problemId: p.problemId,
                      stem: p.stem,
                      pieceName: p.pieceName,
                      userAnswers: [],
                      reasons: ['本题曾出现失误、超时或查看解析，已自动记入错题红印'],
                      standardDisplay: p.standardAnswer.standardDisplay,
                    })
                  }
                }
                const mistakeItems = Array.from(mistakeMap.values())
                const weakTopics = Array.from(new Set(mistakeItems.map((m) => m.pieceName)))

                const copyMistakeSummary = async () => {
                  const lines: string[] = [
                    `【知汐 · 本局错题复盘总结】${battle.title}`,
                    mistakeItems.length === 0
                      ? `本局共 ${battle.totalProblems} 题全部零失误一次通过！`
                      : `本局共 ${battle.totalProblems} 题，定位到 ${mistakeItems.length} 道错题/红印题，重点薄弱模块：${weakTopics.join('、')}`,
                    '',
                    ...mistakeItems.map((item, idx) => [
                      `${idx + 1}. [${item.pieceName}] ${formatHumanMathText(item.stem)}`,
                      item.userAnswers.length > 0 ? `   你的作答：${item.userAnswers.join(' / ')}` : '',
                      `   标准结论：${item.standardDisplay}`,
                      `   错因定位：${item.reasons.join('；')}`,
                    ].filter(Boolean).join('\n')),
                  ]
                  try {
                    await navigator.clipboard.writeText(lines.join('\n'))
                    setCopiedSummary(true)
                    window.setTimeout(() => setCopiedSummary(false), 1800)
                  } catch {
                    // ignore clipboard errors
                  }
                }

                if (mistakeItems.length === 0) {
                  return (
                    <div
                      className="rounded-[14px] p-3.5 border flex items-center justify-between gap-2 text-xs"
                      style={{ background: 'var(--semantic-ok-soft)', borderColor: 'rgba(21,128,61,0.28)' }}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <CheckCircle2 className="w-4 h-4 shrink-0" style={{ color: 'var(--semantic-ok)' }} />
                        <span className="font-semibold ui-text-primary">
                          零失误复盘总结：本局 {battle.totalProblems} 道题全部独立一次通过，无错题红印！
                        </span>
                      </div>
                    </div>
                  )
                }

                return (
                  <section
                    className="rounded-[14px] p-3.5 md:p-4 border space-y-3 text-xs"
                    style={{ background: 'var(--semantic-err-soft)', borderColor: 'rgba(190,18,60,0.28)' }}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <ShieldAlert className="w-4 h-4 shrink-0" style={{ color: 'var(--semantic-err)' }} />
                        <strong className="text-sm ui-text-primary">本局错题复盘总结</strong>
                        <span
                          className="px-2 py-0.5 rounded-full text-[11px] font-bold"
                          style={{ background: 'var(--bg-surface)', color: 'var(--semantic-err)' }}
                        >
                          共 {mistakeItems.length} 题需复盘
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={copyMistakeSummary}
                        className="px-2.5 py-1 rounded-[8px] ui-surface-interactive ui-text-primary text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
                      >
                        {copiedSummary ? <Check className="w-3.5 h-3.5" style={{ color: 'var(--semantic-ok)' }} /> : <Copy className="w-3.5 h-3.5" />}
                        <span>{copiedSummary ? '已复制总结' : '复制复盘总结'}</span>
                      </button>
                    </div>

                    <p className="ui-text-secondary leading-relaxed">
                      本次失误集中在 <strong className="ui-text-primary">{weakTopics.join('、')}</strong>。
                      已逐题记录你的作答偏差与错因诊断，建议先核对以下要点，再用下方三题变式训练趁热巩固：
                    </p>

                    <div className="space-y-2">
                      {mistakeItems.map((item, idx) => (
                        <div key={item.problemId} className="rounded-[10px] p-2.5 md:p-3 ui-surface border border-[var(--border-subtle)] space-y-1.5">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-semibold ui-text-primary truncate">
                              {idx + 1}. {formatHumanMathText(item.stem)}
                            </span>
                            <span className="shrink-0 px-1.5 py-0.5 rounded text-[10px] font-semibold" style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}>
                              {item.pieceName}
                            </span>
                          </div>
                          {item.userAnswers.length > 0 && (
                            <div className="text-[11px] ui-text-secondary">
                              你的作答：<span className="font-mono" style={{ color: 'var(--semantic-err)' }}>{item.userAnswers.join(' / ')}</span>
                            </div>
                          )}
                          <div className="text-[11px] ui-text-secondary flex flex-wrap items-center gap-1.5">
                            <span>标准结论：</span>
                            <span className="ui-text-primary font-semibold">
                              <MathLatex latex={sympyToHumanLatex(item.standardDisplay)} />
                            </span>
                          </div>
                          <div className="text-[11px] leading-relaxed ui-text-primary">
                            <strong>错因定位：</strong>{item.reasons.join('；')}
                          </div>
                        </div>
                      ))}
                    </div>
                  </section>
                )
              })()}

              <MasteryPanel battle={battle} onStart={onPractice} />

              {/* Verified Solutions & Red Marks */}
              <div className="space-y-2">
                <div className="text-xs font-semibold ui-text-secondary">本局棋谱与 SymPy 验算解析</div>
                {battle.problems.map((p) => (
                  <details key={p.problemId} className="rounded-[12px] ui-elevated p-3 md:p-3.5 text-xs">
                    <summary className="cursor-pointer flex items-center justify-between gap-2 font-medium ui-text-primary">
                      <span className="flex items-center gap-2 min-w-0">
                        {p.redMark ? (
                          <span
                            className="px-1.5 py-0.5 rounded-[6px] font-medium shrink-0"
                            style={{ background: 'var(--semantic-err-soft)', color: 'var(--semantic-err)' }}
                          >
                            残局红印
                          </span>
                        ) : (
                          <CheckCircle2 className="w-4 h-4 shrink-0" style={{ color: 'var(--semantic-ok)' }} />
                        )}
                        <span className="truncate">{formatHumanMathText(p.stem)}</span>
                      </span>
                      <span className="shrink-0 ui-text-primary">
                        <MathLatex latex={sympyToHumanLatex(p.standardAnswer.standardDisplay)} />
                      </span>
                    </summary>
                    <div className="mt-2.5 pt-2.5 border-t border-[var(--border-subtle)] space-y-1.5">
                      <pre className="whitespace-pre-wrap font-sans ui-text-secondary leading-relaxed">
                        {formatHumanMathText(p.aiExplanation)}
                      </pre>
                      <div className="text-[11px] ui-text-muted">{p.explanationNotice}</div>
                    </div>
                  </details>
                ))}
              </div>
            </div>
          )
        )}

        {/* Mobile Floating Sheet (Anime.js Powered): Tangent Calibrator OR Hints / Mistake Diagnosis */}
        {mobileSheet && currentProb && (
          <AnimatedModal
            onClose={() => setMobileSheet(null)}
            zIndexClass="z-50 md:hidden"
            sheetOnMobile
            panelClassName="force-dark obsidian-glass w-full max-h-[calc(var(--vh,1vh)*82)] rounded-t-[24px] p-4 flex flex-col gap-3 safe-bottom overflow-y-auto shadow-2xl border-t border-[#e6c36a]/30"
          >
            {(requestClose) => (
              <>
                <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-2.5">
                  <span className="text-xs font-semibold ui-text-primary flex items-center gap-1.5">
                    {mobileSheet === 'tangent' ? (
                      <>
                        <Activity className="w-3.5 h-3.5" style={{ color: 'var(--accent)' }} />
                        变化塔 · 切线校准器
                      </>
                    ) : (
                      <>
                        <HelpCircle className="w-3.5 h-3.5" style={{ color: 'var(--accent)' }} />
                        错因反馈 · 提示与解析
                      </>
                    )}
                  </span>
                  <button
                    type="button"
                    onClick={requestClose}
                    className="w-7 h-7 rounded-[8px] ui-elevated flex items-center justify-center ui-text-secondary cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

              {mobileSheet === 'tangent' && currentProb.tangentData ? (
                <TangentCalibrator data={currentProb.tangentData} preview={tangentPreview} />
              ) : (
                <div className="space-y-3 text-xs">
                  {feedbackBanner && (
                    <div
                      className="p-3 rounded-[10px] space-y-1.5"
                      style={
                        feedbackBanner.kind === 'ok'
                          ? { background: 'var(--semantic-ok-soft)', color: 'var(--semantic-ok)' }
                          : feedbackBanner.kind === 'err'
                            ? { background: 'var(--semantic-err-soft)', color: 'var(--semantic-err)' }
                            : { background: 'var(--semantic-warn-soft)', color: 'var(--semantic-warn)' }
                      }
                    >
                      <div className="font-semibold">{feedbackBanner.title}</div>
                      <div className="ui-text-primary">{feedbackBanner.detail}</div>
                      {feedbackBanner.ruleHint && (
                        <div className="pt-1.5 border-t border-[var(--border-subtle)] ui-text-primary">
                          <span className="font-semibold" style={{ color: 'var(--semantic-warn)' }}>SymPy 规则错因：</span>
                          {feedbackBanner.ruleHint}
                        </div>
                      )}
                      {feedbackBanner.aiMistake && (
                        <div className="pt-1 border-t border-[var(--border-subtle)] ui-text-secondary">
                          <span className="font-semibold" style={{ color: 'var(--accent)' }}>AI 错因推测（未验算）：</span>
                          {feedbackBanner.aiMistake}
                        </div>
                      )}
                    </div>
                  )}

                  <div className="flex items-center justify-between gap-2 ui-elevated rounded-[10px] p-2.5 tabular-nums">
                    <span className="ui-text-secondary">估计难度</span>
                    <div className="flex items-center gap-1">
                      {[1, 2, 3, 4, 5].map((lvl) => (
                        <button
                          key={lvl}
                          type="button"
                          onClick={async () => {
                            const updated = await api.adjustDifficulty(battle.battleId, currentProb.problemId, lvl)
                            setBattle(updated)
                          }}
                          className={`w-7 h-7 rounded-[7px] text-xs font-semibold cursor-pointer ${
                            currentProb.estimatedDifficulty === lvl ? 'ui-pill-active' : 'ui-surface ui-text-muted'
                          }`}
                        >
                          {lvl}
                        </button>
                      ))}
                    </div>
                  </div>

                  {currentProb.hintsUnlocked > 0 ? (
                    <div className="space-y-1.5">
                      <div className="font-semibold tabular-nums" style={{ color: 'var(--semantic-warn)' }}>
                        已解锁 {currentProb.hintsUnlocked}/3 级提示
                      </div>
                      {currentProb.hints.slice(0, currentProb.hintsUnlocked).map((h, i) => (
                        <div
                          key={i}
                          className="px-3 py-2 rounded-[9px] ui-text-primary"
                          style={{ background: 'var(--semantic-warn-soft)' }}
                        >
                          {formatHumanMathText(h)}
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="ui-text-muted">答错或超时后自动解锁渐进提示，也可直接查看完整解析。</p>
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      setMobileSheet(null)
                      setShowTextbook(true)
                    }}
                    className="w-full h-9 rounded-[9px] ui-surface-interactive ui-text-primary font-medium flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <BookMarked className="w-3.5 h-3.5" style={{ color: 'var(--accent)' }} />
                    打开本章微教材与 30 秒微课
                  </button>

                  {revealedInfo ? (
                    <div className="p-3 rounded-[10px] ui-elevated space-y-1.5">
                      <div className="font-semibold flex flex-wrap items-center gap-1.5" style={{ color: 'var(--accent)' }}>
                        <span>SymPy 验算结果：</span>
                        <span className="ui-text-primary text-sm">
                          <MathLatex latex={sympyToHumanLatex(revealedInfo.display)} />
                        </span>
                      </div>
                      <pre className="whitespace-pre-wrap font-sans ui-text-primary leading-relaxed">
                        {formatHumanMathText(revealedInfo.explanation)}
                      </pre>
                      <div className="text-[11px] ui-text-muted">{revealedInfo.notice}</div>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={handleReveal}
                      className="w-full h-10 rounded-[10px] ui-surface-interactive ui-text-primary font-semibold cursor-pointer"
                    >
                      查看完整解析（记入错题红印）
                    </button>
                  )}
                </div>
              )}
              </>
            )}
          </AnimatedModal>
        )}

        {/* Skippable Opening Cutscene (World Boss Raid & 7-Act Axiom Campaign) */}
        {showIntroCutscene && introScript && (
          <StoryCutsceneOverlay
            script={introScript}
            onComplete={(wonInsight) => {
              setShowIntroCutscene(false)
              if (wonInsight) setInsightBuffWon(true)
              if (initialBattle.campaignActTopic) markActSeen(initialBattle.campaignActTopic)
            }}
          />
        )}

        {showFinisher && (
          <ExecutionFinisher
            totalSolved={battle.problems.filter(p => p.status === 'solved').length}
            totalProblems={battle.totalProblems}
            maxCombo={settlement?.maxCombo ?? battle.maxCombo}
            mistakes={battle.problems.reduce((sum, p) => sum + (p.wrongAttempts ?? 0), 0)}
            episodeTitle={story?.episodeTitle || battle.title}
            preview={!settlement}
            speedMode={speedMode}
            onDone={() => setShowFinisher(false)}
          />
        )}

        {/* 4-Panel Story-Aware Click-to-Advance Failure Comic */}
        {showFailureComic && (
          <FailureComicModal
            battleId={battle.battleId}
            episodeTitle={story?.episodeTitle || battle.title}
            missedTopics={
              settlement?.missedTopics ||
              Array.from(new Set(battle.problems.filter((p) => p.redMark).map((p) => p.pieceName)))
            }
            initialComicPack={comicPack}
            onDone={() => setShowFailureComic(false)}
          />
        )}
        {/* Micro-Textbook & Dual-Channel Micro-Lecture First-Aid Modal */}
        {showTextbook && (
          <MicroTextbookModal
            initialTopic={currentProb?.problemType || 'derivative'}
            mode={battle.mode}
            onClose={() => setShowTextbook(false)}
          />
        )}
      </div>
      </div>
    </RubberBandViewport>
  )
}
