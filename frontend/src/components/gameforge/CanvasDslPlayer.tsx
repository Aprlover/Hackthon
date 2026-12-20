import { CheckCircle2, Play, RotateCcw, Sparkles, Terminal } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import {
  GAME_ART_STYLE_META,
  type DslTerminalOption,
  type ForgedGameItem,
} from '../../utils/gameForgeStore'
import { captureCanvasElementCover, getDomainBackdropUrl } from '../../utils/coverCapture'
import { gameSfx } from '../../utils/miniGameAudio'
import { setupHiDpiCanvas } from '../minigames/types'

interface Props {
  game: ForgedGameItem
  onFinish?: (score: number, maxScore: number, summary: string) => void
  /** Exposes a live 16:9 JPEG canvas frame capture callback for TeaHouse cover picking */
  onCaptureReady?: (captureFn: (() => string | null) | null) => void
}

interface BurstParticle {
  x: number
  y: number
  vx: number
  vy: number
  life: number
  r: number
  color: string
}

/**
 * Engine A — Upgraded Arcade Canvas 2D Player (v6.1)
 * Supports ALL 5 knowledge-in-rules mechanics with live Shield HP, Combo Flames,
 * hit particle bursts, screen-shake feedback, and realistic live Terminal Runner:
 *   1) terminal_lab: live code/expression terminal output comparator (e.g. Python print sep/end/f-string)
 *   2) order_duel: descending comparison/order duel with danger floor & timeout penalty
 *   3) param_balance: coupled 2-slider calibrated equilibrium wave oscilloscope
 *   4) forensics_scan: draggable magnifying scanner revealing neutral clues (zero spoilers!)
 *   5) sop_sim: step-by-step experimental SOP workbench with real out-of-order consequences
 */
