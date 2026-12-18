import { useEffect, useState } from 'react'
import type { SpeedMode } from '../types'
import { useAppTheme } from '../utils/theme'

export type HeroMood = 'calm' | 'sweat' | 'angry' | 'smug'
export type RivalMood = 'smug' | 'panic' | 'angry' | 'defeat'

export interface InGameDialogueData {
  heroMood: HeroMood
  heroLine: string
  heroUrgent?: boolean
  rivalMood: RivalMood
  rivalLine: string
  rivalUrgent?: boolean
  dialogueKey: string
}

const HERO_IMG: Record<HeroMood, string> = {
  calm: '/assets/vn/xi_calm.png',
  sweat: '/assets/vn/xi_surprised.png',
  angry: '/assets/vn/xi_focused.png',
  smug: '/assets/vn/xi_warm.png',
}

const RIVAL_IMG: Record<RivalMood, string> = {
  smug: '/assets/rival_smug.png',
  panic: '/assets/rival_panic.png',
  angry: '/assets/rival_angry.png',
  defeat: '/assets/rival_defeat.png',
}

interface BubbleSpeakerProps {
  side: 'left' | 'right'
  role: 'hero' | 'rival'
  mood: HeroMood | RivalMood
  text: string
  urgent?: boolean
  speedMode: SpeedMode
  activePulseKey: string
}

function EmotionBadge({ role, mood, isLeft }: { role: 'hero' | 'rival'; mood: HeroMood | RivalMood; isLeft: boolean }) {
  const posClass = isLeft ? '-bottom-2 -right-2' : '-bottom-2 -left-2'
  if ((role === 'hero' && mood === 'angry') || (role === 'rival' && mood === 'angry')) {
    return (
      <span
        className={`absolute ${posClass} z-30 w-7 h-7 rounded-full bg-white border-2 border-rose-500 shadow-lg flex items-center justify-center animate-emotion-bob`}
        aria-hidden="true"
      >
        <svg width="16" height="16" viewBox="0 0 20 20">
          <path
            d="M2 8 Q7 7 8 2 M18 8 Q13 7 12 2 M2 12 Q7 13 8 18 M18 12 Q13 13 12 18"
            fill="none"
            stroke="#e11d48"
            strokeWidth="2.8"
            strokeLinecap="round"
          />
        </svg>
      </span>
    )
  }
  if ((role === 'hero' && mood === 'sweat') || (role === 'rival' && (mood === 'panic' || mood === 'defeat'))) {
    return (
      <span
        className={`absolute ${posClass} z-30 w-7 h-7 rounded-full bg-white border-2 border-sky-400 shadow-lg flex items-center justify-center animate-emotion-bob`}
        aria-hidden="true"
      >
        <svg width="15" height="15" viewBox="0 0 20 20">
          <path
            d="M10 2 C10 2, 16 10, 16 13.2 C16 16.4, 13.3 18.5, 10 18.5 C6.7 18.5, 4 16.4, 4 13.2 C4 10, 10 2, 10 2 Z"
            fill="#38bdf8"
            stroke="#0284c7"
            strokeWidth="1.6"
          />
          <circle cx="8" cy="12.5" r="1.5" fill="#ffffff" />
        </svg>
      </span>
    )
  }
  if (role === 'hero' && mood === 'smug') {
    return (
      <span
        className={`absolute ${posClass} z-30 w-7 h-7 rounded-full bg-slate-950 border-2 border-amber-300 shadow-lg flex items-center justify-center animate-emotion-bob`}
        aria-hidden="true"
      >
        <svg width="16" height="16" viewBox="0 0 20 20">
          <path d="M10 1.5 L12.2 7.8 L18.5 10 L12.2 12.2 L10 18.5 L7.8 12.2 L1.5 10 L7.8 7.8 Z" fill="#fde047" />
        </svg>
      </span>
    )
  }
  return null
}

/**
 * Ultra-Q弹 (Squash-and-Stretch Jelly Spring) In-Game Anime Dialogue Speaker Card:
 * - Real high-res watermark-free anime portraits (ZERO crude hand-coded SVGs!)
 * - Elastic rubbery jelly bounce on new dialogue + rhythmic Q弹 talking squish-hop while typewriter runs
 * - Interactive click-to-squish jelly feedback + floating animated emotion stickers (💢 / 💧 / ✨)
 * - Pastel-rimmed rounded card + corner star sticker + pill-rounded cream/sakura speech bubble
 */
