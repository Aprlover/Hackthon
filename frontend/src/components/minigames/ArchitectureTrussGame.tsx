import { CheckCircle2, Hammer, Lightbulb, Play, RotateCcw, Trash2 } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { gameSfx } from '../../utils/miniGameAudio'
import { drawCoverBackdrop, setupHiDpiCanvas, useBackdropImage, type MiniGameProps } from './types'

interface Joint {
  id: number
  x: number // normalized 0..1
  y: number
  fixed: boolean
  isDeck: boolean
}

interface Member {
  a: number
  b: number
  isRoad?: boolean
}

/**
 * 7-joint Warren/Pratt-ready coastal bay span:
 * Bottom deck joints: 0 (left abutment), 1, 2, 3 (right abutment)
 * Upper truss chord joints: 4, 5, 6
 */
const JOINTS: Joint[] = [
  { id: 0, x: 0.2, y: 0.56, fixed: true, isDeck: true },
  { id: 1, x: 0.4, y: 0.56, fixed: false, isDeck: true },
  { id: 2, x: 0.6, y: 0.56, fixed: false, isDeck: true },
  { id: 3, x: 0.8, y: 0.56, fixed: true, isDeck: true },
  { id: 4, x: 0.3, y: 0.32, fixed: false, isDeck: false },
  { id: 5, x: 0.5, y: 0.3, fixed: false, isDeck: false },
  { id: 6, x: 0.7, y: 0.32, fixed: false, isDeck: false },
]

// Pre-placed unbraced deck beams (road surface) — looks passable on paper, collapses without triangles!
const INITIAL_MEMBERS: Member[] = [
  { a: 0, b: 1, isRoad: true },
  { a: 1, b: 2, isRoad: true },
  { a: 2, b: 3, isRoad: true },
]

const MAX_BUDGET = 12

function memberKey(a: number, b: number): string {
  return a < b ? `${a}-${b}` : `${b}-${a}`
}

/**
 * Ark Bridgehead — Architecture Structural Truss Mechanics Mini-Game!
 * Tap any two glowing blueprint joints to add steel truss struts, then release
 * the illuminated test cargo truck to run live structural deflection & axial force
 * coloration (Blue = Tension 受拉, Red/Amber = Compression 受压)!
 */
