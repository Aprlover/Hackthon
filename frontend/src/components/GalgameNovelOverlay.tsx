import { fadeOverlayIn } from '../utils/animeMotion'
import { useBackHandler } from '../utils/backNavigation'
import {
  BookOpen,
  ChevronRight,
  Eye,
  EyeOff,
  FastForward,
  History,
  Play,
  ShieldCheck,
  SkipForward,
  Sparkles,
  Swords,
  X,
} from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { AnimatedModal } from './AnimatedModal'
import { createPortal } from 'react-dom'
import {
  VN_BG_SRC,
  VN_EVENT_CG_SRC,
  VN_SPRITE_SRC,
  type VNEventCgKey,
  type VNSceneScript,
  type VNSpeakerRole,
  type VNSpriteKey,
} from '../data/visualNovelScripts'

interface Props {
  scene: VNSceneScript
  onComplete: (insightWon?: boolean) => void
}

interface LogEntry {
  speakerName: string
  role: VNSpeakerRole
  text: string
}

const ROLE_STYLES: Record<VNSpeakerRole, { badgeBg: string; text: string; border: string; glow: string }> = {
  xi: {
    badgeBg: 'bg-gradient-to-r from-[#0e7c8c]/92 to-[#21a7b8]/90',
    text: 'text-[#89f1fc]',
    border: 'border-[#67e8f9]/45',
    glow: 'from-[#67e8f9]/55',
  },
  cenzhou: {
    badgeBg: 'bg-gradient-to-r from-[#99732b]/92 to-[#c89e48]/90',
    text: 'text-[#fae3a4]',
    border: 'border-[#f3d485]/45',
    glow: 'from-[#f3d485]/60',
  },
  king: {
    badgeBg: 'bg-gradient-to-r from-[#4b3869]/92 to-[#8f4c63]/90',
    text: 'text-[#f0c7d8]',
    border: 'border-[#d8a7c0]/45',
    glow: 'from-[#e9b8ce]/55',
  },
  narrator: {
    badgeBg: 'bg-[#1a2234]/88',
    text: 'text-slate-100',
    border: 'border-white/25',
    glow: 'from-white/40',
  },
}

/**
 * 100x Upgraded Cinema-Grade Optical Light-Fusion Galgame Engine:
 * - Real-time environmental light-fusion on standing portraits (silver-blue morning mist,
 *   golden honey Tyndall rim halation, dappled diagonal light beams & foreground optical bokeh
 *   passing in FRONT of characters to eliminate "pasted sticker" separation).
 * - Seamless full-bleed Event CG illustration card support (auto-activates when Jimeng CGs are placed in /assets/cg/).
 * - Hide-UI appreciation toggle, History Log modal, Auto-play, and branching choices.
 */
