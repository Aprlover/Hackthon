import { useEffect, useState } from 'react'
import type { SpeedMode } from '../types'
import { soundEngine } from '../utils/soundEngine'

interface Props {
  totalSolved: number
  maxCombo: number
  episodeTitle: string
  speedMode: SpeedMode
  onDone: () => void
}

/**
 * 8–10s 6-Shot "Fool's Execution" 2D Animated Character Finisher.
 * Every shot animates 2D characters (Boss & Order Restorer) with kinetic camera pans,
 * slide-in cut-ins, glowing formula effects, and synchronized dialogue subtitles (zero voice).
 */
export function ExecutionFinisher({ totalSolved, maxCombo, episodeTitle, speedMode, onDone }: Props) {
  const [shot, setShot] = useState(1) // 1..6
  const [showStats, setShowStats] = useState(false)

  useEffect(() => {
    const mul = speedMode === '2x' ? 0.5 : 1.0
    const timers: number[] = []
    soundEngine.playMoveClick()
    timers.push(
      window.setTimeout(() => {
        setShot(2)
        soundEngine.playShieldClang()
      }, 1500 * mul),
    )
    timers.push(
      window.setTimeout(() => {
        setShot(3)
        soundEngine.playMoveClick()
      }, 2700 * mul),
    )
    timers.push(
      window.setTimeout(() => {
        setShot(4)
        soundEngine.playFinisherSlash()
      }, 4400 * mul),
    )
    timers.push(
      window.setTimeout(() => {
        setShot(5)
        soundEngine.playStoneShatter()
      }, 5800 * mul),
    )
    timers.push(
      window.setTimeout(() => {
        setShot(6)
        soundEngine.playFinisherSlash()
      }, 6900 * mul),
    )
    timers.push(window.setTimeout(() => setShowStats(true), 7500 * mul))
    return () => timers.forEach(clearTimeout)
  }, [speedMode])

  return (
    <div
      onClick={() => {
        if (shot >= 6 && showStats) onDone()
      }}
      className="fixed inset-0 z-50 bg-[#04060d] flex items-center justify-center overflow-hidden select-none"
    >
      {/* Top-right Skip button */}
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation()
          onDone()
        }}
        className="absolute top-4 right-4 z-40 px-3 py-1.5 rounded-full bg-slate-950/80 border border-slate-600/60 text-xs text-slate-300 hover:text-white cursor-pointer"
      >
        跳过处决演出 ⏭
      </button>

      {/* SHOT 1: Animated Axiom Hall + Tsundere Rival Panic Reaction Dialogue */}
      {shot === 1 && (
        <div className="relative w-full h-full flex items-center justify-center overflow-hidden animate-impact-shake">
          <img
            src="/assets/bg_axiom_city.jpg"
            alt="阿克西姆公理大厅"
            className="absolute inset-0 w-full h-full object-cover opacity-55 animate-ken-burns"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-[#040712] via-[#070b18]/65 to-rose-950/55" />

          <div className="relative z-10 max-w-4xl w-full px-6 flex flex-col sm:flex-row items-center justify-between gap-6">
            <div className="space-y-3 animate-dialogue-rise">
              <div className="text-xs tracking-[0.42em] text-cyan-300 uppercase">AXIOM PROTOCOL · FULL SCORE</div>
              <div className="text-3xl sm:text-5xl font-black tracking-wider text-white drop-shadow-[0_0_24px_rgba(0,229,255,0.6)]">
                公理大厅 · 秩序觉醒
              </div>
              <div className="text-sm text-amber-300">「{episodeTitle}」全题满分无伤达成</div>
              <div className="mt-4 max-w-md rounded-xl bg-[#fff0f0] border-2 border-[#141722] px-4 py-3 shadow-[0_6px_18px_rgba(0,0,0,0.6)]">
                <div className="text-sm sm:text-base text-[#c61a1a] font-black">
                  「不、不可能……所有数学陷阱都被你一字不差地拆穿了？！」
                </div>
              </div>
            </div>

            <div className="animate-jelly-in shrink-0 w-52 h-52 sm:w-64 sm:h-64 rounded-2xl border-[3px] border-amber-300/90 bg-slate-900 p-1 shadow-[0_0_45px_rgba(225,29,72,0.5)]">
              <div className="w-full h-full rounded-xl ring-2 ring-white/90 overflow-hidden animate-jelly-talk">
                <img src="/assets/rival_panic.png" alt="铁笼谬误君主" className="w-full h-full object-cover object-top" />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* SHOT 2: Slanted 2D Protagonist Glasses-Push Cut-In + Comic Bubble */}
      {shot === 2 && (
        <div className="relative w-full h-full bg-[#050814] flex items-center justify-center overflow-hidden">
          <div className="absolute inset-0 speedlines-bg opacity-80" />
          <div className="relative w-full max-w-5xl h-64 sm:h-72 -skew-y-2 border-y-4 border-amber-300 bg-gradient-to-r from-[#09152c] via-[#0d2444] to-[#081020] shadow-[0_0_60px_rgba(0,229,255,0.35)] overflow-hidden flex items-center justify-between px-6 sm:px-14">
            <div className="w-44 h-44 sm:w-56 sm:h-56 rounded-2xl border-[3px] border-cyan-300/95 bg-slate-100 p-1 shadow-[0_0_36px_rgba(0,229,255,0.55)] animate-jelly-in shrink-0">
              <div className="w-full h-full rounded-xl ring-2 ring-white/90 overflow-hidden animate-jelly-talk">
                <img src="/assets/hero_smug.png" alt="秩序修复者" className="w-full h-full object-cover object-top" />
              </div>
            </div>
            <div className="flex-1 pl-6 sm:pl-10 space-y-3 animate-dialogue-rise">
              <span className="inline-block px-3 py-0.5 bg-amber-300 text-slate-950 font-black text-xs tracking-widest -skew-x-12">
                Q.E.D. · 推导完毕
              </span>
              <div className="rounded-xl bg-[#f6f4ec] border-2 border-[#141722] px-5 py-3.5 text-lg sm:text-2xl font-black text-[#191d28] shadow-[0_6px_16px_rgba(0,0,0,0.5)]">
                「推导完毕，公理归位——准备迎接将死吧！」
              </div>
            </div>
          </div>
        </div>
      )}

      {/* SHOT 3: Animated 2D Character Opening Codex of Axioms (Ken Burns Push-In + Dialogue) */}
      {shot === 3 && (
        <div className="relative w-full h-full flex items-center justify-center bg-[#060b18] overflow-hidden">
          <img
            src="/assets/cutin_book.jpg"
            alt="翻开公理法典"
            className="absolute inset-0 w-full h-full object-cover animate-ken-burns"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-transparent to-black/45" />
          <div className="absolute bottom-8 left-1/2 -translate-x-1/2 z-20 w-[90%] max-w-2xl rounded-xl bg-black/80 border-l-4 border-cyan-400 px-5 py-3.5 backdrop-blur-md animate-dialogue-rise">
            <div className="flex items-center justify-between text-[11px] text-cyan-300 font-bold tracking-wider">
              <span>秩序修复者 · 展开《公理法典》</span>
              <span>SYMPY VERIFIED 100%</span>
            </div>
            <div className="text-base sm:text-xl font-black text-white mt-1">
              「全部命题验算共鸣——以严谨之光，瓦解铁笼谬误！」
            </div>
          </div>
        </div>
      )}

      {/* SHOT 4: Animated Dutch-Angle Raising Formula Light Blade + Dialogue */}
      {shot === 4 && (
        <div className="relative w-full h-full flex items-center justify-center bg-[#040a14] overflow-hidden">
          <img
            src="/assets/cutin_blade.jpg"
            alt="高举公式光刃"
            className="absolute inset-0 w-full h-full object-cover animate-ken-burns"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-cyan-400/10 to-black/30" />
          <div className="absolute bottom-8 left-1/2 -translate-x-1/2 z-20 w-[90%] max-w-2xl rounded-xl bg-black/80 border-l-4 border-amber-300 px-5 py-3.5 backdrop-blur-md animate-dialogue-rise">
            <div className="text-[11px] text-amber-300 font-bold tracking-widest">秩序修复者 · 公理裁决刃</div>
            <div className="text-lg sm:text-2xl font-black text-white mt-0.5">
              「以此式为刃，将死阿克西姆！」
            </div>
          </div>
        </div>
      )}

      {/* SHOT 5: Persona 5 Pop-Art Halftone Comic Impact Frame + Pure White Diagonal Slash */}
      {shot === 5 && (
        <div className="relative w-full h-full bg-[#ff3b1f] overflow-hidden flex items-center justify-center animate-impact-shake">
          <div className="absolute inset-0 halftone-bg opacity-80" />
          <div className="absolute inset-0 speedlines-bg opacity-90" />
          <div className="absolute top-0 left-0 w-1/2 h-1/2 bg-black -skew-x-12 -translate-x-16 -translate-y-12" />
          <div className="absolute bottom-0 right-0 w-1/2 h-1/2 bg-black -skew-x-12 translate-x-16 translate-y-12" />
          <div className="relative z-10 px-8 py-4 bg-black border-4 border-amber-300 -skew-x-12 shadow-[10px_10px_0_#ffffff] animate-comic-pop">
            <div className="text-4xl sm:text-6xl font-black tracking-widest text-white">
              斩 杀 · CHECKMATE!
            </div>
          </div>
          <div
            className="absolute inset-0 pointer-events-none animate-slash-sweep"
            style={{
              background:
                'linear-gradient(125deg, transparent 41%, #ffffff 48%, #00e5ff 51%, transparent 58%)',
            }}
          />
        </div>
      )}

      {/* SHOT 6: Final Animated 2D Victory Splash + Diagonal Pure-White Slash + Dialogue & Stats */}
      {shot === 6 && (
        <div className="relative w-full h-full bg-[#04060d] flex flex-col justify-between overflow-hidden">
          <img
            src="/assets/hero_checkmate.jpg"
            alt="秩序修复者完胜定格"
            className="absolute inset-0 w-full h-full object-cover opacity-80 animate-aura-breathe"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-black via-black/40 to-black/50" />

          {/* Massive diagonal pure-white light slash bisecting the hall */}
          <div
            className="absolute inset-0 pointer-events-none"
            style={{
              background:
                'linear-gradient(132deg, transparent 46.5%, rgba(0,229,255,0.45) 48.5%, #ffffff 49.7%, #ffffff 50.5%, rgba(0,229,255,0.35) 52%, transparent 54.5%)',
            }}
          />

          {/* Top Victory Closing Line */}
          <div className="relative z-20 pt-10 px-6 flex justify-center">
            <div className="rounded-xl bg-black/75 border border-cyan-400/45 px-6 py-2.5 backdrop-blur-md text-center animate-dialogue-rise">
              <div className="text-[11px] tracking-[0.35em] text-amber-300">AXIOM RESTORED · PERFECT CLEAR</div>
              <div className="text-sm sm:text-base text-cyan-100 font-semibold mt-0.5">
                秩序修复者：「公理归位，阿克西姆的秩序重新开始运转。」
              </div>
            </div>
          </div>

          {/* Bottom Slanted Finisher UI Overlays */}
          <div className="relative z-20 px-5 sm:px-10 pb-7 pt-4 bg-gradient-to-t from-black via-black/90 to-transparent flex flex-col sm:flex-row items-start sm:items-end justify-between gap-4">
            <div className="animate-plate-in bg-black border-l-4 border-amber-400 px-5 py-3 shadow-[6px_6px_0_rgba(245,158,11,0.55)]">
              <div className="flex items-center gap-2">
                <span className="px-2 py-0.5 text-xs font-black bg-amber-400 text-black">满分处决</span>
                <span className="text-xs tracking-widest text-amber-300/90">FINISHING BLOW</span>
              </div>
              <div className="text-2xl sm:text-3xl font-black text-white mt-0.5">将死 · CHECKMATE</div>
            </div>

            {showStats && (
              <div className="flex items-center gap-3 animate-comic-pop">
                <div className="px-4 py-2 rounded-lg bg-slate-950/90 border border-amber-400/40 text-center">
                  <div className="text-[11px] text-slate-400">满分题数</div>
                  <div className="text-xl font-black text-amber-400 font-mono">{totalSolved}</div>
                </div>
                <div className="px-4 py-2 rounded-lg bg-slate-950/90 border border-cyan-400/40 text-center">
                  <div className="text-[11px] text-slate-400">最高连击</div>
                  <div className="text-xl font-black text-cyan-300 font-mono">x{maxCombo}</div>
                </div>
                <div className="px-4 py-2 rounded-lg bg-slate-950/90 border border-emerald-400/40 text-center">
                  <div className="text-[11px] text-slate-400">SymPy 验算</div>
                  <div className="text-xl font-black text-emerald-400">100%</div>
                </div>
              </div>
            )}

            {showStats && (
              <button
                type="button"
                onClick={onDone}
                className="text-xs sm:text-sm tracking-widest text-slate-300 hover:text-amber-300 animate-pulse cursor-pointer"
              >
                点击任意处继续 · CLICK TO CONTINUE &gt;&gt;
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
