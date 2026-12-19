import {
  AlertTriangle,
  CheckCircle2,
  Droplets,
  Eye,
  FileDown,
  FlaskConical,
  Minus,
  Plus,
  RotateCcw,
  Sparkles,
} from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { recordAchievementEvent } from '../../utils/achievementStore'
import { downloadDisciplineLabSheetHtml } from '../../utils/labReportExport'
import { gameSfx } from '../../utils/miniGameAudio'
import { drawCoverBackdrop, setupHiDpiCanvas, useBackdropImage, type MiniGameProps } from './types'

type SopPhase =
  | 'leak_check'
  | 'water_rinse'
  | 'std_rinse'
  | 'flask_prep'
  | 'bubble_purge'
  | 'read_v1'
  | 'titrate'
  | 'read_v2_calc'
  | 'done'

const SOP_STEPS_ORDER: Array<{ id: SopPhase; short: string }> = [
  { id: 'leak_check', short: '1.检漏' },
  { id: 'water_rinse', short: '2.水洗' },
  { id: 'std_rinse', short: '3.润洗管' },
  { id: 'flask_prep', short: '4.锥形瓶' },
  { id: 'bubble_purge', short: '5.排气泡' },
  { id: 'read_v1', short: '6.初读V₁' },
  { id: 'titrate', short: '7.摇瓶滴定' },
  { id: 'read_v2_calc', short: '8.终读验算' },
]

// True experimental parameters: 20.00 mL of 0.105 mol/L HCl titrated with 0.100 mol/L NaOH
// True equivalence volume ΔV = 21.00 mL; Initial reading V1 = 1.20 mL -> True V2 = 22.20 mL
const TRUE_V1 = 1.2
const C_STD = 0.1
const V_ACID = 20.0
const TRUE_C_ACID = 0.105 // mol/L (not a cliché 0.100 so calculation is authentic!)

/**
 * Elementia Duchy — Full Real-World Chemistry Acid-Base Titration SOP Lab + Stage 2 Atom Conservation
 */