export function CanvasDslPlayer({ game, onFinish, onCaptureReady }: Props) {
  const scene = useRef<HTMLImageElement | null>(null)
  useEffect(() => {
    const art = new Image()
    art.onload = () => { scene.current = art }
    art.src = getDomainBackdropUrl(game.worldId)
    return () => { art.onload = null; scene.current = null }
  }, [game.worldId])

  const canvasRef = useRef<HTMLCanvasElement | null>(null)

  useEffect(() => {
    if (!onCaptureReady) return
    onCaptureReady(() => captureCanvasElementCover(canvasRef.current))
    return () => {
      onCaptureReady(null)
    }
  }, [onCaptureReady, game.id, game.templateId, game.artStyle])
  const styleMeta =
    GAME_ART_STYLE_META.find((s) => s.id === game.artStyle) || GAME_ART_STYLE_META[0]

  const [runKey, setRunKey] = useState(0)
  const [msg, setMsg] = useState(game.dslSpec.objective)
  const [msgKind, setMsgKind] = useState<'idle' | 'ok' | 'err'>('idle')
  const [completed, setCompleted] = useState(false)

  // Shared Arcade HUD State
  const [hp, setHp] = useState(3)
  const [score, setScore] = useState(0)
  const [combo, setCombo] = useState(0)
  const hpRef = useRef(3)
  const scoreRef = useRef(0)
  const comboRef = useRef(0)
  const completedRef = useRef(false)
  const flashRef = useRef(0)
  const shakeRef = useRef(0)
  const laserSweepRef = useRef(0)
  const particlesRef = useRef<BurstParticle[]>([])

  // Mode 0: terminal_lab state
  const terminalTasks = game.dslSpec.terminalTasks || []
  const [termIdx, setTermIdx] = useState(0)
  const [termPicked, setTermPicked] = useState<DslTerminalOption | null>(null)
  const [termOutput, setTermOutput] = useState('等待选择代码片段并点击运行...')
  const termIdxRef = useRef(0)
  const termPickedRef = useRef<DslTerminalOption | null>(null)
  const termOutputRef = useRef('等待选择代码片段并点击运行...')

  // Mode 1: order_duel state
  const duelRounds = game.dslSpec.duelRounds || []
  const [duelIdx, setDuelIdx] = useState(0)
  const duelYRef = useRef(0.16)
  const duelIdxRef = useRef(0)

  // Mode 2: param_balance state
  const balSpec = game.dslSpec.balanceSpec
  const [paramA, setParamA] = useState(26)
  const [paramB, setParamB] = useState(80)
  const paramARef = useRef(paramA)
  const paramBRef = useRef(paramB)

  // Mode 3: forensics_scan state
  const clues = game.dslSpec.forensicsClues || []
  const [foundFaults, setFoundFaults] = useState<string[]>([])
  const lensRef = useRef({ x: 0.5, y: 0.5 })
  const foundRef = useRef<string[]>([])

  // Mode 4: sop_sim state
  const sopSteps = game.dslSpec.sopSteps || []
  const [sopDoneIds, setSopDoneIds] = useState<string[]>([])
  const [sopMistakes, setSopMistakes] = useState(0)

  const spawnBurst = (nx: number, ny: number, color: string, count = 22) => {
    const canvas = canvasRef.current
    const W = canvas ? canvas.getBoundingClientRect().width || 340 : 340
    const H = canvas ? canvas.getBoundingClientRect().height || 210 : 210
    const cx = nx * W
    const cy = ny * H
    for (let i = 0; i < count; i++) {
      const a = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.4
      const spd = 45 + Math.random() * 115
      particlesRef.current.push({
        x: cx,
        y: cy,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        life: 1,
        r: 2 + Math.random() * 2.6,
        color,
      })
    }
  }

  // Reset when game spec, iteration history, or restart changes
  useEffect(() => {
    setHp(3)
    hpRef.current = 3
    setScore(0)
    scoreRef.current = 0
    setCombo(0)
    comboRef.current = 0
    setTermIdx(0)
    termIdxRef.current = 0
    setTermPicked(null)
    termPickedRef.current = null
    setTermOutput('等待选择代码片段并点击运行...')
    termOutputRef.current = '等待选择代码片段并点击运行...'
    setDuelIdx(0)
    duelIdxRef.current = 0
    duelYRef.current = 0.16
    setParamA(26)
    setParamB(80)
    setFoundFaults([])
    foundRef.current = []
    setSopDoneIds([])
    setSopMistakes(0)
    setCompleted(false)
    completedRef.current = false
    setMsgKind('idle')
    setMsg(game.dslSpec.objective)
    particlesRef.current = []
  }, [
    game.id,
    game.templateId,
    game.dslSpec.objective,
    game.iterationHistory.length,
    duelRounds.length,
    terminalTasks.length,
    runKey,
  ])

  useEffect(() => {
    hpRef.current = hp
  }, [hp])
  useEffect(() => {
    scoreRef.current = score
  }, [score])
  useEffect(() => {
    comboRef.current = combo
  }, [combo])
  useEffect(() => {
    completedRef.current = completed
  }, [completed])
  useEffect(() => {
    termIdxRef.current = termIdx
  }, [termIdx])
  useEffect(() => {
    termPickedRef.current = termPicked
  }, [termPicked])
  useEffect(() => {
    termOutputRef.current = termOutput
  }, [termOutput])
  useEffect(() => {
    duelIdxRef.current = duelIdx
  }, [duelIdx])
  useEffect(() => {
    paramARef.current = paramA
  }, [paramA])
  useEffect(() => {
    paramBRef.current = paramB
  }, [paramB])
  useEffect(() => {
    foundRef.current = foundFaults
  }, [foundFaults])

  // Mode 0 Handler: Terminal Runner
  const handleRunTerminalOption = (opt: DslTerminalOption) => {
    if (completed || termIdx >= terminalTasks.length) return
    setTermPicked(opt)
    termPickedRef.current = opt
    setTermOutput(opt.actualOutput)
    termOutputRef.current = opt.actualOutput

    if (opt.isCorrect) {
      const nextScore = score + 100
      const nextCombo = combo + 1
      setScore(nextScore)
      scoreRef.current = nextScore
      setCombo(nextCombo)
      comboRef.current = nextCombo
      flashRef.current = 1
      laserSweepRef.current = 1
      spawnBurst(0.5, 0.62, '#34d399', 26)
      gameSfx.playStepClear()
      setMsgKind('ok')
      setMsg(`✓ 终端输出完全匹配！${opt.explanation}`)

      const nextIdx = termIdx + 1
      if (nextIdx >= terminalTasks.length) {
        completedRef.current = true
        setCompleted(true)
        const maxS = terminalTasks.length * 100
        gameSfx.playVictory()
        onFinish?.(nextScore, maxS, `终端实操通关，得分 ${nextScore}/${maxS}`)
      } else {
        window.setTimeout(() => {
          setTermIdx(nextIdx)
          termIdxRef.current = nextIdx
          setTermPicked(null)
          termPickedRef.current = null
          setTermOutput('等待选择下一关代码片段运行...')
          termOutputRef.current = '等待选择下一关代码片段运行...'
        }, 850)
      }
    } else {
      const nextHp = Math.max(1, hp - 1)
      setHp(nextHp)
      hpRef.current = nextHp
      setCombo(0)
      comboRef.current = 0
      flashRef.current = -1
      shakeRef.current = 1
      spawnBurst(0.5, 0.72, '#f43f5e', 18)
      gameSfx.playError()
      setMsgKind('err')
      setMsg(`✕ 输出不符！实际输出「${opt.actualOutput}」｜${opt.explanation}`)
    }
  }

  // Mode 1 Handler: Order Duel
  const handleDuelPick = (side: 'left' | 'right') => {
    if (completed || duelIdx >= duelRounds.length) return
    const cur = duelRounds[duelIdx]
    const correct = side === cur.winner
    const nextScore = score + (correct ? 100 : 0)
    const nextCombo = correct ? combo + 1 : 0
    setScore(nextScore)
    scoreRef.current = nextScore
    setCombo(nextCombo)
    comboRef.current = nextCombo
    flashRef.current = correct ? 1 : -1

    if (correct) {
      spawnBurst(side === 'left' ? 0.25 : 0.75, 0.5, styleMeta.accent, 26)
      gameSfx.playStepClear()
      setMsgKind('ok')
      setMsg(`✓ 精准拦截！${cur.ruleReason}`)
    } else {
      const nextHp = Math.max(1, hp - 1)
      setHp(nextHp)
      hpRef.current = nextHp
      shakeRef.current = 1
      spawnBurst(side === 'left' ? 0.25 : 0.75, 0.5, '#f43f5e', 18)
      gameSfx.playError()
      setMsgKind('err')
      setMsg(`✕ 护盾受损：${cur.ruleReason}`)
    }
    const nextIdx = duelIdx + 1
    setDuelIdx(nextIdx)
    duelIdxRef.current = nextIdx
    duelYRef.current = 0.16
    if (nextIdx >= duelRounds.length) {
      completedRef.current = true
      setCompleted(true)
      const maxS = duelRounds.length * 100
      gameSfx.playVictory()
      onFinish?.(nextScore, maxS, `顺序/复杂度对决完成，得分 ${nextScore}/${maxS}`)
    }
  }

  // Mode 2 Handler: Param Balance
  const handleLockBalance = () => {
    if (!balSpec) return
    const okA = paramA >= balSpec.targetA[0] && paramA <= balSpec.targetA[1]
    const okB = paramB >= balSpec.targetB[0] && paramB <= balSpec.targetB[1]
    if (okA && okB) {
      setScore(100)
      scoreRef.current = 100
      completedRef.current = true
      setCompleted(true)
      flashRef.current = 1
      spawnBurst(0.5, 0.5, '#34d399', 30)
      setMsgKind('ok')
      setMsg(`★ 稳态锁死！${balSpec.successReason}`)
      gameSfx.playVictory()
      onFinish?.(100, 100, `参数动态平衡校准达标（X=${paramA}, Y=${paramB}）`)
    } else {
      const nextHp = Math.max(1, hp - 1)
      setHp(nextHp)
      hpRef.current = nextHp
      shakeRef.current = 1
      flashRef.current = -1
      setMsgKind('err')
      setMsg(
        paramA < balSpec.targetA[0]
          ? balSpec.lowAHint
          : paramA > balSpec.targetA[1]
            ? balSpec.highAHint
            : balSpec.badBHint,
      )
      gameSfx.playError()
    }
  }

  // Mode 3 Handler: Forensics Scanner
  const handleForensicsPointer = (clientX: number, clientY: number, isClick: boolean) => {
    if (game.templateId !== 'forensics_scan') return
    const canvas = canvasRef.current
    if (!canvas) return
    const rect = canvas.getBoundingClientRect()
    const nx = Math.max(0.08, Math.min(0.92, (clientX - rect.left) / rect.width))
    const ny = Math.max(0.14, Math.min(0.88, (clientY - rect.top) / rect.height))
    lensRef.current = { x: nx, y: ny }
    if (!isClick || completed) return

    const totalFaults = clues.filter((c) => c.isFault).length
    const cardW = Math.min(138, rect.width * 0.43)
    const cardH = 38
    const px = clientX - rect.left
    const py = clientY - rect.top
    for (const clue of clues) {
      const cx = clue.x * rect.width
      const cy = clue.y * rect.height
      if (Math.abs(px - cx) <= cardW / 2 + 6 && Math.abs(py - cy) <= cardH / 2 + 6) {
        if (clue.isFault) {
          if (!foundFaults.includes(clue.id)) {
            const next = [...foundFaults, clue.id]
            setFoundFaults(next)
            foundRef.current = next
            const nextScore = Math.round((next.length / Math.max(1, totalFaults)) * 100)
            setScore(nextScore)
            scoreRef.current = nextScore
            setCombo((c) => c + 1)
            flashRef.current = 1
            spawnBurst(clue.x, clue.y, '#34d399', 24)
            gameSfx.playStepClear()
            if (next.length >= totalFaults) {
              completedRef.current = true
              setCompleted(true)
              setMsgKind('ok')
              setMsg(`★ 全部 ${totalFaults} 处漏洞揪出！${clue.verdictReason}`)
              gameSfx.playVictory()
              onFinish?.(100, 100, `线索鉴证扫描镜零漏检完成（揪出 ${totalFaults}/${totalFaults}）`)
            } else {
              setMsgKind('ok')
              setMsg(`${clue.verdictReason}（已发现 ${next.length}/${totalFaults}，继续扫描！）`)
            }
          }
        } else {
          setHp((h) => Math.max(1, h - 1))
          setCombo(0)
          shakeRef.current = 1
          flashRef.current = -1
          spawnBurst(clue.x, clue.y, '#f43f5e', 16)
          setMsgKind('err')
          setMsg(`误判啦！${clue.verdictReason}`)
          gameSfx.playError()
        }
        return
      }
    }
  }

  // Mode 4 Handler: SOP Sim
  const handleSopStep = (stepId: string) => {
    if (completed || sopDoneIds.includes(stepId)) return
    const step = sopSteps.find((s) => s.id === stepId)
    if (!step) return
    const expectedOrder = sopDoneIds.length
    if (step.safeOrder === expectedOrder) {
      const next = [...sopDoneIds, stepId]
      setSopDoneIds(next)
      const nextScore = Math.round((next.length / Math.max(1, sopSteps.length)) * 100)
      setScore(nextScore)
      scoreRef.current = nextScore
      setCombo((c) => c + 1)
      flashRef.current = 1
      spawnBurst(0.15 + (next.length / Math.max(1, sopSteps.length)) * 0.7, 0.56, '#34d399', 22)
      gameSfx.playStepClear()
      if (next.length >= sopSteps.length) {
        completedRef.current = true
        setCompleted(true)
        const finalSc = Math.max(60, 100 - sopMistakes * 15)
        setScore(finalSc)
        scoreRef.current = finalSc
        setMsgKind('ok')
        setMsg(`★ 实验 SOP 全流程规范完成！（失误 ${sopMistakes} 次 · 规范分 ${finalSc}）`)
        gameSfx.playVictory()
        onFinish?.(finalSc, 100, `分步实验 SOP 完成（规范分 ${finalSc}/100）`)
      } else {
        setMsgKind('ok')
        setMsg(`${step.doneNote}（已完成 ${next.length}/${sopSteps.length} 步）`)
      }
    } else {
      setSopMistakes((m) => m + 1)
      setHp((h) => Math.max(1, h - 1))
      setCombo(0)
      shakeRef.current = 1
      flashRef.current = -1
      spawnBurst(0.5, 0.55, '#f43f5e', 18)
      setMsgKind('err')
      setMsg(`⚠ 违规预警：${step.hazardWarning}`)
      gameSfx.playError()
    }
  }

  // Animated 60fps Arcade Canvas 2D Loop (with Ambient Glow, Shield HP HUD, Particles & Shake!)
  useEffect(() => {
    let raf = 0
    let lastTs = performance.now()
    const stars = Array.from({ length: 24 }, () => ({
      x: Math.random(),
      y: Math.random(),
      r: 0.8 + Math.random() * 1.4,
      v: 0.008 + Math.random() * 0.018,
    }))

    const loop = (now: number) => {
      const dt = Math.min(0.04, (now - lastTs) / 1000)
      lastTs = now
      const canvas = canvasRef.current
      if (canvas) {
        const rect = canvas.getBoundingClientRect()
        const W = Math.max(280, rect.width)
        const H = Math.max(200, rect.height)
        const ctx = setupHiDpiCanvas(canvas, W, H)
        if (ctx) {
          ctx.save()
          // Subtle screen-shake on hit/error
          if (shakeRef.current > 0.02) {
            const amp = shakeRef.current * 6
            ctx.translate((Math.random() - 0.5) * amp, (Math.random() - 0.5) * amp)
            shakeRef.current *= 0.85
          }

          ctx.fillStyle = '#040916'
          ctx.fillRect(0, 0, W, H)
          const art = scene.current
          if (art) {
            const scale = Math.max(W / art.width, H / art.height)
            ctx.globalAlpha = .6
            ctx.drawImage(art, (W-art.width*scale)/2, (H-art.height*scale)/2, art.width*scale, art.height*scale)
            ctx.globalAlpha = 1
          }
          const bgGrad = ctx.createRadialGradient(W * 0.5, H * 0.42, 18, W * 0.5, H * 0.5, Math.max(W, H) * 0.78)
          bgGrad.addColorStop(0, `${styleMeta.accent}22`)
          bgGrad.addColorStop(0.55, '#06142680')
          bgGrad.addColorStop(1, '#02050c')
          ctx.fillStyle = bgGrad
          ctx.fillRect(0, 0, W, H)

          // Moving Ambient Star / Spark Field
          stars.forEach((st) => {
            st.y -= st.v * dt
            if (st.y < -0.02) {
              st.y = 1.02
              st.x = Math.random()
            }
            ctx.fillStyle = `${styleMeta.secondary}44`
            ctx.beginPath()
            ctx.arc(st.x * W, st.y * H, st.r, 0, Math.PI * 2)
            ctx.fill()
          })

          // Styled Energy Grid
          ctx.strokeStyle = `${styleMeta.accent}18`
          ctx.lineWidth = 1
          const step = game.artStyle === 'pixel_arcade' ? 20 : 28
          for (let x = 0; x < W; x += step) {
            ctx.beginPath()
            ctx.moveTo(x, 0)
            ctx.lineTo(x, H)
            ctx.stroke()
          }
          for (let y = 28; y < H; y += step) {
            ctx.beginPath()
            ctx.moveTo(0, y)
            ctx.lineTo(W, y)
            ctx.stroke()
          }

          // Top Arcade HUD Strip (Shield HP + Rule Banner + Combo Flame + Score)
          ctx.fillStyle = 'rgba(4, 9, 18, 0.78)'
          ctx.fillRect(0, 0, W, 28)
          ctx.strokeStyle = `${styleMeta.accent}44`
          ctx.lineWidth = 1
          ctx.beginPath()
          ctx.moveTo(0, 28)
          ctx.lineTo(W, 28)
          ctx.stroke()

          // Shield Hearts (Left)
          ctx.textAlign = 'left'
          ctx.font = '700 11px system-ui'
          const curHp = hpRef.current
          ctx.fillStyle = curHp <= 1 ? '#fb7185' : '#34d399'
          ctx.fillText('♥'.repeat(curHp) + '♡'.repeat(Math.max(0, 3 - curHp)), 10, 18)

          // Rule Banner (Center)
          ctx.fillStyle = styleMeta.secondary
          ctx.font = '700 9.5px system-ui'
          ctx.textAlign = 'center'
          ctx.fillText(game.dslSpec.ruleBanner.slice(0, W < 360 ? 22 : 34), W / 2, 18)

          // Score & Combo Flame (Right)
          ctx.textAlign = 'right'
          ctx.font = '800 10.5px ui-monospace, monospace'
          ctx.fillStyle = comboRef.current >= 2 ? '#fbbf24' : '#e2e8f0'
          ctx.fillText(
            comboRef.current >= 2 ? `🔥x${comboRef.current} · ${scoreRef.current}` : `${scoreRef.current} PT`,
            W - 10,
            18,
          )

          // ===== MODE 0: LIVE CODE / FORMULA TERMINAL RUNNER =====
          if (game.templateId === 'terminal_lab') {
            const padX = 12
            const topY = 36
            const boxW = W - padX * 2
            const boxH = H - topY - 10

            // IDE Terminal Bezel
            ctx.fillStyle = 'rgba(7, 12, 24, 0.92)'
            ctx.strokeStyle = `${styleMeta.accent}88`
            ctx.lineWidth = 1.6
            ctx.beginPath()
            ctx.roundRect(padX, topY, boxW, boxH, 11)
            ctx.fill()
            ctx.stroke()

            // Traffic-Light Titlebar
            ctx.fillStyle = 'rgba(255,255,255,0.05)'
            ctx.beginPath()
            ctx.roundRect(padX, topY, boxW, 22, [11, 11, 0, 0])
            ctx.fill()
            ;[
              { cx: padX + 14, col: '#f43f5e' },
              { cx: padX + 26, col: '#f59e0b' },
              { cx: padX + 38, col: '#10b981' },
            ].forEach((dot) => {
              ctx.fillStyle = dot.col
              ctx.beginPath()
              ctx.arc(dot.cx, topY + 11, 3.6, 0, Math.PI * 2)
              ctx.fill()
            })
            ctx.fillStyle = '#94a3b8'
            ctx.font = '700 9.5px ui-monospace, monospace'
            ctx.textAlign = 'left'
            ctx.fillText(`>_ ${game.subject.toLowerCase()}_live_runner`, padX + 52, topY + 14.5)

            if (completedRef.current || termIdxRef.current >= terminalTasks.length) {
              ctx.fillStyle = '#34d399'
              ctx.font = '800 15px system-ui'
              ctx.textAlign = 'center'
              ctx.fillText(
                `★ 终端实操全部通关 · ${scoreRef.current}/${terminalTasks.length * 100}`,
                W / 2,
                topY + boxH * 0.56,
              )
            } else {
              const tk = terminalTasks[termIdxRef.current]
              const picked = termPickedRef.current
              const blankIdx = tk.codeTemplate.indexOf('____')
              const slotText = picked ? picked.code : '_____'
              const fullCode =
                blankIdx >= 0
                  ? `${tk.codeTemplate.slice(0, blankIdx)}${slotText}${tk.codeTemplate.slice(blankIdx + 4)}`
                  : tk.codeTemplate

              // Code Line Display Box
              ctx.fillStyle = 'rgba(15, 23, 42, 0.95)'
              ctx.strokeStyle = 'rgba(56, 189, 248, 0.35)'
              ctx.lineWidth = 1.1
              ctx.beginPath()
              ctx.roundRect(padX + 10, topY + 30, boxW - 20, 34, 7)
              ctx.fill()
              ctx.stroke()

              const codeX = padX + 44
              const maxCodeW = boxW - 60
              ctx.fillStyle = '#34d399'
              ctx.font = '800 11px ui-monospace, monospace'
              ctx.textAlign = 'left'
              ctx.fillText('>>>', padX + 18, topY + 51)
              ctx.fillStyle = picked ? (picked.isCorrect ? '#6ee7b7' : '#fda4af') : '#67e8f9'
              ctx.font = '700 11px ui-monospace, monospace'
              ctx.fillText(fullCode, codeX, topY + 51, maxCodeW)

              // Draw blinking caret as a fixed overlay block inside the static slot so ')' NEVER shifts left/right!
              if (!picked && blankIdx >= 0 && Math.floor(now / 480) % 2 === 0) {
                const fullW = ctx.measureText(fullCode).width
                const scaleX = fullW > maxCodeW && fullW > 0 ? maxCodeW / fullW : 1
                const prefixBeforeCaret = `${tk.codeTemplate.slice(0, blankIdx)}____`
                const caretX = codeX + ctx.measureText(prefixBeforeCaret).width * scaleX
                ctx.fillStyle = '#67e8f9'
                ctx.fillRect(caretX, topY + 40, Math.max(2.5, 5.5 * scaleX), 13)
              }

              // Expected Output Row
              const expY = topY + 74
              ctx.fillStyle = 'rgba(16, 185, 129, 0.12)'
              ctx.strokeStyle = 'rgba(52, 211, 153, 0.45)'
              ctx.beginPath()
              ctx.roundRect(padX + 10, expY, boxW - 20, 30, 7)
              ctx.fill()
              ctx.stroke()
              ctx.fillStyle = '#6ee7b7'
              ctx.font = '700 10px ui-monospace, monospace'
              ctx.fillText(`期望输出: ${tk.expectedOutput}`, padX + 18, expY + 19, boxW - 36)

              // Live Actual Stdout Row
              const actY = topY + 112
              const isOk = Boolean(picked?.isCorrect)
              const isErr = Boolean(picked && !picked.isCorrect)
              ctx.fillStyle = isOk
                ? 'rgba(16, 185, 129, 0.2)'
                : isErr
                  ? 'rgba(244, 63, 94, 0.2)'
                  : 'rgba(255, 255, 255, 0.05)'
              ctx.strokeStyle = isOk ? '#34d399' : isErr ? '#fb7185' : 'rgba(148, 163, 184, 0.3)'
              ctx.beginPath()
              ctx.roundRect(padX + 10, actY, boxW - 20, 32, 7)
              ctx.fill()
              ctx.stroke()
              ctx.fillStyle = isOk ? '#a7f3d0' : isErr ? '#fecdd3' : '#cbd5e1'
              ctx.font = '700 10.5px ui-monospace, monospace'
              ctx.fillText(`运行输出: ${termOutputRef.current.slice(0, W < 360 ? 30 : 42)}`, padX + 18, actY + 20)

              // Compile Laser Sweep Beam on Success
              if (laserSweepRef.current > 0.02) {
                const sweepX = padX + (1 - laserSweepRef.current) * boxW
                const lg = ctx.createLinearGradient(sweepX - 30, 0, sweepX + 12, 0)
                lg.addColorStop(0, 'rgba(52, 211, 153, 0)')
                lg.addColorStop(0.7, 'rgba(52, 211, 153, 0.45)')
                lg.addColorStop(1, 'rgba(255, 255, 255, 0.7)')
                ctx.fillStyle = lg
                ctx.fillRect(sweepX - 30, topY + 22, 42, boxH - 22)
                laserSweepRef.current *= 0.88
              }
            }
          } else if (game.templateId === 'order_duel') {
            // Danger shield laser floor
            const dangerY = H - 22
            const pulse = 0.5 + 0.5 * Math.sin(now * 0.008)
            ctx.strokeStyle = `rgba(244, 63, 94, ${0.55 + pulse * 0.35})`
            ctx.lineWidth = 2
            ctx.setLineDash([6, 4])
            ctx.beginPath()
            ctx.moveTo(0, dangerY)
            ctx.lineTo(W, dangerY)
            ctx.stroke()
            ctx.setLineDash([])

            const idx = duelIdxRef.current
            if (!completedRef.current && idx < duelRounds.length) {
              const cur = duelRounds[idx]
              duelYRef.current += dt * 0.052 * (game.dslSpec.speedFactor || 1)
              if (duelYRef.current >= 0.82) {
                duelYRef.current = 0.16
                const nextIdx = idx + 1
                duelIdxRef.current = nextIdx
                flashRef.current = -1
                shakeRef.current = 1
                const nextHp = Math.max(1, hpRef.current - 1)
                hpRef.current = nextHp
                setHp(nextHp)
                comboRef.current = 0
                setCombo(0)
                spawnBurst(0.5, 0.85, '#f43f5e', 20)
                gameSfx.playError()
                setMsgKind('err')
                setMsg(`⏱ 护盾被撞穿！${cur.ruleReason}`)
                setDuelIdx(nextIdx)
                if (nextIdx >= duelRounds.length) {
                  completedRef.current = true
                  setCompleted(true)
                  const maxS = duelRounds.length * 100
                  onFinish?.(scoreRef.current, maxS, `顺序/复杂度对决完成，得分 ${scoreRef.current}/${maxS}`)
                }
              } else {
                const progress = (duelYRef.current - .16) / .66
                const py = 86 + progress * (dangerY - 142)
                const bw = W * .43
                ctx.textAlign = 'center'
                ctx.fillStyle = '#091222db'
                ctx.fillRect(0, 29, W, 48)
                ctx.font = '600 10px monospace'
                ctx.fillStyle = '#99f6e4'
                ctx.fillText('STAGE  0' + (idx + 1) + ' / 0' + duelRounds.length, W/2, 43)
                ctx.fillStyle = '#fff'
                ctx.font = '600 13px system-ui'
                ctx.fillText(cur.prompt, W/2, 63, W-20)
                ctx.fillStyle = progress > .72 ? '#fb7185' : styleMeta.accent
                ctx.fillRect(0, 75, W*(1-progress), 2)
                for (const side of [0, 1]) {
                  const x = W * (side ? .53 : .04)
                  const color = side ? styleMeta.secondary : styleMeta.accent
                  ctx.save()
                  ctx.strokeStyle = color
                  ctx.lineWidth = 1
                  ctx.globalAlpha = .38
                  ctx.beginPath()
                  ctx.moveTo(x+bw/2, py+56)
                  ctx.lineTo(x+bw/2, dangerY)
                  ctx.stroke()
                  ctx.globalAlpha = 1
                  ctx.fillStyle = '#061225ed'
                  ctx.shadowColor = color
                  ctx.shadowBlur = 9
                  ctx.beginPath()
                  ctx.roundRect(x, py, bw, 56, 12)
                  ctx.fill()
                  ctx.stroke()
                  ctx.shadowBlur = 0
                  ctx.fillStyle = color
                  ctx.font = 'bold 11px monospace'
                  ctx.fillText(side ? 'B  /  右' : 'A  /  左', x+bw/2, py+17)
                  ctx.fillStyle = '#fff'
                  ctx.font = 'bold 15px system-ui'
                  ctx.fillText(side ? cur.rightLabel : cur.leftLabel, x+bw/2, py+40, bw-14)
                  ctx.restore()
                }
              }
            } else {
              ctx.fillStyle = '#34d399'
              ctx.font = '800 16px system-ui'
              ctx.textAlign = 'center'
              ctx.fillText(`★ 对决通关 · 得分 ${scoreRef.current}/${duelRounds.length * 100}`, W / 2, H * 0.56)
            }
          } else if (game.templateId === 'param_balance' && balSpec) {
            const padX = 24
            const padY = 38
            const gw = W - padX * 2
            const gh = H - padY - 16
            const bandTop = padY + gh * 0.32
            const bandH = gh * 0.36
            ctx.fillStyle = 'rgba(16, 185, 129, 0.18)'
            ctx.strokeStyle = 'rgba(52, 211, 153, 0.7)'
            ctx.setLineDash([4, 4])
            ctx.fillRect(padX, bandTop, gw, bandH)
            ctx.strokeRect(padX, bandTop, gw, bandH)
            ctx.setLineDash([])
            ctx.fillStyle = '#6ee7b7'
            ctx.font = '700 9.5px system-ui'
            ctx.textAlign = 'right'
            ctx.fillText(balSpec.targetZoneLabel.slice(0, 26), padX + gw - 6, bandTop + 14)

            const drawCalibratedCurve = (col: string, val: number, target: [number, number], phase: number) => {
              const mid = (target[0] + target[1]) / 2
              const half = Math.max(4, (target[1] - target[0]) / 2)
              const norm = (val - mid) / half
              const base = Math.max(0.1, Math.min(0.9, 0.5 + norm * 0.14))
              const amp = Math.abs(norm) <= 1 ? 0.032 : Math.min(0.18, 0.045 + (Math.abs(norm) - 1) * 0.048)
              ctx.strokeStyle = col
              ctx.lineWidth = 2.8
              ctx.beginPath()
              for (let i = 0; i <= 72; i++) {
                const u = i / 72
                const x = padX + u * gw
                const wave = Math.sin(u * Math.PI * 5 - now * 0.004 + phase) * amp
                const y = padY + gh * (1 - Math.max(0.06, Math.min(0.94, base + wave)))
                if (i === 0) ctx.moveTo(x, y)
                else ctx.lineTo(x, y)
              }
              ctx.stroke()
            }
            drawCalibratedCurve(styleMeta.accent, paramARef.current, balSpec.targetA, 0)
            drawCalibratedCurve(styleMeta.secondary, paramBRef.current, balSpec.targetB, 1.9)
          } else if (game.templateId === 'forensics_scan') {
            const lx = lensRef.current.x * W
            const ly = lensRef.current.y * H
            const lensR = 48
            const cardW = Math.min(138, W * 0.43)
            const cardH = 38

            clues.forEach((c) => {
              const cx = c.x * W
              const cy = c.y * H
              const found = foundRef.current.includes(c.id)
              ctx.fillStyle = found ? 'rgba(239,68,68,0.22)' : 'rgba(255,255,255,0.08)'
              ctx.strokeStyle = found ? '#ef4444' : `${styleMeta.accent}66`
              ctx.lineWidth = found ? 2 : 1.2
              ctx.beginPath()
              ctx.roundRect(cx - cardW / 2, cy - cardH / 2, cardW, cardH, 8)
              ctx.fill()
              ctx.stroke()
              ctx.fillStyle = found ? '#fca5a5' : '#f8fafc'
              ctx.font = '700 9.5px system-ui'
              ctx.textAlign = 'center'
              ctx.fillText(c.label.slice(0, W < 360 ? 16 : 22), cx, cy + 3)
            })

            ctx.save()
            ctx.beginPath()
            ctx.arc(lx, ly, lensR, 0, Math.PI * 2)
            ctx.clip()
            ctx.fillStyle = `${styleMeta.accent}26`
            ctx.fillRect(lx - lensR, ly - lensR, lensR * 2, lensR * 2)
            clues.forEach((c) => {
              const cx = Math.max(68, Math.min(W - 68, c.x * W))
              const cy = c.y * H
              ctx.fillStyle = '#fef08a'
              ctx.font = '700 8.5px system-ui'
              ctx.textAlign = 'center'
              ctx.fillText(c.inspectHint.slice(0, 22), cx, cy - cardH / 2 - 5)
            })
            ctx.restore()

            ctx.strokeStyle = styleMeta.accent
            ctx.lineWidth = 2.6
            ctx.beginPath()
            ctx.arc(lx, ly, lensR, 0, Math.PI * 2)
            ctx.stroke()
          } else if (game.templateId === 'sop_sim') {
            const total = Math.max(1, sopSteps.length)
            const gap = (W * 0.78) / Math.max(1, total - 1)
            const startX = W * 0.11
            const cy = H * 0.56
            ctx.strokeStyle = `${styleMeta.accent}44`
            ctx.lineWidth = 3
            ctx.beginPath()
            ctx.moveTo(startX, cy)
            ctx.lineTo(startX + gap * (total - 1), cy)
            ctx.stroke()

            sopSteps.forEach((st, idx) => {
              const sx = total === 1 ? W * 0.5 : startX + idx * gap
              const done = sopDoneIds.includes(st.id)
              ctx.fillStyle = done ? '#10b981' : '#0f172a'
              ctx.strokeStyle = done ? '#6ee7b7' : styleMeta.accent
              ctx.lineWidth = 2.2
              ctx.beginPath()
              ctx.arc(sx, cy, 18, 0, Math.PI * 2)
              ctx.fill()
              ctx.stroke()
              ctx.fillStyle = done ? '#04120e' : '#ffffff'
              ctx.font = '800 11px ui-monospace, monospace'
              ctx.textAlign = 'center'
              ctx.fillText(done ? '✓' : '?', sx, cy + 4)
              ctx.fillStyle = done ? '#6ee7b7' : '#94a3b8'
              ctx.font = '600 9px system-ui'
              ctx.fillText(done ? st.label.slice(0, 8) : `工序 #${idx + 1}`, sx, cy + 34)
            })
          }

          // Update & Draw Celebration / Damage Particle Bursts
          particlesRef.current = particlesRef.current
            .map((p) => ({
              ...p,
              x: p.x + p.vx * dt,
              y: p.y + p.vy * dt,
              vy: p.vy + 180 * dt,
              life: p.life - dt * 1.9,
            }))
            .filter((p) => p.life > 0)
          particlesRef.current.forEach((p) => {
            ctx.globalAlpha = Math.max(0, p.life)
            ctx.fillStyle = p.color
            ctx.beginPath()
            ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2)
            ctx.fill()
          })
          ctx.globalAlpha = 1

          // Screen Flash Overlay
          if (Math.abs(flashRef.current) > 0.02) {
            ctx.fillStyle =
              flashRef.current > 0
                ? `rgba(16,185,129,${flashRef.current * 0.22})`
                : `rgba(244,63,94,${-flashRef.current * 0.24})`
            ctx.fillRect(0, 0, W, H)
            flashRef.current *= 0.86
          }

          ctx.restore()
        }
      }
      raf = requestAnimationFrame(loop)
    }

    raf = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(raf)
  }, [game, styleMeta, terminalTasks, duelRounds, balSpec, clues, sopSteps, sopDoneIds])

  return (
    <div className="space-y-2.5">
      <div className="relative w-full aspect-[16/10] rounded-[14px] overflow-hidden border border-white/15 bg-[#040812] select-none touch-none shadow-lg">
        <canvas
          ref={canvasRef}
          onPointerDown={(e) => handleForensicsPointer(e.clientX, e.clientY, true)}
          onPointerMove={(e) => handleForensicsPointer(e.clientX, e.clientY, false)}
          className={`w-full h-full block ${game.templateId === 'forensics_scan' ? 'cursor-crosshair' : ''}`}
        />
      </div>

      {/* Mode 0: Terminal Runner Controls */}
      {game.templateId === 'terminal_lab' && termIdx < terminalTasks.length && !completed && (
        <div className="space-y-2">
          <div className="text-xs font-bold text-cyan-200 flex items-center justify-center gap-1.5 text-center">
            <Terminal className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
            <span>{terminalTasks[termIdx].missionTitle}</span>
          </div>
          <div className="grid grid-cols-1 gap-1.5">
            {terminalTasks[termIdx].options.map((opt) => {
              const isPicked = termPicked?.code === opt.code
              return (
                <button
                  key={opt.code}
                  type="button"
                  onClick={() => handleRunTerminalOption(opt)}
                  className="w-full px-3 py-2 rounded-[10px] border text-left font-mono text-xs font-bold flex items-center justify-between gap-2 cursor-pointer transition active:scale-[0.98]"
                  style={{
                    background: isPicked
                      ? opt.isCorrect
                        ? 'rgba(16,185,129,0.24)'
                        : 'rgba(244,63,94,0.22)'
                      : `${styleMeta.accent}18`,
                    borderColor: isPicked
                      ? opt.isCorrect
                        ? '#34d399'
                        : '#fb7185'
                      : `${styleMeta.accent}66`,
                    color: '#f8fafc',
                  }}
                >
                  <span className="truncate">{opt.code}</span>
                  <span className="text-[10.5px] font-sans font-semibold text-cyan-200 shrink-0 flex items-center gap-1">
                    <Play className="w-3 h-3 fill-current" /> 运行比对
                  </span>
                </button>
              )
            })}
          </div>
        </div>
      )}

      {/* Mode 1: Order Duel Controls */}
      {game.templateId === 'order_duel' && duelIdx < duelRounds.length && (
        <div className="space-y-2">
          <div className="text-xs font-bold text-amber-200 text-center">
            第 {duelIdx + 1}/{duelRounds.length} 题：{duelRounds[duelIdx].prompt}
          </div>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => handleDuelPick('left')}
              className="h-10 px-2.5 rounded-[10px] font-bold text-xs text-white border cursor-pointer active:scale-95 transition"
              style={{ background: `${styleMeta.accent}24`, borderColor: styleMeta.accent }}
            >
              ◀ {duelRounds[duelIdx].leftLabel}
            </button>
            <button
              type="button"
              onClick={() => handleDuelPick('right')}
              className="h-10 px-2.5 rounded-[10px] font-bold text-xs text-white border cursor-pointer active:scale-95 transition"
              style={{ background: `${styleMeta.secondary}24`, borderColor: styleMeta.secondary }}
            >
              {duelRounds[duelIdx].rightLabel} ▶
            </button>
          </div>
        </div>
      )}

      {/* Mode 2: Param Balance Controls */}
      {game.templateId === 'param_balance' && balSpec && (
        <div className="space-y-2">
          <div className="text-[11px] font-mono text-cyan-200 text-center">{balSpec.formulaText}</div>
          <div className="grid grid-cols-2 gap-3">
            <label className="space-y-1">
              <div className="flex justify-between text-[11px]">
                <span className="text-slate-300">{balSpec.paramALabel}</span>
                <span className="font-mono font-bold text-white">{paramA}%</span>
              </div>
              <input
                type="range"
                min={10}
                max={95}
                value={paramA}
                onChange={(e) => setParamA(Number(e.target.value))}
                className="w-full accent-cyan-400 cursor-pointer"
              />
            </label>
            <label className="space-y-1">
              <div className="flex justify-between text-[11px]">
                <span className="text-slate-300">{balSpec.paramBLabel}</span>
                <span className="font-mono font-bold text-white">{paramB}%</span>
              </div>
              <input
                type="range"
                min={10}
                max={95}
                value={paramB}
                onChange={(e) => setParamB(Number(e.target.value))}
                className="w-full accent-amber-400 cursor-pointer"
              />
            </label>
          </div>
          <button
            type="button"
            onClick={handleLockBalance}
            className="w-full h-9 rounded-[10px] font-bold text-xs text-slate-950 flex items-center justify-center gap-1.5 cursor-pointer"
            style={{ background: 'linear-gradient(135deg, #10b981, #34d399)' }}
          >
            <Sparkles className="w-3.5 h-3.5" />
            锁定稳态参数核验
          </button>
        </div>
      )}

      {/* Mode 4: SOP Sim Controls */}
      {game.templateId === 'sop_sim' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
          {[2, 0, 3, 1]
            .filter((i) => i < sopSteps.length)
            .concat(sopSteps.map((_, i) => i).filter((i) => i >= 4))
            .map((origIdx) => {
              const step = sopSteps[origIdx]
              const done = sopDoneIds.includes(step.id)
              return (
                <button
                  key={step.id}
                  type="button"
                  disabled={done}
                  onClick={() => handleSopStep(step.id)}
                  className="px-2.5 py-2 rounded-[10px] border text-left text-[11px] font-semibold flex items-center gap-1.5 cursor-pointer transition disabled:opacity-45"
                  style={{
                    background: done ? 'rgba(16,185,129,0.16)' : 'rgba(255,255,255,0.05)',
                    borderColor: done ? '#10b981' : 'rgba(255,255,255,0.14)',
                    color: done ? '#6ee7b7' : '#f1f5f9',
                  }}
                >
                  {done && <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />}
                  <span className="truncate">{step.label}</span>
                </button>
              )
            })}
        </div>
      )}

      {/* Feedback & Restart */}
      <div className="flex items-center justify-between gap-2">
        <div
          className="flex-1 px-2.5 py-1.5 rounded-[9px] text-[11px] leading-snug"
          style={{
            background:
              msgKind === 'ok'
                ? 'rgba(16,185,129,0.16)'
                : msgKind === 'err'
                  ? 'rgba(239,68,68,0.16)'
                  : 'rgba(255,255,255,0.06)',
            color: msgKind === 'ok' ? '#6ee7b7' : msgKind === 'err' ? '#fca5a5' : '#cbd5e1',
          }}
        >
          {msg}
        </div>
        <button
          type="button"
          onClick={() => setRunKey((k) => k + 1)}
          className="h-8 px-2.5 rounded-[9px] bg-white/10 hover:bg-white/18 text-slate-200 text-[11px] font-semibold flex items-center gap-1 cursor-pointer shrink-0"
        >
          <RotateCcw className="w-3 h-3" />
          重玩
        </button>
      </div>
    </div>
  )
}
