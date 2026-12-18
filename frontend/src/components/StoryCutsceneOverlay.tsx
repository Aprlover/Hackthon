import { ChevronRight, ShieldCheck, SkipForward, Sparkles, Swords } from 'lucide-react'
import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import type { CutsceneScript, HeroMood, RivalMood } from '../data/storyScripts'

interface Props {
  script: CutsceneScript
  onComplete: (insightWon?: boolean) => void
}

const HERO_IMG: Record<HeroMood, string> = {
  calm: '/assets/hero_calm.png',
  smug: '/assets/hero_smug.png',
  sweat: '/assets/hero_sweat.png',
  angry: '/assets/hero_angry.png',
}

const RIVAL_IMG: Record<RivalMood, string> = {
  smug: '/assets/rival_smug.png',
  angry: '/assets/rival_angry.png',
  panic: '/assets/rival_panic.png',
  defeat: '/assets/rival_defeat.png',
}

export function StoryCutsceneOverlay({ script, onComplete }: Props) {
  const [stepIdx, setStepIdx] = useState(0)
  const [typedLen, setTypedLen] = useState(0)
  const [chosenIdx, setChosenIdx] = useState<number | null>(null)

  const inChoicePhase = stepIdx >= script.lines.length && Boolean(script.choice)
  const currentLine = script.lines[Math.min(stepIdx, script.lines.length - 1)]
  const chosenOption = chosenIdx !== null && script.choice ? script.choice.options[chosenIdx] : null

  const activeText = inChoicePhase
    ? chosenOption
      ? chosenOption.replyText
      : script.choice?.prompt || ''
    : currentLine?.text || ''

  useEffect(() => {
    setTypedLen(0)
    if (!activeText) return
    const timer = window.setInterval(() => {
      setTypedLen((prev) => {
        if (prev >= activeText.length) {
          window.clearInterval(timer)
          return activeText.length
        }
        return prev + 2
      })
    }, 22)
    return () => window.clearInterval(timer)
  }, [activeText, stepIdx, chosenIdx])

  const heroMood: HeroMood = chosenOption
    ? chosenOption.replyMood
    : currentLine?.speaker === 'hero'
      ? (currentLine.mood as HeroMood)
      : 'calm'

  const rivalMood: RivalMood =
    chosenOption && chosenOption.isInsight
      ? 'panic'
      : currentLine?.speaker === 'rival'
        ? (currentLine.mood as RivalMood)
        : script.isWorldBoss
          ? 'angry'
          : 'smug'

  const heroSpeaking = inChoicePhase || currentLine?.speaker === 'hero'
  const rivalSpeaking = !inChoicePhase && currentLine?.speaker === 'rival'

  const handleAdvance = () => {
    if (typedLen < activeText.length) {
      setTypedLen(activeText.length)
      return
    }
    if (!inChoicePhase) {
      if (stepIdx < script.lines.length - 1) {
        setStepIdx((i) => i + 1)
      } else if (script.choice) {
        setStepIdx(script.lines.length)
      } else {
        onComplete(false)
      }
      return
    }
    if (chosenOption) {
      onComplete(chosenOption.isInsight)
    }
  }

  const node = (
    <div
      data-no-rubber="true"
      className="fixed inset-0 z-[96] bg-[#070a14]/92 backdrop-blur-md flex items-center justify-center p-3 md:p-6 safe-top safe-bottom"
    >
      <div className="w-full max-w-2xl rounded-[22px] overflow-hidden border border-white/15 bg-[#0d1224] text-slate-100 shadow-2xl flex flex-col max-h-[90dvh]">
        {/* Atmospheric Banner Header */}
        <div
          className="relative px-4 py-3.5 md:px-5 border-b border-cyan-300/20 flex items-start justify-between gap-3"
          style={{
            background: script.isWorldBoss
              ? 'linear-gradient(135deg, rgba(217,68,58,0.34) 0%, rgba(15,181,200,0.22) 100%)'
              : 'linear-gradient(135deg, rgba(15,181,200,0.28) 0%, rgba(7,12,24,0.92) 60%, rgba(217,68,58,0.22) 100%)',
          }}
        >
          <div className="min-w-0 space-y-1">
            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-black/40 text-[#e6c36a] border border-[#e6c36a]/40">
              {script.isWorldBoss ? <Swords className="w-3.5 h-3.5" /> : <Sparkles className="w-3.5 h-3.5" />}
              {script.badge}
            </div>
            <h2 className="text-base md:text-lg font-extrabold font-display tracking-tight text-white truncate">
              {script.title}
            </h2>
            <p className="text-[11px] text-slate-300 leading-snug line-clamp-2">{script.subtitle}</p>
          </div>
          <button
            type="button"
            onClick={() => onComplete(false)}
            className="h-8 px-3 rounded-[9px] bg-white/10 hover:bg-white/20 text-xs font-medium text-slate-200 flex items-center gap-1 cursor-pointer shrink-0 transition"
          >
            <SkipForward className="w-3.5 h-3.5" />
            跳过
          </button>
        </div>

        {/* Teacher Directive Strip (World Boss Raid Only) */}
        {script.teacherDirective && (
          <div className="px-4 py-2 bg-amber-500/15 border-b border-amber-400/20 text-[11px] text-amber-100 flex items-center gap-2">
            <ShieldCheck className="w-3.5 h-3.5 text-amber-300 shrink-0" />
            <span className="truncate">
              <strong>教师作战指令：</strong>
              {script.teacherDirective}
            </span>
          </div>
        )}

        {/* Dual-Portrait Same-Horizon VS Stage (Order Cyan Left vs Molten Crimson Right) */}
        <div
          className="relative px-4 pt-5 pb-3.5 flex items-end justify-between gap-3 overflow-hidden"
          style={{
            backgroundImage:
              'linear-gradient(90deg, rgba(15,181,200,0.22) 0%, rgba(6,10,18,0.68) 48%, rgba(217,68,58,0.24) 100%), linear-gradient(to bottom, rgba(7,11,22,0.45), rgba(7,11,22,0.96)), url(/assets/bg_axiom_city.jpg)',
            backgroundSize: 'cover',
            backgroundPosition: 'center',
          }}
        >
          {/* Diagonal Order vs Corruption Clash Line */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 left-1/2 w-[2px] -translate-x-1/2 rotate-[12deg] bg-gradient-to-b from-[#3fe0ee] via-white to-[#ff5a4e] opacity-60 shadow-[0_0_16px_rgba(63,224,238,0.8)]"
          />

          {/* Left: Protagonist 汐 */}
          <div
            className={`relative z-10 flex flex-col items-center gap-1.5 transition-all duration-300 ${
              heroSpeaking ? 'scale-105 opacity-100' : 'scale-95 opacity-60'
            }`}
          >
            <div className="w-24 h-24 md:w-28 md:h-28 rounded-2xl overflow-hidden border-2 border-[#3fe0ee] shadow-[0_0_22px_rgba(63,224,238,0.45)] bg-slate-900/70">
              <img src={HERO_IMG[heroMood]} alt="汐 · 秩序校准师" className="w-full h-full object-cover object-top" />
            </div>
            <span className="px-2.5 py-0.5 rounded-full bg-[#0a8a9c]/90 border border-[#3fe0ee]/50 text-[10px] font-bold font-display text-white">
              汐 · 秩序校准师
            </span>
          </div>

          {/* Center VS Clash Emblem */}
          <div className="relative z-10 pb-9 text-center">
            <div className="text-[9px] uppercase tracking-[0.26em] text-[#e6c36a] font-bold">AXIOM DUEL</div>
            <div className="text-2xl font-black italic font-display text-white drop-shadow-[0_0_12px_rgba(63,224,238,0.75)]">
              VS
            </div>
          </div>

          {/* Right: Boss / Rival */}
          <div
            className={`relative z-10 flex flex-col items-center gap-1.5 transition-all duration-300 ${
              rivalSpeaking ? 'scale-105 opacity-100' : 'scale-95 opacity-60'
            }`}
          >
            <div className="w-24 h-24 md:w-28 md:h-28 rounded-2xl overflow-hidden border-2 border-[#ff5a4e] shadow-[0_0_22px_rgba(255,90,78,0.45)] bg-slate-900/70">
              <img src={RIVAL_IMG[rivalMood]} alt="黑棋首领" className="w-full h-full object-cover object-top" />
            </div>
            <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold font-display text-white max-w-[130px] truncate bg-[#7f1d1d]/90 border border-[#ff5a4e]/60">
              {script.isWorldBoss ? '世界 Boss' : script.lines[0]?.speakerName || '黑棋守护者'}
            </span>
          </div>
        </div>

        {/* Visual Novel Dialogue Box & Optional 2-Choice Intuition Branch */}
        <div className="p-4 md:p-5 bg-[#060a14] border-t border-cyan-300/15 space-y-3 overflow-y-auto">
          <div
            onClick={inChoicePhase && !chosenOption ? undefined : handleAdvance}
            className={`rounded-[14px] bg-white/6 border border-cyan-300/20 p-3.5 space-y-1.5 ${
              inChoicePhase && !chosenOption ? '' : 'cursor-pointer hover:bg-white/10 transition'
            }`}
          >
            <div className="flex items-center justify-between text-[11px]">
              <span className="font-bold font-display text-[#3fe0ee]">
                {inChoicePhase ? '汐 · 战前直觉抉择' : currentLine?.speakerName}
              </span>
              {!inChoicePhase && (
                <span className="text-slate-400 tabular-nums">
                  {stepIdx + 1} / {script.lines.length}
                </span>
              )}
            </div>
            <p className="text-xs md:text-sm text-slate-100 leading-relaxed min-h-[42px]">
              {activeText.slice(0, typedLen)}
              {typedLen < activeText.length && <span className="inline-block w-1.5 h-3.5 bg-[#3fe0ee] ml-0.5 animate-pulse" />}
            </p>
            {chosenOption && (
              <div
                className={`mt-2 px-2.5 py-1 rounded-[7px] text-[11px] font-semibold inline-flex items-center gap-1.5 ${
                  chosenOption.isInsight
                    ? 'bg-[#0fb5c8]/20 text-[#3fe0ee] border border-[#3fe0ee]/30'
                    : 'bg-[#e6c36a]/20 text-[#f3e2b0] border border-[#e6c36a]/30'
                }`}
              >
                <Sparkles className="w-3.5 h-3.5" />
                {chosenOption.buffText}
              </div>
            )}
          </div>

          {/* 2-Choice Mathematical Intuition Codex Cards */}
          {inChoicePhase && script.choice && !chosenOption ? (
            <div className="grid grid-cols-1 gap-2">
              {script.choice.options.map((opt, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => setChosenIdx(idx)}
                  className="w-full text-left px-3.5 py-2.5 rounded-[11px] bg-white/6 hover:bg-[#0fb5c8]/20 border border-cyan-300/20 hover:border-[#3fe0ee] text-xs font-medium text-slate-100 transition cursor-pointer flex items-center justify-between gap-2"
                >
                  <span>
                    <strong className="text-[#3fe0ee] font-display mr-1.5">{idx === 0 ? 'Ⅰ.' : 'Ⅱ.'}</strong>
                    {opt.label}
                  </span>
                  <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                </button>
              ))}
            </div>
          ) : (
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] text-slate-400">
                {chosenOption ? '秩序法阵就绪，点击展开 3D 棋盘' : '点击对话框或右侧按钮继续'}
              </span>
              <button
                type="button"
                onClick={handleAdvance}
                className="h-9 px-4 rounded-[10px] order-cta font-display text-xs font-bold flex items-center gap-1 cursor-pointer"
              >
                {chosenOption ? (
                  <>
                    <Swords className="w-3.5 h-3.5" />
                    迎战 · 展开棋盘
                  </>
                ) : (
                  <>
                    继续
                    <ChevronRight className="w-3.5 h-3.5" />
                  </>
                )}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  )

  return typeof document !== 'undefined' ? createPortal(node, document.body) : node
}
