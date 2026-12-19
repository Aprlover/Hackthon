import { CheckCircle2, RotateCcw, Sparkles } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import {
  GAME_ART_STYLE_META,
  type ForgedGameItem,
} from '../../utils/gameForgeStore'
import { gameSfx } from '../../utils/miniGameAudio'
import { setupHiDpiCanvas } from '../minigames/types'

interface Props {
  game: ForgedGameItem
  onFinish?: (score: number, maxScore: number, summary: string) => void
}

/**
 * Engine A — Deterministic Rule-Compiled Canvas 2D Player
 * Supports 4 distinct knowledge-in-rules mechanics:
 *   1) order_duel: real-time descending comparison/order duel on tracks
 *   2) param_balance: coupled 2-slider dynamic equilibrium curve oscilloscope
 *   3) forensics_scan: draggable magnifying scanner revealing neutral clues (zero spoilers!)
 *   4) sop_sim: step-by-step experimental SOP workbench with real out-of-order consequences
 */
export function CanvasDslPlayer({ game, onFinish }: Props) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const styleMeta =
    GAME_ART_STYLE_META.find((s) => s.id === game.artStyle) || GAME_ART_STYLE_META[0]

  // Shared run counter for restart
  const [runKey, setRunKey] = useState(0)
  const [msg, setMsg] = useState(game.dslSpec.objective)
  const [msgKind, setMsgKind] = useState<'idle' | 'ok' | 'err'>('idle')
  const [completed, setCompleted] = useState(false)

  // Mode 1: order_duel state
  const duelRounds = game.dslSpec.duelRounds || []
  const [duelIdx, setDuelIdx] = useState(0)
  const [duelScore, setDuelScore] = useState(0)
  const [duelCombo, setDuelCombo] = useState(0)
  const duelYRef = useRef(0.14)
  const duelIdxRef = useRef(0)
  const duelScoreRef = useRef(0)
  const completedRef = useRef(false)
  const flashRef = useRef(0)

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

  // Reset when game spec, iteration history, or restart changes
  useEffect(() => {
    setDuelIdx(0)
    duelIdxRef.current = 0
    duelYRef.current = 0.14
    setDuelScore(0)
    duelScoreRef.current = 0
    setDuelCombo(0)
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
  }, [game.id, game.templateId, game.dslSpec.objective, game.iterationHistory.length, duelRounds.length, runKey])

  useEffect(() => {
    duelIdxRef.current = duelIdx
  }, [duelIdx])
  useEffect(() => {
    duelScoreRef.current = duelScore
  }, [duelScore])
  useEffect(() => {
    completedRef.current = completed
  }, [completed])
  useEffect(() => {
    paramARef.current = paramA
  }, [paramA])
  useEffect(() => {
    paramBRef.current = paramB
  }, [paramB])
  useEffect(() => {
    foundRef.current = foundFaults
  }, [foundFaults])

  // Handlers
  const handleDuelPick = (side: 'left' | 'right') => {
    if (completed || duelIdx >= duelRounds.length) return
    const cur = duelRounds[duelIdx]
    const correct = side === cur.winner
    const nextScore = duelScore + (correct ? 100 : 0)
    const nextCombo = correct ? duelCombo + 1 : 0
    setDuelScore(nextScore)
    setDuelCombo(nextCombo)
    flashRef.current = correct ? 1 : -1
    if (correct) {
      gameSfx.playStepClear()
      setMsgKind('ok')
      setMsg(`✓ 精准决断！${cur.ruleReason}`)
    } else {
      gameSfx.playError()
      setMsgKind('err')
      setMsg(`✕ 规则偏差：${cur.ruleReason}`)
    }
    const nextIdx = duelIdx + 1
    setDuelIdx(nextIdx)
    duelYRef.current = 0.14
    if (nextIdx >= duelRounds.length) {
      setCompleted(true)
      const maxS = duelRounds.length * 100
      gameSfx.playVictory()
      onFinish?.(nextScore, maxS, `顺序/复杂度对决完成，得分 ${nextScore}/${maxS}`)
    }
  }

  const handleLockBalance = () => {
    if (!balSpec) return
    const okA = paramA >= balSpec.targetA[0] && paramA <= balSpec.targetA[1]
    const okB = paramB >= balSpec.targetB[0] && paramB <= balSpec.targetB[1]
    if (okA && okB) {
      setCompleted(true)
      setMsgKind('ok')
      setMsg(`★ 稳态锁死！${balSpec.successReason}`)
      gameSfx.playVictory()
      onFinish?.(100, 100, `参数动态平衡校准达标（X=${paramA}, Y=${paramB}）`)
    } else {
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

  const handleForensicsPointer = (clientX: number, clientY: number, isClick: boolean) => {
    if (game.templateId !== 'forensics_scan') return
    const canvas = canvasRef.current
    if (!canvas) return
    const rect = canvas.getBoundingClientRect()
    const nx = Math.max(0.08, Math.min(0.92, (clientX - rect.left) / rect.width))
    const ny = Math.max(0.12, Math.min(0.88, (clientY - rect.top) / rect.height))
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
            gameSfx.playStepClear()
            if (next.length >= totalFaults) {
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
          setMsgKind('err')
          setMsg(`误判啦！${clue.verdictReason}`)
          gameSfx.playError()
        }
        return
      }
    }
  }

  const handleSopStep = (stepId: string) => {
    if (completed || sopDoneIds.includes(stepId)) return
    const step = sopSteps.find((s) => s.id === stepId)
    if (!step) return
    const expectedOrder = sopDoneIds.length
    if (step.safeOrder === expectedOrder) {
      const next = [...sopDoneIds, stepId]
      setSopDoneIds(next)
      gameSfx.playStepClear()
      if (next.length >= sopSteps.length) {
        setCompleted(true)
        const score = Math.max(60, 100 - sopMistakes * 15)
        setMsgKind('ok')
        setMsg(`★ 实验 SOP 全流程规范完成！（失误 ${sopMistakes} 次 · 规范分 ${score}）`)
        gameSfx.playVictory()
        onFinish?.(score, 100, `分步实验 SOP 完成（规范分 ${score}/100）`)
      } else {
        setMsgKind('ok')
        setMsg(`${step.doneNote}（已完成 ${next.length}/${sopSteps.length} 步）`)
      }
    } else {
      setSopMistakes((m) => m + 1)
      setMsgKind('err')
      setMsg(`⚠ 违规预警：${step.hazardWarning}`)
      gameSfx.playError()
    }
  }

  // Animated 60fps Canvas 2D Loop
  useEffect(() => {
    let raf = 0
    let lastTs = performance.now()

    const loop = (now: number) => {
      const dt = Math.min(0.04, (now - lastTs) / 1000)
      lastTs = now
      const canvas = canvasRef.current
      if (canvas) {
        const rect = canvas.getBoundingClientRect()
        const W = Math.max(280, rect.width)
        const H = Math.max(195, rect.height)
        const ctx = setupHiDpiCanvas(canvas, W, H)
        if (ctx) {
          // Styled background
          ctx.fillStyle = styleMeta.bg
          ctx.fillRect(0, 0, W, H)

          // Style-specific grid / texture
          ctx.strokeStyle = `${styleMeta.accent}1f`
          ctx.lineWidth = 1
          const step = game.artStyle === 'pixel_arcade' ? 20 : 28
          for (let x = 0; x < W; x += step) {
            ctx.beginPath()
            ctx.moveTo(x, 0)
            ctx.lineTo(x, H)
            ctx.stroke()
          }
          for (let y = 0; y < H; y += step) {
            ctx.beginPath()
            ctx.moveTo(0, y)
            ctx.lineTo(W, y)
            ctx.stroke()
          }

          // Top diegetic rule banner
          ctx.fillStyle = 'rgba(0,0,0,0.45)'
          ctx.fillRect(0, 0, W, 24)
          ctx.fillStyle = styleMeta.secondary
          ctx.font = '700 10px system-ui'
          ctx.textAlign = 'center'
          ctx.fillText(game.dslSpec.ruleBanner, W / 2, 16)

          if (game.templateId === 'order_duel') {
            // Danger floor line
            const dangerY = H - 24
            ctx.strokeStyle = 'rgba(244, 63, 94, 0.7)'
            ctx.setLineDash([5, 5])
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
                // Real timeout penalty: combo breaks, red flash, show rule explanation, advance round!
                duelYRef.current = 0.14
                const nextIdx = idx + 1
                duelIdxRef.current = nextIdx
                flashRef.current = -1
                gameSfx.playError()
                setDuelCombo(0)
                setMsgKind('err')
                setMsg(`⏱ 超时失守！${cur.ruleReason}`)
                setDuelIdx(nextIdx)
                if (nextIdx >= duelRounds.length) {
                  completedRef.current = true
                  setCompleted(true)
                  const maxS = duelRounds.length * 100
                  onFinish?.(
                    duelScoreRef.current,
                    maxS,
                    `顺序/复杂度对决完成，得分 ${duelScoreRef.current}/${maxS}`,
                  )
                }
              } else {
                const py = 28 + duelYRef.current * (dangerY - 68)
                const bw = W * 0.43

                // Left Track Card
                ctx.fillStyle = `${styleMeta.accent}28`
                ctx.strokeStyle = styleMeta.accent
                ctx.lineWidth = 2
                ctx.beginPath()
                ctx.roundRect(W * 0.04, py, bw, 46, 10)
                ctx.fill()
                ctx.stroke()
                ctx.fillStyle = '#ffffff'
                ctx.font = '700 11px system-ui'
                ctx.textAlign = 'center'
                ctx.fillText(cur.leftLabel.slice(0, 16), W * 0.04 + bw / 2, py + 27)

                // Right Track Card
                ctx.fillStyle = `${styleMeta.secondary}26`
                ctx.strokeStyle = styleMeta.secondary
                ctx.beginPath()
                ctx.roundRect(W * 0.53, py, bw, 46, 10)
                ctx.fill()
                ctx.stroke()
                ctx.fillStyle = '#ffffff'
                ctx.fillText(cur.rightLabel.slice(0, 16), W * 0.53 + bw / 2, py + 27)
              }
            } else {
              ctx.fillStyle = '#34d399'
              ctx.font = '800 16px system-ui'
              ctx.textAlign = 'center'
              ctx.fillText(`★ 对决通关 · 得分 ${duelScoreRef.current}/${duelRounds.length * 100}`, W / 2, H * 0.54)
            }

            if (Math.abs(flashRef.current) > 0.02) {
              ctx.fillStyle =
                flashRef.current > 0
                  ? `rgba(16,185,129,${flashRef.current * 0.25})`
                  : `rgba(244,63,94,${-flashRef.current * 0.25})`
              ctx.fillRect(0, 0, W, H)
              flashRef.current *= 0.88
            }
          } else if (game.templateId === 'param_balance' && balSpec) {
            const padX = 24
            const padY = 34
            const gw = W - padX * 2
            const gh = H - padY - 18

            // Target green equilibrium band (normalized: curves enter band iff param ∈ [target[0], target[1]]!)
            const bandTop = padY + gh * 0.32
            const bandH = gh * 0.36
            ctx.fillStyle = 'rgba(16, 185, 129, 0.16)'
            ctx.strokeStyle = 'rgba(52, 211, 153, 0.65)'
            ctx.setLineDash([4, 4])
            ctx.fillRect(padX, bandTop, gw, bandH)
            ctx.strokeRect(padX, bandTop, gw, bandH)
            ctx.setLineDash([])
            ctx.fillStyle = '#6ee7b7'
            ctx.font = '700 9.5px system-ui'
            ctx.textAlign = 'right'
            ctx.fillText(balSpec.targetZoneLabel.slice(0, 26), padX + gw - 6, bandTop + 14)

            const a = paramARef.current
            const b = paramBRef.current

            const drawCalibratedCurve = (col: string, val: number, target: [number, number], phase: number) => {
              const mid = (target[0] + target[1]) / 2
              const half = Math.max(4, (target[1] - target[0]) / 2)
              // norm ∈ [-1, 1] strictly iff val ∈ [target[0], target[1]]!
              const norm = (val - mid) / half
              const base = Math.max(0.1, Math.min(0.9, 0.5 + norm * 0.14))
              const amp = Math.abs(norm) <= 1 ? 0.032 : Math.min(0.18, 0.045 + (Math.abs(norm) - 1) * 0.048)
              ctx.strokeStyle = col
              ctx.lineWidth = 2.6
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
            drawCalibratedCurve(styleMeta.accent, a, balSpec.targetA, 0)
            drawCalibratedCurve(styleMeta.secondary, b, balSpec.targetB, 1.9)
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

            // Scanner lens reveals NEUTRAL forensic hints only (never says "wrong/correct")!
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
            // Visual bench progress nodes — NEVER spoils uncompleted step labels!
            const total = Math.max(1, sopSteps.length)
            const gap = (W * 0.78) / Math.max(1, total - 1)
            const startX = W * 0.11
            const cy = H * 0.54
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
        }
      }
      raf = requestAnimationFrame(loop)
    }

    raf = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(raf)
  }, [game, styleMeta, duelRounds, duelScore, balSpec, clues, sopSteps, sopDoneIds])

  return (
    <div className="space-y-2.5">
      <div className="relative w-full aspect-[16/10] rounded-[14px] overflow-hidden border border-white/15 bg-[#040812] select-none touch-none">
        <canvas
          ref={canvasRef}
          onPointerDown={(e) => handleForensicsPointer(e.clientX, e.clientY, true)}
          onPointerMove={(e) => handleForensicsPointer(e.clientX, e.clientY, false)}
          className={`w-full h-full block ${game.templateId === 'forensics_scan' ? 'cursor-crosshair' : ''}`}
        />
      </div>

      {/* Mode-Specific Controls */}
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

      {game.templateId === 'sop_sim' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
          {([2, 0, 3, 1].filter((i) => i < sopSteps.length).concat(sopSteps.map((_, i) => i).filter((i) => i >= 4))).map(
            (origIdx) => {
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
            },
          )}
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
