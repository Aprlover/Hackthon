import {
  AlertTriangle,
  BookOpen,
  Camera,
  Check,
  Code2,
  Coffee,
  Compass,
  Copy,
  Download,
  Gamepad2,
  Image as ImageIcon,
  KeyRound,
  MapPinPlus,
  Play,
  Plus,
  RefreshCw,
  Save,
  Sparkles,
  Trash2,
  Wand2,
  X,
} from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { api } from '../../api'
import { AXIOMVERSE_DOMAINS } from '../../data/axiomverseDomains'
import type { UnchartedFrontierSpot } from '../../data/storyScripts'
import type { WrongNotebookItem } from '../../types'
import { recordAchievementEvent } from '../../utils/achievementStore'
import { isByoAiReady, loadByoAiConfig, saveByoAiConfig } from '../../utils/aiClientConfig'
import { compressCoverImageFile, getDomainBackdropUrl, synthesizeGameCoverCanvas } from '../../utils/coverCapture'
import { loadSavedCoursewareArtifacts } from '../../utils/coursewareSummarizer'
import {
  GAME_ART_STYLE_META,
  GAME_MECHANIC_META,
  SAMPLE_FORGE_PROMPTS,
  compileGameWithAi,
  detectSubjectFromPrompt,
  decodeGameForgeCode,
  deleteForgedGame,
  deriveShortGameTopic,
  encodeGameForgeCode,
  generateHtml5GameVariant,
  loadForgedGames,
  recommendMechanicForPrompt,
  refineGameDslWithAi,
  saveForgedGame,
  truncateCleanly,
  type ForgedGameItem,
  type GameArtStyleId,
  type GameDifficultyId,
  type GameMechanicId,
} from '../../utils/gameForgeStore'
import { gameSfx } from '../../utils/miniGameAudio'
import {
  loadTeaHouseNickname,
  loadTeaHousePosts,
  saveTeaHousePosts,
  sortTeaHousePostsByHeat,
} from '../../utils/teahouseStore'
import { animateProblemCardTransition } from '../../utils/animeMotion'
import { grades } from '../../utils/gradePractice'
import { loadSubjectPrefs } from '../../utils/v5LearningStore'
import { AnimatedModal } from '../AnimatedModal'
import { CanvasDslPlayer } from './CanvasDslPlayer'

interface Props {
  selectedSpot?: UnchartedFrontierSpot | null
  continentUnified?: boolean
  wrongNotebook?: WrongNotebookItem[]
  initialTopicDraft?: {
    topicPrompt: string
    worldId?: string
    subject?: string
    seedKeywords?: string[]
  } | null
  initialPlayGame?: ForgedGameItem | null
  onPinFrontierDraft?: (spotId: string, subjectName: string, regionName: string) => void
  onGoTeaHouse: () => void
  onLibraryChanged?: () => void
  onClose: () => void
}

type ForgeTab = 'create' | 'library' | 'frontier'

