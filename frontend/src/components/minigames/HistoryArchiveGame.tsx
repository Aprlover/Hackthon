import { CheckCircle2, RotateCcw, Search, Sparkles } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { gameSfx } from '../../utils/miniGameAudio'
import { drawCoverBackdrop, setupHiDpiCanvas, useBackdropImage, type MiniGameProps } from './types'

interface ScrollClue {
  id: string
  text: string
  x: number // normalized 0..1 on canvas
  y: number
  isForgery: boolean
  uvNote: string
}

// Song Dynasty (北宋 · 1085年) merchant manuscript with 2 anachronistic forgeries!
const SCROLL_CLUES: ScrollClue[] = [
  {
    id: 'jiaozi',
    text: '以交子兑钱三百贯',
    x: 0.3,
    y: 0.37,
    isForgery: false,
    uvNote: '✓ 真迹：北宋益州已通行纸币交子',
  },
  {
    id: 'steam',
    text: '乘蒸汽机车运丝赴汴',
    x: 0.7,
    y: 0.37,
    isForgery: true,
    uvNote: '✕ 伪造！蒸汽机车为 19 世纪工业革命产物',
  },
  {
    id: 'printing',
    text: '泥活字印行算经百卷',
    x: 0.3,
    y: 0.66,
    isForgery: false,
    uvNote: '✓ 真迹：毕昇于北宋庆历年间发明泥活字',
  },
  {
    id: 'corn',
    text: '市集满载玉米与红薯',
    x: 0.7,
    y: 0.66,
    isForgery: true,
    uvNote: '✕ 伪造！美洲作物玉米/番薯明代中后期才传入',
  },
]

interface HistoryEra {
  id: string
  title: string
  year: number
  label: string
}

const ERAS_INITIAL: HistoryEra[] = [
  { id: 'steam', title: '瓦特改良蒸汽机', year: 1769, label: '工业革命' },
  { id: 'paper', title: '蔡伦改进造纸术', year: 105, label: '东汉科技' },
  { id: 'copernicus', title: '哥白尼日心说', year: 1543, label: '科学革命' },
  { id: 'bisheng', title: '毕昇泥活字印刷', year: 1041, label: '北宋发明' },
]

/**
 * Chronos Academy — History Visual Mini-Game:
 * Stage 1: Draggable Illuminated Brass Magnifying Lens over a Northern Song parchment scroll
 *          to uncover UV annotations and tap the 2 anachronistic forgeries!
 * Stage 2: Meshing Bronze Astrolabe Chronology Gears — arrange 4 world-changing milestones
 *          in chronological sequence so the golden gear train locks and spins in harmony!
 */
