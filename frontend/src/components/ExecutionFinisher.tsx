import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { animate, stagger } from 'animejs'
import { ArrowRight, RotateCcw, SkipForward, Volume2, VolumeX } from 'lucide-react'
import type { SpeedMode } from '../types'
import { fadeOverlayIn, prefersReducedMotion } from '../utils/animeMotion'
import { useBackHandler } from '../utils/backNavigation'
import { soundEngine } from '../utils/soundEngine'
import { drawFinisherFx, REVEAL_AT } from '../utils/finisherFx'
import './ExecutionFinisher.css'

interface Props {
  totalSolved: number
  totalProblems: number
  maxCombo: number
  episodeTitle: string
  mistakes: number
  preview?: boolean
  speedMode: SpeedMode
  onDone: () => void
}

const film = '/assets/third-stroke.mp4'
const still = '/assets/third-stroke-end.jpg'

function Report({ result, onReplay }: { result: Props; onReplay: () => void }) {
  const panel = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!panel.current || prefersReducedMotion()) return
    const motion = animate(panel.current.querySelectorAll('[data-rise]'), {
      y: [16, 0], opacity: [0, 1], duration: 390, delay: stagger(56), ease: 'outCubic',
    })
    return () => { motion.revert() }
  }, [])

  const stats = [
    ['解题进度', result.totalSolved + '/' + result.totalProblems],
    ['最高连击', '×' + result.maxCombo],
    ['答错次数', result.mistakes],
  ]
  return (
    <div className="stroke-report" ref={panel}>
      <header data-rise>
        <span>{result.preview ? '战斗演示' : '关卡结算'}</span>
        <h2>{result.preview ? '第三笔' : '裂隙已修复'}</h2>
        <p>{result.episodeTitle}</p>
      </header>
      <dl>
        {stats.map(([label, value]) => (
          <div data-rise key={label}><dt>{label}</dt><dd>{value}</dd></div>
        ))}
      </dl>
      <div data-rise className="flex gap-2">
        <button type="button" onClick={onReplay} aria-label="重播第三笔"><RotateCcw size={17}/>重播</button>
        <button type="button" className="stroke-continue" onClick={result.onDone}>
          {result.preview ? '返回对局' : '继续'} <ArrowRight size={16}/>
        </button>
      </div>
    </div>
  )
}

export function ExecutionFinisher(props: Props) {
  const video = useRef<HTMLVideoElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const [muted, setMuted] = useState(() => soundEngine.isMuted())
  const [report, setReport] = useState(false)
  const [stopped, setStopped] = useState(() => props.speedMode === 'skip' || prefersReducedMotion())
  const [replay, setReplay] = useState(0)
  const showing = stopped || report

  useBackHandler(true, () => {
    if (showing) props.onDone()
    else setStopped(true)
    return true
  })

  useEffect(() => {
    const v = video.current
    if (!v || stopped) return
    const ctx = prefersReducedMotion() ? null : canvas.current?.getContext('2d')
    let active = true
    let lastTime = -1
    let lastProgress = performance.now()
    let raf = 0
    const tick = (now: number) => {
      if (document.hidden) lastProgress = now
      if (v.currentTime !== lastTime) {
        lastTime = v.currentTime
        lastProgress = now
        if (ctx) drawFinisherFx(ctx, lastTime)
        if (lastTime >= REVEAL_AT) setReport(true)
      } else if (now - lastProgress > 5000 && !document.hidden) {
        setStopped(true)
        return
      }
      if (!v.ended) raf = requestAnimationFrame(tick)
    }
    v.playbackRate = props.speedMode === '2x' ? 1.5 : 1
    v.play().catch(async () => {
      if (!active) return
      // Some WebViews block sound after the board's capture animation.
      v.muted = true
      setMuted(true)
      try { await v.play() } catch { if (active) setStopped(true) }
    })
    raf = requestAnimationFrame(tick)
    return () => {
      active = false
      cancelAnimationFrame(raf)
      v.pause()
    }
  }, [props.speedMode, replay, stopped])

  return createPortal(
    <div className="stroke-screen force-dark" role="dialog" aria-modal="true" aria-label="第三笔" ref={fadeOverlayIn}>
      <div className="stroke-window">
        <div className="stroke-plane">
          {stopped ? <img src={still} alt="汐合上典籍，回眸微笑"/> : (
            <>
              <video key={replay} ref={video} src={film} playsInline preload="auto" muted={muted}
                onError={() => setStopped(true)} onEnded={() => setReport(true)} />
              <canvas ref={canvas} width="480" height="848" aria-hidden="true" />
            </>
          )}
        </div>
      </div>
      {!showing && (
        <div className="stroke-controls">
          <button type="button" aria-label={muted ? '开启声音' : '静音'} onClick={() => setMuted(!muted)}>
            {muted ? <VolumeX size={17}/> : <Volume2 size={17}/>}
          </button>
          <button type="button" onClick={() => setStopped(true)}>跳过动画 <SkipForward size={14}/></button>
        </div>
      )}
      {showing && <Report result={props} onReplay={() => {
        setReport(false)
        setStopped(false)
        setReplay(n => n + 1)
      }}/>}
    </div>,
    document.body,
  )
}