export function GameForgeModal({
  selectedSpot,
  continentUnified = false,
  wrongNotebook = [],
  initialTopicDraft,
  initialPlayGame,
  onPinFrontierDraft,
  onGoTeaHouse,
  onLibraryChanged,
  onClose,
}: Props) {
  const [tab, setTab] = useState<ForgeTab>(() => (selectedSpot ? 'frontier' : 'create'))
  const [step, setStep] = useState<1 | 2 | 3>(initialPlayGame ? 3 : 1)

  // Step 1 & 2 Wizard State
  const [brief, setBrief] = useState({ 场景与角色: '', 训练目标: '', 玩法要求: '' })
  const [topicPrompt, setTopicPrompt] = useState(initialTopicDraft?.topicPrompt || '')
  const [worldId, setWorldId] = useState(initialTopicDraft?.worldId || 'axiom')
  const manualWorld = useRef(Boolean(initialTopicDraft?.worldId))
  const stageRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (stageRef.current) stageRef.current.scrollTop = 0
    return animateProblemCardTransition(stageRef.current)
  }, [step, tab])

  const [seedKeywords, setSeedKeywords] = useState<string[]>(initialTopicDraft?.seedKeywords || [])
  const [templateId, setTemplateId] = useState<GameMechanicId>('order_duel')
  const [artStyle, setArtStyle] = useState<GameArtStyleId>('cyber_neon')
  const [difficulty, setDifficulty] = useState<GameDifficultyId>('standard')

  // Step 3 Active Game & Dual Engine State
  const [activeGame, setActiveGame] = useState<ForgedGameItem | null>(initialPlayGame || null)
  const [engineView, setEngineView] = useState<'canvas_dsl' | 'ai_html5'>(
    initialPlayGame?.engineMode === 'ai_html5' ? 'ai_html5' : 'canvas_dsl',
  )
  const [tweakInput, setTweakInput] = useState('')
  const [compilingDsl, setCompilingDsl] = useState(false)
  const [buildingHtml5, setBuildingHtml5] = useState(false)
  const [sandboxScoreMsg, setSandboxScoreMsg] = useState<string | null>(null)
  const [sandboxErrorMsg, setSandboxErrorMsg] = useState<string | null>(null)
  const [showRuleEditor, setShowRuleEditor] = useState(false)
  const [newRulePrompt, setNewRulePrompt] = useState('')
  const [newRuleLeft, setNewRuleLeft] = useState('')
  const [newRuleRight, setNewRuleRight] = useState('')
  const [newRuleWinner, setNewRuleWinner] = useState<'left' | 'right'>('left')
  const [newTermTemplate, setNewTermTemplate] = useState('')
  const [newTermExpected, setNewTermExpected] = useState('')
  const [newTermCorrectCode, setNewTermCorrectCode] = useState('')
  const [newTermWrongCode, setNewTermWrongCode] = useState('')
  const sandboxIframeRef = useRef<HTMLIFrameElement | null>(null)
  const captureCanvasFnRef = useRef<(() => string | null) | null>(null)
  const publishCoverFileRef = useRef<HTMLInputElement | null>(null)
  const publishDrawerRef = useRef<HTMLDivElement | null>(null)

  // TeaHouse Publish Title & Cover Composer Drawer
  const [showPublishCard, setShowPublishCard] = useState(false)
  const [publishTitle, setPublishTitle] = useState('')
  const [publishCover, setPublishCover] = useState<string>('')
  const [uploadingCover, setUploadingCover] = useState(false)

  // Quick Inline BYO AI Config Drawer (Zero hunting in Profile!)
  const [showAiKeyDrawer, setShowAiKeyDrawer] = useState(false)
  const [byoReady, setByoReady] = useState(() => isByoAiReady())
  const [byoBaseUrl, setByoBaseUrl] = useState(() => loadByoAiConfig().baseUrl || 'https://api.deepseek.com/v1')
  const [byoApiKey, setByoApiKey] = useState(() => loadByoAiConfig().apiKey)
  const [byoModel, setByoModel] = useState(() => loadByoAiConfig().model || 'deepseek-chat')

  // Personal Library & Share Code Import
  const [library, setLibrary] = useState<ForgedGameItem[]>(() => loadForgedGames())
  const [importCode, setImportCode] = useState('')
  const [toast, setToast] = useState<string | null>(null)

  // Frontier Map Pinning (Preserves Shattered Continent Frontier UX!)
  const [subjectDraft, setSubjectDraft] = useState('')
  const [regionDraft, setRegionDraft] = useState('')
  const [pinnedNotice, setPinnedNotice] = useState<string | null>(null)

  const savedCourseware = loadSavedCoursewareArtifacts()

  const showToast = (msg: string) => {
    setToast(msg)
    window.setTimeout(() => setToast((cur) => (cur === msg ? null : cur)), 2800)
  }

  // Listen to Engine B sandboxed `<iframe sandbox="allow-scripts">` postMessage score & error reports!
  useEffect(() => {
    const onMessage = (ev: MessageEvent) => {
      if (!sandboxIframeRef.current || ev.source !== sandboxIframeRef.current.contentWindow) return
      const data = ev.data as { type?: string; score?: number; maxScore?: number; summary?: string; message?: string } | null
      if (!data) return
      if (data.type === 'AXIOM_GAME_ERROR') {
        const errText = typeof data.message === 'string' ? data.message.slice(0, 180) : '脚本执行异常'
        setSandboxErrorMsg(errText)
        gameSfx.playError()
        return
      }
      if (data.type !== 'AXIOM_GAME_RESULT') return
      setSandboxErrorMsg(null)
      const rawScore = Number(data.score)
      const rawMax = Number(data.maxScore)
      const maxScore = Number.isFinite(rawMax) && rawMax > 0 ? Math.min(10000, Math.round(rawMax)) : 100
      const score = Number.isFinite(rawScore) ? Math.max(0, Math.min(maxScore, Math.round(rawScore))) : 0
      const safeSummary = typeof data.summary === 'string' ? data.summary.slice(0, 80) : '试玩通关！'
      setSandboxScoreMsg(`★ 沙箱上报战绩：${score}/${maxScore} 分 · ${safeSummary}`)
      gameSfx.playVictory()
      setActiveGame((prev) => {
        if (!prev) return prev
        const updated: ForgedGameItem = {
          ...prev,
          bestScore: Math.max(prev.bestScore || 0, score),
          playCount: (prev.playCount || 0) + 1,
        }
        saveForgedGame(updated)
        setLibrary(loadForgedGames())
        return updated
      })
    }
    window.addEventListener('message', onMessage)
    return () => window.removeEventListener('message', onMessage)
  }, [])

  const handleCompileGame = async (override?: {
    prompt?: string
    worldId?: string
    templateId?: GameMechanicId
  }) => {
    const useWorldId = override?.worldId || worldId
    const useTemplateId = override?.templateId || templateId
    const dom = AXIOMVERSE_DOMAINS.find((d) => d.worldId === useWorldId)
    const theme = (override?.prompt ?? topicPrompt).trim() || `${dom?.subject || '微积分'}核心考点闯关`
    const requirements = Object.entries(brief).filter(([, value]) => value.trim())
      .map(([key, value]) => key + '：' + value.trim())
    const grade = loadSubjectPrefs().grade ?? 13
    const level = grade < 13 ? ['学习水平：' + grades[grade - 1] + '。按这个年级出题，用本年级能理解的语言讲解，不引入超纲公式。'] : []
    const cleanP = [theme.slice(0, 3400), ...level, ...requirements].join('\n')
    setCompilingDsl(true)
    setSandboxScoreMsg(null)
    setSandboxErrorMsg(null)
    try {
      const compiled = await compileGameWithAi({
        topicPrompt: cleanP,
        worldId: dom?.worldId,
        subject: dom?.subject,
        templateId: useTemplateId,
        artStyle,
        difficulty,
        seedKeywords,
      })
      setActiveGame(compiled)
      setEngineView('canvas_dsl')
      setStep(3)
      if (!compiled.isOfflineUnmatched) {
        saveForgedGame(compiled)
        setLibrary(loadForgedGames())
        recordAchievementEvent('game_forge_created', 1)
        gameSfx.playStepClear()
        onLibraryChanged?.()
        if (compiled.dslSource === 'backend_ai' || compiled.dslSource === 'byo_ai') {
          showToast('✨ AI 已为你生成专属学科知识规则并编译至 Canvas！')
        }
      } else {
        gameSfx.playTap(440)
      }
    } finally {
      setCompilingDsl(false)
    }
  }

  const handleSwitchToHtml5Engine = async (refineText?: string) => {
    if (!activeGame) return
    setBuildingHtml5(true)
    setSandboxScoreMsg(null)
    setSandboxErrorMsg(null)
    try {
      const next = await generateHtml5GameVariant(activeGame, refineText)
      if (next.isOfflineUnmatched) {
        setEngineView('canvas_dsl')
        showToast('未获取到 HTML5 游戏，请补充考点或配置模型后重试。')
        return
      }
      setActiveGame(next)
      setEngineView('ai_html5')
      saveForgedGame(next)
      setLibrary(loadForgedGames())
      gameSfx.playStepClear()
      showToast(
        next.htmlSource === 'backend_ai'
          ? '已通过后端 AI 生成独立 HTML5 沙箱游戏！'
          : next.htmlSource === 'byo_ai'
            ? '已通过自定义 AI Key 生成独立 HTML5 沙箱游戏！'
            : '已离线合成可运行单文件 HTML5 沙箱游戏（配置 AI Key 后支持自由创意代码生成）！',
      )
    } finally {
      setBuildingHtml5(false)
    }
  }

  const handleIterateGame = async (overridePrompt?: string) => {
    const prompt = (overridePrompt ?? tweakInput).trim()
    if (!activeGame || !prompt) return
    if (!overridePrompt) setTweakInput('')
    if (engineView === 'ai_html5') {
      await handleSwitchToHtml5Engine(prompt)
      return
    }
    setCompilingDsl(true)
    try {
      const next = await refineGameDslWithAi(activeGame, prompt)
      setActiveGame(next)
      saveForgedGame(next)
      setLibrary(loadForgedGames())
      gameSfx.playStepClear()
      showToast(`已根据「${truncateCleanly(prompt, 16) || '最新微调'}」实时修改游戏规则！`)
    } finally {
      setCompilingDsl(false)
    }
  }

  const handleBackToEdit = (targetStep: 1 | 2) => {
    if (activeGame) {
      setTopicPrompt(activeGame.topicPrompt || topicPrompt)
      setWorldId(activeGame.worldId || worldId)
      setTemplateId(activeGame.templateId || templateId)
      setArtStyle(activeGame.artStyle || artStyle)
      setDifficulty(activeGame.difficulty || difficulty)
    }
    setShowPublishCard(false)
    setStep(targetStep)
  }

  const handleCycleMechanic = async () => {
    if (!activeGame) return
    const order: GameMechanicId[] = ['terminal_lab', 'order_duel', 'param_balance', 'forensics_scan', 'sop_sim']
    const curIdx = order.indexOf(activeGame.templateId)
    const nextMech = order[(curIdx + 1) % order.length]
    setTemplateId(nextMech)
    await handleCompileGame({
      prompt: activeGame.topicPrompt,
      worldId: activeGame.worldId,
      templateId: nextMech,
    })
  }

  const handleAddCustomTerminalTask = () => {
    if (!activeGame || !newTermTemplate.trim() || !newTermExpected.trim() || !newTermCorrectCode.trim()) return
    const tpl = newTermTemplate.includes('____') ? newTermTemplate.trim() : `${newTermTemplate.trim()}(____)`
    const wrongCode = newTermWrongCode.trim() || '"错误参数"'
    const nextTask = {
      missionTitle: `创作者自定义实操：输出 ${newTermExpected.trim()}`,
      codeTemplate: tpl,
      expectedOutput: newTermExpected.trim(),
      options: [
        {
          code: newTermCorrectCode.trim(),
          actualOutput: newTermExpected.trim(),
          isCorrect: true,
          explanation: '与你设定的期望输出完全一致！',
        },
        {
          code: wrongCode,
          actualOutput: '(输出不匹配)',
          isCorrect: false,
          explanation: '该干扰项无法得到目标输出，请再核对参数语法。',
        },
      ],
    }
    const next: ForgedGameItem = {
      ...activeGame,
      templateId: 'terminal_lab',
      isOfflineUnmatched: false,
      dslSource: 'custom_manual',
      htmlCode: undefined,
      dslSpec: {
        ...activeGame.dslSpec,
        terminalTasks: [...(activeGame.dslSpec.terminalTasks || []), nextTask],
      },
      iterationHistory: [
        ...activeGame.iterationHistory,
        `手动新增终端实操题：${truncateCleanly(newTermExpected.trim(), 18) || '自定义代码'}`,
      ],
    }
    setActiveGame(next)
    saveForgedGame(next)
    setLibrary(loadForgedGames())
    setNewTermTemplate('')
    setNewTermExpected('')
    setNewTermCorrectCode('')
    setNewTermWrongCode('')
    showToast('已将自定义代码实操题写入当前游戏！')
  }

  const handleSaveByoKeyInline = async () => {
    const saved = saveByoAiConfig({
      enabled: true,
      baseUrl: byoBaseUrl,
      apiKey: byoApiKey,
      model: byoModel,
    })
    const ready = Boolean(saved.enabled && saved.apiKey.length >= 6)
    setByoReady(ready)
    setShowAiKeyDrawer(false)
    if (ready) {
      showToast('✅ AI Key 已保存至本机浏览器！正在为你重新用 AI 现编游戏...')
      if (step === 3 && activeGame) {
        await handleCompileGame({
          prompt: activeGame.topicPrompt,
          worldId: activeGame.worldId,
          templateId: activeGame.templateId,
        })
      }
    } else {
      showToast('请填写完整的 API Base URL（http/https）与 API Key')
    }
  }

  const handleAddCustomDuelRound = () => {
    if (!activeGame || !newRulePrompt.trim() || !newRuleLeft.trim() || !newRuleRight.trim()) return
    const next: ForgedGameItem = {
      ...activeGame,
      templateId: activeGame.isOfflineUnmatched ? 'order_duel' : activeGame.templateId,
      isOfflineUnmatched: false,
      dslSource: 'custom_manual',
      htmlCode: undefined,
      dslSpec: {
        ...activeGame.dslSpec,
        objective: activeGame.isOfflineUnmatched
          ? `由你亲手录入的「${activeGame.title}」专属知识判定挑战！`
          : activeGame.dslSpec.objective,
        ruleBanner: `${activeGame.subject} · 创作者自定知识规则`,
        duelRounds: [
          ...(activeGame.dslSpec.duelRounds || []),
          {
            prompt: newRulePrompt.trim(),
            leftLabel: newRuleLeft.trim(),
            rightLabel: newRuleRight.trim(),
            winner: newRuleWinner,
            ruleReason: '由创作者自定义录入的学科判定规则',
          },
        ],
      },
      iterationHistory: [...activeGame.iterationHistory, `手动新增关卡题：${truncateCleanly(newRulePrompt.trim(), 18) || '自定义规则'}`],
    }
    setActiveGame(next)
    saveForgedGame(next)
    setLibrary(loadForgedGames())
    setNewRulePrompt('')
    setNewRuleLeft('')
    setNewRuleRight('')
    showToast('已将自定义关卡规则写入当前游戏！')
  }

  const handleCopyShareCode = async (game: ForgedGameItem) => {
    const code = encodeGameForgeCode(game)
    try {
      await navigator.clipboard.writeText(code)
      showToast('已复制 AXIOM-GAME 分享口令，发给同学导入即可直接游玩！')
    } catch {
      showToast('复制受限，可一键发布至弈理茶馆供全班试玩！')
    }
  }

  const handleOpenPublishDrawer = (game: ForgedGameItem) => {
    const cleanTitle = game.title.replace(/^《|》$/g, '')
    setPublishTitle(cleanTitle)
    const liveShot = engineView === 'canvas_dsl' ? captureCanvasFnRef.current?.() : null
    const initialCover = liveShot || game.coverDataUrl || synthesizeGameCoverCanvas(game, cleanTitle)
    setPublishCover(initialCover)
    setShowPublishCard(true)
    window.requestAnimationFrame(() => {
      animateProblemCardTransition(publishDrawerRef.current)
      publishDrawerRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
    })
  }

  const handleCaptureGameFrame = () => {
    if (!activeGame) return
    const liveShot = engineView === 'canvas_dsl' ? captureCanvasFnRef.current?.() : null
    if (liveShot) {
      setPublishCover(liveShot)
      gameSfx.playTap(720)
      showToast('📸 已截取当前实时游戏画布作为封面！')
      return
    }
    const poster = synthesizeGameCoverCanvas(activeGame, publishTitle || activeGame.title)
    if (poster) {
      setPublishCover(poster)
      gameSfx.playTap(660)
      showToast('✨ 已生成高颜值游戏实景海报封面（也可切换引擎 A 截取实时画布或上传图片）')
    }
  }

  const handleUploadPublishCover = async (file?: File) => {
    if (!file) return
    setUploadingCover(true)
    try {
      const dataUrl = await compressCoverImageFile(file)
      setPublishCover(dataUrl)
      gameSfx.playTap(680)
      showToast('✅ 自定义封面已裁剪为 16:9 高清比例！')
    } catch (e) {
      showToast(e instanceof Error ? e.message : '封面上传失败')
    } finally {
      setUploadingCover(false)
    }
  }

  const handlePublishToTeaHouse = (game: ForgedGameItem, customTitle?: string, customCover?: string) => {
    const finalTitle = (customTitle || game.title).trim().slice(0, 50)
    const finalCover =
      customCover ||
      game.coverDataUrl ||
      (engineView === 'canvas_dsl' ? captureCanvasFnRef.current?.() : null) ||
      synthesizeGameCoverCanvas(game, finalTitle)
    const updatedGame: ForgedGameItem = { ...game, coverDataUrl: finalCover || game.coverDataUrl }
    saveForgedGame(updatedGame)
    setActiveGame(updatedGame)
    setLibrary(loadForgedGames())

    const code = encodeGameForgeCode(updatedGame)
    const existing = loadTeaHousePosts()
    const now = new Date()
    const hh = String(now.getHours()).padStart(2, '0')
    const mm = String(now.getMinutes()).padStart(2, '0')
    const localId = `fg-tea-${Date.now().toString(36)}`
    const postPayload = {
      id: localId,
      author: loadTeaHouseNickname() || '万象造物学徒',
      worldId: updatedGame.worldId,
      topic: 'general' as const,
      category: 'game' as const,
      title: finalTitle,
      content: `我在「万象游戏工坊」把「${truncateCleanly(updatedGame.topicPrompt, 44) || finalTitle}」做成了可玩小游戏！规则：${updatedGame.dslSpec.objective} 点击封面即可直接开玩！`,
      coverDataUrl: finalCover || undefined,
      gameCode: code,
      tags: [updatedGame.subject, '自制游戏', '边玩边学'],
      likes: 0,
      bookmarks: 0,
      likedByMe: false,
      bookmarkedByMe: false,
      createdAt: `今天 ${hh}:${mm}`,
      isMine: true,
    }
    const next = sortTeaHousePostsByHeat([postPayload, ...existing])
    saveTeaHousePosts(next)
    recordAchievementEvent('teahouse_posted', 1)
    onLibraryChanged?.()
    setShowPublishCard(false)
    gameSfx.playVictory()
    showToast('✅ 已带封面与标题发布到「弈理茶馆 → 自制游戏」！')

    // Best-effort sync to Backend Teammate B `/api/teahouse/posts` with graceful offline fallback
    void api
      .createTeaHousePost({
        author: postPayload.author,
        worldId: postPayload.worldId,
        topic: postPayload.topic,
        category: postPayload.category,
        title: postPayload.title,
        content: postPayload.content,
        gameCode: postPayload.gameCode,
        tags: postPayload.tags,
      })
      .then((res) => {
        const srvId = String(res?.id || res?.postId || '')
        if (!srvId) return
        const latest = loadTeaHousePosts().map((p) => (p.id === localId ? { ...p, serverId: srvId } : p))
        saveTeaHousePosts(latest)
      })
      .catch(() => undefined)
  }

  const handleImportGameCode = () => {
    try {
      const imported = decodeGameForgeCode(importCode)
      saveForgedGame(imported)
      setLibrary(loadForgedGames())
      setActiveGame(imported)
      setShowPublishCard(false)
      setEngineView('canvas_dsl')
      setTab('create')
      setStep(3)
      setImportCode('')
      gameSfx.playStepClear()
      showToast(`已导入自制学科游戏：${imported.title}`)
    } catch (e) {
      showToast(e instanceof Error ? e.message : '导入失败，请核对口令')
    }
  }

  return (
    <AnimatedModal
      onClose={onClose}
      zIndexClass="z-[94]"
      staggerMs={35}
      panelClassName="force-dark obsidian-glass w-full sm:max-w-2xl rounded-t-[24px] sm:rounded-[24px] flex flex-col max-h-[calc(var(--vh,1vh)*92)] overflow-hidden shadow-2xl border border-[#e6c36a]/28 safe-bottom"
    >
      {(requestClose) => (
        <>
        {/* Header */}
        <div className="shrink-0 px-4 py-3.5 border-b border-cyan-300/18 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div
              className="w-9 h-9 rounded-[11px] flex items-center justify-center shrink-0"
              style={{
                background: 'linear-gradient(135deg, rgba(15,181,200,0.32), rgba(230,195,106,0.28))',
                border: '1px solid rgba(63,224,238,0.45)',
                color: '#3fe0ee',
              }}
            >
              <Gamepad2 className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 flex-wrap">
                <h3 className="text-sm md:text-base font-bold font-display text-white truncate">
                  万象游戏工坊<span className="hidden md:inline"> · Game Forge</span>
                </h3>
                <span className="hidden md:inline px-1.5 py-0.5 rounded-full text-[9.5px] font-bold bg-cyan-500/20 text-cyan-200 border border-cyan-400/35">
                  把知识直接做成游戏规则
                </span>
              </div>
              <p className="text-[10.5px] text-slate-300 truncate">
                选主题、定玩法、试玩
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setShowAiKeyDrawer((v) => !v)}
              className={`h-8 px-2.5 rounded-[9px] border text-[10.5px] font-bold flex items-center gap-1 cursor-pointer transition ${
                byoReady
                  ? 'bg-emerald-500/18 border-emerald-400/50 text-emerald-200'
                  : 'bg-amber-500/15 border-amber-400/45 text-amber-200'
              }`}
              title="配置任意 OpenAI 兼容 API Key，使用自配模型生成游戏"
            >
              <KeyRound className="w-3 h-3" />
              <span>{byoReady ? 'AI 已就绪' : '配 AI Key'}</span>
            </button>
            <button
              type="button"
              onClick={requestClose}
              aria-label="关闭万象游戏工坊"
              className="w-8 h-8 rounded-[9px] bg-white/8 hover:bg-white/15 flex items-center justify-center text-slate-300 hover:text-white cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Inline Quick BYO AI Key Configuration Drawer */}
        {showAiKeyDrawer && (
          <div ref={animateProblemCardTransition} className="shrink-0 px-4 py-3 border-b border-amber-400/25 bg-[#0b1322] space-y-2 text-[11px]">
            <div className="flex items-center justify-between gap-2">
              <span className="font-bold text-amber-200">
                自配模型密钥保存在本机，请确认服务地址可信
              </span>
              <button
                type="button"
                onClick={() => setShowAiKeyDrawer(false)}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                收起
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5">
              <input
                type="url"
                value={byoBaseUrl}
                onChange={(e) => setByoBaseUrl(e.target.value)}
                placeholder="Base URL (如 https://api.deepseek.com/v1)"
                className="px-2.5 py-1.5 rounded-[8px] ui-input text-[11px] font-mono"
              />
              <input
                type="text"
                value={byoModel}
                onChange={(e) => setByoModel(e.target.value)}
                placeholder="模型名 (如 deepseek-chat / qwen-plus)"
                className="px-2.5 py-1.5 rounded-[8px] ui-input text-[11px] font-mono"
              />
              <input
                type="password"
                value={byoApiKey}
                onChange={(e) => setByoApiKey(e.target.value)}
                placeholder="API Key (sk-...)"
                className="px-2.5 py-1.5 rounded-[8px] ui-input text-[11px] font-mono"
              />
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10px] text-slate-400">
                配置后：引擎 A 自动用 AI 生成任意冷门主题的专属知识剧本，引擎 B 支持自由写 HTML5 沙箱与报错自修复！
              </span>
              <button
                type="button"
                onClick={() => void handleSaveByoKeyInline()}
                className="h-7 px-3 rounded-[8px] bg-emerald-500 text-slate-950 font-bold text-[11px] shrink-0 cursor-pointer"
              >
                保存并启用 AI
              </button>
            </div>
          </div>
        )}

        {/* Mode Tabs */}
        <div className="shrink-0 px-4 pt-3 flex items-center gap-1.5">
          {(
            [
              { id: 'create' as const, label: '✨ 创作与试玩', icon: Wand2 },
              { id: 'library' as const, label: `我的游戏库 (${library.length})`, icon: Gamepad2 },
              { id: 'frontier' as const, label: '远境拓荒信标', icon: Compass },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => {
                setTab(t.id)
                setShowPublishCard(false)
              }}
              className={`h-8 px-3 rounded-[9px] text-[11px] font-bold flex items-center gap-1 cursor-pointer transition border ${
                tab === t.id
                  ? 'bg-cyan-500/22 border-cyan-400/60 text-cyan-100'
                  : 'bg-white/5 border-white/10 text-slate-300 hover:text-white'
              }`}
            >
              <span>{t.label}</span>
            </button>
          ))}
        </div>

        {/* Pinned Toast Banner (always visible even when scrolled down to Publish Drawer!) */}
        {toast && (
          <div className="shrink-0 mx-4 mt-2.5 rounded-[10px] px-3 py-2 text-[11px] font-semibold bg-emerald-500/18 border border-emerald-400/45 text-emerald-100 flex items-center justify-between gap-2 shadow-lg">
            <span>{toast}</span>
            {toast.includes('茶馆') && (
              <button
                type="button"
                onClick={() => {
                  requestClose()
                  onGoTeaHouse()
                }}
                className="underline font-bold cursor-pointer shrink-0 text-[#fef08a]"
              >
                去茶馆查看 →
              </button>
            )}
          </div>
        )}

        {/* Body */}
        <div ref={stageRef} className="flex-1 overflow-y-auto p-4 space-y-3.5 text-xs">

          {tab === 'create' && (
            <>
              {/* Stepper Pills */}
              <div className="grid grid-cols-3 gap-1.5 text-center">
                {[
                  { n: 1 as const, label: '1. 一句话主题' },
                  { n: 2 as const, label: '2. 引导问答' },
                  { n: 3 as const, label: '3. 双引擎试玩' },
                ].map((s) => (
                  <button
                    key={s.n}
                    type="button"
                    disabled={s.n === 3 && !activeGame}
                    onClick={() => setStep(s.n)}
                    className={`py-1.5 rounded-[9px] text-[11px] font-bold border transition cursor-pointer disabled:opacity-35 ${
                      step === s.n
                        ? 'bg-cyan-500/25 border-cyan-400 text-white'
                        : 'bg-white/5 border-white/10 text-slate-400'
                    }`}
                  >
                    {s.label}
                  </button>
                ))}
              </div>

              {/* STEP 1: One-Sentence Input + Courseware / Wrong Notebook Quick Imports */}
              {step === 1 && (
                <div className="space-y-3">
                  <div className="space-y-1.5">
                    <label className="text-[11px] font-bold text-cyan-200">选择对应学科（确保机制贴合学科思维）</label>
                    <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                      {AXIOMVERSE_DOMAINS.map((d) => (
                        <button
                          key={d.worldId}
                          type="button"
                          onClick={() => { manualWorld.current = true; setWorldId(d.worldId) }}
                          className={`px-2.5 py-1 rounded-full text-[11px] font-semibold whitespace-nowrap cursor-pointer border ${
                            worldId === d.worldId
                              ? 'text-white border-transparent'
                              : 'bg-white/5 border-white/12 text-slate-300'
                          }`}
                          style={worldId === d.worldId ? { background: d.accent } : undefined}
                        >
                          {d.subject}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-[11px] font-bold text-cyan-200">
                      用一句话描述你想学会什么（系统会把知识点直接编进游戏判定规则）
                    </label>
                    <textarea
                      value={topicPrompt}
                      onChange={(e) => {
                        const value = e.target.value
                        setTopicPrompt(value)
                        if (!value.trim()) manualWorld.current = false
                        if (!manualWorld.current) setWorldId(detectSubjectFromPrompt(value).worldId)
                      }}
                      rows={3}
                      placeholder="例如：帮我做一款练习算法时间复杂度大小对比的快节奏判定游戏；或：合成氨勒夏特列平衡温压调控..."
                      className="w-full px-3 py-2.5 rounded-[12px] ui-input text-xs resize-none"
                    />
                  </div>

                  <fieldset className="rounded-xl border border-cyan-400/25 p-3 grid gap-2 bg-cyan-400/5">
                    <legend className="px-1 font-bold text-xs">定制任务 · 选填</legend>
                    {Object.entries(brief).map(([key, value], i) => (
                      <label key={key} className="grid gap-1 text-[11px] font-semibold">
                        {key}
                        <input className="ui-input rounded-lg px-2.5 py-2 font-normal text-xs w-full min-w-0"
                          maxLength={160} value={value}
                          placeholder={['如：扮演太空领航员，穿过四座星门', '如：分清二分查找与线性查找的复杂度', '如：先热身再挑战，错题给出反例'][i]}
                          onChange={e => setBrief({ ...brief, [key]: e.target.value })} />
                      </label>
                    ))}
                    <p className="text-[10px] opacity-70">AI 会在选定的玩法内设计关卡。离线题库仅支持预设内容。</p>
                  </fieldset>

                  {/* Quick Import from Uploaded Courseware or Wrong Notebook */}
                  <div className="flex flex-wrap gap-1.5">
                    {savedCourseware.length > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          const latest = savedCourseware[0]
                          setWorldId(latest.worldId)
                          setSeedKeywords(latest.extractedKeywords)
                          setTopicPrompt(
                            `把课件《${latest.title}》的核心考点（${latest.extractedKeywords.slice(0, 3).join('、')}）做成互动闯关游戏`,
                          )
                          gameSfx.playTap(600)
                        }}
                        className="h-7 px-2.5 rounded-full bg-emerald-500/18 border border-emerald-400/45 text-emerald-200 text-[10.5px] font-bold flex items-center gap-1 cursor-pointer"
                      >
                        <BookOpen className="w-3 h-3" />
                        导入最近课件《{truncateCleanly(savedCourseware[0].title, 10) || savedCourseware[0].subject}》
                      </button>
                    )}
                    {wrongNotebook.filter((w) => w.redMark).length > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          const redTopics = Array.from(
                            new Set(wrongNotebook.filter((w) => w.redMark).map((w) => w.problemType)),
                          ).slice(0, 3)
                          setWorldId('axiom')
                          setTemplateId('forensics_scan')
                          setTopicPrompt(`针对我错题本中的薄弱模块（${redTopics.join('、')}）做一款微积分错因排雷游戏`)
                          gameSfx.playTap(600)
                        }}
                        className="h-7 px-2.5 rounded-full bg-amber-500/18 border border-amber-400/45 text-amber-200 text-[10.5px] font-bold flex items-center gap-1 cursor-pointer"
                      >
                        <Sparkles className="w-3 h-3" />
                        一键导入错题本薄弱点
                      </button>
                    )}
                  </div>

                  {/* 4 Curated Sample Prompts */}
                  <div className="space-y-1.5">
                    <div className="text-[10.5px] text-slate-400">灵感示例（点击即填）：</div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                      {SAMPLE_FORGE_PROMPTS.map((sp) => (
                        <button
                          key={sp.prompt}
                          type="button"
                          onClick={() => {
                            manualWorld.current = false
                            setWorldId(sp.worldId)
                            setTemplateId(sp.templateId)
                            setTopicPrompt(sp.prompt)
                            gameSfx.playTap(540)
                          }}
                          className="text-left p-2.5 rounded-[11px] bg-white/5 hover:bg-white/10 border border-white/10 transition cursor-pointer"
                        >
                          <div className="text-[10px] font-bold text-cyan-300">{sp.subject}</div>
                          <div className="text-[11px] text-slate-200 line-clamp-2 mt-0.5 leading-snug">
                            {sp.prompt}
                          </div>
                        </button>
                      ))}
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      const nextPrompt = topicPrompt.trim() || SAMPLE_FORGE_PROMPTS[0].prompt
                      const nextWorld = topicPrompt.trim() ? worldId : SAMPLE_FORGE_PROMPTS[0].worldId
                      if (!topicPrompt.trim()) {
                        setTopicPrompt(nextPrompt)
                        setWorldId(nextWorld)
                      }
                      setTemplateId(recommendMechanicForPrompt(nextPrompt, nextWorld))
                      setStep(2)
                      gameSfx.playTap(620)
                    }}
                    className="w-full h-10 rounded-[11px] order-cta font-display font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <span>进入第 2 步：1 轮核心玩法澄清问答 →</span>
                  </button>
                </div>
              )}

              {/* STEP 2: 1-Round Clarifying Q&A (Mechanic + Art Style + Difficulty) */}
              {step === 2 && (
                <div className="space-y-3.5">
                  <div className="rounded-[11px] bg-cyan-500/10 border border-cyan-400/25 px-3 py-2 text-[11px] text-cyan-100">
                    <strong>已锁定学习主题：</strong>
                    {topicPrompt}
                  </div>

                  <div className="space-y-1.5">
                    <div className="text-[11px] font-bold text-amber-200">
                      Q1. 你希望知识点融入哪种核心决策机制？
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {GAME_MECHANIC_META.map((m) => {
                        const active = templateId === m.id
                        return (
                          <button
                            key={m.id}
                            type="button"
                            onClick={() => {
                              setTemplateId(m.id)
                              gameSfx.playTap(560)
                            }}
                            className="text-left p-2.5 rounded-[12px] border transition cursor-pointer space-y-1"
                            style={{
                              background: active ? 'rgba(63,224,238,0.16)' : 'rgba(255,255,255,0.04)',
                              borderColor: active ? '#3fe0ee' : 'rgba(255,255,255,0.12)',
                            }}
                          >
                            <div className="flex items-center justify-between gap-1">
                              <span className="text-xs font-bold text-white">{m.name}</span>
                              <span className="text-[9.5px] px-1.5 py-0.2 rounded bg-white/10 text-cyan-200">
                                {m.tag}
                              </span>
                            </div>
                            <div className="text-[10.5px] text-slate-300 leading-snug">{m.desc}</div>
                          </button>
                        )
                      })}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <div className="text-[11px] font-bold text-amber-200">Q2. 视觉美术风格</div>
                      <div className="grid grid-cols-2 gap-1.5">
                        {GAME_ART_STYLE_META.map((st) => (
                          <button
                            key={st.id}
                            type="button"
                            onClick={() => setArtStyle(st.id)}
                            className="px-2.5 py-2 rounded-[10px] border text-[11px] font-bold flex items-center gap-1.5 cursor-pointer"
                            style={{
                              background: st.bg,
                              borderColor: artStyle === st.id ? st.accent : 'rgba(255,255,255,0.14)',
                              color: artStyle === st.id ? '#ffffff' : '#cbd5e1',
                            }}
                          >
                            <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ background: st.accent }} />
                            <span>{st.name}</span>
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <div className="text-[11px] font-bold text-amber-200">Q3. 挑战节奏难度</div>
                      <div className="grid grid-cols-3 gap-1.5">
                        {(
                          [
                            { id: 'beginner' as const, label: '入门慢速' },
                            { id: 'standard' as const, label: '标准备考' },
                            { id: 'master' as const, label: '硬核冲刺' },
                          ] as const
                        ).map((d) => (
                          <button
                            key={d.id}
                            type="button"
                            onClick={() => setDifficulty(d.id)}
                            className={`py-2 rounded-[10px] border text-[11px] font-bold cursor-pointer ${
                              difficulty === d.id
                                ? 'bg-amber-500/25 border-amber-400 text-amber-100'
                                : 'bg-white/5 border-white/12 text-slate-300'
                            }`}
                          >
                            {d.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => setStep(1)}
                      className="h-10 px-4 rounded-[11px] bg-white/8 text-slate-300 text-xs font-semibold cursor-pointer"
                    >
                      返回修改主题
                    </button>
                    <button
                      type="button"
                      disabled={compilingDsl}
                      onClick={() => void handleCompileGame()}
                      className="flex-1 h-10 rounded-[11px] order-cta font-display font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
                    >
                      <Sparkles className="w-4 h-4" />
                      {compilingDsl ? 'AI 正在编译专属学科游戏规则...' : '立即熔铸可玩学科小游戏 →'}
                    </button>
                  </div>
                </div>
              )}

              {/* STEP 3: Dual-Engine Live Preview + Natural Language Iteration + Share */}
              {step === 3 && activeGame && (
                <div className="space-y-3">
                  {/* Engine A vs Engine B Switcher */}
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-sm font-bold text-white truncate">{activeGame.title}</div>
                      <div className="text-[10.5px] text-slate-400">
                        {activeGame.subject} · 迭代 {activeGame.iterationHistory.length} 版
                        {activeGame.bestScore !== undefined ? ` · 最高 ${activeGame.bestScore} 分` : ''}
                      </div>
                    </div>
                    <div className="p-0.5 rounded-[9px] bg-white/8 border border-white/12 flex items-center gap-0.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => setEngineView('canvas_dsl')}
                        className={`px-2.5 py-1 rounded-[7px] text-[10.5px] font-bold cursor-pointer transition ${
                          engineView === 'canvas_dsl'
                            ? 'bg-cyan-500 text-slate-950'
                            : 'text-slate-300 hover:text-white'
                        }`}
                      >
                        引擎 A · 规则 Canvas
                      </button>
                      <button
                        type="button"
                        disabled={buildingHtml5}
                        onClick={() => {
                          if (activeGame.htmlCode) setEngineView('ai_html5')
                          else void handleSwitchToHtml5Engine()
                        }}
                        className={`px-2.5 py-1 rounded-[7px] text-[10.5px] font-bold cursor-pointer transition flex items-center gap-1 ${
                          engineView === 'ai_html5'
                            ? 'bg-amber-400 text-slate-950'
                            : 'text-slate-300 hover:text-white'
                        }`}
                      >
                        <Code2 className="w-3 h-3" />
                        {buildingHtml5 ? '生成中...' : '引擎 B · HTML5 沙箱'}
                      </button>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="text-[11px] flex items-center gap-1.5 text-cyan-100">
                      <span className="inline-block rounded-full bg-current size-1.5" />
                      {engineView === 'ai_html5'
                        ? activeGame.htmlSource === 'backend_ai' ? '服务端 AI · HTML5'
                          : activeGame.htmlSource === 'byo_ai' ? '自配模型 · HTML5'
                          : activeGame.htmlSource === 'local_synth' ? '本地规则合成 · HTML5' : '导入的 HTML5'
                        : activeGame.isOfflineUnmatched ? '缺少可用规则'
                          : activeGame.dslSource === 'backend_ai' ? '服务端 AI · 规则生成'
                          : activeGame.dslSource === 'byo_ai' ? '自配模型 · 规则生成'
                          : activeGame.dslSource === 'builtin_pack' ? '内置题库 · 离线可玩'
                          : activeGame.dslSource === 'custom_manual' ? '手动录入' : '导入的规则'}
                    </div>
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <button
                        type="button"
                        disabled={compilingDsl || buildingHtml5}
                        onClick={() => handleBackToEdit(1)}
                        className="px-2 py-1 rounded-[7px] bg-white/8 hover:bg-white/15 border border-white/12 text-[10.5px] font-semibold text-slate-200 cursor-pointer transition disabled:opacity-45"
                      >
                        改主题
                      </button>
                      <button
                        type="button"
                        disabled={compilingDsl || buildingHtml5}
                        onClick={() => handleBackToEdit(2)}
                        className="px-2 py-1 rounded-[7px] bg-white/8 hover:bg-white/15 border border-white/12 text-[10.5px] font-semibold text-slate-200 cursor-pointer transition disabled:opacity-45"
                      >
                        改玩法/画风
                      </button>
                      <button
                        type="button"
                        disabled={compilingDsl || buildingHtml5}
                        onClick={() => void handleCycleMechanic()}
                        className="px-2 py-1 rounded-[7px] bg-cyan-500/18 hover:bg-cyan-500/28 border border-cyan-400/35 text-[10.5px] font-bold text-cyan-100 flex items-center gap-1 cursor-pointer transition disabled:opacity-45"
                      >
                        <RefreshCw className={`w-3 h-3 ${compilingDsl ? 'animate-spin' : ''}`} />
                        不满意？换种玩法重做
                      </button>
                    </div>
                  </div>

                  {/* Playable Viewport OR Honest Offline Unmatched Guardrail (ZERO Generic Filler!) */}
                  {activeGame.isOfflineUnmatched && engineView === 'canvas_dsl' ? (
                    <div className="rounded-[15px] border border-amber-400/45 bg-amber-500/10 p-4 space-y-3">
                      <div className="flex items-start gap-2.5">
                        <AlertTriangle className="w-5 h-5 text-amber-300 shrink-0 mt-0.5" />
                        <div className="space-y-1">
                          <div className="text-[13px] font-bold text-amber-100">
                            诚实提示：离线题库暂未收录「{activeGame.title}」的专属规则
                          </div>
                          <p className="text-[11px] text-amber-100/80 leading-relaxed">
                            当前没有收到可用的 AI 规则。可以配置模型、手动录入考点，或选择内置专题。
                          </p>
                        </div>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => setShowAiKeyDrawer(true)}
                          className="h-9 px-3 rounded-[10px] bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <KeyRound className="w-3.5 h-3.5" />
                          配置 AI Key 后重试
                        </button>
                        <button
                          type="button"
                          onClick={() => setShowRuleEditor(true)}
                          className="h-9 px-3 rounded-[10px] bg-white/10 hover:bg-white/16 border border-white/15 text-white font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          手动录入 1 条考点立即开玩
                        </button>
                      </div>
                      <div className="pt-1 border-t border-white/10 space-y-1.5">
                        <div className="text-[10.5px] text-slate-300">或立即试玩离线已内置的高含金量学科专题：</div>
                        <div className="flex flex-wrap gap-1.5">
                          {SAMPLE_FORGE_PROMPTS.slice(0, 4).map((sp) => (
                            <button
                              key={sp.prompt}
                              type="button"
                              onClick={() => {
                                setTopicPrompt(sp.prompt)
                                manualWorld.current = false
                                setWorldId(sp.worldId)
                                setTemplateId(sp.templateId)
                                void handleCompileGame({
                                  prompt: sp.prompt,
                                  worldId: sp.worldId,
                                  templateId: sp.templateId,
                                })
                              }}
                              className="px-2.5 py-1 rounded-full bg-cyan-500/16 border border-cyan-400/40 text-cyan-100 text-[10.5px] font-semibold cursor-pointer hover:bg-cyan-500/28"
                            >
                              {sp.subject} · {deriveShortGameTopic(sp.prompt, 14)}
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>
                  ) : engineView === 'canvas_dsl' ? (
                    <CanvasDslPlayer
                      game={activeGame}
                      onCaptureReady={(fn) => {
                        captureCanvasFnRef.current = fn
                      }}
                      onFinish={(score, maxScore, summary) => {
                        setSandboxScoreMsg(`★ 试玩战绩：${score}/${maxScore} 分 · ${summary}`)
                        const updated: ForgedGameItem = {
                          ...activeGame,
                          bestScore: Math.max(activeGame.bestScore || 0, score),
                          playCount: (activeGame.playCount || 0) + 1,
                        }
                        setActiveGame(updated)
                        saveForgedGame(updated)
                        setLibrary(loadForgedGames())
                      }}
                    />
                  ) : (
                    <div className="space-y-2">
                      <div className="flex items-center justify-between text-[10.5px] text-amber-200/90 px-1">
                        <span>
                          安全隔离运行中：<code>sandbox=&quot;allow-scripts&quot;</code>（已挂载报错自检桥接）
                        </span>
                        <button
                          type="button"
                          disabled={buildingHtml5}
                          onClick={() => void handleSwitchToHtml5Engine()}
                          className="underline cursor-pointer flex items-center gap-1"
                        >
                          <RefreshCw className="w-3 h-3" />
                          重新合成
                        </button>
                      </div>
                      <div className="w-full h-[360px] rounded-[14px] overflow-hidden border border-amber-400/40 bg-[#040812]">
                        <iframe
                          ref={sandboxIframeRef}
                          title={activeGame.title}
                          sandbox="allow-scripts"
                          srcDoc={activeGame.htmlCode || ''}
                          className="w-full h-full border-0 block"
                        />
                      </div>
                      {sandboxErrorMsg && (
                        <div className="rounded-[11px] p-2.5 bg-rose-500/18 border border-rose-400/45 space-y-2">
                          <div className="text-[11px] font-bold text-rose-200 flex items-center gap-1.5">
                            <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                            <span>检测到沙箱运行时异常：{sandboxErrorMsg}</span>
                          </div>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              disabled={buildingHtml5}
                              onClick={() =>
                                void handleSwitchToHtml5Engine(
                                  `修复上一版 HTML5 沙箱报错「${sandboxErrorMsg}」，确保全部变量/函数完整定义、按钮可响应且零语法错误`,
                                )
                              }
                              className="h-8 px-3 rounded-[8px] bg-amber-400 text-slate-950 font-bold text-[11px] cursor-pointer disabled:opacity-50"
                            >
                              把报错喂回 AI 自动修复重跑
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setSandboxErrorMsg(null)
                                setEngineView('canvas_dsl')
                              }}
                              className="h-8 px-3 rounded-[8px] bg-white/10 text-slate-200 text-[11px] font-semibold cursor-pointer"
                            >
                              切回引擎 A
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {sandboxScoreMsg && (
                    <div className="rounded-[10px] px-3 py-2 text-[11px] font-bold bg-emerald-500/16 border border-emerald-400/40 text-emerald-200">
                      {sandboxScoreMsg}
                    </div>
                  )}

                  {/* Natural-Language Iterative Refinement Bar (Game-Anything Loop!) */}
                  <div className="rounded-[13px] bg-white/5 border border-cyan-400/22 p-3 space-y-2.5">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <span className="text-[11px] font-bold text-cyan-200 flex items-center gap-1">
                        <Wand2 className="w-3.5 h-3.5" />
                        不满意？随时修改与重做（边玩边改）
                      </span>
                      <div className="flex items-center gap-2">
                        {engineView === 'canvas_dsl' &&
                          (activeGame.templateId === 'order_duel' ||
                            activeGame.templateId === 'terminal_lab' ||
                            activeGame.isOfflineUnmatched) && (
                            <button
                              type="button"
                              onClick={() => setShowRuleEditor((v) => !v)}
                              className="text-[10.5px] text-amber-300 underline cursor-pointer"
                            >
                              {showRuleEditor ? '收起题库编辑' : '+ 手动加一题'}
                            </button>
                          )}
                      </div>
                    </div>

                    {/* One-Tap Quick Modification Chips */}
                    <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                      {[
                        { label: '换一批更易错的题', prompt: '不满意当前题目，请换一批更贴近考试高频易错点的新题目并丰富解析' },
                        { label: '讲解更通俗', prompt: '把题干和反馈解析改得更通俗易懂，像学长手把手演示一样' },
                        { label: '提高难度节奏', prompt: '提高挑战难度与节奏速度，加入进阶坑点' },
                        { label: '换复古街机画风', prompt: '切换成复古像素街机画风并增强反馈手感' },
                      ].map((chip) => (
                        <button
                          key={chip.label}
                          type="button"
                          disabled={compilingDsl || buildingHtml5}
                          onClick={() => void handleIterateGame(chip.prompt)}
                          className="px-2.5 py-1 rounded-full bg-white/7 hover:bg-cyan-500/20 border border-white/12 hover:border-cyan-400/45 text-[10.5px] font-medium text-slate-200 whitespace-nowrap cursor-pointer transition disabled:opacity-45"
                        >
                          ✦ {chip.label}
                        </button>
                      ))}
                    </div>

                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        value={tweakInput}
                        onChange={(e) => setTweakInput(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') void handleIterateGame()
                        }}
                        placeholder="直接告诉我哪里不满意，如：多考 f-string 对齐 / 换慢一点 / 改复古街机风"
                        className="flex-1 px-3 py-2 rounded-[9px] ui-input text-xs"
                      />
                      <button
                        type="button"
                        disabled={!tweakInput.trim() || compilingDsl || buildingHtml5}
                        onClick={() => void handleIterateGame()}
                        className="h-9 px-3.5 rounded-[9px] order-cta text-xs font-bold cursor-pointer shrink-0 disabled:opacity-40"
                      >
                        {compilingDsl ? '修改中...' : '应用修改'}
                      </button>
                    </div>

                    {showRuleEditor && (
                      <div ref={animateProblemCardTransition} className="pt-2 border-t border-white/10 space-y-2">
                        {activeGame.templateId === 'terminal_lab' ? (
                          <>
                            <input
                              type="text"
                              value={newTermTemplate}
                              onChange={(e) => setNewTermTemplate(e.target.value)}
                              placeholder="代码模板（用 ____ 标记填空），如：print('A', 'B', ____)"
                              className="w-full px-2.5 py-1.5 rounded-[8px] ui-input font-mono text-[11px]"
                            />
                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5">
                              <input
                                type="text"
                                value={newTermExpected}
                                onChange={(e) => setNewTermExpected(e.target.value)}
                                placeholder="期望输出，如：A-B"
                                className="px-2.5 py-1.5 rounded-[8px] ui-input font-mono text-[11px]"
                              />
                              <input
                                type="text"
                                value={newTermCorrectCode}
                                onChange={(e) => setNewTermCorrectCode(e.target.value)}
                                placeholder="正确代码，如：sep='-'"
                                className="px-2.5 py-1.5 rounded-[8px] ui-input font-mono text-[11px]"
                              />
                              <input
                                type="text"
                                value={newTermWrongCode}
                                onChange={(e) => setNewTermWrongCode(e.target.value)}
                                placeholder="干扰项，如：end='-'"
                                className="px-2.5 py-1.5 rounded-[8px] ui-input font-mono text-[11px]"
                              />
                            </div>
                            <div className="flex justify-end">
                              <button
                                type="button"
                                onClick={handleAddCustomTerminalTask}
                                className="h-7 px-3 rounded-[8px] bg-emerald-500 text-slate-950 font-bold text-[11px] flex items-center gap-1 cursor-pointer"
                              >
                                <Plus className="w-3 h-3" />
                                写入终端关卡
                              </button>
                            </div>
                          </>
                        ) : (
                          <>
                            <input
                              type="text"
                              value={newRulePrompt}
                              onChange={(e) => setNewRulePrompt(e.target.value)}
                              placeholder="自定义题目提示，如：哪个极限能用等价无穷小？"
                              className="w-full px-2.5 py-1.5 rounded-[8px] ui-input text-[11px]"
                            />
                            <div className="grid grid-cols-2 gap-1.5">
                              <input
                                type="text"
                                value={newRuleLeft}
                                onChange={(e) => setNewRuleLeft(e.target.value)}
                                placeholder="左轨选项（如乘除结构）"
                                className="px-2.5 py-1.5 rounded-[8px] ui-input text-[11px]"
                              />
                              <input
                                type="text"
                                value={newRuleRight}
                                onChange={(e) => setNewRuleRight(e.target.value)}
                                placeholder="右轨选项（如加减相消）"
                                className="px-2.5 py-1.5 rounded-[8px] ui-input text-[11px]"
                              />
                            </div>
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex items-center gap-1.5 text-[11px] text-slate-300">
                                <span>正确答案：</span>
                                {(['left', 'right'] as const).map((side) => (
                                  <button
                                    key={side}
                                    type="button"
                                    onClick={() => setNewRuleWinner(side)}
                                    className={`px-2 py-0.5 rounded text-[10.5px] font-bold cursor-pointer ${
                                      newRuleWinner === side ? 'bg-cyan-500 text-slate-950' : 'bg-white/10 text-slate-300'
                                    }`}
                                  >
                                    {side === 'left' ? '左轨' : '右轨'}
                                  </button>
                                ))}
                              </div>
                              <button
                                type="button"
                                onClick={handleAddCustomDuelRound}
                                className="h-7 px-3 rounded-[8px] bg-emerald-500 text-slate-950 font-bold text-[11px] flex items-center gap-1 cursor-pointer"
                              >
                                <Plus className="w-3 h-3" />
                                写入题库
                              </button>
                            </div>
                          </>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Step 4 Action Bar: Save / Copy AXIOM-GAME Code / Publish to TeaHouse */}
                  <div className="grid grid-cols-3 gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        saveForgedGame(activeGame)
                        setLibrary(loadForgedGames())
                        showToast('已保存到「我的游戏库」！')
                      }}
                      className="h-9 px-2.5 rounded-[10px] bg-white/10 hover:bg-white/15 text-slate-100 text-[11px] font-bold flex items-center justify-center gap-1 cursor-pointer"
                    >
                      <Save className="w-3.5 h-3.5 text-cyan-300" />
                      存到游戏库
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleCopyShareCode(activeGame)}
                      className="h-9 px-2.5 rounded-[10px] bg-white/10 hover:bg-white/15 text-slate-100 text-[11px] font-bold flex items-center justify-center gap-1 cursor-pointer"
                    >
                      <Copy className="w-3.5 h-3.5 text-amber-300" />
                      复制口令
                    </button>
                    <button
                      type="button"
                      onClick={() => handleOpenPublishDrawer(activeGame)}
                      className="h-9 px-2.5 rounded-[10px] order-cta text-[11px] font-bold flex items-center justify-center gap-1 cursor-pointer"
                    >
                      <Coffee className="w-3.5 h-3.5" />
                      发布到茶馆
                    </button>
                  </div>

                  {/* TeaHouse Cover & Title Confirmation Drawer */}
                  {showPublishCard && (
                    <div
                      ref={publishDrawerRef}
                      className="rounded-[15px] p-3.5 border border-[#e6c36a]/45 bg-[#091525]/95 space-y-3 shadow-xl"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold font-display text-[#fef08a] flex items-center gap-1.5">
                          <ImageIcon className="w-3.5 h-3.5 text-[#e6c36a]" />
                          发布到茶馆 · 设置游戏标题与封面
                        </span>
                        <button
                          type="button"
                          onClick={() => setShowPublishCard(false)}
                          className="p-1 rounded-full text-slate-400 hover:text-white cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      <div className="space-y-1.5">
                        <label className="text-[11px] font-semibold text-slate-300">游戏展示标题 *</label>
                        <input
                          type="text"
                          value={publishTitle}
                          onChange={(e) => setPublishTitle(e.target.value)}
                          maxLength={50}
                          placeholder="为你的自制学习游戏起一个吸睛标题"
                          className="w-full px-3 py-2 rounded-[9px] ui-input text-xs"
                        />
                      </div>

                      <div className="space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] font-semibold text-slate-300">游戏封面预览 (16:9)</span>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={handleCaptureGameFrame}
                              className="h-7 px-2.5 rounded-[8px] bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-400/45 text-cyan-100 text-[10.5px] font-bold flex items-center gap-1 cursor-pointer"
                            >
                              <Camera className="w-3 h-3" />
                              截取当前画面
                            </button>
                            <input
                              ref={publishCoverFileRef}
                              type="file"
                              accept="image/*"
                              className="hidden"
                              onChange={(e) => {
                                void handleUploadPublishCover(e.target.files?.[0])
                                e.target.value = ''
                              }}
                            />
                            <button
                              type="button"
                              disabled={uploadingCover}
                              onClick={() => publishCoverFileRef.current?.click()}
                              className="h-7 px-2.5 rounded-[8px] bg-white/10 hover:bg-white/16 border border-white/15 text-slate-100 text-[10.5px] font-semibold flex items-center gap-1 cursor-pointer"
                            >
                              <ImageIcon className="w-3 h-3 text-[#e6c36a]" />
                              {uploadingCover ? '处理中...' : '上传封面'}
                            </button>
                          </div>
                        </div>

                        {publishCover && (
                          <div className="relative w-full aspect-video rounded-[12px] overflow-hidden border border-[#e6c36a]/35 bg-black">
                            <img src={publishCover} alt="游戏封面预览" className="w-full h-full object-cover" />
                            <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/45 to-transparent px-3 py-2">
                              <div className="text-xs font-bold text-white truncate">
                                {publishTitle.trim() || activeGame.title}
                              </div>
                            </div>
                          </div>
                        )}
                      </div>

                      <div className="flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setShowPublishCard(false)}
                          className="h-8 px-3 rounded-[9px] bg-white/8 text-slate-300 text-xs font-medium cursor-pointer"
                        >
                          取消
                        </button>
                        <button
                          type="button"
                          disabled={!publishTitle.trim()}
                          onClick={() => handlePublishToTeaHouse(activeGame, publishTitle, publishCover)}
                          className="h-8 px-4 rounded-[9px] order-cta text-xs font-bold cursor-pointer disabled:opacity-45"
                        >
                          确认带封面发布 →
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </>
          )}

          {/* TAB 2: Personal Forged Games Library + AXIOM-GAME Code Import */}
          {tab === 'library' && (
            <div className="space-y-3">
              <div className="rounded-[13px] bg-white/5 border border-white/12 p-3 space-y-2">
                <div className="text-[11px] font-bold text-cyan-200 flex items-center gap-1.5">
                  <Download className="w-3.5 h-3.5" />
                  导入同学分享的「AXIOM-GAME:」自制游戏口令
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={importCode}
                    onChange={(e) => setImportCode(e.target.value)}
                    placeholder="粘贴 AXIOM-GAME:..."
                    className="flex-1 px-2.5 py-1.5 rounded-[9px] ui-input font-mono text-[11px]"
                  />
                  <button
                    type="button"
                    disabled={!importCode.trim()}
                    onClick={handleImportGameCode}
                    className="h-8 px-3 rounded-[9px] order-cta text-[11px] font-bold cursor-pointer disabled:opacity-40 shrink-0"
                  >
                    导入开玩
                  </button>
                </div>
              </div>

              {library.length === 0 ? (
                <div className="rounded-[14px] bg-white/5 p-6 text-center text-slate-400 space-y-2">
                  <div>你的游戏库还是空的，用一句话创造你的第一款学科学习游戏吧！</div>
                  <button
                    type="button"
                    onClick={() => {
                      setTab('create')
                      setStep(1)
                    }}
                    className="px-4 py-1.5 rounded-full order-cta text-xs font-bold cursor-pointer"
                  >
                    去创作第一款游戏
                  </button>
                </div>
              ) : (
                <div className="space-y-2">
                  {library.map((g) => (
                    <div
                      key={g.id}
                      className="rounded-[13px] bg-white/5 border border-white/12 p-2.5 flex items-center justify-between gap-2.5"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <img
                          src={g.coverDataUrl || getDomainBackdropUrl(g.worldId)}
                          alt={g.title}
                          className="w-16 h-9 rounded-[7px] object-cover border border-white/15 shrink-0 bg-black"
                        />
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="px-1.5 py-0.2 rounded text-[9.5px] font-bold bg-cyan-500/20 text-cyan-200 shrink-0">
                              {g.subject}
                            </span>
                            <span className="font-bold text-white truncate">{g.title}</span>
                          </div>
                          <div className="text-[10.5px] text-slate-400 truncate mt-0.5">
                            {g.createdAt} · {g.topicPrompt}
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            setActiveGame(g)
                            setShowPublishCard(false)
                            setEngineView(g.engineMode === 'ai_html5' && g.htmlCode ? 'ai_html5' : 'canvas_dsl')
                            setTab('create')
                            setStep(3)
                          }}
                          className="h-8 px-2.5 rounded-[8px] order-cta text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                        >
                          <Play className="w-3 h-3" />
                          试玩
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleCopyShareCode(g)}
                          className="h-8 px-2 rounded-[8px] bg-white/10 text-slate-200 cursor-pointer"
                          title="复制口令"
                        >
                          <Copy className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setLibrary(deleteForgedGame(g.id))
                            onLibraryChanged?.()
                          }}
                          className="h-8 px-2 rounded-[8px] bg-white/8 text-slate-400 hover:text-rose-400 cursor-pointer"
                          title="删除"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* TAB 3: Uncharted Frontier Map Pinning (Retains Shattered Continent Expansion UX) */}
          {tab === 'frontier' && (
            <div className="space-y-3">
              <div
                className="rounded-[13px] p-3.5 space-y-2.5 border"
                style={{
                  background: 'rgba(15, 181, 200, 0.08)',
                  borderColor: 'rgba(63, 224, 238, 0.28)',
                }}
              >
                <div className="flex items-center justify-between gap-2 text-[11px]">
                  <span className="font-bold font-display text-[#3fe0ee] flex items-center gap-1">
                    <MapPinPlus className="w-3.5 h-3.5" />
                    在未知远境海图立下新学科拓荒信标
                  </span>
                  <span className="text-[9.5px] text-slate-400">
                    {continentUnified ? '迷雾已退散' : '合陆后完整显现'}
                  </span>
                </div>
                <p className="text-[11px] text-slate-300 leading-relaxed">
                  {selectedSpot?.hint ||
                    '除了九大经典邦国，你可以在外海海岸线标记经济学、医学、法学、天文学等任意新学科，并立刻切到「创作与试玩」为它定制专属学习游戏！'}
                </p>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={subjectDraft}
                    onChange={(e) => setSubjectDraft(e.target.value)}
                    placeholder="新学科，如 经济学"
                    className="px-2.5 py-1.5 rounded-[9px] ui-input text-xs"
                  />
                  <input
                    type="text"
                    value={regionDraft}
                    onChange={(e) => setRegionDraft(e.target.value)}
                    placeholder="新邦名，如 黄金商港"
                    className="px-2.5 py-1.5 rounded-[9px] ui-input text-xs"
                  />
                </div>
                <button
                  type="button"
                  disabled={!subjectDraft.trim() || !regionDraft.trim() || !onPinFrontierDraft}
                  onClick={() => {
                    if (!onPinFrontierDraft) return
                    const spotId = selectedSpot?.id || 'frontier-nw'
                    onPinFrontierDraft(spotId, subjectDraft.trim(), regionDraft.trim())
                    setPinnedNotice(
                      `已立下拓荒信标：${subjectDraft.trim()} · ${regionDraft.trim()}！现在可直接去「创作与试玩」为它做一款学习游戏。`,
                    )
                    setTopicPrompt(`为新学科「${subjectDraft.trim()}」核心原理做一款互动通关小游戏`)
                    setSubjectDraft('')
                    setRegionDraft('')
                    gameSfx.playStepClear()
                  }}
                  className="w-full h-9 rounded-[9px] order-cta font-display text-xs font-bold cursor-pointer flex items-center justify-center gap-1"
                >
                  <Check className="w-3.5 h-3.5" />
                  在未知海域落笔标记版图
                </button>
                {pinnedNotice && <div className="text-[10.5px] text-[#f3e2b0] leading-snug">{pinnedNotice}</div>}
              </div>
            </div>
          )}
        </div>
        </>
      )}
    </AnimatedModal>
  )
}