export function HistoryArchiveGame({ onComplete }: MiniGameProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const backdrop = useBackdropImage('/assets/minigames/chronos.jpg')

  const [stage, setStage] = useState<1 | 2>(1)
  const [stage1Done, setStage1Done] = useState(false)
  const [stage2Done, setStage2Done] = useState(false)

  // Stage 1 Magnifying Lens & Forgeries Found
  const [foundForgeries, setFoundForgeries] = useState<string[]>([])
  const [archiveMsg, setArchiveMsg] = useState('在古卷上滑动手指移动「透光检档镜」，找出并点击《北宋汴京商录》中的 2 处穿越伪史！')
  const [archiveKind, setArchiveKind] = useState<'idle' | 'ok' | 'err'>('idle')

  // Stage 2 Timeline Gears
  const [eras, setEras] = useState<HistoryEra[]>(ERAS_INITIAL)
  const [pickedEraIdx, setPickedEraIdx] = useState<number | null>(null)
  const [gearMsg, setGearMsg] = useState('依次点击两枚青铜纪年齿轮互换位置，按「从早到晚」啮合全部 4 枚历史节点！')
  const [gearKind, setGearKind] = useState<'idle' | 'ok' | 'err'>('idle')

  const lensRef = useRef({ x: 0.5, y: 0.5 })
  const stageRef = useRef(stage)
  const foundRef = useRef(foundForgeries)
  const erasRef = useRef(eras)
  const stage2DoneRef = useRef(stage2Done)

  useEffect(() => {
    stageRef.current = stage
  }, [stage])
  useEffect(() => {
    foundRef.current = foundForgeries
  }, [foundForgeries])
  useEffect(() => {
    erasRef.current = eras
  }, [eras])
  useEffect(() => {
    stage2DoneRef.current = stage2Done
  }, [stage2Done])

  const inspectTap = (clientX: number, clientY: number, isClick: boolean) => {
    const canvas = canvasRef.current
    if (!canvas) return
    const rect = canvas.getBoundingClientRect()
    const nx = Math.max(0.08, Math.min(0.92, (clientX - rect.left) / rect.width))
    const ny = Math.max(0.12, Math.min(0.88, (clientY - rect.top) / rect.height))
    lensRef.current = { x: nx, y: ny }

    if (!isClick || stage !== 1) return

    // Check if player tapped a clue under the lens
    for (const clue of SCROLL_CLUES) {
      const dist = Math.hypot((nx - clue.x) * rect.width, (ny - clue.y) * rect.height)
      if (dist < 44) {
        if (clue.isForgery) {
          if (!foundForgeries.includes(clue.id)) {
            const next = [...foundForgeries, clue.id]
            setFoundForgeries(next)
            gameSfx.playStepClear()
            if (next.length >= 2) {
              setStage1Done(true)
              setArchiveKind('ok')
              setArchiveMsg('★ 2/2 处穿越伪史全部戳穿！宋代交子与活字为真，蒸汽机车与玉米红薯属跨代篡改！')
              if (stage2Done) {
                gameSfx.playVictory()
                onComplete('完成北宋古卷透光鉴伪（揪出2处穿越物证）与4大文明纪年齿轮啮合', 2, 2)
              }
            } else {
              setArchiveKind('ok')
              setArchiveMsg(`揪出第 1 处伪史：${clue.uvNote}，继续移动透光镜寻找第 2 处！`)
            }
          }
        } else {
          setArchiveKind('err')
          setArchiveMsg(`这是真实史料！${clue.uvNote}，请继续搜寻年代矛盾的句子。`)
          gameSfx.playError()
        }
        return
      }
    }
  }

  const handleSwapGear = (idx: number) => {
    if (pickedEraIdx === null) {
      setPickedEraIdx(idx)
      gameSfx.playTap(520)
      return
    }
    if (pickedEraIdx === idx) {
      setPickedEraIdx(null)
      return
    }
    const next = [...eras]
    const tmp = next[pickedEraIdx]
    next[pickedEraIdx] = next[idx]
    next[idx] = tmp
    setEras(next)
    setPickedEraIdx(null)
    gameSfx.playTap(660)

    const isSorted = next.every((e, i) => i === 0 || next[i - 1].year <= e.year)
    if (isSorted) {
      setStage2Done(true)
      setGearKind('ok')
      setGearMsg('★ 青铜纪年齿轮全链啮合旋转！105 → 1041 → 1543 → 1769 因果时序归位！')
      gameSfx.playStepClear()
      if (stage1Done) {
        gameSfx.playVictory()
        onComplete('完成北宋古卷透光鉴伪（揪出2处穿越物证）与4大文明纪年齿轮啮合', 2, 2)
      }
    } else {
      setGearKind('idle')
      setGearMsg('已互换齿轮位置，继续调整使年代按「从早到晚」严格递增！')
    }
  }

  useEffect(() => {
    let raf = 0

    const loop = (now: number) => {
      const canvas = canvasRef.current
      if (canvas) {
        const rect = canvas.getBoundingClientRect()
        const W = Math.max(300, rect.width)
        const H = Math.max(210, rect.height)
        const ctx = setupHiDpiCanvas(canvas, W, H)
        if (ctx) {
          drawCoverBackdrop(ctx, backdrop, W, H, '#1b130a', '#0c0805', 0.28)

          // Drifting warm golden archive dust motes
          for (let i = 0; i < 16; i++) {
            const dx = ((i * 73 + now * 0.012) % W)
            const dy = ((i * 59 + Math.sin(now * 0.001 + i) * 18) % H)
            ctx.fillStyle = 'rgba(253, 224, 71, 0.35)'
            ctx.beginPath()
            ctx.arc(dx, dy, 1.5, 0, Math.PI * 2)
            ctx.fill()
          }

          if (stageRef.current === 1) {
            // Illuminated Antique Parchment Scroll in center
            const sx = W * 0.08
            const sy = H * 0.12
            const sw = W * 0.84
            const sh = H * 0.76
            const pg = ctx.createLinearGradient(sx, sy, sx + sw, sy + sh)
            pg.addColorStop(0, '#f4e3be')
            pg.addColorStop(0.5, '#e6cd99')
            pg.addColorStop(1, '#d3b37a')
            ctx.fillStyle = pg
            ctx.strokeStyle = '#92400e'
            ctx.lineWidth = 2.5
            ctx.beginPath()
            ctx.roundRect(sx, sy, sw, sh, 10)
            ctx.fill()
            ctx.stroke()

            // Wooden scroll rollers on left & right
            ctx.fillStyle = '#5c3317'
            ctx.fillRect(sx - 6, sy - 6, 8, sh + 12)
            ctx.fillRect(sx + sw - 2, sy - 6, 8, sh + 12)

            // Scroll Header
            ctx.fillStyle = '#78350f'
            ctx.font = '800 12px serif'
            ctx.textAlign = 'center'
            ctx.fillText('《北宋 · 元丰八年（1085）汴京商录》', W * 0.5, sy + 24)

            // Normal ink clues on parchment
            const lx = lensRef.current.x * W
            const ly = lensRef.current.y * H
            const lensR = 46

            SCROLL_CLUES.forEach((clue) => {
              const cx = clue.x * W
              const cy = clue.y * H
              const isFound = foundRef.current.includes(clue.id)
              const inLens = Math.hypot(cx - lx, cy - ly) < lensR + 18

              ctx.fillStyle = isFound ? 'rgba(220, 38, 38, 0.16)' : 'rgba(120, 53, 15, 0.08)'
              ctx.strokeStyle = isFound ? '#dc2626' : inLens ? '#b45309' : 'rgba(120, 53, 15, 0.25)'
              ctx.lineWidth = isFound ? 2 : 1
              ctx.beginPath()
              ctx.roundRect(cx - 56, cy - 16, 112, 32, 6)
              ctx.fill()
              ctx.stroke()

              ctx.fillStyle = isFound ? '#b91c1c' : '#451a03'
              ctx.font = '700 10.5px serif'
              ctx.textAlign = 'center'
              ctx.fillText(clue.text, cx, cy + 4)

              if (isFound) {
                ctx.fillStyle = '#dc2626'
                ctx.font = '800 9px system-ui'
                ctx.fillText('【伪史已标记】', cx, cy + 25)
              }
            })

            // Illuminated UV Transillumination Magnifying Lens!
            ctx.save()
            ctx.beginPath()
            ctx.arc(lx, ly, lensR, 0, Math.PI * 2)
            ctx.clip()

            ctx.fillStyle = 'rgba(20, 184, 166, 0.24)'
            ctx.fillRect(lx - lensR, ly - lensR, lensR * 2, lensR * 2)

            // Reveal hidden UV era annotations inside lens circle!
            SCROLL_CLUES.forEach((clue) => {
              const cx = clue.x * W
              const cy = clue.y * H
              ctx.fillStyle = clue.isForgery ? '#ef4444' : '#0f766e'
              ctx.font = '800 9px system-ui'
              ctx.textAlign = 'center'
              ctx.fillText(clue.isForgery ? '⚠ 年代矛盾（点击标记）' : '✓ 符合北宋史实', cx, cy - 20)
            })
            ctx.restore()

            // Brass Lens Rim & Handle
            ctx.strokeStyle = '#f59e0b'
            ctx.lineWidth = 3.5
            ctx.beginPath()
            ctx.arc(lx, ly, lensR, 0, Math.PI * 2)
            ctx.stroke()
            ctx.strokeStyle = '#fef08a'
            ctx.lineWidth = 1
            ctx.beginPath()
            ctx.arc(lx, ly, lensR - 3, -Math.PI * 0.8, -Math.PI * 0.2)
            ctx.stroke()
          } else {
            // Stage 2: 4 Meshing Animated Bronze Chronology Gears
            const list = erasRef.current
            const spinning = stage2DoneRef.current
            const centers = [0.19, 0.4, 0.6, 0.81]

            // Golden timeline axis behind gears
            ctx.strokeStyle = spinning ? '#facc15' : 'rgba(217, 119, 6, 0.45)'
            ctx.lineWidth = 2.5
            ctx.beginPath()
            ctx.moveTo(W * 0.08, H * 0.5)
            ctx.lineTo(W * 0.92, H * 0.5)
            ctx.stroke()

            list.forEach((era, idx) => {
              const gx = centers[idx] * W
              const gy = H * (idx % 2 === 0 ? 0.44 : 0.56)
              const gr = Math.min(W, H) * 0.14
              const rot = (spinning ? now * 0.0016 : now * 0.00025) * (idx % 2 === 0 ? 1 : -1)

              // Draw Gear Teeth
              ctx.save()
              ctx.translate(gx, gy)
              ctx.rotate(rot)
              ctx.fillStyle = spinning ? '#d97706' : '#78350f'
              ctx.strokeStyle = spinning ? '#fef08a' : '#f59e0b'
              ctx.lineWidth = 1.8
              const teeth = 10
              ctx.beginPath()
              for (let t = 0; t < teeth * 2; t++) {
                const a = (t * Math.PI) / teeth
                const rad = t % 2 === 0 ? gr + 6 : gr - 2
                if (t === 0) ctx.moveTo(Math.cos(a) * rad, Math.sin(a) * rad)
                else ctx.lineTo(Math.cos(a) * rad, Math.sin(a) * rad)
              }
              ctx.closePath()
              ctx.fill()
              ctx.stroke()
              ctx.restore()

              // Center Hub & Era Label
              ctx.fillStyle = '#1c1208'
              ctx.strokeStyle = spinning ? '#fef08a' : '#d97706'
              ctx.lineWidth = 1.8
              ctx.beginPath()
              ctx.arc(gx, gy, gr * 0.68, 0, Math.PI * 2)
              ctx.fill()
              ctx.stroke()

              ctx.textAlign = 'center'
              ctx.fillStyle = '#fef3c7'
              ctx.font = '800 9px system-ui'
              ctx.fillText(era.title.slice(0, 4), gx, gy - 2)
              ctx.fillStyle = spinning ? '#fde047' : '#fdba74'
              ctx.font = '700 9px ui-monospace, monospace'
              ctx.fillText(spinning ? `${era.year}年` : `#${idx + 1}`, gx, gy + 11)
            })
          }
        }
      }
      raf = requestAnimationFrame(loop)
    }

    raf = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(raf)
  }, [backdrop])

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          {([1, 2] as const).map((s) => {
            const done = s === 1 ? stage1Done : stage2Done
            const active = stage === s
            return (
              <button
                key={s}
                type="button"
                onClick={() => {
                  setStage(s)
                  gameSfx.playTap(540)
                }}
                className="h-7 px-2.5 rounded-full text-[11px] font-bold border flex items-center gap-1 cursor-pointer transition"
                style={{
                  background: active ? 'rgba(180, 83, 9, 0.32)' : 'rgba(255,255,255,0.05)',
                  borderColor: done ? '#10b981' : active ? '#f59e0b' : 'rgba(255,255,255,0.14)',
                  color: done ? '#6ee7b7' : active ? '#fef3c7' : '#cbd5e1',
                }}
              >
                {done && <CheckCircle2 className="w-3 h-3" />}
                <span>{s === 1 ? '1. 古卷透光鉴伪' : '2. 青铜纪年齿轮'}</span>
              </button>
            )
          })}
        </div>
        <span className="text-[11px] text-slate-400 tabular-nums">
          已完成 {(stage1Done ? 1 : 0) + (stage2Done ? 1 : 0)}/2
        </span>
      </div>

      <div className="relative w-full aspect-[4/3] rounded-[16px] overflow-hidden border border-amber-500/35 shadow-xl bg-[#0c0805] select-none touch-none">
        <canvas
          ref={canvasRef}
          onPointerDown={(e) => inspectTap(e.clientX, e.clientY, true)}
          onPointerMove={(e) => inspectTap(e.clientX, e.clientY, false)}
          className="w-full h-full block cursor-crosshair"
        />
      </div>

      {stage === 1 ? (
        <div className="rounded-[14px] bg-white/5 border border-white/10 p-3 space-y-2">
          <div className="flex items-center justify-between text-[11px] text-amber-200">
            <span className="flex items-center gap-1 font-semibold">
              <Search className="w-3.5 h-3.5" /> 移动透光镜查看史实标注，直接点古卷文字纠伪
            </span>
            <span className="font-mono font-bold">伪史 {foundForgeries.length}/2</span>
          </div>
          <div
            className="px-2.5 py-1.5 rounded-[9px] text-[11px]"
            style={{
              background:
                archiveKind === 'ok'
                  ? 'rgba(16,185,129,0.16)'
                  : archiveKind === 'err'
                    ? 'rgba(239,68,68,0.16)'
                    : 'rgba(255,255,255,0.05)',
              color: archiveKind === 'ok' ? '#6ee7b7' : archiveKind === 'err' ? '#fca5a5' : '#e2e8f0',
            }}
          >
            {archiveMsg}
          </div>
          {stage1Done && !stage2Done && (
            <button
              type="button"
              onClick={() => setStage(2)}
              className="w-full h-8 rounded-[9px] bg-amber-500 text-slate-950 font-bold text-xs flex items-center justify-center gap-1 cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5" /> 进入第 2 关：青铜纪年齿轮 →
            </button>
          )}
        </div>
      ) : (
        <div className="rounded-[14px] bg-white/5 border border-white/10 p-3 space-y-2.5">
          <div className="grid grid-cols-2 gap-1.5">
            {eras.map((era, idx) => {
              const sel = pickedEraIdx === idx
              return (
                <button
                  key={era.id}
                  type="button"
                  onClick={() => handleSwapGear(idx)}
                  className="px-2.5 py-2 rounded-[10px] border text-left transition cursor-pointer"
                  style={{
                    background: sel ? 'rgba(245, 158, 11, 0.25)' : 'rgba(255,255,255,0.04)',
                    borderColor: sel ? '#fbbf24' : 'rgba(255,255,255,0.12)',
                  }}
                >
                  <div className="flex items-center justify-between text-[11px] font-bold text-amber-100">
                    <span>#{idx + 1} {era.title}</span>
                  </div>
                  <div className="text-[10px] text-amber-300/80 mt-0.5">
                    {stage2Done ? `公元 ${era.year} 年 · ${era.label}` : era.label}
                  </div>
                </button>
              )
            })}
          </div>
          <div
            className="px-2.5 py-1.5 rounded-[9px] text-[11px]"
            style={{
              background:
                gearKind === 'ok'
                  ? 'rgba(16,185,129,0.16)'
                  : gearKind === 'err'
                    ? 'rgba(239,68,68,0.16)'
                    : 'rgba(255,255,255,0.05)',
              color: gearKind === 'ok' ? '#6ee7b7' : gearKind === 'err' ? '#fca5a5' : '#cbd5e1',
            }}
          >
            {gearMsg}
          </div>
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => {
                setEras(ERAS_INITIAL)
                setPickedEraIdx(null)
                setStage2Done(false)
                setGearKind('idle')
                gameSfx.playTap(420)
              }}
              className="h-8 px-3 rounded-[9px] bg-white/8 text-slate-300 text-xs flex items-center gap-1 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" /> 重排齿轮
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
