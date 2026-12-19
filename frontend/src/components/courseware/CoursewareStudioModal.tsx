import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  Coffee,
  ExternalLink,
  FileUp,
  Gamepad2,
  Headphones,
  Layers,
  Pause,
  Play,
  Printer,
  RotateCcw,
  Sparkles,
  Square,
  Upload,
  X,
} from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { api } from '../../api'
import { AXIOMVERSE_DOMAINS } from '../../data/axiomverseDomains'
import { recordAchievementEvent } from '../../utils/achievementStore'
import { parseCoursewareFile, type ParsedCoursewareResult } from '../../utils/coursewareParser'
import {
  DEMO_COURSEWARE_PRESETS,
  exportCoursewareStudySheetHtml,
  loadSavedCoursewareArtifacts,
  summarizeCourseware,
  type CoursewareSummaryArtifact,
} from '../../utils/coursewareSummarizer'
import { gameSfx } from '../../utils/miniGameAudio'
import {
  loadTeaHouseNickname,
  loadTeaHousePosts,
  saveTeaHousePosts,
  sortTeaHousePostsByHeat,
} from '../../utils/teahouseStore'

interface Props {
  initialWorldId?: string
  onSendToGameForge?: (payload: {
    topicPrompt: string
    worldId: string
    subject: string
    seedKeywords: string[]
  }) => void
  onJumpTeaHouse?: () => void
  onArchived?: () => void
  onClose: () => void
}

type ResultTab = 'plain' | 'podcast' | 'flashcards' | 'external'

