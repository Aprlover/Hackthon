import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  EyeOff,
  Loader2,
  Pause,
  Play,
  RotateCcw,
  Send,
  ShieldAlert,
  Video,
  Volume2,
  VolumeX,
} from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { api, resolveApiUrl } from '../api'
import type { MicroLectureItem } from '../types'
import { CalculusDiagramSvg } from './CalculusDiagramSvg'
import { MathLatex } from './MathLatex'

interface Props {
  lecture: MicroLectureItem
  editable?: boolean
  teacherKey?: string
  onTogglePublish?: (videoId: string, nextVerified: boolean) => void | Promise<void>
}

export function MicroLecturePlayer({ lecture, editable = false, teacherKey, onTogglePublish }: Props) {
  const scenes = useMemo(() => lecture.scenes || [], [lecture.scenes])
  const [sceneIdx, setSceneIdx] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [speed, setSpeed] = useState<1 | 1.5 | 2>(1)
  const [voiceOn, setVoiceOn] = useState(false)
  const [progress, setProgress] = useState(0)
  const [publishing, setPublishing] = useState(false)

  // Authenticated Blob URL for unpublished uploaded video previews in Teacher Dashboard
  const [blobVideoUrl, setBlobVideoUrl] = useState<string | null>(null)
  const [loadingBlob, setLoadingBlob] = useState(false)
  const [blobError, setBlobError] = useState<string | null>(null)

  const timerRef = useRef<number | null>(null)

  useEffect(() => {
    setSceneIdx(0)
    setPlaying(false)
    setProgress(0)
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel()
    }
  }, [lecture.videoId, lecture.scenes])

  // Fetch protected draft upload video with X-Teacher-Key -> temporary object URL
  useEffect(() => {
    let active = true
    let objectUrl: string | null = null
    setBlobVideoUrl(null)
    setBlobError(null)

    const needsAuthBlob =
      lecture.sourceType === 'upload' && Boolean(lecture.videoUrl) && !lecture.teacherVerified && Boolean(teacherKey)

    if (!needsAuthBlob || !lecture.videoUrl) {
      setLoadingBlob(false)
      return
    }

    setLoadingBlob(true)
    api
      .fetchProtectedVideoBlobUrl(lecture.videoUrl, teacherKey)
      .then((url) => {
        if (!active) {
          URL.revokeObjectURL(url)
          return
        }
        objectUrl = url
        setBlobVideoUrl(url)
      })
      .catch((e) => {
        if (active) setBlobError(e instanceof Error ? e.message : '无法加载未发布视频预览')
      })
      .finally(() => {
        if (active) setLoadingBlob(false)
      })

    return () => {
      active = false
      if (objectUrl) URL.revokeObjectURL(objectUrl)
    }
  }, [lecture.videoId, lecture.sourceType, lecture.videoUrl, lecture.teacherVerified, teacherKey])

  const currentScene = scenes[sceneIdx] || scenes[0]

  // Optional Web Speech API narration for each storyboard scene
  useEffect(() => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return
    window.speechSynthesis.cancel()
    if (!playing || !voiceOn || !currentScene) return
    const utter = new SpeechSynthesisUtterance(currentScene.narration)
    utter.lang = 'zh-CN'
    utter.rate = speed
    window.speechSynthesis.speak(utter)
    return () => {
      window.speechSynthesis.cancel()
    }
  }, [playing, voiceOn, sceneIdx, speed, currentScene])

  // Smooth scene playback ticker
  useEffect(() => {
    if (!playing || lecture.sourceType !== 'ai_storyboard' || !currentScene) {
      if (timerRef.current) window.clearInterval(timerRef.current)
      return
    }
    const totalMs = Math.max(2500, (currentScene.durationSec * 1000) / speed)
    const stepMs = 80
    const startProgress = progress >= 100 ? 0 : progress
    let acc = (startProgress / 100) * totalMs

    timerRef.current = window.setInterval(() => {
      acc += stepMs
      const pct = Math.min(100, (acc / totalMs) * 100)
      setProgress(pct)
      if (acc >= totalMs) {
        if (timerRef.current) window.clearInterval(timerRef.current)
        if (sceneIdx < scenes.length - 1) {
          setSceneIdx((prev) => prev + 1)
          setProgress(0)
        } else {
          setPlaying(false)
          setProgress(100)
        }
      }
    }, stepMs)

    return () => {
      if (timerRef.current) window.clearInterval(timerRef.current)
    }
  }, [playing, sceneIdx, speed, currentScene, scenes.length, lecture.sourceType])

  const handleTogglePlay = () => {
    if (sceneIdx === scenes.length - 1 && progress >= 100) {
      setSceneIdx(0)
      setProgress(0)
    }
    setPlaying((p) => !p)
  }

  const handlePublishClick = async () => {
    if (!onTogglePublish) return
    setPublishing(true)
    try {
      await onTogglePublish(lecture.videoId, !lecture.teacherVerified)
    } finally {
      setPublishing(false)
    }
  }

  const directVideoSrc =
    lecture.sourceType === 'upload'
      ? lecture.teacherVerified && lecture.videoUrl
        ? resolveApiUrl(lecture.videoUrl)
        : blobVideoUrl
      : lecture.sourceType === 'link'
        ? lecture.videoUrl || null
        : null

  const defaultNotice =
    lecture.sourceType === 'upload'
      ? lecture.teacherVerified
        ? '✓ 教师上传微视频 · 已发布给学生'
        : '草稿仅教师可见 · 核验无误后点击「发布给学生」'
      : lecture.sourceType === 'link'
        ? '公开 HTTPS 教学视频外链（能否内嵌播放取决于链接提供方）'
        : 'AI 生成的微课分镜脚本须经教师核验后发布给学生。'

  return (
    <div className="rounded-[14px] ui-surface overflow-hidden border border-[var(--border-subtle)]">
      {/* Header Bar */}
      <div className="px-3.5 py-2.5 flex items-center justify-between gap-2 border-b border-[var(--border-subtle)]">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 flex-wrap">
            <Video className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--accent)' }} />
            <span className="text-xs md:text-sm font-semibold ui-text-primary truncate">{lecture.title}</span>
            {lecture.teacherVerified ? (
              <span
                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-[6px] text-[10px] font-semibold shrink-0"
                style={{ background: 'var(--semantic-ok-soft)', color: 'var(--semantic-ok)' }}
              >
                <CheckCircle2 className="w-3 h-3" />
                已发布
              </span>
            ) : (
              <span
                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-[6px] text-[10px] font-semibold shrink-0"
                style={{ background: 'var(--semantic-warn-soft)', color: 'var(--semantic-warn)' }}
              >
                <ShieldAlert className="w-3 h-3" />
                草稿待核验
              </span>
            )}
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {lecture.sourceType === 'link' && lecture.videoUrl && (
            <a
              href={lecture.videoUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="h-7 px-2.5 rounded-[8px] ui-elevated text-[11px] font-medium ui-text-secondary hover:ui-text-primary inline-flex items-center gap-1"
            >
              <ExternalLink className="w-3 h-3" />
              新窗口打开
            </a>
          )}
          {editable && onTogglePublish && (
            <button
              type="button"
              disabled={publishing}
              onClick={() => void handlePublishClick()}
              className={`h-7 px-2.5 rounded-[8px] text-[11px] font-semibold flex items-center gap-1 cursor-pointer disabled:opacity-45 ${
                lecture.teacherVerified ? 'ui-elevated ui-text-secondary hover:ui-text-primary' : 'ui-btn-accent'
              }`}
            >
              {lecture.teacherVerified ? <EyeOff className="w-3 h-3" /> : <Send className="w-3 h-3" />}
              {publishing ? '处理中...' : lecture.teacherVerified ? '撤回草稿' : '发布给学生'}
            </button>
          )}
        </div>
      </div>

      {/* Video Channel OR 3B1B Chalkboard Stage */}
      {lecture.sourceType !== 'ai_storyboard' ? (
        <div className="bg-[#0B0D14]">
          {loadingBlob ? (
            <div className="aspect-video w-full flex flex-col items-center justify-center gap-2 text-xs text-slate-300">
              <Loader2 className="w-5 h-5 animate-spin text-indigo-400" />
              <span>正在凭教师密钥加载草稿视频流...</span>
            </div>
          ) : blobError ? (
            <div className="aspect-video w-full flex flex-col items-center justify-center gap-2 px-4 text-center text-xs text-rose-300">
              <span>{blobError}</span>
            </div>
          ) : directVideoSrc ? (
            <div className="aspect-video w-full bg-black">
              <video key={directVideoSrc} src={directVideoSrc} controls playsInline className="w-full h-full object-contain" />
            </div>
          ) : (
            <div className="aspect-video w-full flex flex-col items-center justify-center gap-1.5 px-4 text-center text-xs text-slate-400">
              <span>该视频尚未发布，请在教师工作台解锁后预览或发布。</span>
            </div>
          )}
        </div>
      ) : currentScene ? (
        <div className="bg-[#0B0D14] text-slate-100 p-4 md:p-5 space-y-3.5">
          {/* Scene Stepper Dots */}
          <div className="flex items-center justify-between gap-2 text-[11px] text-slate-400">
            <span className="font-semibold text-indigo-300">{currentScene.heading}</span>
            <span className="tabular-nums">
              第 {sceneIdx + 1} / {scenes.length} 幕
            </span>
          </div>

          {/* Animated Chalkboard Visual Diagram + Formula Focal Box */}
          <div className="rounded-[12px] bg-[#131724] border border-white/10 p-3 md:p-4 flex flex-col items-center justify-center gap-3 transition-all duration-300">
            {!lecture.hideMathDiagram && (
              <CalculusDiagramSvg topic={lecture.topic} variant="chalkboard" className="max-h-[150px]" />
            )}
            {currentScene.latex && (
              <div className="w-full overflow-x-auto overflow-y-hidden text-center text-white text-sm md:text-base">
                <MathLatex latex={currentScene.latex} displayMode />
              </div>
            )}
            {currentScene.callout && (
              <div className="px-2.5 py-1 rounded-md bg-indigo-500/20 text-indigo-200 text-[11px] font-medium text-center">
                {currentScene.callout}
              </div>
            )}
          </div>

          {/* Narration Subtitle */}
          <p className="text-xs md:text-[13px] text-slate-200 leading-relaxed min-h-[38px]">
            {currentScene.narration}
          </p>

          {/* Segmented Scene Progress Bar */}
          <div className="grid gap-1.5" style={{ gridTemplateColumns: `repeat(${scenes.length}, minmax(0, 1fr))` }}>
            {scenes.map((sc, idx) => {
              const fill = idx < sceneIdx ? 100 : idx === sceneIdx ? progress : 0
              return (
                <button
                  key={`${lecture.videoId}-bar-${idx}`}
                  type="button"
                  onClick={() => {
                    setSceneIdx(idx)
                    setProgress(0)
                  }}
                  title={sc.heading}
                  className="h-1.5 rounded-full bg-white/15 overflow-hidden cursor-pointer"
                >
                  <div
                    className="h-full rounded-full bg-indigo-400 transition-all duration-100"
                    style={{ width: `${fill}%` }}
                  />
                </button>
              )
            })}
          </div>

          {/* Playback Controls */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={handleTogglePlay}
                className="h-8 px-3 rounded-[8px] bg-white text-slate-950 font-semibold text-xs flex items-center gap-1.5 cursor-pointer hover:bg-slate-200 transition"
              >
                {playing ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                {playing ? '暂停' : '播放微课'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setSceneIdx((i) => Math.max(0, i - 1))
                  setProgress(0)
                }}
                disabled={sceneIdx === 0}
                className="w-8 h-8 rounded-[8px] bg-white/10 text-slate-200 flex items-center justify-center cursor-pointer disabled:opacity-35"
                title="上一幕"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setSceneIdx((i) => Math.min(scenes.length - 1, i + 1))
                  setProgress(0)
                }}
                disabled={sceneIdx >= scenes.length - 1}
                className="w-8 h-8 rounded-[8px] bg-white/10 text-slate-200 flex items-center justify-center cursor-pointer disabled:opacity-35"
                title="下一幕"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setSceneIdx(0)
                  setProgress(0)
                  setPlaying(true)
                }}
                className="w-8 h-8 rounded-[8px] bg-white/10 text-slate-200 flex items-center justify-center cursor-pointer"
                title="重播"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setSpeed((s) => (s === 1 ? 1.5 : s === 1.5 ? 2 : 1))}
                className="h-8 px-2.5 rounded-[8px] bg-white/10 text-slate-200 text-[11px] font-semibold tabular-nums cursor-pointer"
                title="切换播放倍速"
              >
                {speed}x
              </button>
              <button
                type="button"
                onClick={() => setVoiceOn((v) => !v)}
                className={`h-8 px-2.5 rounded-[8px] text-[11px] font-medium flex items-center gap-1 cursor-pointer ${
                  voiceOn ? 'bg-indigo-500 text-white' : 'bg-white/10 text-slate-300'
                }`}
                title="开关中文语音旁白"
              >
                {voiceOn ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
                {voiceOn ? '语音开' : '静音'}
              </button>
            </div>
          </div>
        </div>
      ) : (
        <div className="p-6 text-center text-xs ui-text-muted">该微课暂无分镜或视频地址</div>
      )}

      {/* Compliance Notice Footer */}
      <div className="px-3.5 py-2 text-[11px] ui-text-muted border-t border-[var(--border-subtle)] flex items-center justify-between gap-2">
        <span>{lecture.notice || defaultNotice}</span>
        {lecture.updatedAt && <span className="shrink-0 tabular-nums">{lecture.updatedAt}</span>}
      </div>
    </div>
  )
}
