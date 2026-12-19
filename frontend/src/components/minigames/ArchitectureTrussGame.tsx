import { CheckCircle2, FileDown, Hammer, Lightbulb, Play, RotateCcw, Trash2 } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { recordAchievementEvent } from '../../utils/achievementStore'
import { downloadDisciplineLabSheetHtml } from '../../utils/labReportExport'
import { gameSfx } from '../../utils/miniGameAudio'
import { drawCoverBackdrop, setupHiDpiCanvas, useBackdropImage, type MiniGameProps } from './types'

interface Joint {
  id: number
  x: number // normalized 0..1 (physical span = 18.0 m across x=0.2..0.8 => 1 norm unit = 30m)
  y: number // normalized 0..1 (downward in canvas; inverted to physical upward Y inside solver!)
  support: 'pin' | 'roller' | 'free'
  isDeck: boolean
}

interface Member {
  a: number
  b: number
  isRoad?: boolean
}

const JOINTS: Joint[] = [
  { id: 0, x: 0.2, y: 0.56, support: 'pin', isDeck: true },
  { id: 1, x: 0.4, y: 0.56, support: 'free', isDeck: true },
  { id: 2, x: 0.6, y: 0.56, support: 'free', isDeck: true },
  { id: 3, x: 0.8, y: 0.56, support: 'roller', isDeck: true },
  { id: 4, x: 0.3, y: 0.32, support: 'free', isDeck: false },
  { id: 5, x: 0.5, y: 0.3, support: 'free', isDeck: false },
  { id: 6, x: 0.7, y: 0.32, support: 'free', isDeck: false },
]

const INITIAL_MEMBERS: Member[] = [
  { a: 0, b: 1, isRoad: true },
  { a: 1, b: 2, isRoad: true },
  { a: 2, b: 3, isRoad: true },
]

const MAX_BUDGET = 12
const TRUCK_LOAD_KN = 120 // 120 kN (~12 metric ton test vehicle)
const MEMBER_ALLOWABLE_KN = 185 // Allowable axial capacity N_allow (kN)
const EA_KN = 210000 // Steel axial rigidity EA (kN), E=210GPa, A=10cm^2

function memberKey(a: number, b: number): string {
  return a < b ? `${a}-${b}` : `${b}-${a}`
}

export interface TrussSolveResult {
  stable: boolean
  reason: string
  /** Displacements per joint in meters (ux, uy where +uy is upward) */
  disp: Array<{ ux: number; uy: number }>
  /** Exact axial force per member key in kN (+ = Tension 受拉, - = Compression 受压) */
  axialForcesKn: Map<string, number>
  maxAbsForceKn: number
  maxMidDeflectionMm: number
  safetyFactor: number
}

/**
 * Authentic 2D Direct Stiffness Method (DSM) Planar Truss Finite-Element Solver!
 * Solves K_ff * u_f = F_f via Gaussian elimination with partial pivoting, computing
 * true axial tension/compression forces N_e and nodal deflections for every member.
 */