export function ChemistryTitrationGame({ onComplete }: MiniGameProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const backdrop = useBackdropImage('/assets/minigames/elementia.jpg')

  const [stage, setStage] = useState<1 | 2>(1)
  const [stage1Done, setStage1Done] = useState(false)
  const [stage2Done, setStage2Done] = useState(false)

  // Stage 1 SOP State
  const [sopPhase, setSopPhase] = useState<SopPhase>('leak_check')
  const [sopErrors, setSopErrors] = useState<string[]>([])
  const [skippedStdRinse, setSkippedStdRinse] = useState(false)
  const [rinsedFlaskMistake, setRinsedFlaskMistake] = useState(false)
  const [eyeAngleDeg, setEyeAngleDeg] = useState(18) // >0 俯视偏小, 0 平视, <0 仰视偏大
  const [v1Locked, setV1Locked] = useState<number>(TRUE_V1)
  const [naohAdded, setNaohAdded] = useState(0)
  const [pouring, setPouring] = useState(false)
  const [swirledFresh, setSwirledFresh] = useState(true)
  const [endpointHoldSec, setEndpointHoldSec] = useState(0)
  const [eyeAngleV2, setEyeAngleV2] = useState(-16)
  const [v2Locked, setV2Locked] = useState<number | null>(null)
  const [calcInput, setCalcInput] = useState('')
  const [titrationMsg, setTitrationMsg] = useState(
    '第 1 步（检漏）：向碱式/酸式滴定管注入少量水，旋转活塞检查是否漏液。',
  )
  const [titrationKind, setTitrationKind] = useState<'idle' | 'ok' | 'err' | 'warn'>('idle')
  const [stepLogs, setStepLogs] = useState<Array<{ step: string; status: 'pass' | 'warn' | 'fail'; detail: string }>>([])

  // Stage 2 Equation Coefficients: a Al + b HCl -> c AlCl3 + d H2 (answer: 2, 6, 2, 3)
  const [coef, setCoef] = useState({ a: 1, b: 2, c: 1, d: 1 })
  const [balMsg, setBalMsg] = useState('调节化学计量数，令左右两侧 Al、H、Cl 原子球数量守恒且为最简整数比。')
  const [balKind, setBalKind] = useState<'idle' | 'ok' | 'err'>('idle')

  const naohRef = useRef(naohAdded)
  const pouringRef = useRef(pouring)
  const stageRef = useRef(stage)
  const sopPhaseRef = useRef(sopPhase)
  const eyeAngleRef = useRef(eyeAngleDeg)
  const eyeAngleV2Ref = useRef(eyeAngleV2)
  const coefRef = useRef(coef)
  const dropletsRef = useRef<Array<{ y: number; vy: number }>>([])
  const splashRef = useRef(0)
  const swirlAnimRef = useRef(0)
  const bubbleTrapRef = useRef(true)

  useEffect(() => {
    naohRef.current = naohAdded
  }, [naohAdded])
  useEffect(() => {
    pouringRef.current = pouring
  }, [pouring])
  useEffect(() => {
    stageRef.current = stage
  }, [stage])
  useEffect(() => {
    sopPhaseRef.current = sopPhase
  }, [sopPhase])
  useEffect(() => {
    eyeAngleRef.current = eyeAngleDeg
  }, [eyeAngleDeg])
  useEffect(() => {
    eyeAngleV2Ref.current = eyeAngleV2
  }, [eyeAngleV2])
  useEffect(() => {
    coefRef.current = coef
  }, [coef])

  // If student skipped standard-solution burette rinse, NaOH is diluted (~92% effective concentration),
  // requiring MORE volume to reach equivalence -> authentic high-concentration systematic error!
  const effectiveStdConc = skippedStdRinse ? C_STD * 0.92 : C_STD
  const trueEquivVolume = (TRUE_C_ACID * V_ACID) / effectiveStdConc // ~21.00 mL (or ~22.83 mL if diluted!)

  // Realistic phenolphthalein endpoint model:
  // - Acidic before equivalence (excessMl < -0.02): colorless (pH < 7.0)
  // - Equivalence / pale-pink 30s endpoint window (-0.02 <= excessMl <= 0.35 mL, i.e., <1.7% titration error):
  //   smoothly spans phenolphthalein transition pH 8.2–9.8 so real +0.05mL half-drop & +0.15mL drop reliably capture endpoint!
  // - Over-titrated excess (excessMl > 0.35 mL): deep magenta alkaline overshoot (pH > 10.4)
  const computePh = (vAdded: number): number => {
    const excessMl = vAdded - trueEquivVolume
    if (excessMl < -0.02) {
      const totalV = V_ACID + vAdded
      const excessAcidMol = TRUE_C_ACID * V_ACID - effectiveStdConc * vAdded
      return Math.max(1.0, Math.min(6.95, -Math.log10(Math.max(1e-7, excessAcidMol / totalV))))
    }
    if (excessMl <= 0.35) {
      const t = Math.max(0, Math.min(1, (excessMl + 0.02) / 0.37))
      return Number((8.25 + t * 1.55).toFixed(2))
    }
    const totalV = V_ACID + vAdded
    const excessOhMol = effectiveStdConc * (excessMl - 0.25)
    return Math.min(13.0, Math.max(10.45, 14 + Math.log10(Math.max(1e-4, excessOhMol / totalV))))
  }

  // Burette 0-mark is at TOP! Looking down (俯视 eyeAngle > 0) reads SMALLER; looking up (仰视 < 0) reads LARGER!
  const apparentReading = (trueVal: number, angleDeg: number): number => {
    return Number(Math.max(0, trueVal - angleDeg * 0.025).toFixed(2))
  }

  const pushLog = (step: string, status: 'pass' | 'warn' | 'fail', detail: string) => {
    setStepLogs((prev) => [...prev.filter((x) => x.step !== step), { step, status, detail }])
  }

  // Hold-to-pour interval during titration phase
  useEffect(() => {
    if (!pouring || stage !== 1 || sopPhase !== 'titrate') return
    const timer = window.setInterval(() => {
      setNaohAdded((prev) => {
        const next = Math.min(28, Number((prev + 0.45).toFixed(2)))
        if (next !== prev) {
          dropletsRef.current.push({ y: 0.34, vy: 0.6 })
          splashRef.current = Math.min(1, splashRef.current + 0.35)
          setSwirledFresh(false)
          setEndpointHoldSec(0)
          gameSfx.playBubble(400 + next * 12)
        }
        return next
      })
    }, 105)
    return () => window.clearInterval(timer)
  }, [pouring, stage, sopPhase])

  const addControlledDrop = (delta: number) => {
    setNaohAdded((prev) => {
      const next = Math.min(28, Number((prev + delta).toFixed(2)))
      dropletsRef.current.push({ y: 0.34, vy: 0.55 })
      splashRef.current = 0.6
      setSwirledFresh(false)
      setEndpointHoldSec(0)
      gameSfx.playBubble(500 + next * 10)
      return next
    })
  }

  const handleSwirlFlask = () => {
    swirlAnimRef.current = 1
    setSwirledFresh(true)
    gameSfx.playTap(560)
    const ph = computePh(naohAdded)
    if (ph >= 8.1 && ph <= 10.2) {
      setEndpointHoldSec(30)
      setTitrationKind('ok')
      setTitrationMsg('锥形瓶充分摇匀后呈稳定浅粉红，静置 30s 不褪色！可点击「确认滴定终点」进入末读数！')
    } else if (ph < 8.1) {
      setEndpointHoldSec(0)
      setTitrationKind('idle')
      setTitrationMsg(
        Math.abs(naohAdded - trueEquivVolume) < 1.5
          ? '摇匀后落点局部浅红迅速褪去——已接近滴定终点，请改用「半滴 +0.05mL」或「+0.15mL」谨慎滴加！'
          : '摇匀后溶液恢复无色，说明仍呈酸性，请继续边滴边摇。',
      )
    } else {
      setEndpointHoldSec(0)
      setTitrationKind('err')
      setTitrationMsg('摇匀后溶液呈深洋红色，碱液已过量！请点「重做滴定」重新精准控制终点。')
      gameSfx.playError()
    }
  }

  const handleConfirmEndpoint = () => {
    const ph = computePh(naohAdded)
    if (!swirledFresh) {
      setTitrationKind('warn')
      setTitrationMsg('请先点击「摇匀锥形瓶」确认浅粉红色 30s 不褪色，避免局部过碱假终点！')
      gameSfx.playError()
      return
    }
    if (ph >= 8.1 && ph <= 10.2) {
      pushLog('摇瓶滴定至终点', 'pass', `酚酞由无色变为浅粉红且 30s 不褪色，实际滴入 ΔV=${naohAdded.toFixed(2)} mL`)
      setSopPhase('read_v2_calc')
      setV2Locked(null)
      setTitrationKind('ok')
      setTitrationMsg('已到达滴定终点！请先将视线调至「平视弯月面」锁定末读数 V₂，再代入公式计算待测酸浓度。')
      gameSfx.playStepClear()
    } else if (ph < 8.1) {
      setTitrationKind('err')
      setTitrationMsg('溶液尚未稳定显浅粉红，滴定未达终点！请继续滴加并摇匀观察变色。')
      gameSfx.playError()
    } else {
      setTitrationKind('err')
      setTitrationMsg('溶液已呈深红（强碱过量滴过头），无法作为准确终点！请点「重做滴定」。')
      gameSfx.playError()
    }
  }

  const handleVerifyCalculation = () => {
    if (v2Locked === null) {
      setTitrationKind('err')
      setTitrationMsg('请先平视弯月面并点击「锁定末读数 V₂」。')
      gameSfx.playError()
      return
    }
    const deltaV = v2Locked - v1Locked
    const expectedFromReadings = (C_STD * deltaV) / V_ACID
    const userVal = Number(calcInput.trim())
    if (!Number.isFinite(userVal) || userVal <= 0) {
      setTitrationKind('err')
      setTitrationMsg('请输入合法的浓度数值（单位 mol/L，例如保留 3 位小数）。')
      gameSfx.playError()
      return
    }
    if (Math.abs(userVal - expectedFromReadings) <= 0.004) {
      const zeroAccident = sopErrors.length === 0 && !skippedStdRinse && !rinsedFlaskMistake
      pushLog(
        '末读数与浓度计算',
        zeroAccident ? 'pass' : 'warn',
        `V₁=${v1Locked.toFixed(2)}mL, V₂=${v2Locked.toFixed(2)}mL, 算得 c(测)=${userVal.toFixed(4)} mol/L${
          skippedStdRinse ? '（因跳过标准液润洗，测得结果系统性偏高！）' : ''
        }`,
      )
      setSopPhase('done')
      setStage1Done(true)
      setTitrationKind(zeroAccident ? 'ok' : 'warn')
      setTitrationMsg(
        zeroAccident
          ? `★ 零事故完美通关！测得 c(HCl) = ${userVal.toFixed(4)} mol/L（真值 ${TRUE_C_ACID.toFixed(3)} mol/L），规范误差 < 2%！`
          : `✓ 验算公式正确（算得 ${userVal.toFixed(4)} mol/L），但因前置操作存在失误（${sopErrors.join('；')}）导致结果偏差。可导出实验单复盘或重置挑战零事故勋章！`,
      )
      if (zeroAccident) {
        recordAchievementEvent('chem_sop_zero_error', 1, 'set')
      }
      gameSfx.playStepClear()
      if (stage2Done) {
        gameSfx.playVictory()
        onComplete(
          `完成酸碱滴定 8 步规范 SOP（c=${userVal.toFixed(3)}mol/L${zeroAccident ? '·零事故' : ''}）与原子守恒配平`,
          2,
          2,
        )
      }
    } else {
      setTitrationKind('err')
      setTitrationMsg(
        `代入结果有误！请核对公式 c(测) = c(标)·(V₂ - V₁) / V(酸)，其中 c(标)=0.100 mol/L，V(酸)=20.00 mL，ΔV=${deltaV.toFixed(2)} mL。`,
      )
      gameSfx.playError()
    }
  }

  const handleExportChemLabSheet = () => {
    const v2Val = v2Locked ?? Number((v1Locked + naohAdded).toFixed(2))
    const calcC = ((C_STD * Math.max(0, v2Val - v1Locked)) / V_ACID).toFixed(4)
    const filename = downloadDisciplineLabSheetHtml({
      subject: '化学',
      experimentTitle: '标准 NaOH 溶液滴定未知浓度盐酸（全流程 SOP 实操单）',
      metrics: [
        { label: '标准液 c(NaOH)', value: `${C_STD.toFixed(3)} mol/L` },
        { label: '待测酸 V(HCl)', value: `${V_ACID.toFixed(2)} mL` },
        { label: '净消耗 ΔV', value: `${Math.max(0, v2Val - v1Locked).toFixed(2)} mL` },
        { label: '测得 c(HCl)', value: `${calcC} mol/L` },
      ],
      stepsLog:
        stepLogs.length > 0
          ? stepLogs
          : [{ step: '滴定操作进行中', status: 'warn', detail: '尚未完成全部 8 步，请完成实验后再次导出' }],
      formulaOrPrinciple: 'c(测) = c(标) · (V₂ - V₁) / V(酸)；以酚酞作指示剂，终点为无色→浅粉红且 30s 不褪色。',
      errorAnalysis:
        sopErrors.length === 0 && !skippedStdRinse && !rinsedFlaskMistake
          ? '本次操作零违规：严格完成了检漏、水洗、标准液润洗滴定管、未润洗锥形瓶、排气泡与平视弯月面读数。'
          : `本次实验记录到以下系统误差源：${[
              skippedStdRinse ? '未用标准液润洗滴定管导致标准液被稀释，ΔV 偏大、结果偏高' : '',
              rinsedFlaskMistake ? '误用待测酸润洗锥形瓶导致待测溶质偏多，结果偏高' : '',
              ...sopErrors,
            ]
              .filter(Boolean)
              .join('；')}。`,
    })
    recordAchievementEvent('lab_report_exporter', 1, 'set')
    setTitrationKind('ok')
    setTitrationMsg(`✅ 已导出 A4 化学滴定实验记录单：${filename}`)
  }

  const resetFullSop = () => {
    setSopPhase('leak_check')
    setSopErrors([])
    setSkippedStdRinse(false)
    setRinsedFlaskMistake(false)
    setEyeAngleDeg(18)
    setEyeAngleV2(-16)
    setV1Locked(TRUE_V1)
    setV2Locked(null)
    setNaohAdded(0)
    setSwirledFresh(true)
    setEndpointHoldSec(0)
    setCalcInput('')
    setStepLogs([])
    bubbleTrapRef.current = true
    setTitrationKind('idle')
    setTitrationMsg('实验台已全部重置！第 1 步（检漏）：检查滴定管活塞是否漏液。')
    gameSfx.playTap(440)
  }

  // Stage 2 Atom Conservation (de-spoilered!)
  const gcd = (x: number, y: number): number => (y === 0 ? x : gcd(y, x % y))
  const alL = coef.a
  const alR = coef.c
  const hL = coef.b
  const hR = 2 * coef.d
  const clL = coef.b
  const clR = 3 * coef.c
  const balanced = alL === alR && hL === hR && clL === clR

  const verifyBalance = () => {
    const g = gcd(gcd(coef.a, coef.b), gcd(coef.c, coef.d))
    if (!balanced) {
      setBalKind('err')
      setBalMsg('左右两侧原子总数尚未相等，请观察上方反应釜中 Al、H、Cl 三种微粒数目继续调节系数。')
      gameSfx.playError()
      return
    }
    if (g > 1) {
      setBalKind('err')
      setBalMsg('原子数量已守恒，但系数还不是最简整数比，请尝试约去公约数！')
      gameSfx.playError()
      return
    }
    setStage2Done(true)
    setBalKind('ok')
    setBalMsg('★ 质量守恒验证通过：2Al + 6HCl → 2AlCl₃ + 3H₂↑！')
    gameSfx.playStepClear()
    if (stage1Done) {
      gameSfx.playVictory()
      onComplete('精准完成酸碱滴定 8 步规范 SOP 实操与原子守恒配平', 2, 2)
    }
  }

  // Animated 60fps Canvas Loop
  useEffect(() => {
    let raf = 0
    let lastTs = performance.now()

    const loop = (now: number) => {
      const dt = Math.min(0.04, (now - lastTs) / 1000)
      lastTs = now
      const canvas = canvasRef.current
      if (canvas) {
        const rect = canvas.getBoundingClientRect()
        const W = Math.max(300, rect.width)
        const H = Math.max(210, rect.height)
        const ctx = setupHiDpiCanvas(canvas, W, H)
        if (ctx) {
          drawCoverBackdrop(ctx, backdrop, W, H, '#170d26', '#090612', 0.28)

          if (stageRef.current === 1) {
            const phPhase = sopPhaseRef.current
            if (phPhase === 'read_v1' || (phPhase === 'read_v2_calc' && v2Locked === null)) {
              // Magnified Meniscus Parallax Reading View!
              const isV1 = phPhase === 'read_v1'
              const trueVal = isV1 ? TRUE_V1 : Number((v1Locked + naohRef.current).toFixed(2))
              const angle = isV1 ? eyeAngleRef.current : eyeAngleV2Ref.current
              const readVal = apparentReading(trueVal, angle)
              const cx = W * 0.44
              const menY = H * 0.52

              // Glass burette zoom tube
              ctx.fillStyle = 'rgba(200, 225, 255, 0.12)'
              ctx.strokeStyle = 'rgba(196, 181, 253, 0.8)'
              ctx.lineWidth = 2
              ctx.beginPath()
              ctx.roundRect(cx - 42, 16, 84, H - 32, 8)
              ctx.fill()
              ctx.stroke()

              // Liquid below concave meniscus
              ctx.fillStyle = 'rgba(56, 189, 248, 0.32)'
              ctx.beginPath()
              ctx.moveTo(cx - 40, menY - 12)
              ctx.quadraticCurveTo(cx, menY + 8, cx + 40, menY - 12)
              ctx.lineTo(cx + 40, H - 18)
              ctx.lineTo(cx - 40, H - 18)
              ctx.closePath()
              ctx.fill()

              // Concave meniscus curve highlight
              ctx.strokeStyle = '#7dd3fc'
              ctx.lineWidth = 2.6
              ctx.beginPath()
              ctx.moveTo(cx - 40, menY - 12)
              ctx.quadraticCurveTo(cx, menY + 8, cx + 40, menY - 12)
              ctx.stroke()

              // Burette graduation ticks (0 at TOP, numbers increase DOWNWARD!)
              for (let k = -4; k <= 4; k++) {
                const ty = menY + k * 18
                if (ty < 24 || ty > H - 24) continue
                const tickVal = Number((trueVal + k * 0.2).toFixed(1))
                ctx.strokeStyle = 'rgba(241, 245, 249, 0.7)'
                ctx.lineWidth = k % 2 === 0 ? 1.8 : 1
                ctx.beginPath()
                ctx.moveTo(cx - 40, ty)
                ctx.lineTo(cx - (k % 2 === 0 ? 16 : 26), ty)
                ctx.stroke()
                if (k % 2 === 0 && tickVal >= 0) {
                  ctx.fillStyle = '#e2e8f0'
                  ctx.font = '700 10px ui-monospace, monospace'
                  ctx.textAlign = 'left'
                  ctx.fillText(tickVal.toFixed(1), cx - 12, ty + 3)
                }
              }

              // Eye & Sightline demonstrating parallax!
              const eyeX = W * 0.8
              const eyeY = menY - angle * 2.2
              const sightHitY = menY + angle * 1.4
              const isLevel = Math.abs(angle) <= 2

              ctx.strokeStyle = isLevel ? '#34d399' : '#f59e0b'
              ctx.lineWidth = 2
              ctx.setLineDash([5, 4])
              ctx.beginPath()
              ctx.moveTo(eyeX - 14, eyeY)
              ctx.lineTo(cx - 40, sightHitY)
              ctx.stroke()
              ctx.setLineDash([])

              // Eye symbol
              ctx.fillStyle = isLevel ? '#10b981' : '#f59e0b'
              ctx.beginPath()
              ctx.ellipse(eyeX, eyeY, 13, 8, 0, 0, Math.PI * 2)
              ctx.fill()
              ctx.fillStyle = '#04120e'
              ctx.beginPath()
              ctx.arc(eyeX - 3, eyeY, 4, 0, Math.PI * 2)
              ctx.fill()

              // Parallax Readout HUD
              ctx.fillStyle = 'rgba(8, 12, 24, 0.82)'
              ctx.beginPath()
              ctx.roundRect(10, 10, 152, 62, 10)
              ctx.fill()
              ctx.textAlign = 'left'
              ctx.fillStyle = '#cbd5e1'
              ctx.font = '700 10px system-ui'
              ctx.fillText(isV1 ? '初读数 V₁ 视差放大镜' : '末读数 V₂ 视差放大镜', 18, 27)
              ctx.fillStyle = isLevel ? '#6ee7b7' : '#fcd34d'
              ctx.font = '800 13px ui-monospace, monospace'
              ctx.fillText(`当前视读：${readVal.toFixed(2)} mL`, 18, 46)
              ctx.font = '600 9.5px system-ui'
              ctx.fillText(
                isLevel ? '✓ 平视凹液面最低处' : angle > 0 ? '俯视 → 读数偏小' : '仰视 → 读数偏大',
                18,
                63,
              )
            } else {
              // Standard Burette + Conical Flask Bench Scene
              const v = naohRef.current
              const ph = computePh(v)
              const cx = W * 0.5
              const burTop = H * 0.04
              const burBot = H * 0.35

              ctx.fillStyle = 'rgba(200, 225, 255, 0.14)'
              ctx.strokeStyle = 'rgba(196, 181, 253, 0.75)'
              ctx.lineWidth = 1.6
              ctx.beginPath()
              ctx.roundRect(cx - 10, burTop, 20, burBot - burTop - 12, 4)
              ctx.fill()
              ctx.stroke()

              const remainRatio = Math.max(0.08, 1 - v / 30)
              const liqH = (burBot - burTop - 18) * remainRatio
              ctx.fillStyle = 'rgba(125, 211, 252, 0.55)'
              ctx.fillRect(cx - 7, burBot - 15 - liqH, 14, liqH)

              // Stopcock & tip nozzle
              ctx.fillStyle = pouringRef.current ? '#38bdf8' : '#a855f7'
              ctx.beginPath()
              ctx.roundRect(cx - 14, burBot - 14, 28, 7, 3)
              ctx.fill()
              ctx.beginPath()
              ctx.moveTo(cx - 4, burBot - 7)
              ctx.lineTo(cx + 4, burBot - 7)
              ctx.lineTo(cx + 1.5, burBot + 6)
              ctx.lineTo(cx - 1.5, burBot + 6)
              ctx.closePath()
              ctx.fillStyle = 'rgba(226, 232, 240, 0.78)'
              ctx.fill()

              // Visible Air Bubble inside nozzle before Step 5!
              if (bubbleTrapRef.current && phPhase === 'bubble_purge') {
                ctx.fillStyle = '#fef08a'
                ctx.strokeStyle = '#f59e0b'
                ctx.lineWidth = 1.2
                ctx.beginPath()
                ctx.arc(cx, burBot + 1, 3.6 + Math.sin(now * 0.01) * 0.6, 0, Math.PI * 2)
                ctx.fill()
                ctx.stroke()
                ctx.fillStyle = '#fde047'
                ctx.font = '700 9.5px system-ui'
                ctx.textAlign = 'left'
                ctx.fillText('← 尖嘴滞留气泡', cx + 12, burBot + 4)
              }

              // Falling droplets
              dropletsRef.current = dropletsRef.current
                .map((d) => ({ y: d.y + d.vy * dt, vy: d.vy + 1.8 * dt }))
                .filter((d) => d.y < 0.72)
              dropletsRef.current.forEach((d) => {
                ctx.fillStyle = '#bae6fd'
                ctx.beginPath()
                ctx.ellipse(cx, d.y * H, 3, 5, 0, 0, Math.PI * 2)
                ctx.fill()
              })

              // Swirl horizontal sway
              swirlAnimRef.current = Math.max(0, swirlAnimRef.current - dt * 2.2)
              const swirlOffset = Math.sin(now * 0.03) * swirlAnimRef.current * 9
              const fx = cx + swirlOffset
              const neckTop = H * 0.44
              const neckBot = H * 0.56
              const baseY = H * 0.89
              const halfBase = Math.min(72, W * 0.21)

              // Phenolphthalein realistic visual color (without leaking exact pH!)
              let r = 200
              let g = 232
              let b = 250
              let a = 0.26
              if (ph >= 8.1 && ph <= 10.2) {
                const t = Math.min(1, (ph - 8.1) / 1.4)
                r = Math.round(212 + (249 - 212) * t)
                g = Math.round(220 + (152 - 220) * t)
                b = Math.round(245 + (200 - 245) * t)
                a = 0.36 + t * 0.34
              } else if (ph > 10.2) {
                r = 225
                g = 29
                b = 118
                a = 0.78
              }

              ctx.save()
              ctx.beginPath()
              ctx.moveTo(fx - 16, neckTop)
              ctx.lineTo(fx - 16, neckBot)
              ctx.lineTo(fx - halfBase, baseY - 12)
              ctx.quadraticCurveTo(fx - halfBase - 3, baseY, fx - halfBase + 14, baseY)
              ctx.lineTo(fx + halfBase - 14, baseY)
              ctx.quadraticCurveTo(fx + halfBase + 3, baseY, fx + halfBase, baseY - 12)
              ctx.lineTo(fx + 16, neckBot)
              ctx.lineTo(fx + 16, neckTop)
              ctx.closePath()
              ctx.clip()

              splashRef.current = Math.max(0.1, splashRef.current - dt * 0.9)
              const fillRatio = 0.36 + (v / 28) * 0.24
              const surfaceY = baseY - (baseY - neckBot) * fillRatio
              const amp = 2 + splashRef.current * 5 + swirlAnimRef.current * 6
              ctx.fillStyle = `rgba(${r}, ${g}, ${b}, ${a + 0.16})`
              ctx.beginPath()
              ctx.moveTo(fx - halfBase - 10, baseY + 10)
              for (let sx = fx - halfBase - 10; sx <= fx + halfBase + 10; sx += 6) {
                ctx.lineTo(sx, surfaceY + Math.sin(sx * 0.08 + now * 0.008) * amp)
              }
              ctx.lineTo(fx + halfBase + 10, baseY + 10)
              ctx.closePath()
              ctx.fill()

              // Local pink spot at droplet landing zone before swirling when close to endpoint!
              if (!swirledFresh && Math.abs(v - trueEquivVolume) < 3.5 && ph < 8.1) {
                const spot = ctx.createRadialGradient(fx, surfaceY + 6, 1, fx, surfaceY + 6, 20)
                spot.addColorStop(0, 'rgba(244, 114, 182, 0.75)')
                spot.addColorStop(1, 'rgba(244, 114, 182, 0)')
                ctx.fillStyle = spot
                ctx.beginPath()
                ctx.arc(fx, surfaceY + 6, 20, 0, Math.PI * 2)
                ctx.fill()
              }
              ctx.restore()

              // Flask glass outline
              ctx.strokeStyle = 'rgba(224, 231, 255, 0.85)'
              ctx.lineWidth = 2.2
              ctx.beginPath()
              ctx.moveTo(fx - 19, neckTop)
              ctx.lineTo(fx - 16, neckTop + 4)
              ctx.lineTo(fx - 16, neckBot)
              ctx.lineTo(fx - halfBase, baseY - 12)
              ctx.quadraticCurveTo(fx - halfBase - 3, baseY, fx - halfBase + 14, baseY)
              ctx.lineTo(fx + halfBase - 14, baseY)
              ctx.quadraticCurveTo(fx + halfBase + 3, baseY, fx + halfBase, baseY - 12)
              ctx.lineTo(fx + 16, neckBot)
              ctx.lineTo(fx + 16, neckTop + 4)
              ctx.lineTo(fx + 19, neckTop)
              ctx.stroke()

              // HUD Top-Left (Neutral experimental data — NO answer spoilers!)
              ctx.fillStyle = 'rgba(10, 8, 22, 0.78)'
              ctx.beginPath()
              ctx.roundRect(10, 10, 146, 52, 10)
              ctx.fill()
              ctx.textAlign = 'left'
              ctx.fillStyle = '#d8b4fe'
              ctx.font = '700 9.5px ui-monospace, monospace'
              ctx.fillText(`待测 HCl: 20.00 mL`, 18, 27)
              ctx.fillStyle = '#7dd3fc'
              ctx.font = '700 10.5px ui-monospace, monospace'
              ctx.fillText(`当前管读数: ${(v1Locked + v).toFixed(2)} mL`, 18, 46)
            }
          } else {
            // Stage 2: Floating Molecular Chamber Visualization
            const c = coefRef.current
            const midX = W * 0.5
            ctx.strokeStyle = 'rgba(192, 132, 252, 0.35)'
            ctx.setLineDash([5, 5])
            ctx.beginPath()
            ctx.moveTo(midX, 24)
            ctx.lineTo(midX, H - 20)
            ctx.stroke()
            ctx.setLineDash([])

            ctx.fillStyle = '#e9d5ff'
            ctx.font = '700 11px system-ui'
            ctx.textAlign = 'center'
            ctx.fillText('反应物侧 (Left)', W * 0.25, 24)
            ctx.fillText('生成物侧 (Right)', W * 0.75, 24)

            const drawAtomCluster = (
              list: Array<{ label: string; color: string; r: number }>,
              baseX: number,
              baseY: number,
              phaseOffset: number,
            ) => {
              list.forEach((atom, i) => {
                const cols = Math.min(4, Math.max(2, Math.ceil(Math.sqrt(list.length))))
                const col = i % cols
                const row = Math.floor(i / cols)
                const ax = baseX + (col - (cols - 1) / 2) * 26 + Math.sin(now * 0.003 + i + phaseOffset) * 2.5
                const ay = baseY + row * 26 + Math.cos(now * 0.0035 + i) * 2.5
                ctx.fillStyle = atom.color
                ctx.beginPath()
                ctx.arc(ax, ay, atom.r, 0, Math.PI * 2)
                ctx.fill()
                ctx.fillStyle = '#0f172a'
                ctx.font = '800 8.5px ui-monospace, monospace'
                ctx.textAlign = 'center'
                ctx.textBaseline = 'middle'
                ctx.fillText(atom.label, ax, ay + 0.5)
              })
              ctx.textBaseline = 'alphabetic'
            }

            const leftAtoms: Array<{ label: string; color: string; r: number }> = []
            for (let i = 0; i < c.a; i++) leftAtoms.push({ label: 'Al', color: '#c084fc', r: 12 })
            for (let i = 0; i < c.b; i++) leftAtoms.push({ label: 'H', color: '#38bdf8', r: 9 })
            for (let i = 0; i < c.b; i++) leftAtoms.push({ label: 'Cl', color: '#34d399', r: 10.5 })

            const rightAtoms: Array<{ label: string; color: string; r: number }> = []
            for (let i = 0; i < c.c; i++) rightAtoms.push({ label: 'Al', color: '#c084fc', r: 12 })
            for (let i = 0; i < c.d * 2; i++) rightAtoms.push({ label: 'H', color: '#38bdf8', r: 9 })
            for (let i = 0; i < c.c * 3; i++) rightAtoms.push({ label: 'Cl', color: '#34d399', r: 10.5 })

            drawAtomCluster(leftAtoms.slice(0, 20), W * 0.25, H * 0.26, 0)
            drawAtomCluster(rightAtoms.slice(0, 20), W * 0.75, H * 0.26, 1.8)
          }
        }
      }
      raf = requestAnimationFrame(loop)
    }

    raf = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(raf)
  }, [backdrop, v1Locked, v2Locked, swirledFresh, trueEquivVolume])

  const activeSopIdx = SOP_STEPS_ORDER.findIndex((s) => s.id === sopPhase)

  return (
    <div className="space-y-3">
      {/* Stage Switch Pills */}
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
                  gameSfx.playTap(560)
                }}
                className="h-7 px-2.5 rounded-full text-[11px] font-bold border flex items-center gap-1 cursor-pointer transition"
                style={{
                  background: active ? 'rgba(147, 51, 234, 0.28)' : 'rgba(255,255,255,0.05)',
                  borderColor: done ? '#10b981' : active ? '#c084fc' : 'rgba(255,255,255,0.14)',
                  color: done ? '#6ee7b7' : active ? '#f3e8ff' : '#cbd5e1',
                }}
              >
                {done && <CheckCircle2 className="w-3 h-3" />}
                <span>{s === 1 ? '1. 酸碱滴定规范 SOP' : '2. 原子守恒配平'}</span>
              </button>
            )
          })}
        </div>
        <div className="flex items-center gap-1.5">
          {stage === 1 && (
            <button
              type="button"
              onClick={handleExportChemLabSheet}
              className="h-7 px-2 rounded-full bg-purple-500/20 border border-purple-400/45 text-purple-200 text-[10px] font-bold flex items-center gap-1 cursor-pointer"
            >
              <FileDown className="w-3 h-3" />
              导出实验单
            </button>
          )}
          <span className="text-[11px] text-slate-400 tabular-nums">
            {(stage1Done ? 1 : 0) + (stage2Done ? 1 : 0)}/2
          </span>
        </div>
      </div>

      {/* 8-Step SOP Progress Strip */}
      {stage === 1 && (
        <div className="flex items-center gap-1 overflow-x-auto no-scrollbar pb-0.5">
          {SOP_STEPS_ORDER.map((st, idx) => {
            const passed = sopPhase === 'done' || idx < activeSopIdx
            const cur = st.id === sopPhase
            return (
              <span
                key={st.id}
                className="px-2 py-0.5 rounded-full text-[9.5px] font-bold whitespace-nowrap border"
                style={{
                  background: passed
                    ? 'rgba(16,185,129,0.2)'
                    : cur
                      ? 'rgba(168,85,247,0.32)'
                      : 'rgba(255,255,255,0.04)',
                  borderColor: passed ? '#10b981' : cur ? '#c084fc' : 'rgba(255,255,255,0.1)',
                  color: passed ? '#6ee7b7' : cur ? '#ffffff' : '#94a3b8',
                }}
              >
                {passed ? '✓ ' : ''}
                {st.short}
              </span>
            )
          })}
        </div>
      )}

      {/* Interactive 4:3 Lab Canvas */}
      <div className="relative w-full aspect-[4/3] rounded-[16px] overflow-hidden border border-purple-400/35 shadow-xl bg-[#090612] select-none">
        <canvas ref={canvasRef} className="w-full h-full block" />
      </div>

      {stage === 1 ? (
        <div className="rounded-[14px] bg-white/5 border border-white/10 p-3 space-y-2.5">
          <div
            className="px-2.5 py-2 rounded-[9px] text-[11px] leading-relaxed flex items-start gap-1.5"
            style={{
              background:
                titrationKind === 'ok'
                  ? 'rgba(16,185,129,0.16)'
                  : titrationKind === 'err'
                    ? 'rgba(239,68,68,0.18)'
                    : titrationKind === 'warn'
                      ? 'rgba(245,158,11,0.18)'
                      : 'rgba(255,255,255,0.05)',
              color:
                titrationKind === 'ok'
                  ? '#6ee7b7'
                  : titrationKind === 'err'
                    ? '#fca5a5'
                    : titrationKind === 'warn'
                      ? '#fde68a'
                      : '#e2e8f0',
            }}
          >
            {(titrationKind === 'err' || titrationKind === 'warn') && (
              <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
            )}
            <span>{titrationMsg}</span>
          </div>

          {/* Step-by-step Authentic Lab Controls */}
          {sopPhase === 'leak_check' && (
            <button
              type="button"
              onClick={() => {
                pushLog('滴定管检漏', 'pass', '活塞旋紧不渗液，气密性良好')
                setSopPhase('water_rinse')
                setTitrationKind('ok')
                setTitrationMsg('✓ 检漏通过，无渗漏！第 2 步：请用蒸馏水洗涤滴定管内壁 2~3 次。')
                gameSfx.playStepClear()
              }}
              className="w-full h-9 rounded-[10px] font-bold text-xs text-white cursor-pointer"
              style={{ background: 'linear-gradient(135deg, #9333ea, #c026d3)' }}
            >
              旋转活塞查漏并确认无渗液 →
            </button>
          )}

          {sopPhase === 'water_rinse' && (
            <button
              type="button"
              onClick={() => {
                pushLog('蒸馏水洗涤滴定管', 'pass', '内壁水膜均匀不挂珠')
                setSopPhase('std_rinse')
                setTitrationKind('idle')
                setTitrationMsg('蒸馏水洗涤完毕！第 3 步：装入标准 NaOH 溶液前，滴定管该如何处理？')
                gameSfx.playTap(560)
              }}
              className="w-full h-9 rounded-[10px] font-bold text-xs text-white cursor-pointer"
              style={{ background: 'linear-gradient(135deg, #0ea5e9, #6366f1)' }}
            >
              用蒸馏水润洗滴定管并排空 →
            </button>
          )}

          {sopPhase === 'std_rinse' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  pushLog('标准液润洗滴定管', 'pass', '用 0.100 mol/L NaOH 标准液润洗 2~3 次，避免内壁残留水稀释')
                  setSopPhase('flask_prep')
                  setTitrationKind('ok')
                  setTitrationMsg('✓ 规范润洗！已避免管壁残水稀释标准液。第 4 步：准备盛放 20.00 mL 待测 HCl 的锥形瓶。')
                  gameSfx.playStepClear()
                }}
                className="h-9 px-3 rounded-[10px] bg-emerald-500/20 border border-emerald-400/50 text-emerald-100 font-bold text-xs cursor-pointer"
              >
                用标准 NaOH 液润洗滴定管 2~3 次
              </button>
              <button
                type="button"
                onClick={() => {
                  setSkippedStdRinse(true)
                  setSopErrors((prev) => [...prev, '滴定管未用标准液润洗（标准液被稀释→结果偏高）'])
                  pushLog('标准液润洗滴定管', 'warn', '跳过标准液润洗：管壁残水稀释 NaOH，将使消耗体积偏大、c(测) 偏高！')
                  setSopPhase('flask_prep')
                  setTitrationKind('warn')
                  setTitrationMsg(
                    '⚠ 误差埋伏！你跳过了标准液润洗——内壁残留蒸馏水将稀释标准 NaOH，后续消耗体积 ΔV 会偏大，最终测得 c(测) 偏高！继续进入第 4 步观察误差后果。',
                  )
                  gameSfx.playError()
                }}
                className="h-9 px-3 rounded-[10px] bg-white/8 border border-white/15 text-slate-200 font-bold text-xs cursor-pointer"
              >
                直接装入标准 NaOH（不润洗）
              </button>
            </div>
          )}

          {sopPhase === 'flask_prep' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  pushLog('锥形瓶处理', 'pass', '蒸馏水洗净后直接移入 20.00 mL 待测 HCl + 2 滴酚酞，未用待测液润洗')
                  setSopPhase('bubble_purge')
                  setTitrationKind('ok')
                  setTitrationMsg('✓ 规范装瓶！锥形瓶仅用水洗绝不润洗。第 5 步：检查滴定管尖嘴处存在气泡，请排尽气泡！')
                  gameSfx.playStepClear()
                }}
                className="h-9 px-3 rounded-[10px] bg-emerald-500/20 border border-emerald-400/50 text-emerald-100 font-bold text-xs cursor-pointer"
              >
                直接移入 20.00mL 待测酸 + 酚酞
              </button>
              <button
                type="button"
                onClick={() => {
                  setRinsedFlaskMistake(true)
                  setSopErrors((prev) => [...prev, '误用待测酸液润洗锥形瓶（溶质偏多→结果偏高）'])
                  pushLog('锥形瓶处理', 'fail', '违规用待测液润洗锥形瓶，触发红警纠偏')
                  setTitrationKind('err')
                  setTitrationMsg(
                    '✕ 实验禁区！锥形瓶严禁用待测酸液润洗！内壁残留的待测酸会使 n(HCl) 额外增多，消耗更多 NaOH，导致测得浓度偏高！请改用蒸馏水洗净后直接移液。',
                  )
                  gameSfx.playError()
                }}
                className="h-9 px-3 rounded-[10px] bg-white/8 border border-white/15 text-slate-200 font-bold text-xs cursor-pointer"
              >
                先用待测 HCl 润洗锥形瓶再移液
              </button>
            </div>
          )}

          {sopPhase === 'bubble_purge' && (
            <button
              type="button"
              onClick={() => {
                bubbleTrapRef.current = false
                pushLog('赶出尖嘴气泡', 'pass', '快速放液赶尽尖嘴空气泡，防止气泡排出导致 ΔV 虚高')
                setSopPhase('read_v1')
                setTitrationKind('ok')
                setTitrationMsg('✓ 尖嘴气泡已排尽！第 6 步：拖动视线滑块至「平视凹液面最低处」，消除视差并锁定初读数 V₁。')
                gameSfx.playStepClear()
              }}
              className="w-full h-9 rounded-[10px] font-bold text-xs text-white cursor-pointer"
              style={{ background: 'linear-gradient(135deg, #9333ea, #0ea5e9)' }}
            >
              倾斜滴定管并快速放液赶尽尖嘴气泡 →
            </button>
          )}

          {sopPhase === 'read_v1' && (
            <div className="space-y-2">
              <label className="block space-y-1">
                <div className="flex justify-between text-[11px]">
                  <span className="text-purple-200 flex items-center gap-1">
                    <Eye className="w-3.5 h-3.5" /> 视线角度调节（仰视 ↔ 平视 ↔ 俯视）
                  </span>
                  <span className="font-mono font-bold text-cyan-300">
                    {Math.abs(eyeAngleDeg) <= 2 ? '平视 0°' : eyeAngleDeg > 0 ? `俯视 +${eyeAngleDeg}°` : `仰视 ${eyeAngleDeg}°`}
                  </span>
                </div>
                <input
                  type="range"
                  min={-24}
                  max={24}
                  value={eyeAngleDeg}
                  onChange={(e) => setEyeAngleDeg(Number(e.target.value))}
                  className="w-full accent-purple-400 cursor-pointer"
                />
              </label>
              <button
                type="button"
                onClick={() => {
                  if (Math.abs(eyeAngleDeg) > 2) {
                    setTitrationKind('err')
                    setTitrationMsg(
                      eyeAngleDeg > 0
                        ? '当前处于俯视！滴定管 0 刻度在上，俯视会导致初读数 V₁ 偏小！请将滑块调至中间「平视」。'
                        : '当前处于仰视！仰视会导致初读数 V₁ 偏大！请将滑块调至中间「平视」。',
                    )
                    gameSfx.playError()
                    return
                  }
                  const val = apparentReading(TRUE_V1, 0)
                  setV1Locked(val)
                  pushLog('初读数 V₁ 锁定', 'pass', `平视凹液面最低处读得 V₁ = ${val.toFixed(2)} mL`)
                  setSopPhase('titrate')
                  setTitrationKind('ok')
                  setTitrationMsg(
                    `✓ 初读数锁定 V₁ = ${val.toFixed(2)} mL！第 7 步：边滴加 NaOH 边点击「摇匀锥形瓶」，捕捉酚酞刚变浅粉红且 30s 不褪色的终点！`,
                  )
                  gameSfx.playStepClear()
                }}
                className="w-full h-9 rounded-[10px] bg-emerald-500 text-slate-950 font-bold text-xs cursor-pointer"
              >
                锁定初读数 V₁ = {apparentReading(TRUE_V1, eyeAngleDeg).toFixed(2)} mL
              </button>
            </div>
          )}

          {sopPhase === 'titrate' && (
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onPointerDown={() => setPouring(true)}
                  onPointerUp={() => setPouring(false)}
                  onPointerLeave={() => setPouring(false)}
                  onPointerCancel={() => setPouring(false)}
                  className="flex-1 min-w-[110px] h-9 px-3 rounded-[10px] font-bold text-xs text-white flex items-center justify-center gap-1 cursor-pointer select-none touch-none"
                  style={{ background: pouring ? '#7e22ce' : 'linear-gradient(135deg, #9333ea, #c026d3)' }}
                >
                  <Droplets className="w-3.5 h-3.5" />
                  {pouring ? '滴定中...' : '长按滴加'}
                </button>
                <button
                  type="button"
                  onClick={() => addControlledDrop(0.5)}
                  className="h-9 px-2.5 rounded-[10px] bg-purple-500/20 border border-purple-400/45 text-purple-200 font-bold text-[11px] cursor-pointer"
                >
                  +0.5mL
                </button>
                <button
                  type="button"
                  onClick={() => addControlledDrop(0.15)}
                  className="h-9 px-2 rounded-[10px] bg-indigo-500/20 border border-indigo-400/45 text-indigo-200 font-bold text-[11px] cursor-pointer"
                >
                  +0.15
                </button>
                <button
                  type="button"
                  onClick={() => addControlledDrop(0.05)}
                  className="h-9 px-2 rounded-[10px] bg-cyan-500/20 border border-cyan-400/45 text-cyan-200 font-bold text-[11px] cursor-pointer"
                >
                  半滴 +0.05
                </button>
                <button
                  type="button"
                  onClick={handleSwirlFlask}
                  className="h-9 px-2.5 rounded-[10px] bg-amber-500/20 border border-amber-400/50 text-amber-100 font-bold text-[11px] flex items-center gap-1 cursor-pointer"
                >
                  <FlaskConical className="w-3.5 h-3.5" />
                  摇匀锥形瓶
                </button>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setNaohAdded(0)
                    setSwirledFresh(true)
                    setEndpointHoldSec(0)
                    setTitrationKind('idle')
                    setTitrationMsg('已重新移入 20.00 mL 待测酸，请边滴加边摇匀捕捉微粉终点。')
                    gameSfx.playTap(440)
                  }}
                  className="h-9 px-3 rounded-[10px] bg-white/8 text-slate-300 text-xs flex items-center gap-1 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  重做滴定
                </button>
                <button
                  type="button"
                  onClick={handleConfirmEndpoint}
                  className="flex-1 h-9 px-3 rounded-[10px] bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs flex items-center justify-center gap-1 cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  确认浅粉终点{endpointHoldSec >= 30 ? '（已稳色 30s）' : ''}
                </button>
              </div>
            </div>
          )}

          {sopPhase === 'read_v2_calc' && (
            <div className="space-y-2.5">
              {v2Locked === null ? (
                <>
                  <label className="block space-y-1">
                    <div className="flex justify-between text-[11px]">
                      <span className="text-purple-200 flex items-center gap-1">
                        <Eye className="w-3.5 h-3.5" /> 末读数 V₂ 视线校准
                      </span>
                      <span className="font-mono font-bold text-cyan-300">
                        {Math.abs(eyeAngleV2) <= 2 ? '平视 0°' : eyeAngleV2 > 0 ? `俯视 +${eyeAngleV2}°` : `仰视 ${eyeAngleV2}°`}
                      </span>
                    </div>
                    <input
                      type="range"
                      min={-24}
                      max={24}
                      value={eyeAngleV2}
                      onChange={(e) => setEyeAngleV2(Number(e.target.value))}
                      className="w-full accent-purple-400 cursor-pointer"
                    />
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      if (Math.abs(eyeAngleV2) > 2) {
                        setTitrationKind('err')
                        setTitrationMsg('末读数存在视差！请把视线滑块调至「平视 0°」再锁定 V₂。')
                        gameSfx.playError()
                        return
                      }
                      const v2 = Number((v1Locked + naohAdded).toFixed(2))
                      setV2Locked(v2)
                      setTitrationKind('ok')
                      setTitrationMsg(
                        `✓ 末读数 V₂ = ${v2.toFixed(2)} mL（V₁ = ${v1Locked.toFixed(2)} mL，ΔV = ${(v2 - v1Locked).toFixed(2)} mL）。请代入公式算出待测酸浓度！`,
                      )
                      gameSfx.playStepClear()
                    }}
                    className="w-full h-9 rounded-[10px] bg-emerald-500 text-slate-950 font-bold text-xs cursor-pointer"
                  >
                    平视锁定末读数 V₂ = {apparentReading(v1Locked + naohAdded, eyeAngleV2).toFixed(2)} mL
                  </button>
                </>
              ) : (
                <div className="space-y-2">
                  <div className="rounded-[9px] bg-black/30 px-2.5 py-2 text-[11px] font-mono text-purple-200">
                    c(测) = c(标) · (V₂ - V₁) / V(酸) = 0.100 × ({v2Locked.toFixed(2)} - {v1Locked.toFixed(2)}) / 20.00
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      type="number"
                      step="0.001"
                      value={calcInput}
                      onChange={(e) => setCalcInput(e.target.value)}
                      placeholder="输入算出的 c(测) (mol/L)"
                      className="flex-1 px-3 py-2 rounded-[9px] ui-input text-xs font-mono"
                    />
                    <button
                      type="button"
                      onClick={handleVerifyCalculation}
                      className="h-9 px-4 rounded-[9px] bg-emerald-500 text-slate-950 font-bold text-xs cursor-pointer shrink-0"
                    >
                      核验浓度
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {sopPhase === 'done' && (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={resetFullSop}
                className="h-9 px-3 rounded-[10px] bg-white/10 text-slate-200 text-xs font-semibold flex items-center gap-1 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                重做零事故挑战
              </button>
              <button
                type="button"
                onClick={handleExportChemLabSheet}
                className="h-9 px-3 rounded-[10px] bg-purple-500/25 border border-purple-400/50 text-purple-100 text-xs font-bold flex items-center gap-1 cursor-pointer"
              >
                <FileDown className="w-3.5 h-3.5" />
                导出 A4 实验单
              </button>
              {!stage2Done && (
                <button
                  type="button"
                  onClick={() => setStage(2)}
                  className="flex-1 h-9 rounded-[10px] bg-emerald-500 text-slate-950 text-xs font-bold cursor-pointer"
                >
                  第 2 关：原子配平 →
                </button>
              )}
            </div>
          )}
        </div>
      ) : (
        <div className="rounded-[14px] bg-white/5 border border-white/10 p-3 space-y-2.5">
          <div className="flex flex-wrap items-center justify-center gap-1.5 font-mono text-xs font-bold text-white">
            {(
              [
                { k: 'a' as const, formula: 'Al' },
                { k: 'b' as const, formula: 'HCl' },
                { k: 'c' as const, formula: 'AlCl₃' },
                { k: 'd' as const, formula: 'H₂↑' },
              ] as const
            ).map((item, idx) => (
              <div key={item.k} className="inline-flex items-center gap-1">
                {idx === 1 && <span className="text-slate-400">+</span>}
                {idx === 2 && <span className="text-purple-400">→</span>}
                {idx === 3 && <span className="text-slate-400">+</span>}
                <div className="inline-flex items-center rounded-[8px] border border-purple-400/45 bg-[#120b20] overflow-hidden">
                  <button
                    type="button"
                    onClick={() => {
                      setCoef((p) => ({ ...p, [item.k]: Math.max(1, p[item.k] - 1) }))
                      gameSfx.playTap(460)
                    }}
                    className="w-6 h-7 flex items-center justify-center hover:bg-white/10 cursor-pointer"
                  >
                    <Minus className="w-3 h-3" />
                  </button>
                  <span className="w-5 text-center text-purple-300 tabular-nums">{coef[item.k]}</span>
                  <button
                    type="button"
                    onClick={() => {
                      setCoef((p) => ({ ...p, [item.k]: Math.min(9, p[item.k] + 1) }))
                      gameSfx.playTap(580)
                    }}
                    className="w-6 h-7 flex items-center justify-center hover:bg-white/10 cursor-pointer"
                  >
                    <Plus className="w-3 h-3" />
                  </button>
                </div>
                <span>{item.formula}</span>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-3 gap-1.5 text-center text-[10.5px] font-mono">
            {[
              { name: 'Al', l: alL, r: alR, ok: alL === alR },
              { name: 'H', l: hL, r: hR, ok: hL === hR },
              { name: 'Cl', l: clL, r: clR, ok: clL === clR },
            ].map((row) => (
              <div
                key={row.name}
                className="rounded-[8px] py-1 border"
                style={{
                  borderColor: row.ok ? 'rgba(16,185,129,0.45)' : 'rgba(245,158,11,0.4)',
                  background: row.ok ? 'rgba(16,185,129,0.12)' : 'rgba(245,158,11,0.08)',
                  color: row.ok ? '#6ee7b7' : '#fcd34d',
                }}
              >
                {row.name}: {row.l} {row.ok ? '=' : '≠'} {row.r}
              </div>
            ))}
          </div>

          <div
            className="px-2.5 py-1.5 rounded-[9px] text-[11px]"
            style={{
              background:
                balKind === 'ok'
                  ? 'rgba(16,185,129,0.16)'
                  : balKind === 'err'
                    ? 'rgba(239,68,68,0.16)'
                    : 'rgba(255,255,255,0.05)',
              color: balKind === 'ok' ? '#6ee7b7' : balKind === 'err' ? '#fca5a5' : '#e2e8f0',
            }}
          >
            {balMsg}
          </div>

          <div className="flex justify-end">
            <button
              type="button"
              onClick={verifyBalance}
              className="h-9 px-4 rounded-[10px] font-bold text-xs text-white flex items-center gap-1.5 cursor-pointer"
              style={{ background: 'linear-gradient(135deg, #9333ea, #a855f7)' }}
            >
              <CheckCircle2 className="w-4 h-4" />
              核验原子守恒
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
