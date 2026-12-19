import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowDownRight,
  ArrowUpLeft,
  ArrowUpRight,
  CheckCircle2,
  Dna,
  Droplets,
  FileDown,
  Microscope,
  RotateCcw,
  Sparkles,
} from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { recordAchievementEvent } from '../../utils/achievementStore'
import { downloadDisciplineLabSheetHtml } from '../../utils/labReportExport'
import { gameSfx } from '../../utils/miniGameAudio'
import { drawCoverBackdrop, setupHiDpiCanvas, useBackdropImage, type MiniGameProps } from './types'

type Base = 'A' | 'T' | 'C' | 'G'
const TEMPLATE_STRAND: Base[] = ['A', 'C', 'G', 'T', 'A', 'G']
const COMPLEMENT_MAP: Record<Base, Base> = { A: 'T', T: 'A', C: 'G', G: 'C' }
const BASE_COLOR: Record<Base, string> = {
  A: '#34d399',
  T: '#fbbf24',
  C: '#38bdf8',
  G: '#c084fc',
}

type ScopeStep = 'align_light' | 'low_focus' | 'center_slide' | 'switch_high' | 'high_focus' | 'plasmolysis' | 'done'

/**
 * Eden Wetlands — Biology Real Optical Microscope SOP + Plasmolysis Lab
 * + De-spoilered DNA Double Helix & Wetland Ecosystem Stages!
 */