export function solveTruss2D(members: Member[], truckNormX: number): TrussSolveResult {
  const nJoints = JOINTS.length
  const totalDof = nJoints * 2
  const scaleM = 30.0 // 0.6 span = 18.0 m bridge

  // Identify active joints (connected to at least 1 member)
  const degree = new Array<number>(nJoints).fill(0)
  members.forEach((m) => {
    degree[m.a] += 1
    degree[m.b] += 1
  })

  // Assemble global stiffness matrix K (14x14)
  const K: number[][] = Array.from({ length: totalDof }, () => new Array<number>(totalDof).fill(0))
  const geomCache: Array<{ key: string; a: number; b: number; L: number; c: number; s: number }> = []

  members.forEach((m) => {
    const ja = JOINTS[m.a]
    const jb = JOINTS[m.b]
    const dx = (jb.x - ja.x) * scaleM
    const dy = (ja.y - jb.y) * scaleM // upward physical Y
    const L = Math.hypot(dx, dy)
    if (L < 1e-6) return
    const c = dx / L
    const s = dy / L
    const k = EA_KN / L
    geomCache.push({ key: memberKey(m.a, m.b), a: m.a, b: m.b, L, c, s })

    const dofs = [m.a * 2, m.a * 2 + 1, m.b * 2, m.b * 2 + 1]
    const ke = [
      [c * c, c * s, -c * c, -c * s],
      [c * s, s * s, -c * s, -s * s],
      [-c * c, -c * s, c * c, c * s],
      [-c * s, -s * s, c * s, s * s],
    ]
    for (let i = 0; i < 4; i++) {
      for (let j = 0; j < 4; j++) {
        K[dofs[i]][dofs[j]] += k * ke[i][j]
      }
    }
  })

  // Distribute vertical truck load (-P kN downward) linearly to adjacent deck joints (0, 1, 2, 3)
  const F = new Array<number>(totalDof).fill(0)
  const clampedX = Math.max(0.2, Math.min(0.8, truckNormX))
  const deckJoints = [0, 1, 2, 3]
  for (let seg = 0; seg < 3; seg++) {
    const xL = JOINTS[deckJoints[seg]].x
    const xR = JOINTS[deckJoints[seg + 1]].x
    if (clampedX >= xL - 1e-6 && clampedX <= xR + 1e-6) {
      const t = Math.max(0, Math.min(1, (clampedX - xL) / (xR - xL)))
      F[deckJoints[seg] * 2 + 1] -= TRUCK_LOAD_KN * (1 - t)
      F[deckJoints[seg + 1] * 2 + 1] -= TRUCK_LOAD_KN * t
      break
    }
  }

  // Free DOFs (exclude pinned/roller boundary constraints & completely disconnected upper joints)
  const freeDofs: number[] = []
  JOINTS.forEach((j) => {
    if (degree[j.id] === 0) return
    if (j.support === 'pin') return // ux=0, uy=0
    if (j.support === 'roller') {
      freeDofs.push(j.id * 2) // ux free, uy=0
      return
    }
    freeDofs.push(j.id * 2, j.id * 2 + 1)
  })

  const nf = freeDofs.length
  const A: number[][] = Array.from({ length: nf }, (_, i) =>
    freeDofs.map((col) => K[freeDofs[i]][col]),
  )
  const b: number[] = freeDofs.map((row) => F[row])

  // Gaussian elimination with partial pivoting
  for (let col = 0; col < nf; col++) {
    let pivotRow = col
    let maxVal = Math.abs(A[col][col])
    for (let r = col + 1; r < nf; r++) {
      if (Math.abs(A[r][col]) > maxVal) {
        maxVal = Math.abs(A[r][col])
        pivotRow = r
      }
    }
    if (maxVal < 1e-3) {
      return {
        stable: false,
        reason: '静力刚度矩阵奇异（存在几何可变机构/缺少三角形闭环约束），荷载下瞬间失稳坍塌！',
        disp: JOINTS.map(() => ({ ux: 0, uy: 0 })),
        axialForcesKn: new Map(),
        maxAbsForceKn: 999,
        maxMidDeflectionMm: 999,
        safetyFactor: 0,
      }
    }
    if (pivotRow !== col) {
      ;[A[col], A[pivotRow]] = [A[pivotRow], A[col]]
      ;[b[col], b[pivotRow]] = [b[pivotRow], b[col]]
    }
    const diag = A[col][col]
    for (let r = col + 1; r < nf; r++) {
      const factor = A[r][col] / diag
      if (Math.abs(factor) < 1e-12) continue
      for (let c = col; c < nf; c++) A[r][c] -= factor * A[col][c]
      b[r] -= factor * b[col]
    }
  }

  const uFree = new Array<number>(nf).fill(0)
  for (let i = nf - 1; i >= 0; i--) {
    let sum = b[i]
    for (let j = i + 1; j < nf; j++) sum -= A[i][j] * uFree[j]
    uFree[i] = sum / A[i][i]
  }

  const uFull = new Array<number>(totalDof).fill(0)
  freeDofs.forEach((dof, idx) => {
    uFull[dof] = uFree[idx]
  })

  const disp = JOINTS.map((j) => ({ ux: uFull[j.id * 2], uy: uFull[j.id * 2 + 1] }))
  const axialForcesKn = new Map<string, number>()
  let maxAbsForceKn = 0

  geomCache.forEach((g) => {
    const du = (disp[g.b].ux - disp[g.a].ux) * g.c + (disp[g.b].uy - disp[g.a].uy) * g.s
    const force = (EA_KN / g.L) * du // + = tension, - = compression
    axialForcesKn.set(g.key, force)
    if (Math.abs(force) > maxAbsForceKn) maxAbsForceKn = Math.abs(force)
  })

  const maxMidDeflectionMm = Math.max(Math.abs(disp[1].uy), Math.abs(disp[2].uy)) * 1000
  const safetyFactor = maxAbsForceKn > 1e-3 ? MEMBER_ALLOWABLE_KN / maxAbsForceKn : 9.9

  if (maxMidDeflectionMm > 85 || safetyFactor < 1.0) {
    return {
      stable: false,
      reason:
        safetyFactor < 1.0
          ? `局部杆件轴力 ${maxAbsForceKn.toFixed(0)} kN 超过屈服/屈曲极限 (${MEMBER_ALLOWABLE_KN} kN)，安全系数 SF=${safetyFactor.toFixed(2)} < 1.0！`
          : `跨中挠度达 ${maxMidDeflectionMm.toFixed(1)} mm 超过刚度容许值，请补强上弦与斜腹杆！`,
      disp,
      axialForcesKn,
      maxAbsForceKn,
      maxMidDeflectionMm,
      safetyFactor,
    }
  }

  return {
    stable: true,
    reason: '',
    disp,
    axialForcesKn,
    maxAbsForceKn,
    maxMidDeflectionMm,
    safetyFactor,
  }
}

