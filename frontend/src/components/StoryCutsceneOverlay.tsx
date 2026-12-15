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
          className="relative px-4 py-3.5 md:px-5 border-b border-white/10 flex items-start justify-between gap-3"
          style={{
            background: script.isWorldBoss
              ? 'linear-gradient(135deg, rgba(190,24,93,0.38) 0%, rgba(91,70,245,0.34) 100%)'
              : 'linear-gradient(135deg, rgba(67,56,202,0.42) 0%, rgba(15,23,42,0.85) 100%)',
          }}
        >
          <div className="min-w-0 space-y-1">
            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-white/12 text-amber-200 border border-white/15">
              {script.isWorldBoss ? <Swords className="w-3.5 h-3.5" /> : <Sparkles className="w-3.5 h-3.5" />}
              {script.badge}
            </div>
            <h2 className="text-base md:text-lg font-extrabold tracking-tight text-white truncate">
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

        {/* Dual-Portrait Stage */}
        <div
          className="relative px-4 pt-5 pb-3 flex items-end justify-between gap-4 overflow-hidden"
          style={{
            backgroundImage: 'linear-gradient(to bottom, rgba(13,18,36,0.45), rgba(13,18,36,0.95)), url(/assets/bg_axiom_city.jpg)',
            backgroundSize: 'cover',
            backgroundPosition: 'center',
          }}
        >
          {/* Left: Protagonist */}
          <div
            className={`flex flex-col items-center gap-1.5 transition-all duration-300 ${
              heroSpeaking ? 'scale-105 opacity-100' : 'scale-95 opacity-55'
            }`}
          >
            <div className="w-24 h-24 md:w-28 md:h-28 rounded-2xl overflow-hidden border-2 border-indigo-400/80 shadow-lg bg-slate-900/70">
              <img src={HERO_IMG[heroMood]} alt="零音" className="w-full h-full object-cover object-top" />
            </div>
            <span className="px-2 py-0.5 rounded-full bg-indigo-500/80 text-[10px] font-bold text-white">
              零音 · 秩序修复者
            </span>
          </div>

          {/* Center VS Emblem */}
          <div className="pb-10 text-center">
            <div className="text-[10px] uppercase tracking-[0.25em] text-amber-300/80 font-bold">AXIOM</div>
            <div className="text-lg font-black italic text-white/90">VS</div>
          </div>

          {/* Right: Boss / Rival */}
          <div
            className={`flex flex-col items-center gap-1.5 transition-all duration-300 ${
              rivalSpeaking ? 'scale-105 opacity-100' : 'scale-95 opacity-55'
            }`}
          >
            <div
              className={`w-24 h-24 md:w-28 md:h-28 rounded-2xl overflow-hidden border-2 shadow-lg bg-slate-900/70 ${
                script.isWorldBoss ? 'border-rose-400/90' : 'border-amber-400/80'
              }`}
            >
              <img src={RIVAL_IMG[rivalMood]} alt="黑棋首领" className="w-full h-full object-cover object-top" />
            </div>
            <span
              className={`px-2 py-0.5 rounded-full text-[10px] font-bold text-white max-w-[130px] truncate ${
                script.isWorldBoss ? 'bg-rose-600/90' : 'bg-slate-800/90 border border-amber-400/40'
              }`}
            >
              {script.isWorldBoss ? '世界 Boss' : script.lines[0]?.speakerName || '黑棋守护者'}
            </span>
          </div>
        </div>

        {/* Visual Novel Dialogue Box & Optional 2-Choice Intuition Branch */}
        <div className="p-4 md:p-5 bg-[#0b1020] border-t border-white/10 space-y-3 overflow-y-auto">
          <div
            onClick={inChoicePhase && !chosenOption ? undefined : handleAdvance}
            className={`rounded-[14px] bg-white/6 border border-white/12 p-3.5 space-y-1.5 ${
              inChoicePhase && !chosenOption ? '' : 'cursor-pointer hover:bg-white/10 transition'
            }`}
          >
            <div className="flex items-center justify-between text-[11px]">
              <span className="font-bold text-indigo-300">
                {inChoicePhase ? '零音 · 战前直觉抉择' : currentLine?.speakerName}
              </span>
              {!inChoicePhase && (
                <span className="text-slate-400 tabular-nums">
                  {stepIdx + 1} / {script.lines.length}
                </span>
              )}
            </div>
            <p className="text-xs md:text-sm text-slate-100 leading-relaxed min-h-[42px]">
              {activeText.slice(0, typedLen)}
              {typedLen < activeText.length && <span className="inline-block w-1.5 h-3.5 bg-indigo-400 ml-0.5 animate-pulse" />}
            </p>
            {chosenOption && (
              <div
                className={`mt-2 px-2.5 py-1 rounded-[7px] text-[11px] font-semibold inline-flex items-center gap-1.5 ${
                  chosenOption.isInsight ? 'bg-emerald-500/20 text-emerald-300' : 'bg-amber-500/20 text-amber-200'
                }`}
              >
                <Sparkles className="w-3.5 h-3.5" />
                {chosenOption.buffText}
              </div>
            )}
          </div>

          {/* 2-Choice Mathematical Intuition Branch */}
          {inChoicePhase && script.choice && !chosenOption ? (
            <div className="grid grid-cols-1 gap-2">
              {script.choice.options.map((opt, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => setChosenIdx(idx)}
                  className="w-full text-left px-3.5 py-2.5 rounded-[11px] bg-white/8 hover:bg-indigo-500/25 border border-white/15 hover:border-indigo-400/70 text-xs font-medium text-slate-100 transition cursor-pointer flex items-center justify-between gap-2"
                >
                  <span>
                    <strong className="text-indigo-300 mr-1.5">{idx === 0 ? 'A.' : 'B.'}</strong>
                    {opt.label}
                  </span>
                  <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                </button>
              ))}
            </div>
          ) : (
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] text-slate-400">
                {chosenOption ? '准备进入 3D 阿克西姆棋盘决战' : '点击对话框或右侧按钮继续'}
              </span>
              <button
                type="button"
                onClick={handleAdvance}
                className="h-9 px-4 rounded-[10px] bg-indigo-500 hover:bg-indigo-600 text-white text-xs font-bold flex items-center gap-1 cursor-pointer transition"
              >
                {chosenOption ? (
                  <>
                    <Swords className="w-3.5 h-3.5" />
                    立即出战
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