export function BiologyHelixGame({ onComplete }: MiniGameProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const backdrop = useBackdropImage('/assets/minigames/eden.jpg')

  const [stage, setStage] = useState<1 | 2 | 3>(1)
  const [stage1Done, setStage1Done] = useState(false)
  const [stage2Done, setStage2Done] = useState(false)
  const [stage3Done, setStage3Done] = useState(false)

  // Stage 1: Real Optical Microscope SOP + Onion Epidermis Plasmolysis
  const [scopeStep, setScopeStep] = useState<ScopeStep>('align_light')
  const [aperture, setAperture] = useState(25) // target >= 75 for bright field
  const [coarseFocus, setCoarseFocus] = useState(18) // optimal low-power ~ 60
  const [fineFocus, setFineFocus] = useState(22) // optimal high-power ~ 68
  const [cellPos, setCellPos] = useState({ x: 0.72, y: 0.28 }) // Top-right in FOV -> must move slide TOP-RIGHT!
  const [objective, setObjective] = useState<'10x' | '40x'>('10x')
  const [crushedCount, setCrushedCount] = useState(0)
  const [slideCracked, setSlideCracked] = useState(false)
  const [solutionState, setSolutionState] = useState<'initial' | 'sucrose' | 'water'>('initial')
  const [observedPlasmolysis, setObservedPlasmolysis] = useState(false)
  const [scopeMsg, setScopeMsg] = useState(
    '第 1 步（对光）：转动遮光器光圈并调整反光镜，使光学视野呈现均匀明亮的白色圆形视野。',
  )
  const [scopeKind, setScopeKind] = useState<'idle' | 'ok' | 'err'>('idle')
  const [scopeLogs, setScopeLogs] = useState<Array<{ step: string; status: 'pass' | 'warn' | 'fail'; detail: string }>>([])

  // Stage 2: De-spoilered DNA Base-Pair Repair
  const [repairedCount, setRepairedCount] = useState(0)
  const [dnaMsg, setDnaMsg] = useState('根据 DNA 双螺旋碱基互补配对原则，逐位补全断裂的互补链核苷酸。')
  const [dnaKind, setDnaKind] = useState<'idle' | 'ok' | 'err'>('idle')

  // Stage 3: De-spoilered Wetland Ecosystem Equilibrium
  const [producer, setProducer] = useState(26)
  const [predator, setPredator] = useState(82)
  const [ecoMsg, setEcoMsg] = useState('观察营养级能量传递波动，调节「水草生产者」与「顶级捕食者」比例使三条曲线收敛入中央绿带。')
  const [ecoKind, setEcoKind] = useState<'idle' | 'ok' | 'err'>('idle')

  // Refs for Canvas loop
  const stageRef = useRef(stage)
  const scopeStateRef = useRef({
    step: scopeStep,
    aperture,
    coarseFocus,
    fineFocus,
    cellPos,
    objective,
    slideCracked,
    solutionState,
  })
  const repairedRef = useRef(repairedCount)
  const producerRef = useRef(producer)
  const predatorRef = useRef(predator)
  const vacuoleScaleRef = useRef(1.0)

  useEffect(() => {
    stageRef.current = stage
  }, [stage])
  useEffect(() => {
    scopeStateRef.current = {
      step: scopeStep,
      aperture,
      coarseFocus,
      fineFocus,
      cellPos,
      objective,
      slideCracked,
      solutionState,
    }
  }, [scopeStep, aperture, coarseFocus, fineFocus, cellPos, objective, slideCracked, solutionState])
  useEffect(() => {
    repairedRef.current = repairedCount
  }, [repairedCount])
  useEffect(() => {
    producerRef.current = producer
  }, [producer])
  useEffect(() => {
    predatorRef.current = predator
  }, [predator])

  const checkAllStagesComplete = (s1: boolean, s2: boolean, s3: boolean) => {
    if (s1 && s2 && s3) {
      gameSfx.playVictory()
      onComplete('完成光学显微镜规范 SOP 与质壁分离观察、DNA 碱基修复及湿地生态稳态三关挑战', 3, 3)
    }
  }

  const pushScopeLog = (step: string, status: 'pass' | 'warn' | 'fail', detail: string) => {
    setScopeLogs((prev) => [...prev.filter((x) => x.step !== step), { step, status, detail }])
  }

  // Stage 1: Microscope Actions
  const handleConfirmLight = () => {
    if (aperture >= 75) {
      pushScopeLog('对光与光圈调节', 'pass', `光圈开度 ${aperture}%，获得均匀明亮视野`)
      setScopeStep('low_focus')
      setScopeKind('ok')
      setScopeMsg('✓ 对光完成！第 2 步：已放置紫洋葱外表皮装片（10×低倍镜），请调节「粗准焦螺旋」找到清晰物像！')
      gameSfx.playStepClear()
    } else {
      setScopeKind('err')
      setScopeMsg('视野仍偏暗！请调大光圈滑块并启用凹面反光镜聚光。')
      gameSfx.playError()
    }
  }

  const handleConfirmLowFocus = () => {
    if (Math.abs(coarseFocus - 60) <= 9) {
      pushScopeLog('低倍镜找像调焦', 'pass', '10× 低倍镜下用粗准焦螺旋获得清晰紫洋葱细胞群像')
      setScopeStep('center_slide')
      setScopeKind('ok')
      setScopeMsg('✓ 低倍镜物像清晰！注意紫色目标细胞偏在视野「右上方」，请点击下方方向键移动玻片将其移至视野中央！')
      gameSfx.playStepClear()
    } else {
      setScopeKind('err')
      setScopeMsg('物像仍模糊失焦，请继续缓慢调节粗准焦螺旋直到视野中紫色细胞边界清晰！')
      gameSfx.playError()
    }
  }

  const handleMoveSlide = (dir: 'ul' | 'ur' | 'dl' | 'dr') => {
    // Inverted optical microscope rule: image is in TOP-RIGHT -> moving slide TOP-RIGHT moves image to CENTER!
    if (dir === 'ur') {
      setCellPos({ x: 0.5, y: 0.5 })
      pushScopeLog('倒像居中移动玻片', 'pass', '物像偏右上 → 玻片向右上方移动，成功移至视野正中央')
      setScopeStep('switch_high')
      setScopeKind('ok')
      setScopeMsg('✓ 掌握倒像规律（偏哪移哪）！细胞已精准居中。第 4 步：转动转换器切换 40× 高倍物镜！')
      gameSfx.playStepClear()
    } else {
      setCellPos((p) => ({
        x: Math.min(0.86, Math.max(0.18, p.x + (dir.endsWith('l') ? 0.08 : -0.02))),
        y: Math.min(0.84, Math.max(0.14, p.y + (dir.startsWith('d') ? -0.08 : 0.04))),
      }))
      setScopeKind('err')
      setScopeMsg('像反而更靠近边缘了！回想光学显微镜成像性质：视野中看到的是上下左右均颠倒的像，应如何移动装片？')
      gameSfx.playError()
    }
  }

  const handleCoarseUnderHighPower = () => {
    setCrushedCount((c) => c + 1)
    setSlideCracked(true)
    pushScopeLog('高倍镜调焦规范', 'fail', '高倍镜下误动粗准焦螺旋导致压碎装片！已更换新装片重调')
    setScopeKind('err')
    setScopeMsg(
      '💥 咔嚓！压碎装片并险些顶坏高倍物镜！40× 高倍物镜与盖玻片间距不足 0.5mm，绝对禁止转动粗准焦螺旋，只能用「细准焦螺旋」微调！',
    )
    gameSfx.playError()
    window.setTimeout(() => setSlideCracked(false), 1800)
  }

  const handleConfirmHighFocus = () => {
    if (Math.abs(fineFocus - 68) <= 8) {
      pushScopeLog('高倍镜细准焦微调', crushedCount === 0 ? 'pass' : 'warn', '仅用细准焦螺旋获得 40× 清晰细胞壁与紫色大液泡')
      setScopeStep('plasmolysis')
      setScopeKind('ok')
      setScopeMsg('✓ 40× 高倍镜画面锐利！第 6 步（质壁分离实验）：先引流滴加 0.3g/mL 蔗糖溶液观察液泡变化，再滴加清水观察复原！')
      gameSfx.playStepClear()
    } else {
      setScopeKind('err')
      setScopeMsg('高倍视野仍轻微模糊，请继续微调「细准焦螺旋」滑块直至细胞膜与紫色液泡边界清晰。')
      gameSfx.playError()
    }
  }

  const handleApplySolution = (sol: 'sucrose' | 'water') => {
    if (sol === 'sucrose') {
      setSolutionState('sucrose')
      setObservedPlasmolysis(true)
      pushScopeLog('高渗蔗糖质壁分离', 'pass', '细胞渗透失水，紫色中央液泡明显缩小、颜色变深，原生质层与细胞壁分离')
      setScopeKind('ok')
      setScopeMsg('✓ 观察到典型质壁分离：外界高渗导致细胞失水，紫色液泡缩小变深！现在滴加「清水」验证活细胞质壁分离复原！')
      gameSfx.playBubble(460)
    } else {
      if (!observedPlasmolysis) {
        setScopeKind('err')
        setScopeMsg('请先滴加「0.3g/mL 蔗糖溶液」诱发质壁分离，再滴加清水观察复原现象！')
        gameSfx.playError()
        return
      }
      setSolutionState('water')
      pushScopeLog('清水质壁分离复原', 'pass', '细胞渗透吸水，液泡恢复饱满并紧贴细胞壁，证实原生质层具备选择透过性')
      setScopeStep('done')
      setStage1Done(true)
      const zeroCrush = crushedCount === 0
      if (zeroCrush) {
        recordAchievementEvent('bio_microscope_zero_crush', 1, 'set')
      }
      setScopeKind('ok')
      setScopeMsg(
        zeroCrush
          ? '★ 零压片完美通关！完整观察到质壁分离与复原现象（原生质层相当于半透膜），可导出实验单！'
          : `✓ 质壁分离与复原观察完成！（本次曾误触粗准焦 ${crushedCount} 次，可重置冲击零压片勋章）`,
      )
      gameSfx.playStepClear()
      checkAllStagesComplete(true, stage2Done, stage3Done)
    }
  }

  const handleExportBioLabSheet = () => {
    const fn = downloadDisciplineLabSheetHtml({
      subject: '生物',
      experimentTitle: '光学显微镜规范操作与洋葱表皮细胞质壁分离实验记录单',
      metrics: [
        { label: '最终物镜倍率', value: objective === '40x' ? '40× 高倍镜' : '10× 低倍镜' },
        { label: '高倍压片事故', value: `${crushedCount} 次` },
        { label: '质壁分离现象', value: observedPlasmolysis ? '已清晰观测' : '未观测' },
        { label: '质壁分离复原', value: solutionState === 'water' ? '已复原' : '待滴清水' },
      ],
      stepsLog:
        scopeLogs.length > 0
          ? scopeLogs
          : [{ step: '显微操作进行中', status: 'warn', detail: '请先完成全部 6 步显微操作' }],
      formulaOrPrinciple:
        '渗透作用原理：当外界蔗糖溶液浓度 > 细胞液浓度时，水分子净流出液泡导致原生质层收缩（质壁分离）；换滴清水后水分子内渗引发复原。',
      errorAnalysis:
        crushedCount === 0
          ? '零压片规范通过：正确应用「偏哪移哪」倒像规律，切高倍镜后严守仅用细准焦螺旋原则。'
          : `记录到 ${crushedCount} 次高倍镜误触粗准焦螺旋风险，实际实验务必先低倍居中再换高倍且只动细准焦螺旋。`,
    })
    recordAchievementEvent('lab_report_exporter', 1, 'set')
    setScopeKind('ok')
    setScopeMsg(`✅ 已导出 A4 生物显微实验记录单：${fn}`)
  }

  // Stage 2: De-spoilered DNA Base Pairing
  const handlePickBase = (base: Base) => {
    if (repairedCount >= TEMPLATE_STRAND.length) return
    const targetTemplate = TEMPLATE_STRAND[repairedCount]
    const expected = COMPLEMENT_MAP[targetTemplate]
    if (base === expected) {
      const next = repairedCount + 1
      setRepairedCount(next)
      gameSfx.playBubble(500 + next * 75)
      if (next >= TEMPLATE_STRAND.length) {
        setStage2Done(true)
        setDnaKind('ok')
        setDnaMsg('★ 6/6 组 DNA 双螺旋氢键全线复原！')
        gameSfx.playStepClear()
        checkAllStagesComplete(stage1Done, true, stage3Done)
      } else {
        setDnaKind('ok')
        setDnaMsg(`✓ 第 ${next}/6 位配对成功！请继续补全第 ${next + 1} 位（模板碱基：${TEMPLATE_STRAND[next]}）。`)
      }
    } else {
      setDnaKind('err')
      setDnaMsg(
        `氢键错配！提示：嘌呤必须与嘧啶配对，且模板碱基 ${targetTemplate} 需要 ${targetTemplate === 'A' || targetTemplate === 'T' ? '2 条' : '3 条'}氢键才能稳固结合。`,
      )
      gameSfx.playError()
    }
  }

  // Stage 3: De-spoilered Ecosystem Equilibrium
  const isEcoBalanced = producer >= 52 && producer <= 76 && predator >= 38 && predator <= 64
  const lockEcosystem = () => {
    if (isEcoBalanced) {
      setStage3Done(true)
      setEcoKind('ok')
      setEcoMsg('★ 生态金字塔达成动态稳态！三营养级种群曲线完美收敛于中央安全带！')
      gameSfx.playStepClear()
      checkAllStagesComplete(stage1Done, stage2Done, true)
    } else {
      setEcoKind('err')
      setEcoMsg(
        producer < 52
          ? '第一营养级生产者能量基底过薄，植食动物因食物短缺难以维持种群！'
          : predator > 64
            ? '顶级捕食者密度过高，导致猎物种群急剧萎缩引发系统失衡！'
            : '三条生态波形仍在安全带外剧烈震荡，请结合能量金字塔比例继续观察微调。',
      )
      gameSfx.playError()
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
          drawCoverBackdrop(ctx, backdrop, W, H, '#051a14', '#030d0b', 0.3)

          if (stageRef.current === 1) {
            const st = scopeStateRef.current
            const cx = W * 0.5
            const cy = H * 0.5
            const fovR = Math.min(W, H) * 0.41

            // Smooth vacuole shrinkage animation for plasmolysis!
            const targetVac = st.solutionState === 'sucrose' ? 0.52 : 0.94
            vacuoleScaleRef.current += (targetVac - vacuoleScaleRef.current) * Math.min(1, dt * 3.5)

            // Circular Microscope Field of View
            ctx.save()
            ctx.beginPath()
            ctx.arc(cx, cy, fovR, 0, Math.PI * 2)
            ctx.clip()

            const bright = Math.max(0.14, st.aperture / 100)
            const bgLum = Math.round(35 + bright * 205)
            ctx.fillStyle = `rgb(${bgLum}, ${Math.min(255, bgLum + 6)}, ${bgLum})`
            ctx.fillRect(cx - fovR, cy - fovR, fovR * 2, fovR * 2)

            if (st.step !== 'align_light') {
              const focusErr =
                st.objective === '10x' ? Math.abs(st.coarseFocus - 60) : Math.abs(st.fineFocus - 68)
              const blurPx = Math.min(9, focusErr * 0.16)
              const zoom = st.objective === '40x' ? 2.15 : 1.0
              const cellX = cx + (st.cellPos.x - 0.5) * fovR * 1.65
              const cellY = cy + (st.cellPos.y - 0.5) * fovR * 1.65

              ctx.save()
              if (blurPx > 0.8) {
                ctx.filter = `blur(${blurPx.toFixed(1)}px)`
              }

              // Draw focused purple onion epidermis tissue patch centered at cellPos
              // so the student clearly sees it in the TOP-RIGHT quadrant before centering!
              const cw = 32 * zoom
              const ch = 20 * zoom
              for (let row = -1; row <= 1; row++) {
                for (let col = -1; col <= 1; col++) {
                  const isTargetCell = row === 0 && col === 0
                  const ox = cellX + col * (cw + 2) + (row % 2 === 0 ? 0 : cw * 0.25)
                  const oy = cellY + row * (ch + 2)
                  // Cell wall (rigid green-gray rectangle)
                  ctx.fillStyle = isTargetCell ? 'rgba(254, 249, 195, 0.72)' : 'rgba(226, 232, 240, 0.5)'
                  ctx.strokeStyle = isTargetCell ? '#d97706' : '#475569'
                  ctx.lineWidth = isTargetCell ? (zoom > 1.5 ? 2.6 : 1.8) : zoom > 1.5 ? 2.0 : 1.1
                  ctx.beginPath()
                  ctx.roundRect(ox - cw / 2, oy - ch / 2, cw, ch, 4 * zoom)
                  ctx.fill()
                  ctx.stroke()

                  // Purple central vacuole + protoplast (shrinks & darkens during plasmolysis!)
                  const vs = vacuoleScaleRef.current
                  const vw = (cw - 6 * zoom) * vs
                  const vh = (ch - 5 * zoom) * vs
                  const purpleAlpha = st.solutionState === 'sucrose' ? 0.9 : isTargetCell ? 0.7 : 0.42
                  ctx.fillStyle = `rgba(147, 51, 234, ${purpleAlpha})`
                  ctx.strokeStyle = '#7e22ce'
                  ctx.lineWidth = 1.2
                  ctx.beginPath()
                  ctx.roundRect(ox - vw / 2, oy - vh / 2, vw, vh, 5 * zoom * vs)
                  ctx.fill()
                  ctx.stroke()
                }
              }

              // Subtle golden target ring around the target cell during low-power centering
              if (st.step === 'center_slide' || st.step === 'low_focus') {
                ctx.strokeStyle = '#f59e0b'
                ctx.lineWidth = 1.8
                ctx.setLineDash([4, 3])
                ctx.beginPath()
                ctx.arc(cellX, cellY, 24, 0, Math.PI * 2)
                ctx.stroke()
                ctx.setLineDash([])
              }
              ctx.restore()
            }

            // Crushed Slide Crack Overlay!
            if (st.slideCracked) {
              ctx.fillStyle = 'rgba(220, 38, 38, 0.28)'
              ctx.fillRect(cx - fovR, cy - fovR, fovR * 2, fovR * 2)
              ctx.strokeStyle = '#ffffff'
              ctx.lineWidth = 2.4
              for (let a = 0; a < 7; a++) {
                const ang = (a * Math.PI * 2) / 7 + 0.3
                ctx.beginPath()
                ctx.moveTo(cx, cy)
                ctx.lineTo(cx + Math.cos(ang) * fovR, cy + Math.sin(ang) * fovR)
                ctx.stroke()
              }
            }

            // Crosshair reticle
            ctx.strokeStyle = 'rgba(15, 23, 42, 0.25)'
            ctx.lineWidth = 1
            ctx.beginPath()
            ctx.moveTo(cx - fovR, cy)
            ctx.lineTo(cx + fovR, cy)
            ctx.moveTo(cx, cy - fovR)
            ctx.lineTo(cx, cy + fovR)
            ctx.stroke()
            ctx.restore()

            // Eyepiece brass/dark ring
            ctx.strokeStyle = st.slideCracked ? '#ef4444' : '#34d399'
            ctx.lineWidth = 4
            ctx.beginPath()
            ctx.arc(cx, cy, fovR, 0, Math.PI * 2)
            ctx.stroke()

            // Corner HUD
            ctx.fillStyle = 'rgba(4, 14, 12, 0.8)'
            ctx.beginPath()
            ctx.roundRect(10, 10, 118, 42, 9)
            ctx.fill()
            ctx.textAlign = 'left'
            ctx.fillStyle = '#6ee7b7'
            ctx.font = '700 10px ui-monospace, monospace'
            ctx.fillText(`物镜: ${st.objective === '40x' ? '40× 高倍' : '10× 低倍'}`, 18, 26)
            ctx.fillStyle = '#cbd5e1'
            ctx.font = '600 9.5px system-ui'
            ctx.fillText(
              st.solutionState === 'sucrose'
                ? '状态: 质壁分离'
                : st.solutionState === 'water'
                  ? '状态: 已复原'
                  : '装片: 紫洋葱表皮',
              18,
              42,
            )
          } else if (stageRef.current === 2) {
            // Stage 2: Rotating DNA Double Helix
            const count = TEMPLATE_STRAND.length
            const startX = W * 0.14
            const stepX = (W * 0.72) / (count - 1)
            const midY = H * 0.5
            const ampY = H * 0.25
            const speed = now * 0.0022

            const drawBackbone = (phaseOffset: number, col: string) => {
              ctx.strokeStyle = col
              ctx.lineWidth = 3.4
              ctx.beginPath()
              for (let x = startX - 16; x <= startX + stepX * (count - 1) + 16; x += 4) {
                const angle = ((x - startX) / stepX) * 0.95 + speed + phaseOffset
                const y = midY + Math.sin(angle) * ampY
                if (x === startX - 16) ctx.moveTo(x, y)
                else ctx.lineTo(x, y)
              }
              ctx.stroke()
            }
            drawBackbone(0, 'rgba(52, 211, 153, 0.85)')
            drawBackbone(Math.PI, 'rgba(56, 189, 248, 0.85)')

            TEMPLATE_STRAND.forEach((tmpl, idx) => {
              const rx = startX + idx * stepX
              const angle = idx * 0.95 + speed
              const yTop = midY + Math.sin(angle) * ampY
              const yBot = midY + Math.sin(angle + Math.PI) * ampY
              const repaired = idx < repairedRef.current
              const isCurrent = idx === repairedRef.current

              ctx.strokeStyle = repaired ? '#6ee7b7' : isCurrent ? '#fde047' : 'rgba(148,163,184,0.45)'
              ctx.lineWidth = repaired ? 3 : 1.8
              if (!repaired) ctx.setLineDash([4, 4])
              ctx.beginPath()
              ctx.moveTo(rx, yTop)
              ctx.lineTo(rx, yBot)
              ctx.stroke()
              ctx.setLineDash([])

              const drawNuc = (x: number, y: number, label: string, color: string) => {
                ctx.fillStyle = color
                ctx.beginPath()
                ctx.arc(x, y, 11.5, 0, Math.PI * 2)
                ctx.fill()
                ctx.fillStyle = '#04120e'
                ctx.font = '900 10.5px ui-monospace, monospace'
                ctx.textAlign = 'center'
                ctx.textBaseline = 'middle'
                ctx.fillText(label, x, y + 0.5)
                ctx.textBaseline = 'alphabetic'
              }
              drawNuc(rx, yTop, tmpl, BASE_COLOR[tmpl])
              const comp = COMPLEMENT_MAP[tmpl]
              drawNuc(rx, yBot, repaired ? comp : '?', repaired ? BASE_COLOR[comp] : isCurrent ? '#fef08a' : '#334155')
            })
          } else {
            // Stage 3: Ecological Oscilloscope
            const padX = 24
            const padY = 26
            const gw = W - padX * 2
            const gh = H - padY * 2
            const bandTop = padY + gh * 0.28
            const bandH = gh * 0.44

            ctx.fillStyle = 'rgba(16, 185, 129, 0.16)'
            ctx.strokeStyle = 'rgba(52, 211, 153, 0.55)'
            ctx.setLineDash([5, 4])
            ctx.fillRect(padX, bandTop, gw, bandH)
            ctx.strokeRect(padX, bandTop, gw, bandH)
            ctx.setLineDash([])

            const prod = producerRef.current
            const pred = predatorRef.current
            const instability = Math.abs(prod - 64) * 0.012 + Math.abs(pred - 50) * 0.014

            const drawWave = (color: string, base: number, ampScale: number, phase: number) => {
              ctx.strokeStyle = color
              ctx.lineWidth = 2.5
              ctx.beginPath()
              for (let i = 0; i <= 75; i++) {
                const u = i / 75
                const x = padX + u * gw
                const damp = instability < 0.22 ? Math.exp(-u * 0.6) : 1 + u * instability * 0.7
                const y =
                  padY +
                  gh * (1 - Math.max(0.06, Math.min(0.94, base + Math.sin(u * Math.PI * 5 - now * 0.004 + phase) * ampScale * (0.1 + instability * 0.36) * damp)))
                if (i === 0) ctx.moveTo(x, y)
                else ctx.lineTo(x, y)
              }
              ctx.stroke()
            }
            drawWave('#34d399', prod / 100, 0.45, 0)
            drawWave('#38bdf8', Math.max(0.12, Math.min(0.88, (prod * 0.9 - pred * 0.35 + 32) / 100)), 0.55, 1.4)
            drawWave('#fbbf24', pred / 100, 0.5, 2.8)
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
      {/* 3-Stage Tabs */}
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-1.5 flex-wrap">
          {(
            [
              { id: 1 as const, label: '1. 显微镜与质壁分离', done: stage1Done },
              { id: 2 as const, label: '2. DNA 双螺旋', done: stage2Done },
              { id: 3 as const, label: '3. 生态稳态', done: stage3Done },
            ] as const
          ).map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => {
                setStage(s.id)
                gameSfx.playTap(560)
              }}
              className="h-7 px-2.5 rounded-full text-[11px] font-bold border flex items-center gap-1 cursor-pointer transition"
              style={{
                background: stage === s.id ? 'rgba(5, 150, 105, 0.32)' : 'rgba(255,255,255,0.05)',
                borderColor: s.done ? '#10b981' : stage === s.id ? '#34d399' : 'rgba(255,255,255,0.14)',
                color: s.done ? '#6ee7b7' : stage === s.id ? '#d1fae5' : '#cbd5e1',
              }}
            >
              {s.done && <CheckCircle2 className="w-3 h-3" />}
              <span>{s.label}</span>
            </button>
          ))}
        </div>
        {stage === 1 && (
          <button
            type="button"
            onClick={handleExportBioLabSheet}
            className="h-7 px-2 rounded-full bg-emerald-500/20 border border-emerald-400/45 text-emerald-200 text-[10px] font-bold flex items-center gap-1 cursor-pointer"
          >
            <FileDown className="w-3 h-3" />
            导出实验单
          </button>
        )}
      </div>

      <div className="relative w-full aspect-[4/3] rounded-[16px] overflow-hidden border border-emerald-400/35 shadow-xl bg-[#030d0b] select-none">
        <canvas ref={canvasRef} className="w-full h-full block" />
      </div>

      {/* Stage 1 Controls: Optical Microscope SOP + Plasmolysis */}
      {stage === 1 && (
        <div className="rounded-[14px] bg-white/5 border border-white/10 p-3 space-y-2.5">
          <div
            className="px-2.5 py-2 rounded-[9px] text-[11px] leading-relaxed flex items-start gap-1.5"
            style={{
              background:
                scopeKind === 'ok'
                  ? 'rgba(16,185,129,0.16)'
                  : scopeKind === 'err'
                    ? 'rgba(239,68,68,0.18)'
                    : 'rgba(255,255,255,0.05)',
              color: scopeKind === 'ok' ? '#6ee7b7' : scopeKind === 'err' ? '#fca5a5' : '#e2e8f0',
            }}
          >
            {scopeKind === 'err' && <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />}
            <span>{scopeMsg}</span>
          </div>

          {scopeStep === 'align_light' && (
            <div className="space-y-2">
              <label className="block space-y-1">
                <div className="flex justify-between text-[11px]">
                  <span className="text-emerald-200">遮光器光圈 & 反光镜聚光亮度</span>
                  <span className="font-mono font-bold text-white">{aperture}%</span>
                </div>
                <input
                  type="range"
                  min={10}
                  max={100}
                  value={aperture}
                  onChange={(e) => setAperture(Number(e.target.value))}
                  className="w-full accent-emerald-400 cursor-pointer"
                />
              </label>
              <button
                type="button"
                onClick={handleConfirmLight}
                className="w-full h-9 rounded-[10px] bg-emerald-500 text-slate-950 font-bold text-xs cursor-pointer"
              >
                确认对光完成并放置紫洋葱表皮装片 →
              </button>
            </div>
          )}

          {scopeStep === 'low_focus' && (
            <div className="space-y-2">
              <label className="block space-y-1">
                <div className="flex justify-between text-[11px]">
                  <span className="text-emerald-200">10× 低倍镜 · 粗准焦螺旋焦距</span>
                  <span className="font-mono font-bold text-white">{coarseFocus}</span>
                </div>
                <input
                  type="range"
                  min={10}
                  max={100}
                  value={coarseFocus}
                  onChange={(e) => setCoarseFocus(Number(e.target.value))}
                  className="w-full accent-emerald-400 cursor-pointer"
                />
              </label>
              <button
                type="button"
                onClick={handleConfirmLowFocus}
                className="w-full h-9 rounded-[10px] bg-emerald-500 text-slate-950 font-bold text-xs cursor-pointer"
              >
                确认低倍物像清晰 →
              </button>
            </div>
          )}

          {scopeStep === 'center_slide' && (
            <div className="space-y-2">
              <div className="text-[11px] text-amber-200">
                目标细胞位于视野「右上方」，应将载玻片向哪个方向移动？
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {[
                  { dir: 'ul' as const, label: '向左上方移玻片', icon: ArrowUpLeft },
                  { dir: 'ur' as const, label: '向右上方移玻片', icon: ArrowUpRight },
                  { dir: 'dl' as const, label: '向左下方移玻片', icon: ArrowDownLeft },
                  { dir: 'dr' as const, label: '向右下方移玻片', icon: ArrowDownRight },
                ].map((b) => {
                  const Icon = b.icon
                  return (
                    <button
                      key={b.dir}
                      type="button"
                      onClick={() => handleMoveSlide(b.dir)}
                      className="h-9 px-2.5 rounded-[10px] bg-white/8 hover:bg-emerald-500/20 border border-white/14 text-xs font-bold text-slate-100 flex items-center justify-center gap-1 cursor-pointer"
                    >
                      <Icon className="w-3.5 h-3.5 text-emerald-300" />
                      {b.label}
                    </button>
                  )
                })}
              </div>
            </div>
          )}

          {scopeStep === 'switch_high' && (
            <button
              type="button"
              onClick={() => {
                setObjective('40x')
                setScopeStep('high_focus')
                setScopeKind('idle')
                setScopeMsg('已切换至 40× 高倍物镜！视野略有失焦，请谨慎选择正确的准焦螺旋进行调焦！')
                gameSfx.playTap(640)
              }}
              className="w-full h-9 rounded-[10px] bg-emerald-500 text-slate-950 font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Microscope className="w-4 h-4" />
              转动转换器切换 40× 高倍物镜 →
            </button>
          )}

          {scopeStep === 'high_focus' && (
            <div className="space-y-2.5">
              {/* Neutral styling for both knobs so student must apply authentic SOP discipline without color spoiler */}
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={handleCoarseUnderHighPower}
                  className="h-11 px-2.5 rounded-[10px] bg-white/8 hover:bg-white/12 border border-white/18 text-slate-100 text-xs font-bold cursor-pointer"
                >
                  转动「粗准焦螺旋」
                </button>
                <div className="rounded-[10px] bg-white/8 border border-white/18 px-2.5 py-1 flex flex-col justify-center">
                  <div className="flex justify-between text-[10px] text-slate-200">
                    <span>细准焦螺旋</span>
                    <span className="font-mono font-bold">{fineFocus}</span>
                  </div>
                  <input
                    type="range"
                    min={10}
                    max={100}
                    value={fineFocus}
                    onChange={(e) => setFineFocus(Number(e.target.value))}
                    className="w-full accent-slate-300 cursor-pointer"
                  />
                </div>
              </div>
              <button
                type="button"
                onClick={handleConfirmHighFocus}
                className="w-full h-9 rounded-[10px] bg-emerald-500 text-slate-950 font-bold text-xs cursor-pointer"
              >
                确认 40× 高倍视野清晰 →
              </button>
            </div>
          )}

          {scopeStep === 'plasmolysis' && (
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => handleApplySolution('sucrose')}
                className="h-9 px-3 rounded-[10px] bg-purple-500/25 border border-purple-400/50 text-purple-100 font-bold text-xs flex items-center justify-center gap-1 cursor-pointer"
              >
                <Droplets className="w-3.5 h-3.5" />
                滴加 0.3g/mL 蔗糖液
              </button>
              <button
                type="button"
                onClick={() => handleApplySolution('water')}
                className="h-9 px-3 rounded-[10px] bg-sky-500/25 border border-sky-400/50 text-sky-100 font-bold text-xs flex items-center justify-center gap-1 cursor-pointer"
              >
                <Droplets className="w-3.5 h-3.5" />
                引流滴加清水复原
              </button>
            </div>
          )}

          {scopeStep === 'done' && (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setScopeStep('align_light')
                  setAperture(25)
                  setCoarseFocus(18)
                  setFineFocus(22)
                  setCellPos({ x: 0.72, y: 0.28 })
                  setObjective('10x')
                  setCrushedCount(0)
                  setSolutionState('initial')
                  setObservedPlasmolysis(false)
                  setScopeLogs([])
                  setScopeKind('idle')
                  setScopeMsg('已重新准备光学显微镜与紫洋葱装片，请从第 1 步对光开始！')
                }}
                className="h-9 px-3 rounded-[10px] bg-white/10 text-slate-200 text-xs flex items-center gap-1 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                重做实验
              </button>
              <button
                type="button"
                onClick={() => setStage(2)}
                className="flex-1 h-9 rounded-[10px] bg-emerald-500 text-slate-950 font-bold text-xs cursor-pointer"
              >
                进入第 2 关：DNA 双螺旋修复 →
              </button>
            </div>
          )}
        </div>
      )}

      {/* Stage 2 Controls: De-spoilered DNA */}
      {stage === 2 && (
        <div className="rounded-[14px] bg-white/5 border border-white/10 p-3 space-y-2.5">
          <div className="flex items-center justify-between text-[11px] text-emerald-200">
            <span className="flex items-center gap-1 font-semibold">
              <Dna className="w-3.5 h-3.5" />
              {repairedCount < TEMPLATE_STRAND.length
                ? `待配对模板碱基：${TEMPLATE_STRAND[repairedCount]}（第 ${repairedCount + 1}/6 位）`
                : '全部 6 组双螺旋氢键已修复完成！'}
            </span>
            <span className="font-mono font-bold">{repairedCount}/6</span>
          </div>
          <div className="grid grid-cols-4 gap-2">
            {(['A', 'T', 'C', 'G'] as Base[]).map((b) => (
              <button
                key={b}
                type="button"
                disabled={repairedCount >= TEMPLATE_STRAND.length}
                onClick={() => handlePickBase(b)}
                className="h-10 rounded-[11px] font-mono text-sm font-black border transition cursor-pointer active:scale-95 disabled:opacity-40"
                style={{
                  background: `${BASE_COLOR[b]}22`,
                  borderColor: `${BASE_COLOR[b]}88`,
                  color: BASE_COLOR[b],
                }}
              >
                {b}
              </button>
            ))}
          </div>
          <div
            className="px-2.5 py-1.5 rounded-[9px] text-[11px]"
            style={{
              background: dnaKind === 'ok' ? 'rgba(16,185,129,0.16)' : dnaKind === 'err' ? 'rgba(239,68,68,0.16)' : 'rgba(255,255,255,0.05)',
              color: dnaKind === 'ok' ? '#6ee7b7' : dnaKind === 'err' ? '#fca5a5' : '#cbd5e1',
            }}
          >
            {dnaMsg}
          </div>
          {stage2Done && !stage3Done && (
            <button
              type="button"
              onClick={() => setStage(3)}
              className="w-full h-8 rounded-[9px] bg-emerald-500 text-slate-950 font-bold text-xs cursor-pointer"
            >
              进入第 3 关：湿地种群稳态天平 →
            </button>
          )}
        </div>
      )}

      {/* Stage 3 Controls: De-spoilered Ecosystem */}
      {stage === 3 && (
        <div className="rounded-[14px] bg-white/5 border border-white/10 p-3 space-y-2.5">
          <div className="grid grid-cols-2 gap-3">
            <label className="space-y-1">
              <div className="flex justify-between text-[11px]">
                <span className="text-emerald-300">水草生产者</span>
                <span className="font-mono font-bold text-white tabular-nums">{producer}%</span>
              </div>
              <input
                type="range"
                min={15}
                max={90}
                value={producer}
                onChange={(e) => setProducer(Number(e.target.value))}
                className="w-full accent-emerald-400 cursor-pointer"
              />
            </label>
            <label className="space-y-1">
              <div className="flex justify-between text-[11px]">
                <span className="text-amber-300">捕食者比例</span>
                <span className="font-mono font-bold text-white tabular-nums">{predator}%</span>
              </div>
              <input
                type="range"
                min={15}
                max={90}
                value={predator}
                onChange={(e) => setPredator(Number(e.target.value))}
                className="w-full accent-amber-400 cursor-pointer"
              />
            </label>
          </div>
          <div
            className="px-2.5 py-1.5 rounded-[9px] text-[11px]"
            style={{
              background: ecoKind === 'ok' ? 'rgba(16,185,129,0.16)' : ecoKind === 'err' ? 'rgba(239,68,68,0.16)' : 'rgba(255,255,255,0.05)',
              color: ecoKind === 'ok' ? '#6ee7b7' : ecoKind === 'err' ? '#fca5a5' : '#cbd5e1',
            }}
          >
            {ecoMsg}
          </div>
          <button
            type="button"
            onClick={lockEcosystem}
            className="w-full h-9 rounded-[10px] font-bold text-xs text-slate-950 flex items-center justify-center gap-1.5 cursor-pointer"
            style={{ background: 'linear-gradient(135deg, #10b981, #34d399)' }}
          >
            <Sparkles className="w-4 h-4" />
            锁定生态稳态参数
          </button>
        </div>
      )}
    </div>
  )
}