export function ArchitectureTrussGame({ onComplete }: MiniGameProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const backdrop = useBackdropImage('/assets/minigames/ark.jpg')

  const [members, setMembers] = useState<Member[]>(INITIAL_MEMBERS)
  const [selectedJoint, setSelectedJoint] = useState<number | null>(null)
  const [simState, setSimState] = useState<'build' | 'testing' | 'passed' | 'collapsed'>('build')
  const [showBlueprintHint, setShowBlueprintHint] = useState(false)
  const [msg, setMsg] = useState('断桥仅铺了平直桥面板！依次点击两个发光节点连杆，搭建「三角形稳态桁架」后点击通车测试。')
  const [maxStressPct, setMaxStressPct] = useState(0)

  const membersRef = useRef(members)
  const selectedRef = useRef(selectedJoint)
  const simStateRef = useRef(simState)
  const hintRef = useRef(showBlueprintHint)

  const simRef = useRef({
    truckX: 0.08,
    deflection1: 0,
    deflection2: 0,
    collapseFall: 0,
    memberStress: new Map<string, number>(), // negative = compression (red), positive = tension (cyan)
    isStable: false,
    failReason: '',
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

  // Deterministic structural stability analyzer (checks triangulation + load path to both abutments 0 & 3)
  const analyzeStructure = (list: Member[]): { stable: boolean; stabilityScore: number; failReason: string } => {
    const adj = new Map<number, Set<number>>()
    JOINTS.forEach((j) => adj.set(j.id, new Set()))
    list.forEach((m) => {
      adj.get(m.a)?.add(m.b)
      adj.get(m.b)?.add(m.a)
    })

    // Count true 3-node triangles in the truss graph
    let triangleCount = 0
    for (let i = 0; i < JOINTS.length; i++) {
      for (let j = i + 1; j < JOINTS.length; j++) {
        if (!adj.get(i)?.has(j)) continue
        for (let k = j + 1; k < JOINTS.length; k++) {
          if (adj.get(i)?.has(k) && adj.get(j)?.has(k)) triangleCount++
        }
      }
    }

    // Check that both unsupported mid-span deck joints (1 and 2) have at least 1 upper chord brace
    const j1Braced = [4, 5, 6].some((u) => adj.get(1)?.has(u))
    const j2Braced = [4, 5, 6].some((u) => adj.get(2)?.has(u))
    // Check that left and right abutments (0 and 3) carry load up to the truss arch
    const leftAnchored = [4, 5].some((u) => adj.get(0)?.has(u))
    const rightAnchored = [5, 6].some((u) => adj.get(3)?.has(u))
    // Check upper chord continuity (top chord resists bending compression)
    const upperConnected =
      (adj.get(4)?.has(5) && adj.get(5)?.has(6)) ||
      (adj.get(4)?.has(1) && adj.get(1)?.has(5) && adj.get(5)?.has(2) && adj.get(2)?.has(6))

    if (!j1Braced || !j2Braced) {
      return {
        stable: false,
        stabilityScore: 0.22,
        failReason: '跨中桥面节点缺少斜撑吊挂，重车驶至中段发生弯曲断裂！',
      }
    }
    if (!leftAnchored || !rightAnchored) {
      return {
        stable: false,
        stabilityScore: 0.35,
        failReason: '桁架未与两岸石砌桥台（左右锚点）形成闭合传力三角形，荷载无法导入基岩！',
      }
    }
    if (triangleCount < 3 || !upperConnected) {
      return {
        stable: false,
        stabilityScore: 0.55,
        failReason: '上弦杆件或三角形数目不足（当前构成四边形机构易失稳），请补全上弦连杆构成至少 3 个三角形！',
      }
    }
    return {
      stable: true,
      stabilityScore: Math.min(1, 0.78 + triangleCount * 0.05),
      failReason: '',
    }
  }

  const startLoadTest = () => {
    const analysis = analyzeStructure(members)
    simRef.current = {
      truckX: 0.09,
      deflection1: 0,
      deflection2: 0,
      collapseFall: 0,
      memberStress: new Map(),
      isStable: analysis.stable,
      failReason: analysis.failReason,
    }
    setSelectedJoint(null)
    setSimState('testing')
    setMsg(analysis.stable ? '荷载测试车正在驶过方舟桥——实时监测受拉（青蓝）与受压（橙红）内力！' : '荷载车已上桥，正在检测跨中结构刚度...')
    gameSfx.playLaunch()
  }

  const applyClassicWarrenTruss = () => {
    // Helper button for players who want to inspect a classic stable Warren truss after trying
    setShowBlueprintHint((v) => !v)
    gameSfx.playTap(600)
  }

  const handleCanvasTap = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (simState !== 'build') return
    const canvas = canvasRef.current
    if (!canvas) return
    const rect = canvas.getBoundingClientRect()
    const px = e.clientX - rect.left
    const py = e.clientY - rect.top

    // Hit test nearest joint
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
        setMsg('桥面行车道为主梁，无需拆除；请继续连接上方节点搭建三角形桁架。')
        setSelectedJoint(null)
        return
      }
      setMembers((prev) => prev.filter((_, i) => i !== existsIdx))
      setSelectedJoint(null)
      gameSfx.playTap(380)
      return
    }

    if (extraCount >= MAX_BUDGET) {
      setMsg(`钢构预算已达上限（${MAX_BUDGET} 根杆件），可点击任意已连钢杆拆除重排。`)
      setSelectedJoint(null)
      gameSfx.playError()
      return
    }

    setMembers((prev) => [...prev, { a: selectedJoint, b: hitId! }])
    setSelectedJoint(null)
    setMsg('已焊接钢桁架杆件！继续构造闭合三角形，完成后点「荷载通车测试」。')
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
          drawCoverBackdrop(ctx, backdrop, W, H, '#0c1526', '#060c18', 0.25)

          // Architectural Blueprint Grid Overlay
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

          // Sleek Steel Bearing Shoes on the painted stone abutments (preserves artwork!)
          const deckY = 0.56 * H
          const leftEdge = 0.2 * W
          const rightEdge = 0.8 * W
          ctx.fillStyle = 'rgba(225, 29, 72, 0.26)'
          ctx.strokeStyle = 'rgba(251, 113, 133, 0.75)'
          ctx.lineWidth = 1.6
          ctx.beginPath()
          ctx.roundRect(0, deckY - 3, leftEdge + 6, 11, [0, 5, 5, 0])
          ctx.fill()
          ctx.stroke()

          ctx.beginPath()
          ctx.roundRect(rightEdge - 6, deckY - 3, W - rightEdge + 6, 11, [5, 0, 0, 5])
          ctx.fill()
          ctx.stroke()

          // Optional Faint Blueprint Triangle Reference Guide
          if (hintRef.current && simStateRef.current === 'build') {
            const guidePairs: Array<[number, number]> = [
              [0, 4],
              [4, 1],
              [1, 5],
              [5, 2],
              [2, 6],
              [6, 3],
              [4, 5],
              [5, 6],
            ]
            ctx.save()
            ctx.setLineDash([5, 5])
            ctx.strokeStyle = 'rgba(250, 204, 21, 0.55)'
            ctx.lineWidth = 2
            guidePairs.forEach(([a, b]) => {
              const ja = JOINTS[a]
              const jb = JOINTS[b]
              ctx.beginPath()
              ctx.moveTo(ja.x * W, ja.y * H)
              ctx.lineTo(jb.x * W, jb.y * H)
              ctx.stroke()
            })
            ctx.restore()
          }

          // Update Live Load Simulation
          const sim = simRef.current
          if (simStateRef.current === 'testing') {
            sim.truckX += dt * 0.22
            const loadPos = Math.max(0, Math.min(1, (sim.truckX - 0.14) / 0.72))
            const spanFactor = Math.sin(loadPos * Math.PI) // peaks at mid-span!

            if (!sim.isStable && sim.truckX >= 0.44) {
              sim.collapseFall = Math.min(1, sim.collapseFall + dt * 1.9)
              sim.deflection1 = 22 + sim.collapseFall * 70
              sim.deflection2 = 24 + sim.collapseFall * 84
              setMaxStressPct(100)
              if (sim.collapseFall >= 0.95) {
                setSimState('collapsed')
                setMsg(`⚠ 结构失稳坍塌！${sim.failReason}`)
                gameSfx.playError()
              }
            } else {
              const maxDef = sim.isStable ? 6.5 : 22
              sim.deflection1 = maxDef * spanFactor * (1 - Math.abs(loadPos - 0.35))
              sim.deflection2 = maxDef * spanFactor * (1 - Math.abs(loadPos - 0.65))
              setMaxStressPct(Math.round((sim.isStable ? 62 : 96) * spanFactor))

              if (sim.truckX >= 0.9) {
                setSimState('passed')
                setMsg(`★ 荷载测试车安全驶抵对岸！三角形桁架将弯矩完美转化为轴向拉压力（用杆 ${membersRef.current.length - 3}/${MAX_BUDGET}）。`)
                gameSfx.playVictory()
                onComplete(`搭建三角形稳态桁架桥（${membersRef.current.length - 3}根钢杆）并通过实车荷载受力测试`, 1, 1)
              }
            }
          }

          // Helper to get deformed joint pixel coords
          const getJointPos = (id: number): { x: number; y: number } => {
            const j = JOINTS[id]
            let dy = 0
            if (id === 1) dy = sim.deflection1
            else if (id === 2) dy = sim.deflection2
            else if (id === 4) dy = sim.deflection1 * 0.55
            else if (id === 5) dy = (sim.deflection1 + sim.deflection2) * 0.5
            else if (id === 6) dy = sim.deflection2 * 0.55
            return { x: j.x * W, y: j.y * H + dy }
          }

          // Render Truss Members with Real-Time Axial Stress Coloring
          const loadFactor =
            simStateRef.current === 'testing'
              ? Math.sin(Math.max(0, Math.min(1, (sim.truckX - 0.14) / 0.72)) * Math.PI)
              : simStateRef.current === 'collapsed'
                ? 1
                : 0

          membersRef.current.forEach((m) => {
            const pa = getJointPos(m.a)
            const pb = getJointPos(m.b)
            const bothTop = !JOINTS[m.a].isDeck && !JOINTS[m.b].isDeck
            const isBroken = simStateRef.current === 'collapsed' && (m.a === 1 || m.b === 2)

            let stroke = m.isRoad ? '#e2e8f0' : '#fb7185'
            if (loadFactor > 0.05) {
              if (isBroken) {
                stroke = '#ef4444'
              } else if (m.isRoad) {
                // Bottom chord experiences tension -> luminous cyan-blue!
                stroke = `rgb(${Math.round(226 - 170 * loadFactor)}, ${Math.round(232 - 12 * loadFactor)}, 255)`
              } else if (bothTop) {
                // Top chord experiences compression -> warm amber-crimson!
                stroke = `rgb(255, ${Math.round(165 - 100 * loadFactor)}, ${Math.round(120 - 80 * loadFactor)})`
              } else {
                // Diagonals alternate tension/compression visually
                const isComp = (m.a + m.b) % 2 === 0
                stroke = isComp ? '#fb923c' : '#38bdf8'
              }
            }

            ctx.strokeStyle = stroke
            ctx.lineWidth = m.isRoad ? 6 : 3.6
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
          })

          // Render Blueprint Joints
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
            ctx.fillStyle = j.fixed ? '#e11d48' : isSel ? '#fde047' : '#0f172a'
            ctx.strokeStyle = j.fixed ? '#fda4af' : '#38bdf8'
            ctx.lineWidth = 2.2
            ctx.beginPath()
            ctx.arc(pos.x, pos.y, j.fixed ? 7.5 : 6.5, 0, Math.PI * 2)
            ctx.fill()
            ctx.stroke()
          })

          // Render Illuminated Cargo Test Vehicle
          if (simStateRef.current !== 'build') {
            const tx = sim.truckX * W
            // Interpolate deck surface Y beneath truck
            let ty = deckY
            if (sim.truckX > 0.2 && sim.truckX < 0.8) {
              const u = (sim.truckX - 0.2) / 0.6
              ty = deckY + Math.sin(u * Math.PI) * ((sim.deflection1 + sim.deflection2) / 2)
            }
            if (simStateRef.current === 'collapsed') ty += 12

            ctx.save()
            ctx.translate(tx, ty - 11)
            if (simStateRef.current === 'collapsed') ctx.rotate(0.45)
            // Truck body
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
            // Headlight beam
            const beam = ctx.createLinearGradient(18, -2, 48, 4)
            beam.addColorStop(0, 'rgba(254, 240, 138, 0.7)')
            beam.addColorStop(1, 'rgba(254, 240, 138, 0)')
            ctx.fillStyle = beam
            ctx.beginPath()
            ctx.moveTo(18, -4)
            ctx.lineTo(48, -10)
            ctx.lineTo(48, 8)
            ctx.lineTo(18, 2)
            ctx.closePath()
            ctx.fill()
            // Wheels
            ctx.fillStyle = '#0f172a'
            ctx.beginPath()
            ctx.arc(-10, 6, 4.2, 0, Math.PI * 2)
            ctx.arc(11, 6, 4.2, 0, Math.PI * 2)
            ctx.fill()
            ctx.restore()
          }

          // Top Legend Bar: Tension vs Compression
          ctx.fillStyle = 'rgba(7, 12, 24, 0.74)'
          ctx.beginPath()
          ctx.roundRect(10, 10, 178, 26, 8)
          ctx.fill()
          ctx.fillStyle = '#38bdf8'
          ctx.font = '700 9.5px system-ui'
          ctx.textAlign = 'left'
          ctx.fillText('● 受拉 (Tension)', 18, 26)
          ctx.fillStyle = '#fb923c'
          ctx.fillText('● 受压 (Comp)', 106, 26)
        }
      }
      raf = requestAnimationFrame(loop)
    }

    raf = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(raf)
  }, [backdrop, onComplete])

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2 text-[11px]">
        <div className="flex items-center gap-2 text-slate-300">
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-rose-500/15 border border-rose-400/40 text-rose-200 font-bold">
            <Hammer className="w-3 h-3" />
            钢杆预算：{extraCount} / {MAX_BUDGET}
          </span>
          {simState !== 'build' && (
            <span className="tabular-nums text-amber-300 font-mono font-bold">
              峰值应力 {maxStressPct}%
            </span>
          )}
        </div>
        <button
          type="button"
          onClick={applyClassicWarrenTruss}
          className="h-7 px-2.5 rounded-full bg-amber-500/15 border border-amber-400/45 text-amber-200 font-semibold flex items-center gap-1 cursor-pointer"
        >
          <Lightbulb className="w-3 h-3" />
          {showBlueprintHint ? '隐藏桁架虚线' : '力学提示'}
        </button>
      </div>

      {/* Interactive Structural Truss Canvas */}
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
              simRef.current.deflection1 = 0
              simRef.current.deflection2 = 0
              setMaxStressPct(0)
              setMsg('已清空桁架杆件，请重新连接两个节点构造闭合三角形。')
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
                simRef.current.deflection1 = 0
                simRef.current.deflection2 = 0
                setMaxStressPct(0)
                setMsg('已返回蓝图施工模式，可继续补强杆件后再次测试！')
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
              放行荷载测试车
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
