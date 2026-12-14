import {
  Activity,
  ArrowLeft,
  CheckCircle2,
  Eye,
  EyeOff,
  Flame,
  Heart,
  HelpCircle,
  Pause,
  Play,
  ShieldAlert,
  Sparkles,
  Trophy,
  X,
} from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { api } from '../api'
import type {
  AnimationEvent,
  BattleState,
  FailureComicPack,
  SettlementData,
  SpeedMode,
  StoryPack,
  TangentPreview,
} from '../types'
import type { HeroMood, InGameDialogueData, RivalMood } from './AnimeDialogueBox'
import { AxiomBoard3D } from './AxiomBoard3D'
import { ExecutionFinisher } from './ExecutionFinisher'
import { FailureComicModal } from './FailureComicModal'
import { FormulaKeyboard } from './FormulaKeyboard'
import { MathLatex } from './MathLatex'
import { RubberBandViewport } from './RubberBandViewport'
import { TangentCalibrator } from './TangentCalibrator'

interface Props {
  initialBattle: BattleState
  onExit: () => void
}

export function BattleArenaView({ initialBattle, onExit }: Props) {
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
  const [isMobile, setIsMobile] = useState(() => (typeof window !== 'undefined' ? window.innerWidth < 768 : false))
  const [showScaffold, setShowScaffold] = useState(false)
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
  const [showFinisher, setShowFinisher] = useState(false)
  const [showFailureComic, setShowFailureComic] = useState(false)

  // Deferred advance refs: keep CURRENT problem & green tangent & defeated enemy visible until 3D capture completes!
  const pendingBattleRef = useRef<BattleState | null>(null)
  const pendingSettlementRef = useRef<SettlementData | null>(null)
  const submitLockRef = useRef(false)
  const timeoutInFlightRef = useRef(false)
  const comicPreparedRef = useRef(false)

  const currentProb = battle.problems[battle.currentIndex] || battle.problems[battle.problems.length - 1]
  const [timeLeft, setTimeLeft] = useState<number>(currentProb?.timeLimitSec || 300)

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

  // Pure countdown tick (freezes cleanly during entrance animation, pause, recognition, or advance!)
  useEffect(() => {
    if (paused || enteringScene || submitting || recognizingPhoto || animatingAdvance || settlement || !currentProb) return
    const timer = window.setInterval(() => {
      setTimeLeft((prev) => (prev > 0 ? prev - 1 : 0))
    }, 1000)
    return () => clearInterval(timer)
  }, [paused, enteringScene, submitting, recognizingPhoto, animatingAdvance, settlement, currentProb?.problemId])

  const handleTimeout = useCallback(async () => {
    if (!currentProb || settlement || timeoutInFlightRef.current) return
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
    if (timeLeft === 0 && !paused && !enteringScene && !submitting && !animatingAdvance && !settlement && currentProb) {
      void handleTimeout()
    }
  }, [timeLeft, paused, enteringScene, submitting, animatingAdvance, settlement, currentProb, handleTimeout])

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
  }, [battle.battleId])

  const handleSubmit = async () => {
    if (!currentProb || !answerInput.trim() || submitting || animatingAdvance || submitLockRef.current) return
    submitLockRef.current = true
    setSubmitting(true)
    try {
      const res = await api.submitAnswer(battle.battleId, {
        problemId: currentProb.problemId,
        studentAnswer: answerInput.trim(),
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
    const res = await api.revealAnswer(battle.battleId, currentProb.problemId)
    setRevealedInfo({ display: res.standardDisplay, explanation: res.explanation, notice: res.notice })
    const fresh = await api.getBattle(battle.battleId)
    setBattle(fresh)
  }

  // Demo helper: neatly fill the SymPy-verified standard answer for smooth live judge walkthroughs
  const handleDemoAutoFill = () => {
    if (!currentProb) return
    const st = currentProb.standardAnswer.structured
    if (currentProb.problemType === 'derivative') {
      setAnswerInput(String(st.derivativeSympy || ''))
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

  const activeMission = story?.missions.find((m) => m.problemId === currentProb?.problemId)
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
              : activeMission?.brief || `第 ${battle.currentIndex + 1} 关……让我看看这题藏了什么规律。`),
          heroUrgent: dialogueState?.heroUrgent ?? (urgencyRatio > 0.45 && !focusMode),
          rivalMood: dialogueState?.rivalMood || 'smug',
          rivalLine: dialogueState?.rivalLine || `「${currentProb.openingTaunt}」`,
          rivalUrgent: dialogueState?.rivalUrgent ?? false,
          dialogueKey: dialogueState?.key || currentProb.problemId,
        }
      : null

  const displayFormulaLatex = currentProb
    ? currentProb.problemType === 'definite_integral'
      ? currentProb.standardAnswer.exprLatex
      : `f(${currentProb.variable}) = ${currentProb.standardAnswer.exprLatex}`
    : ''

  const cycleSpeedMode = () => {
    setSpeedMode((prev) => (prev === '1x' ? '2x' : prev === '2x' ? 'skip' : '1x'))
  }

  return (
    <RubberBandViewport>
      <div
        className={`h-full md:h-auto w-full ${
          theaterMode ? 'md:max-w-7xl' : 'md:max-w-5xl'
        } mx-auto px-2.5 md:px-5 pt-1.5 pb-1 md:py-4 flex flex-col md:block gap-2 md:space-y-3.5 transition-all duration-300 safe-top safe-bottom`}
      >
        {/* Top Compact HUD Bar (Single crisp row on mobile; spacious bar on desktop) */}
        <div className="shrink-0 axiom-card rounded-xl px-2.5 py-1.5 md:px-3.5 md:py-2.5 flex items-center justify-between gap-1.5 md:gap-2 text-xs">
          <div className="flex items-center gap-1.5 md:gap-2 min-w-0">
            <button
              type="button"
              onClick={onExit}
              className="p-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-slate-300 cursor-pointer shrink-0"
              title="返回世界地图"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <div className="hidden md:block min-w-0">
              <div className="font-bold text-white truncate">{story?.episodeTitle || battle.title}</div>
              <div className="text-[11px] text-slate-400">
                {battle.mode === 'challenge' ? '挑战模式 · 满分触发 2D 动画处决' : '练习模式 · 超时不扣血'}
              </div>
            </div>
          </div>

          {/* HP, Combo, Timer & Controls */}
          <div className="flex items-center gap-1.5 md:gap-2 shrink-0">
            {battle.mode === 'challenge' && (
              <div className="flex items-center gap-1 px-2 py-1 md:px-2.5 rounded-lg bg-rose-500/15 border border-rose-500/35 text-rose-300 font-mono text-[11px] md:text-xs">
                <Heart className="w-3 h-3 md:w-3.5 md:h-3.5 fill-rose-500 text-rose-500" />
                {battle.hp}/{battle.maxHp}
              </div>
            )}

            {battle.combo > 0 && (
              <div className="flex items-center gap-0.5 px-2 py-1 md:px-2.5 rounded-lg bg-amber-400/15 border border-amber-400/40 text-amber-300 font-mono font-bold text-[11px] md:text-xs">
                <Flame className="w-3 h-3 md:w-3.5 md:h-3.5" />
                x{battle.combo}
              </div>
            )}

            <div
              className={`px-2 py-1 md:px-2.5 rounded-lg font-mono font-bold border text-[11px] md:text-xs ${
                urgencyRatio > 0 && !focusMode
                  ? 'bg-rose-500/20 border-rose-400 text-rose-200'
                  : 'bg-slate-900 border-slate-700 text-cyan-200'
              }`}
            >
              {formatSec(timeLeft)}
            </div>

            <button
              type="button"
              onClick={() => setPaused((p) => !p)}
              className="px-2 py-1 md:px-2.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-200 flex items-center gap-1 cursor-pointer"
              title={paused ? '继续' : '暂停'}
            >
              {paused ? <Play className="w-3.5 h-3.5 text-emerald-400" /> : <Pause className="w-3.5 h-3.5 text-amber-300" />}
              <span className="hidden md:inline">{paused ? '继续' : '暂停'}</span>
            </button>

            <button
              type="button"
              onClick={() => setFocusMode((f) => !f)}
              className={`hidden sm:flex px-2 py-1 rounded-lg border cursor-pointer ${
                focusMode ? 'border-emerald-400 bg-emerald-500/15 text-emerald-200' : 'border-slate-700 text-slate-400'
              }`}
              title="弱化倒计时视觉提醒，专注草稿纸计算"
            >
              {focusMode ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
            </button>

            {/* Mobile Compact Single-Tap Speed Cycle */}
            <button
              type="button"
              onClick={cycleSpeedMode}
              className="md:hidden px-2 py-1 rounded-lg border border-cyan-400/50 bg-cyan-500/20 text-cyan-200 font-bold text-[11px] cursor-pointer whitespace-nowrap"
              title="点击切换动画倍速 (1x / 2x / 速通)"
            >
              {speedMode === 'skip' ? '⚡速通' : speedMode}
            </button>

            {/* Desktop 3-Way Animation Speed Toggle: 1x / 2x / Skip */}
            <div className="hidden md:flex rounded-lg overflow-hidden border border-slate-700 bg-slate-950">
              {(['1x', '2x', 'skip'] as SpeedMode[]).map((sm) => (
                <button
                  key={sm}
                  type="button"
                  onClick={() => setSpeedMode(sm)}
                  className={`px-2 py-1 text-[11px] font-medium cursor-pointer ${
                    speedMode === sm ? 'bg-cyan-500 text-slate-950 font-bold' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {sm === 'skip' ? '⚡速通' : sm}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Standard 8x8 Luxury 3D Axiom Chessboard (Flex-fills center viewport on mobile for razor-sharp view!) */}
        <div className="flex-1 min-h-[230px] md:flex-none md:min-h-0">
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
            paused={paused}
            theaterMode={theaterMode}
            fillHeight={isMobile}
            inGameDialogue={inGameDialogue}
            onToggleTheater={() => setTheaterMode((v) => !v)}
            onEntranceStateChange={setEnteringScene}
            onCutsceneComplete={handleCutsceneComplete}
            onDemoAutoFill={!settlement ? handleDemoAutoFill : undefined}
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
        </div>

        {/* Active Problem Card OR Streamlined Settlement Screen */}
        {!settlement && currentProb ? (
          <div className="shrink-0 axiom-card rounded-2xl p-3 md:p-5 space-y-2 md:space-y-4">
            <div className="flex items-center justify-between gap-1.5 text-xs">
              <div className="flex items-center gap-1.5 min-w-0">
                <span className="px-2 py-0.5 rounded bg-cyan-500/15 border border-cyan-400/35 text-cyan-300 font-medium text-[11px] md:text-xs truncate">
                  #{currentProb.originalNumber} · {currentProb.pieceName}
                </span>
                <span className="hidden sm:inline-flex px-2 py-0.5 rounded bg-emerald-500/15 border border-emerald-400/40 text-emerald-300 whitespace-nowrap">
                  ✓ SymPy 已验算标准解
                </span>
                {animatingAdvance && (
                  <span className="px-2 py-0.5 rounded bg-amber-400/20 border border-amber-400/45 text-amber-200 text-[11px] animate-pulse whitespace-nowrap">
                    ⚔ 推进中...
                  </span>
                )}
              </div>

              {/* Mobile Quick Overlay Badges (Scaffold + Tangent Calibrator + Hints/Reveal) */}
              <div className="flex md:hidden items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => setShowScaffold((v) => !v)}
                  className={`px-2 py-1 rounded-lg border text-[11px] font-medium cursor-pointer whitespace-nowrap ${
                    showScaffold
                      ? 'bg-emerald-500/20 border-emerald-400/60 text-emerald-200'
                      : 'bg-slate-900 border-slate-700 text-emerald-300'
                  }`}
                  title="零扣血第一步思路提示（不剧透答案）"
                >
                  🧭 思路
                </button>
                {currentProb.mechanicId === 'tangent_calibration' && currentProb.tangentData && (
                  <button
                    type="button"
                    onClick={() => setMobileSheet('tangent')}
                    className={`px-2 py-1 rounded-lg border text-[11px] font-medium flex items-center gap-1 cursor-pointer whitespace-nowrap ${
                      tangentPreview?.aligned
                        ? 'bg-emerald-500/20 border-emerald-400/60 text-emerald-200'
                        : tangentPreview
                          ? 'bg-rose-500/20 border-rose-400/60 text-rose-200'
                          : 'bg-cyan-500/15 border-cyan-400/40 text-cyan-200'
                    }`}
                  >
                    <Activity className="w-3 h-3" />
                    切线图
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setMobileSheet('intel')}
                  className={`px-2 py-1 rounded-lg border text-[11px] font-medium flex items-center gap-1 cursor-pointer whitespace-nowrap ${
                    currentProb.hintsUnlocked > 0 || revealedInfo || feedbackBanner?.kind === 'err'
                      ? 'bg-amber-500/20 border-amber-400/60 text-amber-200'
                      : 'bg-slate-900 border-slate-700 text-slate-300'
                  }`}
                >
                  <HelpCircle className="w-3 h-3" />
                  提示{currentProb.hintsUnlocked > 0 ? `(${currentProb.hintsUnlocked})` : '/解析'}
                </button>
              </div>

              {/* Desktop Difficulty Selector */}
              <div className="hidden md:flex items-center gap-1.5 text-slate-400 shrink-0">
                <span>估计难度：</span>
                {[1, 2, 3, 4, 5].map((lvl) => (
                  <button
                    key={lvl}
                    type="button"
                    onClick={async () => {
                      const updated = await api.adjustDifficulty(battle.battleId, currentProb.problemId, lvl)
                      setBattle(updated)
                    }}
                    className={`w-6 h-6 rounded text-[11px] font-mono cursor-pointer ${
                      currentProb.estimatedDifficulty === lvl
                        ? 'bg-amber-400 text-slate-950 font-bold'
                        : 'bg-slate-900 border border-slate-700 text-slate-400'
                    }`}
                  >
                    {lvl}
                  </button>
                ))}
              </div>
            </div>

            {/* Crisp HTML + KaTeX Problem Statement (Compact on mobile so entire battle fits 1 screen!) */}
            <div className="space-y-1.5 md:space-y-2">
              <div className="text-xs md:text-lg font-bold text-white leading-snug line-clamp-2 md:line-clamp-none">
                {currentProb.stem}
              </div>
              <div className="px-2.5 py-1.5 md:px-3.5 md:py-2.5 rounded-lg bg-slate-950/90 border border-slate-800 overflow-x-auto text-cyan-100 text-sm md:text-base">
                <MathLatex latex={displayFormulaLatex} displayMode />
              </div>
            </div>

            {/* Zero-Penalty First-Step Thinking Scaffold (Solves "0->1 don't know where to start"!) */}
            {showScaffold && currentProb.hints[0] && (
              <div className="px-2.5 py-1.5 md:px-3 md:py-2 rounded-lg bg-emerald-500/12 border border-emerald-400/40 text-[11px] md:text-xs text-emerald-100 flex items-start justify-between gap-2">
                <div>
                  <span className="font-bold text-emerald-300">🧭 第一步思路脚手架（不扣血 · 不留红印）：</span>
                  {currentProb.hints[0]}
                </div>
                <button
                  type="button"
                  onClick={() => setShowScaffold(false)}
                  className="shrink-0 text-emerald-300/75 hover:text-white cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {/* Desktop Inline Change Tower Tangent Calibrator (Mobile opens via "切线图" badge overlay!) */}
            {currentProb.mechanicId === 'tangent_calibration' && currentProb.tangentData && (
              <div className="hidden md:block">
                <TangentCalibrator data={currentProb.tangentData} preview={tangentPreview} />
              </div>
            )}

            {/* Mobile 1-Line Compact Feedback Pill (Tap to open full diagnosis overlay!) */}
            {feedbackBanner && (
              <button
                type="button"
                onClick={() => setMobileSheet('intel')}
                className={`md:hidden w-full text-left px-2.5 py-1.5 rounded-lg border text-[11px] flex items-center justify-between gap-2 cursor-pointer ${
                  feedbackBanner.kind === 'ok'
                    ? 'bg-emerald-500/15 border-emerald-400/50 text-emerald-200'
                    : feedbackBanner.kind === 'err'
                      ? 'bg-rose-500/15 border-rose-500/50 text-rose-200'
                      : 'bg-amber-500/15 border-amber-400/40 text-amber-200'
                }`}
              >
                <span className="font-semibold truncate">{feedbackBanner.title} · {feedbackBanner.detail}</span>
                <span className="shrink-0 underline opacity-85">详情</span>
              </button>
            )}

            {/* Desktop Full Feedback Banner */}
            {feedbackBanner && (
              <div
                className={`hidden md:block p-3 rounded-xl border text-xs space-y-1.5 ${
                  feedbackBanner.kind === 'ok'
                    ? 'bg-emerald-500/15 border-emerald-400/50 text-emerald-200'
                    : feedbackBanner.kind === 'err'
                      ? 'bg-rose-500/15 border-rose-500/50 text-rose-200'
                      : 'bg-amber-500/15 border-amber-400/40 text-amber-200'
                }`}
              >
                <div className="font-bold">{feedbackBanner.title}</div>
                <div>{feedbackBanner.detail}</div>
                {feedbackBanner.ruleHint && (
                  <div className="pt-1.5 text-amber-100 border-t border-white/10">
                    <span className="font-semibold text-amber-300">✓ SymPy 规则错因分析：</span>
                    {feedbackBanner.ruleHint}
                  </div>
                )}
                {feedbackBanner.aiMistake && (
                  <div className="pt-1 text-slate-200 border-t border-white/10">
                    <span className="font-semibold text-cyan-300">AI 错因推测（未验算）：</span>
                    {feedbackBanner.aiMistake}
                  </div>
                )}
              </div>
            )}

            {/* Dual Answer Input: Native popup Formula Keyboard on mobile; full inline keyboard on desktop */}
            <FormulaKeyboard
              value={answerInput}
              onChange={setAnswerInput}
              onSubmit={handleSubmit}
              onPhotoSelect={handlePhotoAnswer}
              submitting={submitting || animatingAdvance}
              recognizingPhoto={recognizingPhoto}
              compactMobile
              placeholder={
                currentProb.problemType === 'derivative'
                  ? '输入导函数，如 2*x*cos(x^2)'
                  : currentProb.problemType === 'definite_integral'
                    ? '输入积分值，如 pi 或 16/3'
                    : '输入 x 值，逗号隔开（无填 none）'
              }
            />

            {/* Desktop Inline Hints & Reveal Answer (Mobile opens via "提示/解析" sheet!) */}
            <div className="hidden md:flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-800 text-xs">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowScaffold((v) => !v)}
                  className="px-2.5 py-1 rounded-lg border border-emerald-400/45 bg-emerald-500/12 text-emerald-200 hover:bg-emerald-500/20 cursor-pointer"
                >
                  🧭 {showScaffold ? '收起第一步思路' : '第一步思路脚手架（不扣血）'}
                </button>
                {currentProb.hintsUnlocked > 0 && (
                  <span className="text-amber-300 flex items-center gap-1">
                    <HelpCircle className="w-3.5 h-3.5" />
                    已解锁 {currentProb.hintsUnlocked}/3 级提示
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={handleReveal}
                className="px-3 py-1 rounded-lg border border-slate-700 text-slate-400 hover:text-amber-200 cursor-pointer"
              >
                查看完整解析（记入错题红印）
              </button>
            </div>

            {currentProb.hintsUnlocked > 0 && (
              <div className="hidden md:block space-y-1.5">
                {currentProb.hints.slice(0, currentProb.hintsUnlocked).map((h, i) => (
                  <div key={i} className="px-3 py-2 rounded-lg bg-amber-500/10 border border-amber-400/25 text-xs text-amber-100">
                    {h}
                  </div>
                ))}
              </div>
            )}

            {revealedInfo && (
              <div className="hidden md:block p-3.5 rounded-xl bg-slate-950/90 border border-cyan-400/35 space-y-1.5 text-xs">
                <div className="text-cyan-300 font-bold">SymPy 验算关键结果：{revealedInfo.display}</div>
                <pre className="whitespace-pre-wrap font-sans text-slate-200 leading-relaxed">{revealedInfo.explanation}</pre>
                <div className="text-[11px] text-slate-400">{revealedInfo.notice}</div>
              </div>
            )}
          </div>
        ) : (
          /* Streamlined Settlement Screen (Internally scrollable on mobile so 3D board + settlement fit single screen!) */
          settlement && (
            <div className="shrink-0 max-h-[48dvh] md:max-h-none overflow-y-auto md:overflow-visible axiom-card axiom-glow-cyan rounded-2xl p-4 md:p-6 space-y-4 md:space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-800 pb-3 md:pb-4">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <Trophy className="w-4 h-4 md:w-5 md:h-5 text-amber-400" />
                    <span className="text-xs font-bold tracking-widest text-amber-300 uppercase">
                      {'★'.repeat(settlement.stars)}{'☆'.repeat(Math.max(0, 3 - settlement.stars))} · {settlement.verdict}
                    </span>
                  </div>
                  <h2 className="text-lg md:text-2xl font-black text-white">{settlement.endingTitle}</h2>
                  <p className="text-xs md:text-sm text-slate-300">{settlement.endingNarrative}</p>
                </div>
                <div className="flex flex-wrap gap-2">
                  {settlement.triggerFullExecution && (
                    <button
                      type="button"
                      onClick={() => setShowFinisher(true)}
                      className="px-3 py-2 rounded-lg bg-amber-400/20 border border-amber-400/50 text-amber-200 text-xs font-semibold flex items-center gap-1 cursor-pointer"
                    >
                      <Sparkles className="w-3.5 h-3.5" /> 重放满分处决
                    </button>
                  )}
                  {settlement.triggerFailureComic && (
                    <button
                      type="button"
                      onClick={() => setShowFailureComic(true)}
                      className="px-3 py-2 rounded-lg bg-rose-500/20 border border-rose-500/50 text-rose-200 text-xs font-semibold flex items-center gap-1 cursor-pointer"
                    >
                      <ShieldAlert className="w-3.5 h-3.5" /> 重看失败漫画
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={onExit}
                    className="px-4 py-2 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold text-xs cursor-pointer"
                  >
                    返回阿克西姆地图
                  </button>
                </div>
              </div>

              {/* Verified Solutions & Red Marks */}
              <div className="space-y-2">
                <div className="text-xs font-semibold text-slate-300">本局棋谱与 SymPy 验算解析</div>
                {battle.problems.map((p) => (
                  <details key={p.problemId} className="rounded-xl bg-slate-950/80 border border-slate-800 p-3 md:p-3.5 text-xs">
                    <summary className="cursor-pointer flex items-center justify-between gap-2 font-medium text-slate-100">
                      <span className="flex items-center gap-2 min-w-0">
                        {p.redMark ? (
                          <span className="px-1.5 py-0.5 rounded bg-rose-500/20 text-rose-300 font-semibold shrink-0">残局红印</span>
                        ) : (
                          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                        )}
                        <span className="truncate">{p.stem}</span>
                      </span>
                      <span className="text-cyan-300 font-mono shrink-0">{p.standardAnswer.standardDisplay}</span>
                    </summary>
                    <div className="mt-2.5 pt-2.5 border-t border-slate-800 space-y-1.5">
                      <pre className="whitespace-pre-wrap font-sans text-slate-300 leading-relaxed">{p.aiExplanation}</pre>
                      <div className="text-[11px] text-slate-500">{p.explanationNotice}</div>
                    </div>
                  </details>
                ))}
              </div>
            </div>
          )
        )}

        {/* Mobile Floating Sheet: Tangent Calibrator OR Hints / Mistake Diagnosis / Reveal */}
        {mobileSheet && currentProb && (
          <div
            data-no-rubber="true"
            className="md:hidden fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-end"
            onClick={() => setMobileSheet(null)}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full max-h-[80dvh] axiom-card rounded-t-2xl border-t border-cyan-400/40 p-4 flex flex-col gap-3 bg-[#091022]/98 safe-bottom overflow-y-auto"
            >
              <div className="flex items-center justify-between border-b border-slate-800 pb-2">
                <span className="text-xs font-bold text-cyan-300">
                  {mobileSheet === 'tangent' ? '📐 变化塔 · 切线校准器' : '💡 错因反馈 · 提示与解析'}
                </span>
                <button
                  type="button"
                  onClick={() => setMobileSheet(null)}
                  className="p-1 rounded-lg bg-slate-900 text-slate-400 cursor-pointer"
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
                      className={`p-3 rounded-xl border space-y-1.5 ${
                        feedbackBanner.kind === 'ok'
                          ? 'bg-emerald-500/15 border-emerald-400/50 text-emerald-200'
                          : feedbackBanner.kind === 'err'
                            ? 'bg-rose-500/15 border-rose-500/50 text-rose-200'
                            : 'bg-amber-500/15 border-amber-400/40 text-amber-200'
                      }`}
                    >
                      <div className="font-bold">{feedbackBanner.title}</div>
                      <div>{feedbackBanner.detail}</div>
                      {feedbackBanner.ruleHint && (
                        <div className="pt-1.5 text-amber-100 border-t border-white/10">
                          <span className="font-semibold text-amber-300">✓ SymPy 规则错因：</span>
                          {feedbackBanner.ruleHint}
                        </div>
                      )}
                      {feedbackBanner.aiMistake && (
                        <div className="pt-1 text-slate-200 border-t border-white/10">
                          <span className="font-semibold text-cyan-300">AI 错因推测（未验算）：</span>
                          {feedbackBanner.aiMistake}
                        </div>
                      )}
                    </div>
                  )}

                  <div className="flex items-center justify-between gap-2 bg-slate-950/80 border border-slate-800 rounded-xl p-2.5">
                    <span className="text-slate-400">调整本题估计难度：</span>
                    <div className="flex items-center gap-1">
                      {[1, 2, 3, 4, 5].map((lvl) => (
                        <button
                          key={lvl}
                          type="button"
                          onClick={async () => {
                            const updated = await api.adjustDifficulty(battle.battleId, currentProb.problemId, lvl)
                            setBattle(updated)
                          }}
                          className={`w-7 h-7 rounded text-xs font-mono cursor-pointer ${
                            currentProb.estimatedDifficulty === lvl
                              ? 'bg-amber-400 text-slate-950 font-bold'
                              : 'bg-slate-900 border border-slate-700 text-slate-400'
                          }`}
                        >
                          {lvl}
                        </button>
                      ))}
                    </div>
                  </div>

                  {currentProb.hintsUnlocked > 0 ? (
                    <div className="space-y-1.5">
                      <div className="text-amber-300 font-semibold">已解锁 {currentProb.hintsUnlocked}/3 级提示：</div>
                      {currentProb.hints.slice(0, currentProb.hintsUnlocked).map((h, i) => (
                        <div key={i} className="px-3 py-2 rounded-lg bg-amber-500/10 border border-amber-400/25 text-amber-100">
                          {h}
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-slate-400">答错或超时后会自动解锁渐进提示，也可直接查看完整解析。</p>
                  )}

                  {revealedInfo ? (
                    <div className="p-3 rounded-xl bg-slate-950/90 border border-cyan-400/35 space-y-1.5">
                      <div className="text-cyan-300 font-bold">SymPy 验算关键结果：{revealedInfo.display}</div>
                      <pre className="whitespace-pre-wrap font-sans text-slate-200 leading-relaxed">{revealedInfo.explanation}</pre>
                      <div className="text-[11px] text-slate-400">{revealedInfo.notice}</div>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={handleReveal}
                      className="w-full py-2.5 rounded-xl border border-amber-400/45 bg-amber-500/10 text-amber-200 font-semibold cursor-pointer"
                    >
                      查看完整解析（记入错题红印）
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>
        )}

        {/* 8–10s Animated 2D Character Execution Finisher */}
        {showFinisher && (
          <ExecutionFinisher
            totalSolved={battle.totalProblems}
            maxCombo={settlement?.maxCombo || Math.max(battle.maxCombo, battle.totalProblems)}
            episodeTitle={story?.episodeTitle || battle.title}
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
      </div>
    </RubberBandViewport>
  )
}
