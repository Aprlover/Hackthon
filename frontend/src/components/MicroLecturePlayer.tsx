import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Edit3,
  Pause,
  Play,
  RotateCcw,
  ShieldAlert,
  Video,
  Volume2,
  VolumeX,
} from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import type { MicroLectureItem, MicroLectureScene } from '../types'
import { CalculusDiagramSvg } from './CalculusDiagramSvg'
import { MathLatex } from './MathLatex'

interface Props {
  lecture: MicroLectureItem
  editable?: boolean
  onSaveLecture?: (updated: MicroLectureItem) => void | Promise<void>
}

export function MicroLecturePlayer({ lecture, editable = false, onSaveLecture }: Props) {
  const scenes = useMemo(() => lecture.scenes || [], [lecture.scenes])
  const [sceneIdx, setSceneIdx] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [speed, setSpeed] = useState<1 | 1.5 | 2>(1)
  const [voiceOn, setVoiceOn] = useState(false)
  const [progress, setProgress] = useState(0)
  const [editing, setEditing] = useState(false)
  const [draftScenes, setDraftScenes] = useState<MicroLectureScene[]>(scenes)
  const [saving, setSaving] = useState(false)

  const timerRef = useRef<number | null>(null)

  useEffect(() => {
    setSceneIdx(0)
    setPlaying(false)
    setProgress(0)
    setEditing(false)
    setDraftScenes(lecture.scenes || [])
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel()
    }
  }, [lecture.videoId, lecture.scenes])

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

  const handleSave = async (verifyAndPublish: boolean) => {
    if (!onSaveLecture) return
    setSaving(true)
    try {
      await onSaveLecture({
        ...lecture,
        scenes: draftScenes,
        teacherVerified: verifyAndPublish ? true : lecture.teacherVerified,
        notice: verifyAndPublish
          ? '✓ 已由教师核验并发布 · 动态板书微课'
          : lecture.notice,
      })
      setEditing(false)
    } finally {
      setSaving(false)
    }
  }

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
                教师已核验
              </span>
            ) : (
              <span
                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-[6px] text-[10px] font-semibold shrink-0"
                style={{ background: 'var(--semantic-warn-soft)', color: 'var(--semantic-warn)' }}
              >
                <ShieldAlert className="w-3 h-3" />
                待教师核验
              </span>
            )}
          </div>
        </div>

        {editable && lecture.sourceType === 'ai_storyboard' && (
          <button
            type="button"
            onClick={() => setEditing((v) => !v)}
            className="h-7 px-2.5 rounded-[8px] ui-elevated text-[11px] font-medium ui-text-secondary hover:ui-text-primary flex items-center gap-1 cursor-pointer shrink-0"
          >
            <Edit3 className="w-3 h-3" />
            {editing ? '取消编辑' : '核验/编辑脚本'}
          </button>
        )}
      </div>

      {/* Video Channel OR 3B1B Chalkboard Stage */}
      {lecture.sourceType !== 'ai_storyboard' && lecture.videoUrl ? (
        <div className="bg-black aspect-video w-full">
          <video src={lecture.videoUrl} controls className="w-full h-full object-contain" />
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
            <CalculusDiagramSvg topic={lecture.topic} variant="chalkboard" className="max-h-[150px]" />
            <div className="w-full overflow-x-auto overflow-y-hidden text-center text-white text-sm md:text-base">
              <MathLatex latex={currentScene.latex} displayMode />
            </div>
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

      {/* Teacher Inline Script Verification Editor */}
      {editable && editing && lecture.sourceType === 'ai_storyboard' && (
        <div className="p-3.5 border-t border-[var(--border-subtle)] ui-elevated space-y-2.5 text-xs">
          <div className="font-semibold ui-text-primary">教师脚本核验与修订（修改后点击发布即同步学生端）</div>
          <div className="space-y-2 max-h-[220px] overflow-y-auto pr-1">
            {draftScenes.map((sc, idx) => (
              <div key={idx} className="p-2.5 rounded-[10px] ui-surface space-y-1.5">
                <div className="text-[11px] font-semibold ui-text-secondary">第 {idx + 1} 幕 · {sc.heading}</div>
                <input
                  type="text"
                  value={sc.latex}
                  onChange={(e) => {
                    const next = [...draftScenes]
                    next[idx] = { ...sc, latex: e.target.value }
                    setDraftScenes(next)
                  }}
                  className="w-full px-2.5 py-1.5 rounded-[7px] ui-input font-mono text-[11px]"
                  placeholder="LaTeX 公式"
                />
                <textarea
                  rows={2}
                  value={sc.narration}
                  onChange={(e) => {
                    const next = [...draftScenes]
                    next[idx] = { ...sc, narration: e.target.value }
                    setDraftScenes(next)
                  }}
                  className="w-full px-2.5 py-1.5 rounded-[7px] ui-input text-[11px]"
                  placeholder="教师讲解词"
                />
              </div>
            ))}
          </div>
          <div className="flex flex-wrap justify-end gap-2">
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleSave(false)}
              className="h-8 px-3 rounded-[8px] ui-surface-interactive text-xs ui-text-secondary cursor-pointer"
            >
              仅保存草稿
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleSave(true)}
              className="h-8 px-3.5 rounded-[8px] ui-btn-accent text-xs font-semibold flex items-center gap-1 cursor-pointer"
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              {saving ? '发布中...' : '确认核验并发布给学生'}
            </button>
          </div>
        </div>
      )}

      {/* Compliance Notice Footer */}
      <div className="px-3.5 py-2 text-[11px] ui-text-muted border-t border-[var(--border-subtle)] flex items-center justify-between gap-2">
        <span>{lecture.notice}</span>
        {lecture.updatedAt && <span className="shrink-0 tabular-nums">{lecture.updatedAt}</span>}
      </div>
    </div>
  )
}