export function ArchitectureTrussGame({ onComplete }: MiniGameProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const backdrop = useBackdropImage('/assets/minigames/ark.jpg')

  const [members, setMembers] = useState<Member[]>(INITIAL_MEMBERS)
  const [selectedJoint, setSelectedJoint] = useState<number | null>(null)
  const [simState, setSimState] = useState<'build' | 'testing' | 'passed' | 'collapsed'>('build')
  const [showBlueprintHint, setShowBlueprintHint] = useState(false)
  const [msg, setMsg] = useState(
    '依次点击两个发光节点焊接钢杆构成三角形静定桁架，放行 120 kN 荷载车实测每根杆件的真实轴向拉/压力与跨中挠度！',
  )
  const [peakMetrics, setPeakMetrics] = useState({ maxForceKn: 0, maxDeflMm: 0, minSf: 0 })

  const membersRef = useRef(members)
  const selectedRef = useRef(selectedJoint)
  const simStateRef = useRef(simState)
  const hintRef = useRef(showBlueprintHint)

  const simRef = useRef({
    truckX: 0.14,
    collapseFall: 0,
    lastSolve: solveTruss2D(INITIAL_MEMBERS, 0.5),
    peakForceKn: 0,
    peakDeflMm: 0,
    minSf: 9.9,
  })

  useEffect(() => {
    membersRef.current = members
  }, [members])
  useEffect(() => {
    selectedRef.current = selectedJoint
  }, [selectedJoint])
  useEffect(() => {
    simStateRef.current = simState
  }, [simState])
  useEffect(() => {
    hintRef.current = showBlueprintHint
  }, [showBlueprintHint])

  const extraCount = members.length - INITIAL_MEMBERS.length

  const startLoadTest = () => {
    const midCheck = solveTruss2D(members, 0.5)
    simRef.current = {
      truckX: 0.16,
      collapseFall: 0,
      lastSolve: midCheck,
      peakForceKn: 0,
      peakDeflMm: 0,
      minSf: 9.9,
    }
    setSelectedJoint(null)
    setSimState('testing')
    setMsg('120 kN 测试车已上桥！正在以 2D 刚度矩阵实时求解各杆件轴力 N（受拉青蓝 / 受压橙红）与跨中挠度...')
    gameSfx.playLaunch()
  }

  const handleExportTrussLabSheet = () => {
    const mid = solveTruss2D(members, 0.5)
    const forcesLog = Array.from(mid.axialForcesKn.entries())
      .slice(0, 10)
      .map(([k, val]) => ({
        step: `杆件 J${k.replace('-', '–J')}`,
        status: (Math.abs(val) <= MEMBER_ALLOWABLE_KN ? 'pass' : 'fail') as 'pass' | 'fail',
        detail: `${val >= 0 ? '受拉 (Tension)' : '受压 (Compression)'} | 轴力 = ${val >= 0 ? '+' : ''}${val.toFixed(1)} kN`,
      }))

    const fn = downloadDisciplineLabSheetHtml({
      subject: '建筑学',
      experimentTitle: '方舟跨海桁架桥 2D 刚度矩阵静力平衡与荷载实验记录单',
      metrics: [
        { label: '新增钢杆数', value: `${extraCount} / ${MAX_BUDGET}` },
        { label: '最大轴向内力', value: `${(peakMetrics.maxForceKn || mid.maxAbsForceKn).toFixed(1)} kN` },
        { label: '跨中最大挠度', value: `${(peakMetrics.maxDeflMm || mid.maxMidDeflectionMm).toFixed(1)} mm` },
        { label: '结构安全系数 SF', value: (peakMetrics.minSf || mid.safetyFactor).toFixed(2) },
      ],
      stepsLog:
        forcesLog.length > 0
          ? forcesLog
          : [{ step: '未完成闭合桁架', status: 'fail', detail: mid.reason }],
      formulaOrPrinciple:
        '静力平衡方程 ΣFx=0, ΣFy=0, ΣM=0 与直接刚度法 K·u = F；轴向内力 N = (EA/L)·ΔL，安全系数 SF = N_allow / max|N|。',
      errorAnalysis: mid.stable
        ? `桁架在 120 kN 跨中荷载下保持几何不变与静力平衡：下弦桥面杆主要受拉，上弦杆主要受压，腹杆按荷载位置真实交替传力（SF=${mid.safetyFactor.toFixed(2)}）。`
        : mid.reason,
    })
    recordAchievementEvent('lab_report_exporter', 1, 'set')
    setMsg(`✅ 已导出 A4 建筑桁架静力实验单：${fn}`)
  }

  const handleCanvasTap = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (simState !== 'build') return
    const canvas = canvasRef.current
    if (!canvas) return
    const rect = canvas.getBoundingClientRect()
    const px = e.clientX - rect.left
    const py = e.clientY - rect.top

    let hitId: number | null = null
    let bestD = 32
    JOINTS.forEach((j) => {
      const d = Math.hypot(j.x * rect.width - px, j.y * rect.height - py)
      if (d < bestD) {
        bestD = d
        hitId = j.id
      }
    })
    if (hitId === null) {
      setSelectedJoint(null)
      return
    }
    if (selectedJoint === null) {
      setSelectedJoint(hitId)
      gameSfx.playTap(540)
      return
    }
    if (selectedJoint === hitId) {
      setSelectedJoint(null)
      return
    }

    const key = memberKey(selectedJoint, hitId)
    const existsIdx = members.findIndex((m) => memberKey(m.a, m.b) === key)
    if (existsIdx >= 0) {
      if (members[existsIdx].isRoad) {
        setMsg('桥面行车道为主梁，无需拆除；请继续连接上方节点搭建闭合三角形桁架。')
        setSelectedJoint(null)
        return
      }
      setMembers((prev) => prev.filter((_, i) => i !== existsIdx))
      setSelectedJoint(null)
      gameSfx.playTap(380)
      return
    }

    if (extraCount >= MAX_BUDGET) {
      setMsg(`钢构预算已达上限（${MAX_BUDGET} 根杆件），可点击任意已连钢杆拆除优化。`)
      setSelectedJoint(null)
      gameSfx.playError()
      return
    }

    setMembers((prev) => [...prev, { a: selectedJoint, b: hitId! }])
    setSelectedJoint(null)
    setMsg('已焊接钢桁架杆件！继续构造闭合三角形，完成后点「放行 120 kN 测试车」。')
    gameSfx.playTap(700)
  }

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
          drawCoverBackdrop(ctx, backdrop, W, H, '#0c1526', '#060c18', 0.28)

          // Blueprint grid
          ctx.strokeStyle = 'rgba(147, 197, 253, 0.08)'
          ctx.lineWidth = 1
          for (let gx = 0; gx < W; gx += 24) {
            ctx.beginPath()
            ctx.moveTo(gx, 0)
            ctx.lineTo(gx, H)
            ctx.stroke()
          }
          for (let gy = 0; gy < H; gy += 24) {
            ctx.beginPath()
            ctx.moveTo(0, gy)
            ctx.lineTo(W, gy)
            ctx.stroke()
          }

          // Stone abutment bearing shoes (Pin left, Roller right)
          const deckY = 0.56 * H
          ctx.fillStyle = 'rgba(225, 29, 72, 0.26)'
          ctx.strokeStyle = 'rgba(251, 113, 133, 0.75)'
          ctx.lineWidth = 1.6
          ctx.beginPath()
          ctx.roundRect(0, deckY - 3, 0.2 * W + 6, 11, [0, 5, 5, 0])
          ctx.fill()
          ctx.stroke()
          ctx.beginPath()
          ctx.roundRect(0.8 * W - 6, deckY - 3, 0.2 * W + 6, 11, [5, 0, 0, 5])
          ctx.fill()
          ctx.stroke()

          if (hintRef.current && simStateRef.current === 'build') {
            const guidePairs: Array<[number, number]> = [
              [0, 4], [4, 1], [1, 5], [5, 2], [2, 6], [6, 3], [4, 5], [5, 6],
            ]
            ctx.save()
            ctx.setLineDash([5, 5])
            ctx.strokeStyle = 'rgba(250, 204, 21, 0.52)'
            ctx.lineWidth = 2
            guidePairs.forEach(([a, b]) => {
              ctx.beginPath()
              ctx.moveTo(JOINTS[a].x * W, JOINTS[a].y * H)
              ctx.lineTo(JOINTS[b].x * W, JOINTS[b].y * H)
              ctx.stroke()
            })
            ctx.restore()
          }

          // Live 2D DSM Structural Update during truck transit!
          const sim = simRef.current
          if (simStateRef.current === 'testing') {
            sim.truckX += dt * 0.2
            const res = solveTruss2D(membersRef.current, sim.truckX)
            sim.lastSolve = res

            if (!res.stable && sim.truckX >= 0.28) {
              sim.collapseFall = Math.min(1, sim.collapseFall + dt * 2.0)
              if (sim.collapseFall >= 0.92) {
                simStateRef.current = 'collapsed'
                setPeakMetrics({
                  maxForceKn: Math.round(res.maxAbsForceKn),
                  maxDeflMm: Math.round(res.maxMidDeflectionMm),
                  minSf: Number(res.safetyFactor.toFixed(2)),
                })
                setSimState('collapsed')
                setMsg(`⚠ 静力失稳坍塌！${res.reason}`)
                gameSfx.playError()
              }
            } else {
              if (res.maxAbsForceKn > sim.peakForceKn) sim.peakForceKn = res.maxAbsForceKn
              if (res.maxMidDeflectionMm > sim.peakDeflMm) sim.peakDeflMm = res.maxMidDeflectionMm
              if (res.safetyFactor < sim.minSf) sim.minSf = res.safetyFactor

              if (sim.truckX >= 0.86) {
                simStateRef.current = 'passed'
                const finalSf = Number(sim.minSf.toFixed(2))
                setPeakMetrics({
                  maxForceKn: Number(sim.peakForceKn.toFixed(1)),
                  maxDeflMm: Number(sim.peakDeflMm.toFixed(1)),
                  minSf: finalSf,
                })
                setSimState('passed')
                if (finalSf >= 1.2) {
                  recordAchievementEvent('ark_truss_engineer', 1, 'set')
                }
                setMsg(
                  `★ 实车静力测试通过！峰值轴力 ${sim.peakForceKn.toFixed(1)} kN · 跨中最大挠度 ${sim.peakDeflMm.toFixed(1)} mm · 安全系数 SF=${finalSf}！`,
                )
                gameSfx.playVictory()
                onComplete(
                  `通过方舟桁架 2D 静力平衡求解测试（峰值轴力 ${sim.peakForceKn.toFixed(0)}kN · 挠度 ${sim.peakDeflMm.toFixed(1)}mm · SF=${finalSf}）`,
                  1,
                  1,
                )
              }
            }
          }

          // Visual amplified nodal deformation from real DSM displacements
          const getJointPos = (id: number): { x: number; y: number } => {
            const j = JOINTS[id]
            if (simStateRef.current === 'build') return { x: j.x * W, y: j.y * H }
            if (simStateRef.current === 'collapsed' || (!sim.lastSolve.stable && sim.collapseFall > 0)) {
              const extraY = j.support === 'free' ? sim.collapseFall * (j.isDeck ? 72 : 44) : 0
              return { x: j.x * W, y: j.y * H + extraY }
            }
            const d = sim.lastSolve.disp[id] || { ux: 0, uy: 0 }
            // Amplify elastic mm displacement cleanly for eye-readable deflection
            const amp = 650
            return { x: j.x * W + d.ux * amp, y: j.y * H - d.uy * amp }
          }

          // Render Truss Members Colored Strictly by Real Solved Axial Force N_e!
          const activeTest = simStateRef.current === 'testing' || simStateRef.current === 'passed'
          membersRef.current.forEach((m) => {
            const pa = getJointPos(m.a)
            const pb = getJointPos(m.b)
            const key = memberKey(m.a, m.b)
            const force = sim.lastSolve.axialForcesKn.get(key) || 0
            const ratio = Math.min(1, Math.abs(force) / MEMBER_ALLOWABLE_KN)
            const isBroken = simStateRef.current === 'collapsed' && (m.a === 1 || m.b === 2)

            let stroke = m.isRoad ? '#e2e8f0' : '#f472b6'
            if (isBroken) {
              stroke = '#ef4444'
            } else if (activeTest && Math.abs(force) > 1.5) {
              if (force > 0) {
                // Genuine Tension (+N): cyan-blue intensity scaled by real load ratio
                stroke = `rgba(56, 189, 248, ${(0.45 + ratio * 0.55).toFixed(2)})`
              } else {
                // Genuine Compression (-N): warm orange-red intensity scaled by real load ratio
                stroke = ratio > 0.8 ? '#ef4444' : `rgba(251, 146, 60, ${(0.5 + ratio * 0.5).toFixed(2)})`
              }
            } else if (activeTest) {
              // True Zero-Force Member (零杆)!
              stroke = '#94a3b8'
            }

            ctx.strokeStyle = stroke
            ctx.lineWidth = m.isRoad ? 5.5 : 3.2 + ratio * 2.2
            ctx.lineCap = 'round'
            ctx.beginPath()
            if (isBroken) {
              const mx = (pa.x + pb.x) / 2
              const my = (pa.y + pb.y) / 2 + 16
              ctx.moveTo(pa.x, pa.y)
              ctx.lineTo(mx - 6, my)
              ctx.moveTo(mx + 6, my)
              ctx.lineTo(pb.x, pb.y)
            } else {
              ctx.moveTo(pa.x, pa.y)
              ctx.lineTo(pb.x, pb.y)
            }
            ctx.stroke()

            // Show live kN axial force badge directly on heavily loaded members!
            if (activeTest && Math.abs(force) >= 8) {
              const mx = (pa.x + pb.x) / 2
              const my = (pa.y + pb.y) / 2
              ctx.fillStyle = 'rgba(6, 12, 24, 0.78)'
              ctx.beginPath()
              ctx.roundRect(mx - 19, my - 8, 38, 14, 4)
              ctx.fill()
              ctx.fillStyle = force > 0 ? '#7dd3fc' : '#fdba74'
              ctx.font = '800 8px ui-monospace, monospace'
              ctx.textAlign = 'center'
              ctx.fillText(`${force > 0 ? '+' : ''}${Math.round(force)}`, mx, my + 2)
            }
          })

          // Render Joints
          JOINTS.forEach((j) => {
            const pos = getJointPos(j.id)
            const isSel = selectedRef.current === j.id
            if (isSel) {
              ctx.strokeStyle = '#fef08a'
              ctx.lineWidth = 2
              ctx.beginPath()
              ctx.arc(pos.x, pos.y, 13, 0, Math.PI * 2)
              ctx.stroke()
            }
            ctx.fillStyle = j.support !== 'free' ? '#e11d48' : isSel ? '#fde047' : '#0f172a'
            ctx.strokeStyle = j.support !== 'free' ? '#fda4af' : '#38bdf8'
            ctx.lineWidth = 2.2
            ctx.beginPath()
            ctx.arc(pos.x, pos.y, j.support !== 'free' ? 7.5 : 6.5, 0, Math.PI * 2)
            ctx.fill()
            ctx.stroke()
          })

          // Cargo Test Truck
          if (simStateRef.current !== 'build') {
            const tx = sim.truckX * W
            const p1 = getJointPos(1)
            const p2 = getJointPos(2)
            const avgDeflY = (p1.y + p2.y) / 2 - deckY
            const u = Math.max(0, Math.min(1, (sim.truckX - 0.2) / 0.6))
            const ty = deckY + Math.sin(u * Math.PI) * avgDeflY + (simStateRef.current === 'collapsed' ? 14 : 0)

            ctx.save()
            ctx.translate(tx, ty - 11)
            if (simStateRef.current === 'collapsed') ctx.rotate(0.45)
            ctx.fillStyle = '#fef3c7'
            ctx.strokeStyle = '#f59e0b'
            ctx.lineWidth = 1.6
            ctx.beginPath()
            ctx.roundRect(-18, -11, 26, 15, 3)
            ctx.fill()
            ctx.stroke()
            ctx.fillStyle = '#fb7185'
            ctx.beginPath()
            ctx.roundRect(8, -7, 10, 11, [2, 4, 2, 2])
            ctx.fill()
            ctx.fillStyle = '#0f172a'
            ctx.beginPath()
            ctx.arc(-10, 6, 4.2, 0, Math.PI * 2)
            ctx.arc(11, 6, 4.2, 0, Math.PI * 2)
            ctx.fill()
            ctx.restore()
          }

          // Top Legend & Real-time Static Metrics HUD on Canvas (zero React rAF re-renders!)
          ctx.fillStyle = 'rgba(7, 12, 24, 0.78)'
          ctx.beginPath()
          ctx.roundRect(10, 10, 212, 26, 8)
          ctx.fill()
          ctx.font = '700 9px system-ui'
          ctx.textAlign = 'left'
          ctx.fillStyle = '#38bdf8'
          ctx.fillText('● 受拉 +kN', 17, 26)
          ctx.fillStyle = '#fb923c'
          ctx.fillText('● 受压 -kN', 84, 26)
          ctx.fillStyle = '#94a3b8'
          ctx.fillText('● 零杆 0', 156, 26)

          if (activeTest) {
            ctx.fillStyle = 'rgba(7, 12, 24, 0.8)'
            ctx.beginPath()
            ctx.roundRect(W - 146, 10, 136, 40, 8)
            ctx.fill()
            ctx.fillStyle = '#fde68a'
            ctx.font = '700 9.5px ui-monospace, monospace'
            ctx.fillText(`挠度: ${sim.lastSolve.maxMidDeflectionMm.toFixed(1)} mm`, W - 138, 26)
            ctx.fillStyle = sim.lastSolve.safetyFactor >= 1.2 ? '#6ee7b7' : '#fca5a5'
            ctx.fillText(`安全系数 SF: ${sim.lastSolve.safetyFactor.toFixed(2)}`, W - 138, 42)
          }
        }
      }
      raf = requestAnimationFrame(loop)
    }

    raf = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(raf)
  }, [backdrop, onComplete])

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2 text-[11px] flex-wrap">
        <div className="flex items-center gap-1.5 text-slate-300 flex-wrap">
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-rose-500/15 border border-rose-400/40 text-rose-200 font-bold">
            <Hammer className="w-3 h-3" />
            钢杆：{extraCount}/{MAX_BUDGET}
          </span>
          {peakMetrics.maxForceKn > 0 && (
            <span className="tabular-nums text-cyan-300 font-mono font-bold">
              挠度 {peakMetrics.maxDeflMm}mm · SF {peakMetrics.minSf}
            </span>
          )}
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={handleExportTrussLabSheet}
            className="h-7 px-2 rounded-full bg-rose-500/20 border border-rose-400/45 text-rose-200 text-[10px] font-bold flex items-center gap-1 cursor-pointer"
          >
            <FileDown className="w-3 h-3" />
            实验单
          </button>
          <button
            type="button"
            onClick={() => {
              setShowBlueprintHint((v) => !v)
              gameSfx.playTap(600)
            }}
            className="h-7 px-2.5 rounded-full bg-amber-500/15 border border-amber-400/45 text-amber-200 font-semibold flex items-center gap-1 cursor-pointer"
          >
            <Lightbulb className="w-3 h-3" />
            {showBlueprintHint ? '隐藏虚线' : '桁架参考'}
          </button>
        </div>
      </div>

      <div className="relative w-full aspect-[4/3] rounded-[16px] overflow-hidden border border-rose-400/35 shadow-xl bg-[#060c18] select-none touch-none">
        <canvas ref={canvasRef} onPointerDown={handleCanvasTap} className="w-full h-full block cursor-pointer" />
      </div>

      <div className="rounded-[14px] bg-white/5 border border-white/10 p-3 space-y-2.5">
        <div
          className="px-2.5 py-1.5 rounded-[9px] text-[11px] leading-snug"
          style={{
            background:
              simState === 'passed'
                ? 'rgba(16,185,129,0.16)'
                : simState === 'collapsed'
                  ? 'rgba(239,68,68,0.16)'
                  : 'rgba(255,255,255,0.05)',
            color: simState === 'passed' ? '#6ee7b7' : simState === 'collapsed' ? '#fca5a5' : '#e2e8f0',
          }}
        >
          {msg}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setMembers(INITIAL_MEMBERS)
              setSelectedJoint(null)
              setSimState('build')
              setPeakMetrics({ maxForceKn: 0, maxDeflMm: 0, minSf: 0 })
              setMsg('已清空桁架杆件，请连接节点构成三角形稳态静定桁架。')
              gameSfx.playTap(400)
            }}
            className="h-9 px-3 rounded-[10px] bg-white/8 text-slate-300 text-xs flex items-center gap-1 cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
            清空
          </button>

          {simState !== 'build' ? (
            <button
              type="button"
              onClick={() => {
                setSimState('build')
                setMsg('已返回蓝图施工模式，可继续增减钢杆优化安全系数！')
                gameSfx.playTap(520)
              }}
              className="flex-1 h-9 px-4 rounded-[10px] bg-slate-200 hover:bg-white text-slate-950 font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              返回蓝图继续加杆
            </button>
          ) : (
            <button
              type="button"
              onClick={startLoadTest}
              className="flex-1 h-9 px-4 rounded-[10px] font-bold text-xs text-white flex items-center justify-center gap-1.5 cursor-pointer active:scale-[0.98]"
              style={{ background: 'linear-gradient(135deg, #e11d48, #f43f5e)' }}
            >
              {simState === 'build' ? <Play className="w-4 h-4" /> : <CheckCircle2 className="w-4 h-4" />}
              放行 120 kN 荷载测试车
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