export function GalgameNovelOverlay({ scene, onComplete }: Props) {
  const [stepIdx, setStepIdx] = useState(0)
  const [typedLen, setTypedLen] = useState(0)
  const [chosenIdx, setChosenIdx] = useState<number | null>(null)
  const [autoPlay, setAutoPlay] = useState(false)
  const [showLog, setShowLog] = useState(false)
  const [hideUi, setHideUi] = useState(false)
  const [availableCgs, setAvailableCgs] = useState<Partial<Record<VNEventCgKey, boolean>>>({})

  // Reset cleanly on scene switch
  useEffect(() => {
    setStepIdx(0)
    setTypedLen(0)
    setChosenIdx(null)
    setAutoPlay(false)
    setShowLog(false)
    setHideUi(false)
  }, [scene.id])

  // Auto-probe which full-bleed Event CGs exist in /assets/cg/
  useEffect(() => {
    const cgKeys = Array.from(
      new Set(scene.lines.map((l) => l.eventCg).filter((k): k is VNEventCgKey => Boolean(k))),
    )
    if (cgKeys.length === 0) return
    let alive = true
    cgKeys.forEach((key) => {
      const img = new Image()
      img.onload = () => {
        if (alive) setAvailableCgs((prev) => ({ ...prev, [key]: true }))
      }
      img.onerror = () => {
        if (alive) setAvailableCgs((prev) => ({ ...prev, [key]: false }))
      }
      img.src = VN_EVENT_CG_SRC[key]
    })
    return () => {
      alive = false
    }
  }, [scene.lines])

  const inChoicePhase = stepIdx >= scene.lines.length && Boolean(scene.choice)
  const currentLine = scene.lines[Math.min(stepIdx, scene.lines.length - 1)]
  const chosenOption = chosenIdx !== null && scene.choice ? scene.choice.options[chosenIdx] : null

  const activeText = inChoicePhase
    ? chosenOption
      ? chosenOption.replyText
      : scene.choice?.prompt || ''
    : currentLine?.text || ''

  const activeRole: VNSpeakerRole = inChoicePhase
    ? chosenOption
      ? chosenOption.replyRole
      : 'xi'
    : currentLine?.speakerRole || 'narrator'

  const activeSpeakerName = inChoicePhase
    ? chosenOption
      ? chosenOption.replyName
      : '汐 · 抉择时刻'
    : currentLine?.speakerName || '旁白'

  const activeSpeakerTitle = inChoicePhase ? undefined : currentLine?.speakerTitle
  const activeBgKey = currentLine?.bg || scene.defaultBg
  const activeAtmosphere = currentLine?.atmosphere || scene.defaultAtmosphere
  const activeEventCg =
    !inChoicePhase && currentLine?.eventCg && availableCgs[currentLine.eventCg] ? currentLine.eventCg : null

  let leftSprite: VNSpriteKey | null = activeEventCg ? null : currentLine?.leftSprite ?? null
  let rightSprite: VNSpriteKey | null = activeEventCg ? null : currentLine?.rightSprite ?? null
  let centerSprite: VNSpriteKey | null = activeEventCg ? null : currentLine?.centerSprite ?? null
  let activeSide: 'left' | 'right' | 'center' | 'none' = currentLine?.activeSide ?? 'none'

  if (inChoicePhase && chosenOption?.replySprite) {
    const side = chosenOption.replySide || 'left'
    activeSide = side
    if (side === 'left') leftSprite = chosenOption.replySprite
    else if (side === 'right') rightSprite = chosenOption.replySprite
    else centerSprite = chosenOption.replySprite
  }

  // Allow mobile swipe-back to cleanly skip/close the dialogue overlay (after any open log modal)
  useBackHandler(true, () => {
    if (hideUi) {
      setHideUi(false)
      return true
    }
    onComplete(false)
    return true
  })

  // Smooth typewriter cadence (starts with immediate first characters so box is never stuck empty on frame 1)
  useEffect(() => {
    if (!activeText) {
      setTypedLen(0)
      return
    }
    setTypedLen(Math.min(2, activeText.length))
    const timer = window.setInterval(() => {
      setTypedLen((prev) => {
        if (prev >= activeText.length) {
          window.clearInterval(timer)
          return activeText.length
        }
        return prev + 2
      })
    }, 24)
    return () => window.clearInterval(timer)
  }, [activeText, stepIdx, chosenIdx, scene.id])

  const isTyping = typedLen < activeText.length

  const handleAdvance = () => {
    if (hideUi) {
      setHideUi(false)
      return
    }
    if (showLog) return
    if (isTyping) {
      setTypedLen(activeText.length)
      return
    }
    if (!inChoicePhase) {
      if (stepIdx < scene.lines.length - 1) {
        setStepIdx((i) => i + 1)
      } else if (scene.choice) {
        setStepIdx(scene.lines.length)
        setAutoPlay(false)
      } else {
        onComplete(false)
      }
      return
    }
    if (chosenOption) {
      onComplete(Boolean(chosenOption.isInsight))
    }
  }

  useEffect(() => {
    if (!autoPlay || showLog || hideUi || isTyping) return
    if (inChoicePhase && !chosenOption) return
    const id = window.setTimeout(() => {
      handleAdvance()
    }, 2200)
    return () => window.clearTimeout(id)
  }, [autoPlay, showLog, hideUi, isTyping, stepIdx, inChoicePhase, chosenOption])

  const logEntries = useMemo<LogEntry[]>(() => {
    const list: LogEntry[] = scene.lines.slice(0, Math.min(stepIdx + 1, scene.lines.length)).map((l) => ({
      speakerName: l.speakerName,
      role: l.speakerRole,
      text: l.text,
    }))
    if (chosenOption) {
      list.push({ speakerName: '你的抉择', role: 'xi', text: chosenOption.label })
      list.push({ speakerName: chosenOption.replyName, role: chosenOption.replyRole, text: chosenOption.replyText })
    }
    return list
  }, [scene.lines, stepIdx, chosenOption])

  const roleStyle = ROLE_STYLES[activeRole]
  const isFinalAdvance =
    (inChoicePhase && Boolean(chosenOption)) || (!inChoicePhase && stepIdx === scene.lines.length - 1 && !scene.choice)

  // Scene-matched optical light-fusion CSS filters for portraits (melts harsh edges into environmental light!)
  const getPortraitLightStyle = (isSpeaking: boolean, isNeutral: boolean): React.CSSProperties => {
    if (activeAtmosphere === 'dawn') {
      return {
        filter: isSpeaking
          ? 'brightness(1.06) contrast(0.96) saturate(1.06) sepia(0.08) drop-shadow(0 0 26px rgba(255,226,148,0.58))'
          : isNeutral
            ? 'brightness(0.88) contrast(0.95) sepia(0.10) drop-shadow(0 0 18px rgba(255,214,132,0.34))'
            : 'brightness(0.64) contrast(0.94) sepia(0.12) drop-shadow(0 8px 22px rgba(0,0,0,0.45))',
      }
    }
    if (activeAtmosphere === 'rain') {
      return {
        filter: isSpeaking
          ? 'brightness(1.03) contrast(0.95) saturate(0.92) drop-shadow(0 0 24px rgba(186,232,255,0.44))'
          : isNeutral
            ? 'brightness(0.86) contrast(0.95) saturate(0.88) drop-shadow(0 0 14px rgba(160,215,245,0.28))'
            : 'brightness(0.60) contrast(0.94) saturate(0.82) drop-shadow(0 10px 24px rgba(0,0,0,0.55))',
      }
    }
    return {
      filter: isSpeaking
        ? 'brightness(1.04) contrast(0.96) drop-shadow(0 0 24px rgba(125,211,252,0.42))'
        : isNeutral
          ? 'brightness(0.86) contrast(0.95) drop-shadow(0 0 14px rgba(125,211,252,0.24))'
          : 'brightness(0.60) contrast(0.94) drop-shadow(0 10px 24px rgba(0,0,0,0.55))',
    }
  }

  const bokehOrbs = useMemo(
    () =>
      Array.from({ length: activeAtmosphere === 'rain' ? 18 : 16 }, (_, i) => ({
        left: `${(i * 21 + 4) % 94}%`,
        top: `${(i * 17 + 6) % 72}%`,
        delay: `${(i * 0.35) % 4.5}s`,
        duration: activeAtmosphere === 'rain' ? `${0.9 + (i % 4) * 0.16}s` : `${5.2 + (i % 4) * 1.4}s`,
        size: 10 + (i % 4) * 10,
      })),
    [activeAtmosphere],
  )

  const node = (
    <div
      data-no-rubber="true"
      className="fixed inset-0 z-[102] bg-[#080d16] text-slate-100 overflow-hidden select-none"
    >
      <style>{`
        @keyframes vnMistRain { 0% { transform: translate3d(12px,-36px,0) rotate(10deg); opacity: 0; } 25% { opacity: 0.42; } 100% { transform: translate3d(-28px,100vh,0) rotate(10deg); opacity: 0; } }
        @keyframes vnBokehDrift { 0% { transform: translate3d(0,22px,0) scale(0.88); opacity: 0; } 35% { opacity: 0.48; } 75% { opacity: 0.35; } 100% { transform: translate3d(20px,-75px,0) scale(1.18); opacity: 0; } }
        @keyframes vnBgBreathe { 0%,100% { transform: scale(1.03); } 50% { transform: scale(1.08); } }
        @keyframes vnLightSweep { 0%,100% { opacity: 0.32; transform: translateX(-3%) rotate(-18deg); } 50% { opacity: 0.54; transform: translateX(3%) rotate(-16deg); } }
      `}</style>

      {/* Layer 1: Full-Screen Luminous Painted Background (soft ambient blur when full-frame 16:9 Event CG is active) */}
      <div
        aria-hidden="true"
        className={`absolute inset-0 bg-cover bg-center transition-all duration-1000 ${
          activeEventCg ? 'scale-110 blur-2xl opacity-45' : ''
        }`}
        style={{
          backgroundImage: `url(${activeEventCg ? VN_EVENT_CG_SRC[activeEventCg] : VN_BG_SRC[activeBgKey]})`,
          animation: activeEventCg ? undefined : 'vnBgBreathe 18s ease-in-out infinite',
        }}
      />

      {/* Atmospheric Film Wash (Luminous Silver-Blue Rain Mist OR Creamy Honey-Gold Dawn) */}
      <div
        aria-hidden="true"
        className="absolute inset-0 pointer-events-none transition-all duration-1000"
        style={{
          background:
            activeAtmosphere === 'dawn'
              ? 'linear-gradient(180deg, rgba(255,232,175,0.16) 0%, rgba(255,214,140,0.08) 38%, rgba(16,14,12,0.42) 74%, rgba(7,9,15,0.88) 100%)'
              : 'linear-gradient(180deg, rgba(186,225,250,0.14) 0%, rgba(18,30,48,0.08) 38%, rgba(9,16,28,0.48) 74%, rgba(6,10,18,0.90) 100%)',
        }}
      />

      {/* Main Interactive Stage */}
      <div
        ref={fadeOverlayIn}
        onClick={inChoicePhase && !chosenOption && !hideUi ? undefined : handleAdvance}
        className="relative z-10 w-full h-full max-w-2xl mx-auto flex flex-col justify-between safe-top safe-bottom"
      >
        {/* Top Minimal HUD (Fades cleanly when Hide-UI is active) */}
        <div
          className={`relative z-30 px-3.5 pt-3 space-y-2 shrink-0 transition-opacity duration-300 ${
            hideUi ? 'opacity-0 pointer-events-none' : 'opacity-100'
          }`}
        >
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0 flex-1 rounded-2xl bg-[#0a101d]/55 backdrop-blur-md border border-white/15 px-3 py-1.5 shadow-sm">
              <div className="flex items-center gap-1.5 text-[10px] font-bold tracking-wider text-[#fae3a4] whitespace-nowrap overflow-hidden">
                {scene.isWorldBoss ? <Swords className="w-3 h-3 shrink-0" /> : <BookOpen className="w-3 h-3 shrink-0" />}
                <span className="truncate">{scene.chapterLabel}</span>
                {activeEventCg && (
                  <span className="px-1.5 py-0.2 rounded bg-[#e6c36a]/25 text-[#fef3c7] text-[9px] shrink-0">
                    EVENT CG
                  </span>
                )}
              </div>
              <div className="text-xs md:text-sm font-extrabold font-display text-white truncate">
                {scene.title}
              </div>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation()
                  setHideUi(true)
                }}
                title="隐藏界面欣赏画面"
                className="h-8 w-8 rounded-full bg-[#0a101d]/58 hover:bg-[#0a101d]/80 backdrop-blur-md border border-white/15 text-slate-100 flex items-center justify-center cursor-pointer transition"
              >
                <EyeOff className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation()
                  setShowLog(true)
                }}
                className="h-8 px-2.5 rounded-full bg-[#0a101d]/58 hover:bg-[#0a101d]/80 backdrop-blur-md border border-white/15 text-[11px] font-medium text-slate-100 flex items-center gap-1 cursor-pointer transition"
              >
                <History className="w-3.5 h-3.5 text-[#fae3a4]" />
                回看
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation()
                  setAutoPlay((v) => !v)
                }}
                className={`h-8 px-2.5 rounded-full backdrop-blur-md border text-[11px] font-medium flex items-center gap-1 cursor-pointer transition ${
                  autoPlay
                    ? 'bg-[#0fb5c8]/30 border-[#67e8f9] text-[#a5f3fc]'
                    : 'bg-[#0a101d]/58 hover:bg-[#0a101d]/80 border-white/15 text-slate-100'
                }`}
              >
                {autoPlay ? <FastForward className="w-3.5 h-3.5" /> : <Play className="w-3 h-3" />}
                自动
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation()
                  onComplete(false)
                }}
                className="h-8 px-2.5 rounded-full bg-[#0a101d]/58 hover:bg-[#0a101d]/80 backdrop-blur-md border border-white/15 text-[11px] font-medium text-slate-100 flex items-center gap-1 cursor-pointer transition"
              >
                <SkipForward className="w-3.5 h-3.5" />
                跳过
              </button>
            </div>
          </div>

          {scene.teacherDirective && (
            <div className="px-3 py-1.5 rounded-xl bg-amber-500/20 backdrop-blur-md border border-amber-300/35 text-[11px] text-amber-100 flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-amber-300 shrink-0" />
              <span className="truncate">
                <strong>教师作战指令：</strong>
                {scene.teacherDirective}
              </span>
            </div>
          )}
        </div>

        {/* Floating Restore-UI Pill when admiring clean artwork */}
        {hideUi && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation()
              setHideUi(false)
            }}
            className="fixed top-4 right-4 z-40 h-8 px-3 rounded-full bg-black/55 backdrop-blur-md border border-white/20 text-[11px] text-white flex items-center gap-1.5 cursor-pointer"
          >
            <Eye className="w-3.5 h-3.5" />
            恢复对话
          </button>
        )}

        {/* Layer 2: Uncropped 16:9 Cinema Event CG Frame OR Light-Fused Standing Portraits Arena */}
        <div className="pointer-events-none relative flex-1 w-full overflow-visible">
          {activeEventCg && (
            <div className="absolute inset-x-3 top-1/2 -translate-y-1/2 z-20 flex items-center justify-center">
              <div className="relative w-full aspect-video rounded-[18px] overflow-hidden border border-[#f3d485]/45 shadow-[0_24px_64px_rgba(0,0,0,0.72)] bg-black">
                <img
                  src={VN_EVENT_CG_SRC[activeEventCg]}
                  alt={scene.title}
                  className="w-full h-full object-cover"
                  style={{ animation: 'vnBgBreathe 16s ease-in-out infinite' }}
                />
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0"
                  style={{
                    background:
                      'linear-gradient(180deg, rgba(8,12,22,0.12) 0%, transparent 25%, transparent 78%, rgba(8,12,22,0.34) 100%)',
                  }}
                />
              </div>
            </div>
          )}

          {centerSprite && (
            <div
              className={`absolute bottom-[-24px] left-1/2 -translate-x-1/2 h-[calc(var(--vh,1vh)*60)] max-h-[520px] max-w-[92vw] flex items-end justify-center transition-all duration-500 ${
                activeSide === 'center' ? 'opacity-100 scale-[1.03] z-20' : 'opacity-82 scale-95 z-10'
              }`}
            >
              <img
                src={VN_SPRITE_SRC[centerSprite]}
                alt={activeSpeakerName}
                style={getPortraitLightStyle(activeSide === 'center', activeSide === 'none')}
                className="h-full max-h-full w-auto max-w-full object-contain object-bottom transition-all duration-500"
              />
            </div>
          )}

          {!centerSprite && leftSprite && (
            <div
              className={`absolute bottom-[-20px] transition-all duration-500 flex items-end ${
                rightSprite
                  ? 'left-[-6%] md:left-[2%] h-[calc(var(--vh,1vh)*48)] md:h-[calc(var(--vh,1vh)*58)] max-h-[420px] md:max-h-[500px] max-w-[66vw] md:max-w-[48%]'
                  : 'left-1/2 -translate-x-1/2 h-[calc(var(--vh,1vh)*60)] max-h-[520px] max-w-[92vw]'
              } ${
                activeSide === 'left'
                  ? 'opacity-100 scale-[1.04] -translate-y-1 z-20'
                  : activeSide === 'none'
                    ? 'opacity-92 scale-100 z-10'
                    : 'opacity-84 scale-[0.94] z-10'
              }`}
            >
              <img
                src={VN_SPRITE_SRC[leftSprite]}
                alt="左侧角色立绘"
                style={getPortraitLightStyle(activeSide === 'left', activeSide === 'none')}
                className="h-full max-h-full w-auto max-w-full object-contain object-bottom transition-all duration-500"
              />
            </div>
          )}

          {!centerSprite && rightSprite && (
            <div
              className={`absolute bottom-[-20px] transition-all duration-500 flex items-end ${
                leftSprite
                  ? 'right-[-6%] md:right-[2%] h-[calc(var(--vh,1vh)*48)] md:h-[calc(var(--vh,1vh)*58)] max-h-[420px] md:max-h-[500px] max-w-[66vw] md:max-w-[48%]'
                  : 'left-1/2 -translate-x-1/2 h-[calc(var(--vh,1vh)*60)] max-h-[520px] max-w-[92vw]'
              } ${
                activeSide === 'right'
                  ? 'opacity-100 scale-[1.04] -translate-y-1 z-20'
                  : activeSide === 'none'
                    ? 'opacity-92 scale-100 z-10'
                    : 'opacity-84 scale-[0.94] z-10'
              }`}
            >
              <img
                src={VN_SPRITE_SRC[rightSprite]}
                alt="右侧角色立绘"
                style={getPortraitLightStyle(activeSide === 'right', activeSide === 'none')}
                className="h-full max-h-full w-auto max-w-full object-contain object-bottom transition-all duration-500"
              />
            </div>
          )}

          {/* Layer 2.5: FOREGROUND Optical Light-Fusion Shafts & Bokeh (Passes IN FRONT of Portraits so they live INSIDE the light!) */}
          <div
            aria-hidden="true"
            className="pointer-events-none fixed inset-0 z-[24] overflow-hidden mix-blend-screen"
          >
            {/* Diagonal Volumetric Tyndall Beam sweeping subtly across characters & faces */}
            <div
              className="absolute -top-24 -left-16 w-[62%] h-[135%] blur-2xl"
              style={{
                background:
                  activeAtmosphere === 'dawn'
                    ? 'linear-gradient(125deg, rgba(255,236,178,0.42) 0%, rgba(255,212,130,0.16) 48%, transparent 82%)'
                    : 'linear-gradient(125deg, rgba(205,238,255,0.26) 0%, rgba(165,222,250,0.10) 46%, transparent 80%)',
                animation: 'vnLightSweep 9s ease-in-out infinite',
              }}
            />

            {/* Soft Foreground Rain Streaks OR Creamy Golden Optical Bokeh Orbs */}
            {bokehOrbs.map((p, idx) =>
              activeAtmosphere === 'rain' ? (
                <span
                  key={idx}
                  className="absolute top-0 w-[1.2px] h-14 bg-gradient-to-b from-transparent via-sky-100/50 to-transparent"
                  style={{
                    left: p.left,
                    animation: `vnMistRain ${p.duration} linear ${p.delay} infinite`,
                  }}
                />
              ) : (
                <span
                  key={idx}
                  className={`absolute rounded-full blur-[5px] ${
                    activeAtmosphere === 'dawn' ? 'bg-[#ffebb2]/55' : 'bg-[#bae6fd]/40'
                  }`}
                  style={{
                    left: p.left,
                    top: p.top,
                    width: `${p.size}px`,
                    height: `${p.size}px`,
                    animation: `vnBokehDrift ${p.duration} ease-in-out ${p.delay} infinite`,
                  }}
                />
              ),
            )}
          </div>

          {/* Branch Choice Cards floating cleanly above Dialogue Box */}
          {!hideUi && inChoicePhase && scene.choice && !chosenOption && (
            <div
              onClick={(e) => e.stopPropagation()}
              className="pointer-events-auto absolute inset-x-3.5 bottom-4 z-30 space-y-2"
            >
              {scene.choice.options.map((opt, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => setChosenIdx(idx)}
                  className="w-full text-left px-4 py-3 rounded-[15px] bg-[#0a111f]/86 hover:bg-[#102536]/92 backdrop-blur-xl border border-[#f3d485]/45 hover:border-[#67e8f9] shadow-[0_14px_34px_rgba(0,0,0,0.62)] transition cursor-pointer flex items-center justify-between gap-2.5"
                >
                  <div className="min-w-0">
                    <div className="text-[12.5px] md:text-sm font-bold text-white leading-snug">
                      <span className="text-[#fae3a4] font-display mr-1.5">{idx === 0 ? 'Ⅰ.' : 'Ⅱ.'}</span>
                      {opt.label}
                    </div>
                    {opt.sublabel && (
                      <div className="text-[10.5px] text-[#89f1fc] mt-0.5">{opt.sublabel}</div>
                    )}
                  </div>
                  <ChevronRight className="w-4 h-4 text-[#fae3a4] shrink-0" />
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Layer 3: Refined Frosted Cinema Galgame Dialogue Strip */}
        <div
          className={`relative z-30 px-3 pb-3.5 pt-2 shrink-0 transition-all duration-300 ${
            hideUi ? 'opacity-0 translate-y-4 pointer-events-none' : 'opacity-100 translate-y-0'
          }`}
        >
          {/* Floating Speaker Nameplate */}
          <div className="flex items-end justify-between px-1 mb-[-10px] relative z-10">
            <div
              className={`inline-flex items-center gap-2 px-3.5 py-1 rounded-t-[12px] rounded-br-[12px] border backdrop-blur-md shadow-lg ${roleStyle.badgeBg} ${roleStyle.border}`}
            >
              <span className="text-xs md:text-[13px] font-extrabold font-display text-white tracking-wide">
                {activeSpeakerName}
              </span>
              {activeSpeakerTitle && (
                <span className="text-[10px] text-white/85 font-normal hidden xs:inline">
                  · {activeSpeakerTitle}
                </span>
              )}
            </div>

            {!inChoicePhase && (
              <span className="px-2 py-0.5 mb-2.5 rounded-full bg-black/50 backdrop-blur-sm border border-white/12 text-[10px] text-slate-200 tabular-nums">
                {stepIdx + 1} / {scene.lines.length}
              </span>
            )}
          </div>

          {/* Translucent Frosted Dialogue Box */}
          <div
            onClick={(e) => {
              e.stopPropagation()
              if (!(inChoicePhase && !chosenOption)) handleAdvance()
            }}
            className={`relative rounded-[18px] rounded-tl-[6px] bg-[#080d18]/80 backdrop-blur-xl border ${roleStyle.border} shadow-[0_18px_45px_rgba(0,0,0,0.72)] px-4 pt-4 pb-3.5 space-y-2.5 ${
              inChoicePhase && !chosenOption ? '' : 'cursor-pointer'
            }`}
          >
            <div
              aria-hidden="true"
              className={`pointer-events-none absolute top-0 left-16 right-4 h-[1px] bg-gradient-to-r ${roleStyle.glow} via-white/20 to-transparent`}
            />

            <p className="text-[13.5px] md:text-[15px] text-slate-50 leading-[1.72] min-h-[72px] font-normal tracking-wide">
              {activeText.slice(0, typedLen)}
              {isTyping && (
                <span className="inline-block w-1.5 h-4 bg-[#fae3a4] ml-0.5 align-middle animate-pulse" />
              )}
            </p>

            {chosenOption?.buffText && (
              <div
                className={`px-2.5 py-1 rounded-[8px] text-[11px] font-semibold inline-flex items-center gap-1.5 ${
                  chosenOption.isInsight
                    ? 'bg-[#0fb5c8]/20 text-[#89f1fc] border border-[#67e8f9]/35'
                    : 'bg-[#e6c36a]/20 text-[#fae3a4] border border-[#f3d485]/35'
                }`}
              >
                <Sparkles className="w-3.5 h-3.5" />
                {chosenOption.buffText}
              </div>
            )}

            <div className="flex items-center justify-between gap-2 pt-0.5">
              <span className="text-[10.5px] text-slate-300/80">
                {inChoicePhase && !chosenOption
                  ? '请选择上方对话分支'
                  : isTyping
                    ? '轻触画面显示全文'
                    : isFinalAdvance
                      ? '本幕对话完结'
                      : '轻触画面继续'}
              </span>

              {!(inChoicePhase && !chosenOption) && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation()
                    handleAdvance()
                  }}
                  className={`h-8 px-3.5 rounded-[10px] font-display text-xs font-bold flex items-center gap-1 cursor-pointer transition ${
                    isFinalAdvance
                      ? 'order-cta shadow-[0_0_16px_rgba(63,224,238,0.35)]'
                      : 'bg-white/10 hover:bg-white/20 text-[#fae3a4] border border-[#f3d485]/35'
                  }`}
                >
                  {isFinalAdvance ? (
                    <>
                      {scene.isBattleIntro && <Swords className="w-3.5 h-3.5" />}
                      <span>{scene.ctaLabel || '继续'}</span>
                      <ChevronRight className="w-3.5 h-3.5" />
                    </>
                  ) : (
                    <>
                      <span>继续</span>
                      <ChevronRight className="w-3.5 h-3.5 animate-bounce" />
                    </>
                  )}
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Dialogue History Log Modal */}
      {showLog && (
        <AnimatedModal onClose={() => setShowLog(false)} zIndexClass="z-[115]" sheetOnMobile={false}
          panelClassName="force-dark w-full max-w-lg max-h-[calc(var(--vh,1vh)*78)] rounded-[20px] bg-[#0b101d] border border-[#f3d485]/30 shadow-2xl flex flex-col overflow-hidden">
          {(requestClose) => (
            <>
            <div className="px-4 py-3 border-b border-white/10 flex items-center justify-between">
              <div className="flex items-center gap-2 text-sm font-bold font-display text-[#fae3a4]">
                <History className="w-4 h-4" />
                对话记录回看
              </div>
              <button
                type="button"
                onClick={requestClose}
                className="w-7 h-7 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-slate-200 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 overflow-y-auto space-y-3">
              {logEntries.map((entry, idx) => (
                <div data-anime-stagger key={idx} className="rounded-xl bg-white/5 border border-white/8 p-3 space-y-1">
                  <div className={`text-[11px] font-bold font-display ${ROLE_STYLES[entry.role].text}`}>
                    {entry.speakerName}
                  </div>
                  <p className="text-xs text-slate-200 leading-relaxed">{entry.text}</p>
                </div>
              ))}
            </div>
            </>
          )}
        </AnimatedModal>
      )}
    </div>
  )

  return typeof document !== 'undefined' ? createPortal(node, document.body) : node
}
