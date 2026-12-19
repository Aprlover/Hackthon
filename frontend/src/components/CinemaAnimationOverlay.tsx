import { fadeOverlayIn } from '../utils/animeMotion'
import {
  ChevronRight,
  Film,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  RotateCcw,
  SkipForward,
  Sparkles,
  Volume2,
  VolumeX,
} from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import type { CinemaFilmScript, CinemaShot } from '../data/visualNovelScripts'
import { captionAt } from '../data/cinemaCaptions'
import { cinemaAudio } from '../utils/cinemaAudio'

interface Props {
  film: CinemaFilmScript
  onComplete: () => void
  onSkip?: () => void
}

const KEN_BURNS_ANIMATION: Record<CinemaShot['kenBurns'], string> = {
  'zoom-in': 'cinema-kb-zoom-in',
  'zoom-out': 'cinema-kb-zoom-out',
  'pan-left': 'cinema-kb-pan-left',
  'pan-right': 'cinema-kb-pan-right',
  'pan-up': 'cinema-kb-pan-up',
  lookback: 'cinema-kb-lookback',
}

export function CinemaAnimationOverlay({ film, onComplete, onSkip }: Props) {
  const [shotIdx, setShotIdx] = useState(0)
  const [shotProgress, setShotProgress] = useState(0)
  const [paused, setPaused] = useState(false)
  const [finished, setFinished] = useState(false)
  const [muted, setMuted] = useState(false)
  const [landscapeMode, setLandscapeMode] = useState(false)
  const [cinemaScope, setCinemaScope] = useState(false)
  const [hasRealMp4, setHasRealMp4] = useState(false)
  const [cue, setCue] = useState<ReturnType<typeof captionAt>>()
  const videoRef = useRef<HTMLVideoElement | null>(null)

  const totalDurationMs = useMemo(
    () => film.shots.reduce((acc, s) => acc + s.durationMs, 0) || 1,
    [film.shots],
  )

  const shotBounds = useMemo(() => {
    let cursor = 0
    return film.shots.map((s) => {
      const start = cursor / totalDurationMs
      cursor += s.durationMs
      const end = cursor / totalDurationMs
      return { start, end, span: Math.max(0.001, end - start) }
    })
  }, [film.shots, totalDurationMs])

  const currentShot = film.shots[Math.min(shotIdx, film.shots.length - 1)]

  // Auto-detect if user has dropped a rendered real MP4 (e.g. from Jimeng / Keling) into public/assets/
  useEffect(() => {
    let alive = true
    setHasRealMp4(false)
    setCue(undefined)
    setFinished(false)
    setPaused(false)
    setShotIdx(0)
    setShotProgress(0)
    fetch(film.mp4Url, { method: 'HEAD' })
      .then((res) => {
        if (!alive) return
        const ct = res.headers.get('content-type') || ''
        if (res.ok && (ct.includes('video') || ct.includes('octet-stream'))) {
          setHasRealMp4(true)
        }
      })
      .catch(() => {
        if (alive) setHasRealMp4(false)
      })
    return () => {
      alive = false
    }
  }, [film.mp4Url])

  // Start procedural solo piano + warm strings soundtrack in keyframe cinema mode
  useEffect(() => {
    if (hasRealMp4) {
      cinemaAudio.stop()
      return
    }
    cinemaAudio.start(film.mood)
    return () => {
      cinemaAudio.stop()
    }
  }, [film.mood, hasRealMp4])

  useEffect(() => {
    cinemaAudio.setMuted(muted)
    if (videoRef.current) {
      videoRef.current.muted = muted
    }
  }, [muted])

  // Keyframe cinema timeline engine
  useEffect(() => {
    if (hasRealMp4 || paused || finished) return
    const duration = currentShot.durationMs
    const tickMs = 50
    const step = (tickMs / duration) * 100

    const id = window.setInterval(() => {
      setShotProgress((prev) => {
        const next = prev + step
        if (next >= 100) {
          if (shotIdx < film.shots.length - 1) {
            setShotIdx((i) => i + 1)
            return 0
          }
          setFinished(true)
          return 100
        }
        return next
      })
    }, tickMs)

    return () => window.clearInterval(id)
  }, [hasRealMp4, paused, finished, currentShot.durationMs, shotIdx, film.shots.length])

  // Ensure reliable playback when real MP4 mounts; gracefully fall back to click-to-play if browser blocks sound autoplay
  useEffect(() => {
    if (!hasRealMp4 || !videoRef.current) return
    const v = videoRef.current
    v.muted = muted
    const p = v.play()
    if (p && typeof p.catch === 'function') {
      p.catch(() => {
        setPaused(true)
      })
    }
  }, [hasRealMp4, film.mp4Url])

  // timeupdate may fire just four times per second. Follow the media clock
  // between events, and also resync immediately on seeks while paused.
  useEffect(() => {
    const video = videoRef.current
    if (!hasRealMp4 || !video || paused || finished) return
    let frame = 0
    const sync = () => {
      setCue(captionAt(film.mood, video.currentTime))
      frame = requestAnimationFrame(sync)
    }
    sync()
    return () => cancelAnimationFrame(frame)
  }, [hasRealMp4, paused, finished, film.mood])

  // Shot weights are for the chapter bar only.
  const handleVideoTimeUpdate = () => {
    const v = videoRef.current
    if (!v || !v.duration || !Number.isFinite(v.duration)) return
    setCue(captionAt(film.mood, v.currentTime))
    const ratio = Math.min(0.9999, Math.max(0, v.currentTime / v.duration))
    let idx = shotBounds.findIndex((b) => ratio >= b.start && ratio < b.end)
    if (idx < 0) idx = film.shots.length - 1
    setShotIdx(idx)
    const bound = shotBounds[idx]
    setShotProgress(Math.min(100, Math.max(0, ((ratio - bound.start) / bound.span) * 100)))
  }

  const handleTogglePlay = () => {
    if (finished) {
      setCue(undefined)
      setShotIdx(0)
      setShotProgress(0)
      setFinished(false)
      setPaused(false)
      if (videoRef.current) {
        videoRef.current.currentTime = 0
        void videoRef.current.play().catch(() => undefined)
      }
      return
    }
    const nextPaused = !paused
    setPaused(nextPaused)
    if (videoRef.current) {
      if (nextPaused) videoRef.current.pause()
      else void videoRef.current.play().catch(() => undefined)
    }
  }

  const handleJumpShot = (idx: number) => {
    setShotIdx(idx)
    setShotProgress(0)
    setFinished(false)
    if (videoRef.current && videoRef.current.duration) {
      const bound = shotBounds[idx]
      videoRef.current.currentTime = (bound ? bound.start : idx / film.shots.length) * videoRef.current.duration
      if (paused) {
        setPaused(false)
        void videoRef.current.play().catch(() => undefined)
      }
    }
  }

  const handleExitSkip = () => {
    cinemaAudio.stop()
    if (onSkip) onSkip()
    else onComplete()
  }

  const particles = useMemo(
    () =>
      Array.from({ length: film.mood === 'prologue' ? 26 : 18 }, (_, i) => ({
        left: `${(i * 19 + 7) % 96}%`,
        delay: `${(i * 0.27) % 4.5}s`,
        duration: film.mood === 'prologue' ? `${0.85 + (i % 5) * 0.16}s` : `${4.5 + (i % 5) * 1.1}s`,
        size: film.mood === 'prologue' ? 1 : 4 + (i % 4) * 3,
      })),
    [film.mood],
  )

  const accentBorder = film.mood === 'finale' ? 'border-[#e6c36a]/35' : 'border-[#3fe0ee]/30'
  const accentText = film.mood === 'finale' ? 'text-[#f3dc98]' : 'text-[#7be9f5]'

  const subtitle = hasRealMp4 ? cue?.[3] : currentShot.subtitle
  const speaker = hasRealMp4 ? cue?.[2] : currentShot.speakerTag
  const english = hasRealMp4 ? cue?.[4] : currentShot.subEnglish

  const stageContent = (
    <div
      data-no-rubber="true"
      ref={fadeOverlayIn}
      className="fixed inset-0 z-[105] bg-[#04070e] text-slate-100 overflow-hidden select-none"
    >
      {/* Inline Cinema Ken Burns & Particle Keyframes */}
      <style>{`
        @keyframes cinemaKbZoomIn { 0% { transform: scale(1.0) translate3d(0,0,0); } 100% { transform: scale(1.12) translate3d(0,-1.5%,0); } }
        @keyframes cinemaKbZoomOut { 0% { transform: scale(1.13) translate3d(0,-1%,0); } 100% { transform: scale(1.01) translate3d(0,0,0); } }
        @keyframes cinemaKbPanLeft { 0% { transform: scale(1.10) translate3d(2.8%,0,0); } 100% { transform: scale(1.10) translate3d(-2.8%,0,0); } }
        @keyframes cinemaKbPanRight { 0% { transform: scale(1.10) translate3d(-2.8%,0,0); } 100% { transform: scale(1.10) translate3d(2.8%,0,0); } }
        @keyframes cinemaKbPanUp { 0% { transform: scale(1.12) translate3d(0,3.2%,0); } 100% { transform: scale(1.06) translate3d(0,-2.8%,0); } }
        @keyframes cinemaKbLookback { 0% { transform: scale(1.02) translate3d(0,1%,0); } 100% { transform: scale(1.14) translate3d(0,-1.5%,0); } }
        @keyframes cinemaRainFall { 0% { transform: translate3d(8px,-24px,0) rotate(11deg); opacity: 0; } 25% { opacity: 0.45; } 100% { transform: translate3d(-22px,260px,0) rotate(11deg); opacity: 0; } }
        @keyframes cinemaGoldFloat { 0% { transform: translate3d(0,22px,0) scale(0.8); opacity: 0; } 30% { opacity: 0.65; } 75% { opacity: 0.45; } 100% { transform: translate3d(18px,-58px,0) scale(1.25); opacity: 0; } }
        .cinema-kb-zoom-in { animation: cinemaKbZoomIn 7.2s ease-out forwards; }
        .cinema-kb-zoom-out { animation: cinemaKbZoomOut 7.2s ease-out forwards; }
        .cinema-kb-pan-left { animation: cinemaKbPanLeft 7.2s ease-in-out forwards; }
        .cinema-kb-pan-right { animation: cinemaKbPanRight 7.2s ease-in-out forwards; }
        .cinema-kb-pan-up { animation: cinemaKbPanUp 7.2s ease-in-out forwards; }
        .cinema-kb-lookback { animation: cinemaKbLookback 7.2s ease-out forwards; }
      `}</style>

      {/* Ambient Blurred Frame Glow Backdrop — Eliminates Dead Black Margins on Portrait Phones */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 scale-125 opacity-38 blur-3xl transition-all duration-1000"
        style={{
          backgroundImage: `url(${currentShot.image})`,
          backgroundSize: 'cover',
          backgroundPosition: 'center',
        }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            film.mood === 'finale'
              ? 'radial-gradient(circle at 50% 42%, rgba(230,195,106,0.16) 0%, rgba(7,10,18,0.86) 66%, rgba(4,6,12,0.96) 100%)'
              : 'radial-gradient(circle at 50% 42%, rgba(63,224,238,0.12) 0%, rgba(6,10,20,0.88) 66%, rgba(4,6,12,0.97) 100%)',
        }}
      />

      {/* Main Container (supports Portrait Ambient Theater OR One-Tap Rotated Landscape Fullscreen!) */}
      <div
        className={`film-layout z-10 flex flex-col justify-between transition-all duration-300 ${
          landscapeMode
            ? 'film-turned absolute top-1/2 left-1/2 w-[100dvh] h-[100vw] -translate-x-1/2 -translate-y-1/2 rotate-90 p-3'
            : 'relative w-full h-full max-w-2xl mx-auto px-3.5 pt-3.5 pb-4 safe-top safe-bottom'
        }`}
      >
        {/* Top Cinema Header */}
        <div className="flex items-center justify-between gap-2 shrink-0">
          <div className="min-w-0 flex-1">
            <div className={`flex items-center gap-1.5 text-[10px] font-bold tracking-[0.14em] uppercase whitespace-nowrap overflow-hidden ${accentText}`}>
              <Film className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">{film.badge}</span>
              <span className="text-slate-400 shrink-0">·</span>
              <span className="tabular-nums shrink-0">
                {String(shotIdx + 1).padStart(2, '0')} / {String(film.shots.length).padStart(2, '0')}
              </span>
            </div>
            <h2 className="text-sm md:text-base font-extrabold font-display text-white truncate">
              {film.title}
            </h2>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setMuted((m) => !m)}
              title={muted ? '开启钢琴配乐' : '静音'}
              className="h-8 w-8 rounded-full bg-white/10 hover:bg-white/20 border border-white/15 flex items-center justify-center text-slate-100 cursor-pointer transition"
            >
              {muted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
            </button>
            <button
              type="button"
              onClick={() => setCinemaScope((v) => !v)}
              title="切换 16:9 / 2.35:1 电影宽银幕比例"
              className="h-8 px-2 rounded-full bg-white/10 hover:bg-white/20 border border-white/15 text-[10px] font-mono font-bold text-slate-100 cursor-pointer transition"
            >
              {cinemaScope ? '2.35:1' : '16:9'}
            </button>
            <button
              type="button"
              onClick={() => setLandscapeMode((v) => !v)}
              title={landscapeMode ? '退出横屏全屏' : '一键横屏满屏'}
              className="h-8 px-2.5 rounded-full bg-white/10 hover:bg-white/20 border border-white/15 flex items-center gap-1 text-[11px] font-medium text-slate-100 cursor-pointer transition"
            >
              {landscapeMode ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
              <span className="hidden xs:inline">{landscapeMode ? '竖屏' : '横屏'}</span>
            </button>
            <button
              type="button"
              onClick={handleExitSkip}
              className="h-8 px-3 rounded-full bg-white/10 hover:bg-white/20 border border-white/15 flex items-center gap-1 text-[11px] font-semibold text-slate-100 cursor-pointer transition"
            >
              <SkipForward className="w-3.5 h-3.5" />
              跳过
            </button>
          </div>
        </div>

        {/* Center 16:9 Cinema Screen Frame */}
        <div className="film-screen relative my-auto w-full">
          <div
            onClick={handleTogglePlay}
            className={`relative w-full ${
              cinemaScope ? 'aspect-[21/9]' : 'aspect-video'
            } rounded-[16px] overflow-hidden border ${accentBorder} shadow-[0_24px_60px_rgba(0,0,0,0.75)] bg-black cursor-pointer transition-all duration-300`}
          >
            {hasRealMp4 ? (
              <video
                ref={videoRef}
                src={film.mp4Url}
                autoPlay
                playsInline
                muted={muted}
                onTimeUpdate={handleVideoTimeUpdate}
                onSeeked={handleVideoTimeUpdate}
                onEnded={() => { setCue(undefined); setFinished(true) }}
                onError={() => { setHasRealMp4(false); setPaused(false) }}
                className="w-full h-full object-cover"
              />
            ) : (
              <>
                {/* Crossfading 6-Shot Layered Cinema Canvas */}
                {film.shots.map((shot, idx) => {
                  const active = idx === shotIdx
                  return (
                    <div
                      key={shot.id}
                      className={`absolute inset-0 transition-opacity duration-1000 ${
                        active ? 'opacity-100 z-10' : 'opacity-0 z-0'
                      }`}
                    >
                      <img
                        src={shot.image}
                        alt={shot.title}
                        className={`w-full h-full object-cover ${
                          active && !paused ? KEN_BURNS_ANIMATION[shot.kenBurns] : ''
                        }`}
                      />
                    </div>
                  )
                })}

                {/* Atmospheric Rain / Golden Dawn Bokeh Particles Overlay */}
                <div className="pointer-events-none absolute inset-0 z-20 overflow-hidden">
                  {particles.map((p, i) =>
                    film.mood === 'prologue' ? (
                      <span
                        key={i}
                        className="absolute top-0 w-[1.5px] h-10 bg-gradient-to-b from-transparent via-cyan-100/55 to-transparent"
                        style={{
                          left: p.left,
                          animation: `cinemaRainFall ${p.duration} linear ${p.delay} infinite`,
                        }}
                      />
                    ) : (
                      <span
                        key={i}
                        className="absolute bottom-4 rounded-full bg-[#ffe8a6]/65 blur-[1.5px]"
                        style={{
                          left: p.left,
                          width: `${p.size}px`,
                          height: `${p.size}px`,
                          animation: `cinemaGoldFloat ${p.duration} ease-in-out ${p.delay} infinite`,
                        }}
                      />
                    ),
                  )}
                </div>

                {/* Real-Time Tyndall Halation & Creamy Optical Light-Leak Layer */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 z-20 mix-blend-screen"
                  style={{
                    background:
                      film.mood === 'finale'
                        ? 'radial-gradient(ellipse at 26% 18%, rgba(255,235,175,0.36) 0%, rgba(255,210,130,0.12) 45%, transparent 72%)'
                        : 'radial-gradient(ellipse at 24% 16%, rgba(196,236,255,0.24) 0%, rgba(155,215,245,0.08) 44%, transparent 70%)',
                  }}
                />

                {/* Subtle Cinema Letterbox Vignette + Top Shot Badge */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 z-20"
                  style={{
                    background:
                      'linear-gradient(180deg, rgba(4,7,14,0.42) 0%, transparent 18%, transparent 78%, rgba(4,7,14,0.68) 100%)',
                  }}
                />
              </>
            )}

            {subtitle && (
              <div className="film-caption" lang="zh-CN">
                <span>{subtitle}</span>
              </div>
            )}

            {/* Top-left Shot Code Badge inside screen */}
            <div className="pointer-events-none absolute top-2.5 left-2.5 z-30 flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-black/55 backdrop-blur-md border border-white/15 text-[10px] font-bold text-white">
              <span className={accentText}>{currentShot.shotCode}</span>
              <span className="text-slate-300">{hasRealMp4 ? film.title : currentShot.title}</span>
            </div>

            {/* Subtle MP4-ready indicator */}
            <div className="pointer-events-none absolute top-2.5 right-2.5 z-30 px-2 py-0.5 rounded-full bg-black/50 backdrop-blur-md border border-white/10 text-[9px] text-slate-300">
              {hasRealMp4 ? 'HD 实片播放' : '16:9 影院演绎'}
            </div>

            {/* Paused / Replay Center Badge */}
            {(paused || finished) && (
              <div className="absolute inset-0 z-30 bg-black/40 flex flex-col items-center justify-center gap-2">
                <div className="w-13 h-13 rounded-full bg-black/75 border border-white/35 flex items-center justify-center text-white shadow-xl">
                  {finished ? <RotateCcw className="w-5 h-5" /> : <Play className="w-5 h-5 ml-0.5" />}
                </div>
                <span className="px-3 py-0.5 rounded-full bg-black/65 border border-white/15 text-[11px] font-medium text-white">
                  {finished ? '点击重播影片' : '点击继续播放有声影院'}
                </span>
              </div>
            )}
          </div>

          {/* Weighted Chapter Timeline Scrubber Bar */}
          <div className="mt-2.5 flex items-center gap-1.5">
            {film.shots.map((shot, idx) => {
              const fill = idx < shotIdx ? 100 : idx === shotIdx ? shotProgress : 0
              return (
                <button
                  key={shot.id}
                  type="button"
                  onClick={() => handleJumpShot(idx)}
                  title={`${shot.shotCode} ${shot.title}`}
                  style={{ flex: shot.durationMs }}
                  className="group py-1.5 cursor-pointer"
                >
                  <div className="h-1.5 rounded-full bg-white/15 overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-100 ${
                        film.mood === 'finale'
                          ? 'bg-gradient-to-r from-[#c9a24a] to-[#ffe6a3]'
                          : 'bg-gradient-to-r from-[#0fb5c8] to-[#7be9f5]'
                      }`}
                      style={{ width: `${fill}%` }}
                    />
                  </div>
                </button>
              )
            })}
          </div>
        </div>

        {/* Dedicated Poetic Cinema Subtitle Stage (Zero Overlap With Faces!) */}
        <div className="shrink-0 space-y-3 pt-1">
          <div className="film-transcript flex flex-col justify-center space-y-1">
            {speaker && (
              <div className={`inline-flex items-center gap-1 text-[11px] font-bold font-display ${accentText}`}>
                <Sparkles className="w-3 h-3" />
                {speaker}
              </div>
            )}
            <p className="text-[13.5px] md:text-[15px] font-display font-semibold text-white leading-relaxed tracking-wide">
              {subtitle}
            </p>
            <p className="text-[10.5px] italic text-slate-400 leading-snug">
              {english}
            </p>
          </div>

          {/* Bottom Controls & Transition CTA */}
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={handleTogglePlay}
              className="h-9 px-3.5 rounded-[11px] bg-white/10 hover:bg-white/18 border border-white/15 text-xs font-medium text-slate-100 flex items-center gap-1.5 cursor-pointer transition"
            >
              {finished ? (
                <>
                  <RotateCcw className="w-3.5 h-3.5" />
                  重播
                </>
              ) : paused ? (
                <>
                  <Play className="w-3.5 h-3.5" />
                  继续
                </>
              ) : (
                <>
                  <Pause className="w-3.5 h-3.5" />
                  暂停
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => {
                cinemaAudio.stop()
                onComplete()
              }}
              className={`h-9 px-4 rounded-[11px] font-display text-xs font-bold flex items-center gap-1 cursor-pointer transition shadow-lg ${
                finished
                  ? film.mood === 'finale'
                    ? 'bg-gradient-to-r from-[#c9a24a] to-[#f0d17d] text-[#090d16] animate-pulse'
                    : 'order-cta animate-pulse'
                  : 'bg-white/12 hover:bg-white/20 text-white border border-white/20'
              }`}
            >
              <span>{finished ? film.endCtaLabel : '继续下一幕'}</span>
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    </div>
  )

  return typeof document !== 'undefined' ? createPortal(stageContent, document.body) : stageContent
}