export function CoursewareStudioModal({
  initialWorldId = 'axiom',
  onSendToGameForge,
  onJumpTeaHouse,
  onArchived,
  onClose,
}: Props) {
  const [selectedWorldId, setSelectedWorldId] = useState<string>(initialWorldId)
  const [inputMode, setInputMode] = useState<'file' | 'paste'>('file')
  const [pasteTitle, setPasteTitle] = useState('')
  const [pasteText, setPasteText] = useState('')
  const [parsed, setParsed] = useState<ParsedCoursewareResult | null>(null)
  const [progress, setProgress] = useState<{ pct: number; label: string } | null>(null)
  const [summarizing, setSummarizing] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [artifact, setArtifact] = useState<CoursewareSummaryArtifact | null>(null)
  const [savedList, setSavedList] = useState<CoursewareSummaryArtifact[]>(() => loadSavedCoursewareArtifacts())
  const [resultTab, setResultTab] = useState<ResultTab>('plain')
  const [flippedIds, setFlippedIds] = useState<Record<string, boolean>>({})
  const [toast, setToast] = useState<string | null>(null)

  // Web Speech API Micro-Podcast State
  const [speechRate, setSpeechRate] = useState<1 | 1.5>(1)
  const [speaking, setSpeaking] = useState<'idle' | 'playing' | 'paused'>('idle')
  const fileRef = useRef<HTMLInputElement | null>(null)

  const activeDomain =
    AXIOMVERSE_DOMAINS.find((d) => d.worldId === selectedWorldId) || AXIOMVERSE_DOMAINS[0]

  useEffect(() => {
    return () => {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel()
      }
    }
  }, [])

  const stopPodcast = () => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel()
    }
    setSpeaking('idle')
  }

  const togglePodcast = () => {
    if (!artifact) return
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      setToast('当前浏览器不支持 Web Speech 语音朗读，可直接阅读下方播客讲稿。')
      return
    }
    const synth = window.speechSynthesis
    if (speaking === 'playing') {
      synth.pause()
      setSpeaking('paused')
      return
    }
    if (speaking === 'paused') {
      synth.resume()
      setSpeaking('playing')
      return
    }
    synth.cancel()
    const utter = new SpeechSynthesisUtterance(artifact.podcastScript)
    utter.lang = 'zh-CN'
    utter.rate = speechRate
    utter.onend = () => setSpeaking('idle')
    utter.onerror = () => setSpeaking('idle')
    synth.speak(utter)
    setSpeaking('playing')
  }

  const runSummarize = async (title: string, rawText: string, fileKind: string, worldId = selectedWorldId) => {
    const dom = AXIOMVERSE_DOMAINS.find((d) => d.worldId === worldId) || activeDomain
    setSummarizing(true)
    setError(null)
    stopPodcast()
    try {
      const res = await summarizeCourseware({
        title,
        worldId: dom.worldId,
        subject: dom.subject,
        rawText,
        fileKind,
      })
      setArtifact(res)
      setSavedList(loadSavedCoursewareArtifacts())
      setResultTab('plain')
      setFlippedIds({})
      recordAchievementEvent('courseware_summarized', 1)
      gameSfx.playStepClear()
      onArchived?.()
    } catch (e) {
      setError(e instanceof Error ? e.message : '提炼课件大白话总结失败，请重试')
    } finally {
      setSummarizing(false)
      setProgress(null)
    }
  }

  const handleFileChange = async (file?: File) => {
    if (!file) return
    setError(null)
    setParsed(null)
    setProgress({ pct: 10, label: `正在读取 ${file.name}...` })
    try {
      const res = await parseCoursewareFile(file, (pct, label) => setProgress({ pct, label }))
      setParsed(res)
      if (res.rawText.trim().length >= 12) {
        setProgress({ pct: 95, label: '正在生成「说人话」大白话解读卡与费曼闪卡...' })
        await runSummarize(res.fileName, res.rawText, res.fileKind)
      } else if (res.fileKind === 'image' && res.imageDataUrl) {
        // Attempt backend vision OCR first; gracefully fall back to manual keyword supplement when offline
        setProgress({ pct: 78, label: '正在尝试识别课件截图中的公式与要点...' })
        try {
          const ocr = await api.extractNotesImage(res.imageDataUrl, '学生自有课件截图')
          const ocrText = ocr.keyPoints
            .map((kp) => `${kp.heading}：${kp.summary} ${kp.formulaLatex || ''} 避坑：${kp.commonTrap}`)
            .join('\n\n')
          if (ocrText.trim().length >= 12) {
            await runSummarize(ocr.title || res.fileName, ocrText, 'image')
            return
          }
        } catch {
          // offline or vision not configured -> fall through to manual keyword supplement cleanly
        }
        setProgress(null)
        setPasteTitle(res.fileName)
      } else {
        setProgress(null)
        setPasteTitle(res.fileName)
        if (res.warning) setError(res.warning)
      }
    } catch (e) {
      setProgress(null)
      setError(e instanceof Error ? e.message : '解析文件失败')
    }
  }

  const handlePublishToTeaHouse = () => {
    if (!artifact) return
    const existing = loadTeaHousePosts()
    const now = new Date()
    const hh = String(now.getHours()).padStart(2, '0')
    const mm = String(now.getMinutes()).padStart(2, '0')
    const localId = `cw-tea-${Date.now().toString(36)}`
    const topBody = artifact.plainCards
      .slice(0, 3)
      .map((c, i) => `${i + 1}. 【${c.concept}】${c.plainTranslation}\n避坑：${c.pitfalls[0] || c.examMnemonic}`)
      .join('\n\n')
    const postPayload = {
      id: localId,
      author: loadTeaHouseNickname() || '阿克西姆棋手',
      worldId: artifact.worldId,
      topic: 'general' as const,
      category: 'guide' as const,
      title: `【课件大白话速览】${artifact.title.slice(0, 34)}`,
      content: topBody.slice(0, 480),
      formula: artifact.plainCards.find((c) => c.formulaLatex)?.formulaLatex,
      tags: [...artifact.extractedKeywords.slice(0, 2), '课件大白话'],
      likes: 1,
      bookmarks: 1,
      likedByMe: true,
      bookmarkedByMe: true,
      createdAt: `今天 ${hh}:${mm}`,
      isMine: true,
    }
    const next = sortTeaHousePostsByHeat([postPayload, ...existing])
    saveTeaHousePosts(next)
    recordAchievementEvent('teahouse_posted', 1)
    onArchived?.()
    gameSfx.playStepClear()
    setToast('✅ 已一键分享「说人话」课件总结至弈理茶馆！')

    // Best-effort sync to Backend Teammate B `/api/teahouse/posts`
    void api
      .createTeaHousePost({
        author: postPayload.author,
        worldId: postPayload.worldId,
        topic: postPayload.topic,
        category: postPayload.category,
        title: postPayload.title,
        content: postPayload.content,
        formula: postPayload.formula,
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

  const node = (
    <div
      data-no-rubber="true"
      className="fixed inset-0 z-[95] bg-black/70 backdrop-blur-xs flex items-end md:items-center justify-center p-0 md:p-4"
      onClick={() => {
        stopPodcast()
        onClose()
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full md:max-w-2xl max-h-[92dvh] ui-surface rounded-t-[22px] md:rounded-[22px] flex flex-col overflow-hidden shadow-2xl safe-bottom"
      >
        {/* Header */}
        <div className="shrink-0 px-4 py-3.5 border-b border-[var(--border-subtle)] flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div
              className="w-9 h-9 rounded-[11px] flex items-center justify-center shrink-0 text-white"
              style={{ background: 'linear-gradient(135deg, #0fb5c8, #0891b2)' }}
            >
              <BookOpen className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm md:text-base font-bold ui-text-primary truncate">
                课件大白话精讲台（PPTX / PDF / DOCX / MD）
              </h2>
              <p className="text-[10.5px] ui-text-muted truncate">
                上传课件自动输出「说人话」通俗解读 · 语音微播客 · 费曼闪卡 · 全网高分讲解直达
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              stopPodcast()
              onClose()
            }}
            aria-label="关闭课件精讲台"
            className="w-8 h-8 rounded-[9px] ui-elevated flex items-center justify-center ui-text-secondary hover:ui-text-primary cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-3.5 text-xs">
          {toast && (
            <div
              className="rounded-[10px] px-3 py-2 text-[11px] font-semibold flex items-center justify-between gap-2"
              style={{ background: 'var(--semantic-ok-soft)', color: 'var(--semantic-ok)' }}
            >
              <span>{toast}</span>
              {onJumpTeaHouse && toast.includes('茶馆') && (
                <button
                  type="button"
                  onClick={() => {
                    stopPodcast()
                    onClose()
                    onJumpTeaHouse()
                  }}
                  className="underline font-bold cursor-pointer shrink-0"
                >
                  去茶馆看看 →
                </button>
              )}
            </div>
          )}

          {error && (
            <div
              className="rounded-[10px] px-3 py-2 text-[11px] flex items-start gap-2"
              style={{ background: 'var(--semantic-err-soft)', color: 'var(--semantic-err)' }}
            >
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {!artifact ? (
            <>
              {/* 9-Discipline Selector */}
              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                {AXIOMVERSE_DOMAINS.map((d) => {
                  const active = selectedWorldId === d.worldId
                  return (
                    <button
                      key={d.worldId}
                      type="button"
                      onClick={() => setSelectedWorldId(d.worldId)}
                      className={`px-2.5 py-1 rounded-full text-[11px] font-semibold whitespace-nowrap cursor-pointer border transition ${
                        active ? 'text-white border-transparent' : 'ui-text-secondary border-[var(--border-subtle)]'
                      }`}
                      style={active ? { background: d.accent } : { background: 'var(--bg-elevated)' }}
                    >
                      {d.subject}
                    </button>
                  )
                })}
              </div>

              {/* Upload vs Paste Tabs */}
              <div
                className="p-0.5 rounded-[10px] grid grid-cols-2 border border-[var(--border-subtle)]"
                style={{ background: 'var(--bg-elevated)' }}
              >
                <button
                  type="button"
                  onClick={() => setInputMode('file')}
                  className={`py-1.5 rounded-[8px] text-xs font-semibold cursor-pointer transition ${
                    inputMode === 'file' ? 'ui-pill-active' : 'ui-text-secondary'
                  }`}
                >
                  上传多格式课件文件
                </button>
                <button
                  type="button"
                  onClick={() => setInputMode('paste')}
                  className={`py-1.5 rounded-[8px] text-xs font-semibold cursor-pointer transition ${
                    inputMode === 'paste' ? 'ui-pill-active' : 'ui-text-secondary'
                  }`}
                >
                  粘贴讲义文字 / 章节提纲
                </button>
              </div>

              {inputMode === 'file' ? (
                <div className="rounded-[15px] border border-dashed border-[var(--border-strong)] ui-elevated p-5 text-center space-y-3">
                  <input
                    ref={fileRef}
                    type="file"
                    accept=".pptx,.pdf,.docx,.md,.txt,image/*"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0]
                      e.target.value = ''
                      void handleFileChange(f)
                    }}
                  />
                  <div
                    className="w-11 h-11 mx-auto rounded-[13px] flex items-center justify-center"
                    style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}
                  >
                    <FileUp className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="text-sm font-bold ui-text-primary">
                      选择课堂 PPTX / PDF / Word(.docx) / Markdown / TXT / 课件图
                    </div>
                    <div className="text-[11px] ui-text-muted mt-1">
                      纯浏览器本地按需解析（内置离线 PDF Worker，零外部 CDN，不留存你的课件原文件）
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={summarizing || Boolean(progress)}
                    onClick={() => fileRef.current?.click()}
                    className="h-9 px-5 rounded-[10px] ui-btn-accent font-bold text-xs inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    选择本地课件文件
                  </button>

                  {progress && (
                    <div className="max-w-sm mx-auto space-y-1 pt-1 text-left">
                      <div className="flex justify-between text-[10.5px] ui-text-secondary">
                        <span>{progress.label}</span>
                        <span className="tabular-nums font-mono">{progress.pct}%</span>
                      </div>
                      <div className="h-1.5 rounded-full overflow-hidden ui-surface">
                        <div
                          className="h-full rounded-full transition-all"
                          style={{ width: `${progress.pct}%`, background: 'var(--accent)' }}
                        />
                      </div>
                    </div>
                  )}

                  {parsed && !artifact && (
                    <div className="text-left rounded-[11px] ui-surface p-3 space-y-2 border border-[var(--border-subtle)]">
                      <div className="font-semibold ui-text-primary">
                        已载入：{parsed.fileName}（{parsed.pageCount} 页）
                      </div>
                      {parsed.imageDataUrl && (
                        <img
                          src={parsed.imageDataUrl}
                          alt={parsed.fileName}
                          className="max-h-36 rounded-[9px] border border-[var(--border-subtle)] object-contain bg-black/20"
                        />
                      )}
                      <textarea
                        value={pasteText}
                        onChange={(e) => setPasteText(e.target.value)}
                        rows={3}
                        placeholder="若为图片/扫描件，请在此补充几句课件关键词或核心概念，立即生成大白话总结..."
                        className="w-full px-2.5 py-2 rounded-[9px] ui-input text-xs resize-none"
                      />
                      <button
                        type="button"
                        disabled={summarizing}
                        onClick={() =>
                          void runSummarize(
                            parsed.fileName,
                            pasteText.trim() || `${activeDomain.subject}课件：${parsed.fileName}`,
                            parsed.fileKind,
                          )
                        }
                        className="h-8 px-4 rounded-[9px] ui-btn-accent font-bold text-xs cursor-pointer"
                      >
                        生成大白话精讲卡
                      </button>
                    </div>
                  )}
                </div>
              ) : (
                <div className="space-y-2.5">
                  <input
                    type="text"
                    value={pasteTitle}
                    onChange={(e) => setPasteTitle(e.target.value)}
                    placeholder="课件章节标题，例如：高等数学第 4 讲 · 分部积分与对称性"
                    className="w-full px-3 py-2 rounded-[10px] ui-input text-xs"
                  />
                  <textarea
                    value={pasteText}
                    onChange={(e) => setPasteText(e.target.value)}
                    rows={5}
                    placeholder="把 PPT 文本、课本段落或课堂笔记粘贴到这里，点击下方立即翻译成「说人话」大白话解读卡 + 语音微播客 + 费曼闪卡..."
                    className="w-full px-3 py-2 rounded-[10px] ui-input text-xs resize-none"
                  />
                  <button
                    type="button"
                    disabled={summarizing || pasteText.trim().length < 8}
                    onClick={() =>
                      void runSummarize(
                        pasteTitle.trim() || `${activeDomain.subject}课堂课件总结`,
                        pasteText.trim(),
                        'text',
                      )
                    }
                    className="w-full h-10 rounded-[11px] ui-btn-accent font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-45"
                  >
                    <Sparkles className="w-4 h-4" />
                    {summarizing ? '正在翻译成大白话并生成闪卡...' : '一键提炼「说人话」总结与全网高分讲解'}
                  </button>
                </div>
              )}

              {/* 1-Click Demo Courseware Presets */}
              <div className="space-y-2 pt-1">
                <div className="text-[11px] font-bold ui-text-secondary">
                  暂无课件在手？点下方示例 1 秒体验多格式课件精讲：
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  {DEMO_COURSEWARE_PRESETS.map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      disabled={summarizing}
                      onClick={() => {
                        setSelectedWorldId(preset.worldId)
                        void runSummarize(preset.title, preset.rawText, preset.title.split('.').pop() || 'pptx', preset.worldId)
                      }}
                      className="text-left rounded-[12px] p-2.5 ui-elevated hover:border-[var(--accent)] border border-transparent transition cursor-pointer space-y-1"
                    >
                      <span
                        className="px-1.5 py-0.5 rounded text-[9.5px] font-bold"
                        style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}
                      >
                        {preset.subject} 示例
                      </span>
                      <div className="text-[11.5px] font-bold ui-text-primary line-clamp-2 leading-snug">
                        {preset.title}
                      </div>
                    </button>
                  ))}
                </div>
              </div>

              {/* Previously Summarized Courseware Quick Reopen */}
              {savedList.length > 0 && (
                <div className="space-y-1.5 pt-1 border-t border-[var(--border-subtle)]">
                  <div className="text-[11px] font-bold ui-text-secondary">最近精讲过的课件（已归档）</div>
                  <div className="flex flex-wrap gap-1.5">
                    {savedList.slice(0, 4).map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          setArtifact(item)
                          setResultTab('plain')
                        }}
                        className="px-2.5 py-1.5 rounded-[9px] ui-elevated text-[11px] font-medium ui-text-primary hover:border-[var(--accent)] border border-[var(--border-subtle)] cursor-pointer truncate max-w-[240px]"
                      >
                        [{item.subject}] {item.title}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </>
          ) : (
            /* ================= Structured Learning Artifacts Output ================= */
            <div className="space-y-3">
              {/* Artifact Title Banner */}
              <div className="rounded-[13px] ui-elevated p-3 flex items-start justify-between gap-2 border border-[var(--border-subtle)]">
                <div className="min-w-0 space-y-1">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span
                      className="px-1.5 py-0.5 rounded text-[10px] font-bold"
                      style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}
                    >
                      {artifact.subject}
                    </span>
                    <span className="text-[10px] px-1.5 py-0.5 rounded bg-emerald-500/12 text-emerald-600 dark:text-emerald-300 font-semibold flex items-center gap-0.5">
                      <CheckCircle2 className="w-3 h-3" />
                      已归档至资料库 & 课程问答
                    </span>
                  </div>
                  <div className="text-sm font-bold ui-text-primary truncate">{artifact.title}</div>
                  <div className="flex flex-wrap gap-1">
                    {artifact.extractedKeywords.map((kw) => (
                      <span
                        key={kw}
                        className="px-1.5 py-0.2 rounded text-[10px] ui-surface border border-[var(--border-subtle)] ui-text-secondary"
                      >
                        #{kw}
                      </span>
                    ))}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    stopPodcast()
                    setArtifact(null)
                    setParsed(null)
                  }}
                  className="px-2.5 py-1 rounded-[8px] ui-surface border border-[var(--border-subtle)] text-[11px] ui-text-secondary hover:ui-text-primary flex items-center gap-1 cursor-pointer shrink-0"
                >
                  <RotateCcw className="w-3 h-3" />
                  换课件
                </button>
              </div>

              {/* 4 Output Mode Tabs */}
              <div
                className="p-0.5 rounded-[10px] grid grid-cols-4 border border-[var(--border-subtle)]"
                style={{ background: 'var(--bg-elevated)' }}
              >
                {(
                  [
                    { id: 'plain' as const, label: '说人话卡' },
                    { id: 'podcast' as const, label: '语音播客' },
                    { id: 'flashcards' as const, label: '费曼闪卡' },
                    { id: 'external' as const, label: '高分讲解' },
                  ] as const
                ).map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setResultTab(t.id)}
                    className={`py-1.5 rounded-[8px] text-[11px] font-semibold cursor-pointer transition whitespace-nowrap ${
                      resultTab === t.id ? 'ui-pill-active' : 'ui-text-secondary'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>

              {/* Tab 1: 「说人话」大白话解读卡 */}
              {resultTab === 'plain' && (
                <div className="space-y-2.5">
                  {artifact.plainCards.map((card, idx) => (
                    <div
                      key={idx}
                      className="rounded-[14px] ui-surface p-3.5 space-y-2 border border-[var(--border-subtle)]"
                    >
                      <div className="font-bold text-[13px] ui-text-primary flex items-center gap-1.5">
                        <span
                          className="w-5 h-5 rounded-full text-[10px] font-black flex items-center justify-center shrink-0 text-white"
                          style={{ background: 'var(--accent)' }}
                        >
                          {idx + 1}
                        </span>
                        <span>{card.concept}</span>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <div className="rounded-[10px] ui-elevated p-2.5 space-y-0.5">
                          <div className="text-[10px] font-bold ui-text-muted">课本严谨定义</div>
                          <div className="text-[11.5px] ui-text-secondary leading-relaxed">{card.formalDefinition}</div>
                        </div>
                        <div
                          className="rounded-[10px] p-2.5 space-y-0.5 border"
                          style={{ background: 'var(--accent-soft)', borderColor: 'rgba(15, 181, 200, 0.25)' }}
                        >
                          <div className="text-[10px] font-bold" style={{ color: 'var(--accent)' }}>
                            ✦ 说人话大白话版
                          </div>
                          <div className="text-[11.5px] font-semibold ui-text-primary leading-relaxed">
                            {card.plainTranslation}
                          </div>
                        </div>
                      </div>

                      <div className="rounded-[10px] ui-elevated px-2.5 py-2 text-[11px] space-y-1">
                        {card.formulaLatex && (
                          <div className="font-mono text-[11px] px-2 py-1 rounded-[7px] ui-surface border border-[var(--border-subtle)] ui-text-primary overflow-x-auto no-scrollbar">
                            核心公式：{card.formulaLatex}
                          </div>
                        )}
                        <div>
                          <strong style={{ color: 'var(--relic)' }}>生活类比：</strong>
                          <span className="ui-text-secondary">{card.realLifeAnalogy}</span>
                        </div>
                        <div>
                          <strong style={{ color: 'var(--accent)' }}>考前速记口诀：</strong>
                          <span className="ui-text-primary font-semibold">{card.examMnemonic}</span>
                        </div>
                      </div>

                      <div
                        className="rounded-[9px] px-2.5 py-1.5 text-[11px] leading-snug"
                        style={{ background: 'var(--semantic-err-soft)', color: 'var(--semantic-err)' }}
                      >
                        <strong>避坑清单：</strong>
                        {card.pitfalls.join(' ｜ ')}
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* Tab 2: Web Speech API Micro-Podcast */}
              {resultTab === 'podcast' && (
                <div className="rounded-[14px] ui-elevated p-4 space-y-3 border border-[var(--border-subtle)]">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div className="flex items-center gap-2">
                      <Headphones className="w-4 h-4" style={{ color: 'var(--accent)' }} />
                      <span className="font-bold ui-text-primary">通勤 / 睡前大白话语音微播客</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      {([1, 1.5] as const).map((r) => (
                        <button
                          key={r}
                          type="button"
                          onClick={() => {
                            setSpeechRate(r)
                            if (speaking !== 'idle') stopPodcast()
                          }}
                          className={`px-2 py-0.5 rounded-[7px] text-[11px] font-mono font-bold cursor-pointer ${
                            speechRate === r ? 'ui-pill-active' : 'ui-surface ui-text-secondary'
                          }`}
                        >
                          {r}x
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={togglePodcast}
                      className="flex-1 h-9 rounded-[10px] ui-btn-accent font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      {speaking === 'playing' ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                      {speaking === 'playing' ? '暂停朗读' : speaking === 'paused' ? '继续朗读' : '开始大白话语音播报'}
                    </button>
                    {speaking !== 'idle' && (
                      <button
                        type="button"
                        onClick={stopPodcast}
                        className="h-9 px-3 rounded-[10px] ui-surface border border-[var(--border-subtle)] ui-text-secondary cursor-pointer"
                        aria-label="停止朗读"
                      >
                        <Square className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>

                  <div className="rounded-[11px] ui-surface p-3 text-[11.5px] ui-text-secondary leading-relaxed whitespace-pre-wrap border border-[var(--border-subtle)]">
                    {artifact.podcastScript}
                  </div>
                </div>
              )}

              {/* Tab 3: Feynman Flip Flashcards */}
              {resultTab === 'flashcards' && (
                <div className="space-y-2.5">
                  <div className="text-[11px] ui-text-muted flex items-center gap-1.5">
                    <Layers className="w-3.5 h-3.5" style={{ color: 'var(--accent)' }} />
                    点击卡片翻转核对：能用大白话讲给别人听，才算真正学会！
                  </div>
                  {artifact.flashcards.map((fc, idx) => {
                    const flipped = Boolean(flippedIds[fc.id])
                    return (
                      <button
                        key={fc.id}
                        type="button"
                        onClick={() => {
                          setFlippedIds((prev) => ({ ...prev, [fc.id]: !prev[fc.id] }))
                          gameSfx.playTap(flipped ? 460 : 620)
                        }}
                        className="w-full text-left rounded-[14px] p-3.5 border transition cursor-pointer space-y-2"
                        style={
                          flipped
                            ? { background: 'var(--accent-soft)', borderColor: 'var(--accent)' }
                            : { background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }
                        }
                      >
                        <div className="flex items-center justify-between text-[10px] font-bold">
                          <span style={{ color: 'var(--accent)' }}>
                            {flipped ? `费曼参考要点 #${idx + 1}` : `费曼自测题 #${idx + 1}（点击翻转）`}
                          </span>
                          <span className="ui-text-muted">{flipped ? '点此翻回题目' : '点此揭晓要点'}</span>
                        </div>
                        {!flipped ? (
                          <div className="space-y-1">
                            <div className="text-[12.5px] font-bold ui-text-primary leading-snug">{fc.frontQuestion}</div>
                            <div className="text-[10.5px] ui-text-muted">思考提示：{fc.feynmanPrompt}</div>
                          </div>
                        ) : (
                          <div className="text-[11.5px] ui-text-primary leading-relaxed whitespace-pre-wrap">
                            {fc.backAnswer}
                          </div>
                        )}
                      </button>
                    )
                  })}
                </div>
              )}

              {/* Tab 4: High-Rated Online Explanations + Curated Instructors */}
              {resultTab === 'external' && (
                <div className="space-y-3">
                  <div className="space-y-2">
                    <div className="text-[11px] font-bold ui-text-secondary">
                      基于本课件自动提取关键词直达全网高分通俗讲解：
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {artifact.externalLinks.map((lk) => (
                        <a
                          key={lk.id}
                          href={lk.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="rounded-[12px] p-3 ui-elevated border border-[var(--border-subtle)] hover:border-[var(--accent)] transition flex flex-col justify-between gap-2"
                        >
                          <div className="space-y-1">
                            <div className="flex items-center justify-between gap-2">
                              <span
                                className="px-1.5 py-0.5 rounded text-[9.5px] font-bold text-white"
                                style={{ background: lk.accent }}
                              >
                                {lk.platform}
                              </span>
                              <ExternalLink className="w-3.5 h-3.5 ui-text-muted shrink-0" />
                            </div>
                            <div className="text-xs font-bold ui-text-primary leading-snug">{lk.title}</div>
                            <div className="text-[10.5px] ui-text-muted leading-snug">{lk.subtitle}</div>
                          </div>
                        </a>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-2 pt-2 border-t border-[var(--border-subtle)]">
                    <div className="text-[11px] font-bold ui-text-secondary">
                      {artifact.subject}精选口碑名师 / 公开课索引：
                    </div>
                    <div className="space-y-1.5">
                      {artifact.curatedInstructors.map((ins) => (
                        <a
                          key={ins.instructor}
                          href={ins.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="rounded-[11px] p-2.5 ui-surface border border-[var(--border-subtle)] hover:border-[var(--accent)] flex items-center justify-between gap-2 transition"
                        >
                          <div className="min-w-0">
                            <div className="text-xs font-bold ui-text-primary flex items-center gap-1.5">
                              <span>{ins.instructor}</span>
                              <span className="text-[9.5px] px-1.5 py-0.2 rounded ui-elevated ui-text-muted font-medium">
                                {ins.platform}
                              </span>
                            </div>
                            <div className="text-[10.5px] ui-text-secondary truncate mt-0.5">{ins.highlight}</div>
                          </div>
                          <ExternalLink className="w-3.5 h-3.5 ui-text-muted shrink-0" />
                        </a>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {/* Bottom 3-Way Action Bar: Export A4 / Publish to TeaHouse / Import into Game Forge */}
              <div className="pt-2 border-t border-[var(--border-subtle)] grid grid-cols-1 sm:grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const fn = exportCoursewareStudySheetHtml(artifact)
                    setToast(`✅ 已导出 A4 大白话学习单：${fn}`)
                  }}
                  className="h-9 px-3 rounded-[10px] ui-elevated font-semibold text-[11px] ui-text-primary flex items-center justify-center gap-1.5 cursor-pointer border border-[var(--border-subtle)]"
                >
                  <Printer className="w-3.5 h-3.5" style={{ color: 'var(--accent)' }} />
                  导出 A4 学习单
                </button>
                <button
                  type="button"
                  onClick={handlePublishToTeaHouse}
                  className="h-9 px-3 rounded-[10px] ui-elevated font-semibold text-[11px] ui-text-primary flex items-center justify-center gap-1.5 cursor-pointer border border-[var(--border-subtle)]"
                >
                  <Coffee className="w-3.5 h-3.5" style={{ color: 'var(--accent)' }} />
                  分享到弈理茶馆
                </button>
                {onSendToGameForge && (
                  <button
                    type="button"
                    onClick={() => {
                      stopPodcast()
                      onClose()
                      onSendToGameForge({
                        topicPrompt: `把课件《${artifact.title}》的核心考点（${artifact.extractedKeywords.slice(0, 3).join('、')}）做成一款交互学习游戏`,
                        worldId: artifact.worldId,
                        subject: artifact.subject,
                        seedKeywords: artifact.extractedKeywords,
                      })
                    }}
                    className="h-9 px-3 rounded-[10px] ui-btn-accent font-bold text-[11px] flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Gamepad2 className="w-3.5 h-3.5" />
                    一键导入游戏工坊
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )

  return typeof document !== 'undefined' ? createPortal(node, document.body) : node
}