function ComicSpeakerCard({
  side,
  role,
  mood,
  text,
  urgent = false,
  speedMode,
  activePulseKey,
}: BubbleSpeakerProps) {
  const [displayed, setDisplayed] = useState('')
  const [isTalking, setIsTalking] = useState(false)
  const [pokeNonce, setPokeNonce] = useState(0)

  useEffect(() => {
    if (!text) {
      setDisplayed('')
      setIsTalking(false)
      return
    }
    if (speedMode === 'skip') {
      setDisplayed(text)
      setIsTalking(false)
      return
    }
    setDisplayed('')
    setIsTalking(true)
    let idx = 0
    const intervalMs = speedMode === '2x' ? 14 : 28
    const timer = window.setInterval(() => {
      idx += 1
      setDisplayed(text.slice(0, idx))
      if (idx >= text.length) {
        setIsTalking(false)
        clearInterval(timer)
      }
    }, intervalMs)
    return () => {
      clearInterval(timer)
      setIsTalking(false)
    }
  }, [text, speedMode])

  const { theme } = useAppTheme()
  const isDark = theme === 'dark'
  const isLeft = side === 'left'
  const imgSrc = role === 'hero' ? HERO_IMG[mood as HeroMood] : RIVAL_IMG[mood as RivalMood]
  const bubbleBg = isDark
    ? urgent
      ? 'rgba(42, 16, 26, 0.94)'
      : 'rgba(19, 22, 34, 0.92)'
    : urgent
      ? '#fff0f4'
      : '#fdfcff'
  const bubbleBorder = urgent ? '#e11d48' : isLeft ? (isDark ? 'rgba(56, 189, 248, 0.65)' : '#38bdf8') : isDark ? 'rgba(167, 139, 250, 0.6)' : '#8b79ad'
  const bubbleTextColor = isDark ? (urgent ? '#fecdd3' : '#f1f5f9') : urgent ? '#c21b46' : '#1e2438'

  return (
    <div
      className={`flex items-start gap-1.5 ${isLeft ? 'flex-row justify-start' : 'flex-row-reverse justify-start'}`}
    >
      {/* Ultra-Q弹 Rounded Anime Portrait Card (clickable for instant jelly bounce!) */}
      <button
        type="button"
        key={`${activePulseKey}-${pokeNonce}`}
        onClick={() => setPokeNonce((n) => n + 1)}
        title={isLeft ? '戳一戳秩序修复者（Q弹互动）' : '戳一戳铁笼谬误君主'}
        className={`pointer-events-auto cursor-pointer relative shrink-0 w-[56px] h-[56px] sm:w-[96px] sm:h-[96px] rounded-[13px] sm:rounded-[16px] border-2 sm:border-[2.5px] p-[2px] sm:p-[2.5px] shadow-[0_8px_22px_rgba(6,10,24,0.75)] transition-transform active:scale-x-110 active:scale-y-90 animate-jelly-in ${
          isLeft
            ? 'border-cyan-300/95 bg-gradient-to-b from-cyan-50 to-slate-100'
            : 'border-amber-300/90 bg-gradient-to-b from-slate-800 to-slate-950'
        }`}
      >
        {/* Inner rhythmic Q弹 talk-hop / idle-breathe layer */}
        <div
          className={`w-full h-full rounded-[12px] ring-2 ring-white/90 overflow-hidden ${
            isTalking ? 'animate-jelly-talk' : 'animate-jelly-idle'
          }`}
        >
          <img
            src={imgSrc}
            alt={isLeft ? '秩序修复者' : '铁笼谬误君主'}
            className="w-full h-full object-cover object-top select-none pointer-events-none"
          />
        </div>

        {/* Playfully Wiggling Corner Star Sticker */}
        <svg
          width="22"
          height="22"
          viewBox="0 0 24 24"
          className={`absolute -top-2.5 z-20 drop-shadow-[0_2px_5px_rgba(0,0,0,0.45)] animate-star-wiggle ${
            isLeft ? '-right-2.5' : '-left-2.5'
          }`}
          aria-hidden="true"
        >
          <polygon
            points="12,2 15.1,8.3 22,9.3 17,14.2 18.2,21 12,17.7 5.8,21 7,14.2 2,9.3 8.9,8.3"
            fill={isLeft ? '#fde047' : '#fb7185'}
            stroke={isLeft ? '#8f7230' : '#7f1d44'}
            strokeWidth="1.6"
            strokeLinejoin="round"
          />
        </svg>

        {/* Animated Emotion Sticker Badge (for Rival portrait; Hero already has hand-drawn 💢/💧/✨ inside her art!) */}
        {role === 'rival' && <EmotionBadge role={role} mood={mood} isLeft={isLeft} />}
      </button>

      {/* Elastic Pill-Rounded Speech Bubble springing from the portrait tail */}
      <div
        key={`bubble-${activePulseKey}`}
        className={`relative mt-1.5 flex items-center ${
          isLeft ? 'flex-row animate-bubble-pop-left' : 'flex-row-reverse animate-bubble-pop-right'
        }`}
      >
        <svg
          width="11"
          height="14"
          viewBox="0 0 11 14"
          className={`shrink-0 z-10 ${isLeft ? '-mr-[2px]' : '-ml-[2px] rotate-180'}`}
          aria-hidden="true"
        >
          <polygon points="0,7 11,1.5 11,12.5" fill={bubbleBorder} />
          <polygon points="3.2,7 11,3.3 11,10.7" fill={bubbleBg} />
        </svg>
        <div
          style={{ backgroundColor: bubbleBg, borderColor: bubbleBorder, color: bubbleTextColor }}
          className="relative max-w-[205px] sm:max-w-[295px] min-h-[34px] sm:min-h-[42px] px-2.5 sm:px-3.5 py-1.5 sm:py-2 rounded-[14px] sm:rounded-[18px] border-2 shadow-[0_6px_18px_rgba(8,10,26,0.58)] flex items-center"
        >
          <p className="text-[11px] sm:text-[13px] font-extrabold leading-snug tracking-tight break-words">
            {displayed}
            {displayed.length < text.length && (
              <span className="inline-block w-[2px] h-[12px] ml-0.5 align-middle bg-current animate-pulse" />
            )}
          </p>
        </div>
      </div>
    </div>
  )
}

interface AnimeDialogueBoxProps extends InGameDialogueData {
  speedMode: SpeedMode
}

export function AnimeDialogueBox({
  heroMood,
  heroLine,
  heroUrgent = false,
  rivalMood,
  rivalLine,
  rivalUrgent = false,
  speedMode,
  dialogueKey,
}: AnimeDialogueBoxProps) {
  // On mobile portrait (<640px), show one compact bottom speaker at a time with a mini avatar toggle
  // so 80%+ of the 3D chessboard stays unobstructed; desktop keeps full dual staggered dialogue!
  const [mobileFocus, setMobileFocus] = useState<'hero' | 'rival'>('hero')

  useEffect(() => {
    setMobileFocus(rivalUrgent && !heroUrgent ? 'rival' : 'hero')
  }, [dialogueKey, heroUrgent, rivalUrgent])

  return (
    <>
      {/* Mobile Portrait Compact Dock (<640px): single speaker + mini switch pill at bottom */}
      <div className="pointer-events-none absolute inset-x-2 bottom-7 z-10 flex sm:hidden items-end justify-between gap-2">
        {mobileFocus === 'hero' ? (
          <>
            <ComicSpeakerCard
              side="left"
              role="hero"
              mood={heroMood}
              text={heroLine}
              urgent={heroUrgent}
              speedMode={speedMode}
              activePulseKey={`m-hero-${heroMood}-${dialogueKey}`}
            />
            <button
              type="button"
              onClick={() => setMobileFocus('rival')}
              title="切换查看黑棋台词"
              className="pointer-events-auto cursor-pointer shrink-0 w-10 h-10 rounded-xl border-2 border-amber-300/85 bg-slate-900 p-0.5 shadow-lg overflow-hidden opacity-90 active:scale-95"
            >
              <img src={RIVAL_IMG[rivalMood]} alt="黑棋" className="w-full h-full object-cover object-top rounded-lg" />
            </button>
          </>
        ) : (
          <>
            <button
              type="button"
              onClick={() => setMobileFocus('hero')}
              title="切换查看主角台词"
              className="pointer-events-auto cursor-pointer shrink-0 w-10 h-10 rounded-xl border-2 border-cyan-300/90 bg-cyan-50 p-0.5 shadow-lg overflow-hidden opacity-90 active:scale-95"
            >
              <img src={HERO_IMG[heroMood]} alt="主角" className="w-full h-full object-cover object-top rounded-lg" />
            </button>
            <ComicSpeakerCard
              side="right"
              role="rival"
              mood={rivalMood}
              text={rivalLine}
              urgent={rivalUrgent}
              speedMode={speedMode}
              activePulseKey={`m-rival-${rivalMood}-${dialogueKey}`}
            />
          </>
        )}
      </div>

      {/* Desktop / Tablet (>=640px): Full Staggered Dual-Speaker Comic Dialogue */}
      <div className="pointer-events-none hidden sm:flex absolute inset-x-3 bottom-8 z-10 flex-row items-end justify-between gap-2.5">
        {/* Left Speaker: Silver-Cyan Anime Girl Protagonist (staggered slightly higher) */}
        <div className="mb-4">
          <ComicSpeakerCard
            side="left"
            role="hero"
            mood={heroMood}
            text={heroLine}
            urgent={heroUrgent}
            speedMode={speedMode}
            activePulseKey={`hero-${heroMood}-${dialogueKey}`}
          />
        </div>

        {/* Right Speaker: Cel-Shaded Iron Cage Sovereign (staggered lower-right) */}
        <div className="flex justify-end">
          <ComicSpeakerCard
            side="right"
            role="rival"
            mood={rivalMood}
            text={rivalLine}
            urgent={rivalUrgent}
            speedMode={speedMode}
            activePulseKey={`rival-${rivalMood}-${dialogueKey}`}
          />
        </div>
      </div>
    </>
  )
}
