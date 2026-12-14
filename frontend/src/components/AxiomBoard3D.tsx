import { Component, type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { ContactShadows, Environment, Lightformer, OrbitControls } from '@react-three/drei'
import { Bloom, EffectComposer } from '@react-three/postprocessing'
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib'
import * as THREE from 'three'
import gsap from 'gsap'
import { Maximize2, MessageSquare, Minimize2, Volume2, VolumeX } from 'lucide-react'
import type { AnimationEvent, BattleMode, CombatOutcome, SpeedMode } from '../types'
import { soundEngine } from '../utils/soundEngine'
import { AnimeDialogueBox, type InGameDialogueData } from './AnimeDialogueBox'
import {
  BlackEnemySculpted,
  createGoldCoordTexture,
  createLuxuryMarbleTextures,
  SculptedPawn,
  WhiteKingHeroSculpted,
} from './AxiomPieces3D'
import { AxiomEnvironment3D, REGION_BACKDROPS } from './AxiomEnvironment3D'

interface AxiomBoard3DProps {
  battleId?: string
  regionId?: string
  mode?: BattleMode
  hp?: number
  maxHp?: number
  combo?: number
  currentIndex: number
  totalProblems: number
  problemRoles?: string[]
  activePieceRole: string
  activePieceName: string
  animationEvent: AnimationEvent | null
  eventNonce: number
  speedMode: SpeedMode
  urgencyRatio: number
  focusMode: boolean
  paused: boolean
  theaterMode?: boolean
  inGameDialogue?: InGameDialogueData | null
  onToggleTheater?: () => void
  onEntranceStateChange?: (entering: boolean) => void
  onCutsceneComplete?: () => void
  onDemoFinisher?: () => void
  onDemoComic?: () => void
  onDemoAutoFill?: () => void
}

interface ShardState {
  pos: THREE.Vector3
  vel: THREE.Vector3
  rot: THREE.Euler
  vrot: THREE.Vector3
  scale: number
  life: number
  settled: boolean
  isWhite: boolean
}

const OUTCOME_LABELS: Record<CombatOutcome, { text: string; tone: string }> = {
  perfect_strike: { text: '⚔ 白王侧移假动作 · 突进破盾斩杀！', tone: 'border-cyan-400/80 text-cyan-100 bg-slate-950/92' },
  parry_riposte: { text: '🛡 白王精准举盾弹反 · 跃起绝杀！', tone: 'border-amber-400/80 text-amber-100 bg-slate-950/92' },
  near_miss_blocked: { text: '🛡 格挡反击！白小兵飞扑替王挡刀碎裂 · 白王急退保命', tone: 'border-orange-400/80 text-orange-100 bg-slate-950/92' },
  trap_punish: { text: '⚠ 黑棋侧闪突袭！白小兵飞身替王挡刀牺牲 · 白王急退', tone: 'border-rose-500/80 text-rose-100 bg-slate-950/92' },
  timeout_overrun: { text: '⏱ 超时重砸！白小兵孤勇跃起替王挡刀碎裂 · 白王后撤', tone: 'border-rose-500/80 text-rose-100 bg-slate-950/92' },
}

// Standard 8x8 FIDE chess board square (col 0..7 => a..h, row 0..7 => rank 1..8) -> exact tile center
function sqToWorld(col: number, row: number): [number, number, number] {
  return [col - 3.5, 0, 3.5 - row]
}

// Legal orthogonal Rook capture path across the 8x8 board (every move is an exact rank/file square center!)
const CHESS_ROUTE: [number, number][] = [
  [3, 1], // Start White Rook: d2
  [3, 3], // Problem 1 Black piece: d4
  [5, 3], // Problem 2 Black piece: f4
  [5, 5], // Problem 3 Black piece: f6 (for 3-problem battle -> Black Iron King Boss!)
  [4, 5], // Problem 4 Black piece: e6
  [2, 5], // Problem 5 Black piece: c6
  [4, 6], // Problem 6 Black piece: e7
]

// Challenge Mode HP-linked White Guard Pawn back-rank formation (5 pawns = 5 HP; losing 1 HP shatters 1 pawn!)
const WHITE_HP_SQUARES: [number, number][] = [
  [1, 0], // b1 (HP 1)
  [2, 0], // c1 (HP 2)
  [4, 0], // e1 (HP 3)
  [5, 0], // f1 (HP 4)
  [6, 0], // g1 (HP 5)
]

function getRoutePos(stepIdx: number): THREE.Vector3 {
  const clamped = Math.max(0, Math.min(CHESS_ROUTE.length - 1, stepIdx))
  const [c, r] = CHESS_ROUTE[clamped]
  const [wx, wy, wz] = sqToWorld(c, r)
  return new THREE.Vector3(wx, wy, wz)
}

function squareNotation(stepIdx: number): string {
  const clamped = Math.max(0, Math.min(CHESS_ROUTE.length - 1, stepIdx))
  const [c, r] = CHESS_ROUTE[clamped]
  return `${'abcdefgh'[c]}${r + 1}`
}

// HDR Colors strictly > 1.25 for crisp Selective Bloom (marble tiles stay < 0.95 -> ZERO glare!)
const HDR_CYAN = new THREE.Color(0.25, 2.35, 3.0)
const HDR_GOLD = new THREE.Color(2.65, 1.9, 0.42)
const HDR_CRIMSON = new THREE.Color(3.1, 0.28, 0.48)
const HDR_EMBER = new THREE.Color(3.0, 1.55, 0.25)

/** Glowing Tactical Move Rail connecting White Rook to Active Black Enemy along the 8x8 capture lane */
function CaptureLaserRail({ from, to, visible }: { from: THREE.Vector3; to: THREE.Vector3; visible: boolean }) {
  const pulseRef = useRef<THREE.Mesh>(null)
  const dir = useMemo(() => to.clone().sub(from), [from, to])
  const len = Math.max(0.2, dir.length() - 0.85)
  const mid = useMemo(() => from.clone().add(to).multiplyScalar(0.5), [from, to])
  const yaw = Math.atan2(dir.x, dir.z)

  useFrame((state) => {
    if (pulseRef.current) {
      const m = pulseRef.current.material as THREE.MeshBasicMaterial
      m.opacity = 0.42 + 0.26 * Math.sin(state.clock.elapsedTime * 4.5)
    }
  })

  if (!visible) return null

  return (
    <group position={[mid.x, 0.043, mid.z]} rotation={[0, yaw, 0]}>
      <mesh ref={pulseRef} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[0.09, len]} />
        <meshBasicMaterial color={HDR_CYAN} transparent opacity={0.55} side={THREE.DoubleSide} toneMapped={false} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.001, 0]}>
        <planeGeometry args={[0.26, len]} />
        <meshBasicMaterial color="#00e5ff" transparent opacity={0.14} side={THREE.DoubleSide} />
      </mesh>
    </group>
  )
}

function BoardScene({
  regionId = 'axiom',
  mode = 'challenge',
  hp = 5,
  combo = 0,
  currentIndex,
  totalProblems,
  problemRoles = [],
  activePieceRole,
  animationEvent,
  eventNonce,
  entranceNonce,
  skipEntranceNonce,
  speedMode,
  urgencyRatio,
  focusMode,
  paused,
  onFlash,
  onCallout,
  onEntranceBanner,
  onCutsceneComplete,
}: AxiomBoard3DProps & {
  entranceNonce: number
  skipEntranceNonce: number
  onFlash: (color: string) => void
  onCallout: (outcome: CombatOutcome | null) => void
  onEntranceBanner: (visible: boolean) => void
}) {
  const { camera } = useThree()
  const controlsRef = useRef<OrbitControlsImpl | null>(null)
  const rookRef = useRef<THREE.Group>(null)
  const enemyRef = useRef<THREE.Group>(null)
  const whiteGuardsRef = useRef<THREE.Group>(null)
  const sacrificePawnRef = useRef<THREE.Group>(null)
  const upcomingGroupRef = useRef<THREE.Group>(null)
  const whiteShieldRef = useRef<THREE.Group>(null)
  const pawnShieldRef = useRef<THREE.Group>(null)
  const enemyShieldRef = useRef<THREE.Group>(null)
  const laserRef = useRef<THREE.Mesh>(null)
  const slashRef = useRef<THREE.Mesh>(null)
  const clashFlashRef = useRef<THREE.Mesh>(null)
  const shockRef = useRef<THREE.Mesh>(null)
  const shock2Ref = useRef<THREE.Mesh>(null)
  const shardsGroupRef = useRef<THREE.Group>(null)
  const whiteShardsGroupRef = useRef<THREE.Group>(null)
  const embersGroupRef = useRef<THREE.Group>(null)

  const lastPlayedNonceRef = useRef<number>(0)
  const lastPlayedEntranceRef = useRef<number>(0)
  const entranceTlRef = useRef<gsap.core.Timeline | null>(null)
  const inCutsceneRef = useRef<boolean>(false)
  const [orbitEnabled, setOrbitEnabled] = useState(true)

  const onFlashRef = useRef(onFlash)
  const onCalloutRef = useRef(onCallout)
  const onBannerRef = useRef(onEntranceBanner)
  const onDoneRef = useRef(onCutsceneComplete)
  onFlashRef.current = onFlash
  onCalloutRef.current = onCallout
  onBannerRef.current = onEntranceBanner
  onDoneRef.current = onCutsceneComplete

  // Grand elevated diagonal 8x8 resting angle framing both the chessboard AND the 3D Clockwork City!
  const defaultCamPos = useMemo(() => new THREE.Vector3(6.2, 8.1, 7.6), [])
  const defaultLookAt = useMemo(() => new THREE.Vector3(0.0, 0.55, -0.55), [])
  const camRig = useRef({
    posX: 6.2,
    posY: 8.1,
    posZ: 7.6,
    lookX: 0.0,
    lookY: 0.55,
    lookZ: -0.55,
    fov: 36,
    roll: 0, // Cinematic Dutch-angle roll during high-impact cuts!
  })

  const traumaRef = useRef(0)
  const hitstopRef = useRef(0)
  const shardsRef = useRef<ShardState[]>([])
  const whiteShardsRef = useRef<ShardState[]>([])
  const embersRef = useRef<ShardState[]>([])
  const [enemyVisible, setEnemyVisible] = useState(true)
  const [sacrificePawnVisible, setSacrificePawnVisible] = useState(false)
  const [leapingPawnSlot, setLeapingPawnSlot] = useState<number | null>(null)
  const [laserColor, setLaserColor] = useState<THREE.Color>(HDR_CRIMSON)
  const [clashColor, setClashColor] = useState<THREE.Color>(HDR_CYAN)

  // 512x512 multi-octave Carrara ivory & gold-veined obsidian marble (map + bumpMap)
  const lightMarble = useMemo(() => createLuxuryMarbleTextures(true), [])
  const darkMarble = useMemo(() => createLuxuryMarbleTextures(false), [])
  const goldFilesTex = useMemo(() => createGoldCoordTexture(['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H']), [])
  const goldRanksTex = useMemo(() => createGoldCoordTexture(['8', '7', '6', '5', '4', '3', '2', '1']), [])
  const shardGeo = useMemo(() => new THREE.DodecahedronGeometry(0.145, 0), [])
  const emberGeo = useMemo(() => new THREE.OctahedronGeometry(0.095, 0), [])

  // STRICT 1:1 ENEMY COUNT = totalProblems! Final problem IS the Black Iron King Boss!
  const safeIdx = Math.min(currentIndex, Math.max(0, totalProblems - 1))
  const rookHome = useMemo(() => getRoutePos(safeIdx), [safeIdx])
  const enemyHome = useMemo(() => getRoutePos(safeIdx + 1), [safeIdx])
  const allCleared = currentIndex >= totalProblems

  // Effective role for active enemy: final problem (index === totalProblems - 1) is ALWAYS the Black Iron King!
  const effectiveActiveRole = safeIdx === totalProblems - 1 ? 'king' : activePieceRole

  // Standard 64-square 8x8 FIDE board
  const tiles = useMemo(() => {
    const arr: { col: number; row: number; x: number; z: number; light: boolean }[] = []
    for (let col = 0; col < 8; col++) {
      for (let row = 0; row < 8; row++) {
        const [wx, , wz] = sqToWorld(col, row)
        arr.push({ col, row, x: wx, z: wz, light: (col + row) % 2 === 1 })
      }
    }
    return arr
  }, [])

  // Upcoming black enemy pieces (strictly remaining problems only; last one is ALWAYS the Black Iron King!)
  const upcomingEnemies = useMemo(() => {
    const list: { idx: number; role: string; pos: [number, number, number] }[] = []
    for (let i = currentIndex + 1; i < Math.min(totalProblems, CHESS_ROUTE.length - 1); i++) {
      const p = getRoutePos(i + 1)
      const isFinalBoss = i === totalProblems - 1
      list.push({
        idx: i,
        role: isFinalBoss ? 'king' : problemRoles[i] || (i % 2 === 0 ? 'bishop' : 'knight'),
        pos: [p.x, p.y, p.z],
      })
    }
    return list
  }, [currentIndex, totalProblems, problemRoles])

  // Visible Challenge Mode White Guard Pawns = exact remaining HP (0..5), hiding any slot currently mid-leap!
  const visibleWhitePawns = useMemo(() => {
    if (mode !== 'challenge') return []
    const count = Math.max(0, Math.min(WHITE_HP_SQUARES.length, hp))
    return WHITE_HP_SQUARES.slice(0, count)
      .map(([c, r], idx) => ({ idx, pos: sqToWorld(c, r) }))
      .filter((p) => p.idx !== leapingPawnSlot)
  }, [mode, hp, leapingPawnSlot])

  // Spawn 40 solid obsidian OR ivory-porcelain chunks + 20 glowing HDR magma/cyan embers
  const spawnShatterBurst = useCallback(
    (origin: THREE.Vector3, pushDir: THREE.Vector3, isWhitePiece = false, hideTarget = true) => {
      if (hideTarget) {
        if (isWhitePiece) setSacrificePawnVisible(false)
        else setEnemyVisible(false)
      }
      soundEngine.playStoneShatter()
      const chunks: ShardState[] = []
      for (let i = 0; i < 40; i++) {
        chunks.push({
          pos: new THREE.Vector3(
            origin.x + (Math.random() - 0.5) * 0.56,
            0.14 + Math.random() * 1.45,
            origin.z + (Math.random() - 0.5) * 0.56,
          ),
          vel: new THREE.Vector3(
            pushDir.x * (2.6 + Math.random() * 4.8) + (Math.random() - 0.5) * 4.2,
            2.2 + Math.random() * 5.2,
            pushDir.z * (2.6 + Math.random() * 4.8) + (Math.random() - 0.5) * 4.2,
          ),
          rot: new THREE.Euler(Math.random() * 6, Math.random() * 6, Math.random() * 6),
          vrot: new THREE.Vector3((Math.random() - 0.5) * 16, (Math.random() - 0.5) * 16, (Math.random() - 0.5) * 16),
          scale: 0.55 + Math.random() * 1.15,
          life: 1.0,
          settled: false,
          isWhite: isWhitePiece,
        })
      }
      const sparks: ShardState[] = []
      for (let i = 0; i < 20; i++) {
        sparks.push({
          pos: new THREE.Vector3(
            origin.x + (Math.random() - 0.5) * 0.45,
            0.25 + Math.random() * 1.2,
            origin.z + (Math.random() - 0.5) * 0.45,
          ),
          vel: new THREE.Vector3(
            pushDir.x * (3.2 + Math.random() * 5.5) + (Math.random() - 0.5) * 5.6,
            3.0 + Math.random() * 5.8,
            pushDir.z * (3.2 + Math.random() * 5.5) + (Math.random() - 0.5) * 5.6,
          ),
          rot: new THREE.Euler(Math.random() * 6, Math.random() * 6, Math.random() * 6),
          vrot: new THREE.Vector3((Math.random() - 0.5) * 20, (Math.random() - 0.5) * 20, (Math.random() - 0.5) * 20),
          scale: 0.65 + Math.random() * 1.1,
          life: 1.0,
          settled: false,
          isWhite: isWhitePiece,
        })
      }
      if (isWhitePiece) {
        whiteShardsRef.current = chunks
      } else {
        shardsRef.current = chunks
      }
      embersRef.current = sparks
    },
    [],
  )

  // Sync resting piece positions when problem index advances
  useEffect(() => {
    setEnemyVisible(!allCleared)
    setSacrificePawnVisible(false)
    setLeapingPawnSlot(null)
    shardsRef.current = []
    whiteShardsRef.current = []
    embersRef.current = []
    const targetRookPos = allCleared ? getRoutePos(totalProblems) : rookHome
    if (rookRef.current && !inCutsceneRef.current) {
      gsap.to(rookRef.current.position, {
        x: targetRookPos.x,
        y: 0,
        z: targetRookPos.z,
        duration: 0.42,
        ease: 'power2.out',
      })
      gsap.to(rookRef.current.scale, { x: 1, y: 1, z: 1, duration: 0.2 })
      gsap.to(rookRef.current.rotation, { x: 0, y: 0, z: 0, duration: 0.2 })
    }
    if (enemyRef.current && !inCutsceneRef.current && !allCleared) {
      enemyRef.current.position.set(enemyHome.x, 0, enemyHome.z)
      enemyRef.current.scale.set(1, 1, 1)
      enemyRef.current.rotation.set(0, 0, 0)
    }
  }, [currentIndex, allCleared, totalProblems, rookHome, enemyHome])

  const fireClashFX = (pos: THREE.Vector3, y: number, color: THREE.Color, mul: number) => {
    setClashColor(color)
    if (clashFlashRef.current) {
      clashFlashRef.current.position.set(pos.x, y, pos.z)
      clashFlashRef.current.visible = true
      clashFlashRef.current.scale.set(0.22, 0.22, 0.22)
      gsap.killTweensOf(clashFlashRef.current.scale)
      gsap.to(clashFlashRef.current.scale, {
        x: 1.65 * mul,
        y: 1.65 * mul,
        z: 1.65 * mul,
        duration: 0.17,
        ease: 'expo.out',
        onComplete: () => {
          if (clashFlashRef.current) clashFlashRef.current.visible = false
        },
      })
    }
    // Dual expanding ground shockwaves!
    ;[
      { ref: shockRef, maxS: 2.55 * mul, dur: 0.36, delay: 0 },
      { ref: shock2Ref, maxS: 3.35 * mul, dur: 0.48, delay: 0.06 },
    ].forEach(({ ref, maxS, dur, delay }) => {
      if (!ref.current) return
      ref.current.position.set(pos.x, 0.056, pos.z)
      ref.current.visible = true
      ref.current.scale.set(0.2, 0.2, 0.2)
      gsap.killTweensOf(ref.current.scale)
      gsap.to(ref.current.scale, {
        x: maxS,
        y: maxS,
        z: maxS,
        delay,
        duration: dur,
        ease: 'power2.out',
        onComplete: () => {
          if (ref.current) ref.current.visible = false
        },
      })
    })
  }

  /** Sweeping HDR Cyan-Gold Crescent Slash Arc at the exact moment of sword/capture impact! */
  const fireSlashArc = (pos: THREE.Vector3, yaw: number) => {
    if (!slashRef.current) return
    slashRef.current.position.set(pos.x, 0.96, pos.z)
    slashRef.current.rotation.set(0.45, yaw - 1.1, 0.38)
    slashRef.current.scale.set(0.5, 0.5, 0.5)
    slashRef.current.visible = true
    gsap.killTweensOf(slashRef.current.rotation)
    gsap.killTweensOf(slashRef.current.scale)
    gsap.to(slashRef.current.rotation, { y: yaw + 1.55, duration: 0.22, ease: 'expo.out' })
    gsap.to(slashRef.current.scale, {
      x: 1.55,
      y: 1.55,
      z: 1.55,
      duration: 0.22,
      ease: 'expo.out',
      onComplete: () => {
        if (slashRef.current) slashRef.current.visible = false
      },
    })
  }

  const showLaser = (start: THREE.Vector3, end: THREE.Vector3, color: THREE.Color, thickness = 1.25) => {
    if (!laserRef.current) return
    setLaserColor(color)
    const mid = start.clone().add(end).multiplyScalar(0.5)
    laserRef.current.position.copy(mid)
    laserRef.current.lookAt(end)
    laserRef.current.rotateX(Math.PI / 2)
    laserRef.current.scale.set(thickness, Math.max(0.1, start.distanceTo(end)), thickness)
    laserRef.current.visible = true
  }

  const flashShield = (shield: THREE.Group | null, duration = 0.42) => {
    if (!shield) return
    shield.visible = true
    shield.scale.set(0.15, 0.15, 0.15)
    gsap.to(shield.scale, { x: 1.16, y: 1.16, z: 1.16, duration: 0.11, ease: 'back.out(2)' })
    gsap.to(shield.scale, {
      x: 0.01,
      y: 0.01,
      z: 0.01,
      delay: duration,
      duration: 0.16,
      onComplete: () => {
        shield.visible = false
      },
    })
  }

  const hardCutCamera = (
    px: number,
    py: number,
    pz: number,
    lx: number,
    ly: number,
    lz: number,
    fov: number,
    roll = 0,
  ) => {
    camRig.current.posX = px
    camRig.current.posY = py
    camRig.current.posZ = pz
    camRig.current.lookX = lx
    camRig.current.lookY = ly
    camRig.current.lookZ = lz
    camRig.current.fov = fov
    camRig.current.roll = roll
  }

  // Click-to-skip entrance animation
  useEffect(() => {
    if (skipEntranceNonce === 0) return
    if (entranceTlRef.current) {
      entranceTlRef.current.progress(1).kill()
      entranceTlRef.current = null
    }
  }, [skipEntranceNonce])

  // ---------- 1.8s "棋局降临" CINEMATIC ENTRANCE ANIMATION ----------
  useEffect(() => {
    if (entranceNonce === 0 || entranceNonce === lastPlayedEntranceRef.current) return
    lastPlayedEntranceRef.current = entranceNonce

    const prefersReduced =
      typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

    if (speedMode === 'skip' || prefersReduced) {
      onBannerRef.current(false)
      return
    }

    const rook = rookRef.current
    const enemy = enemyRef.current
    const guards = whiteGuardsRef.current
    const upcoming = upcomingGroupRef.current
    if (!rook || !enemy) return

    if (entranceTlRef.current) {
      entranceTlRef.current.progress(1).kill()
      entranceTlRef.current = null
    }

    inCutsceneRef.current = true
    setOrbitEnabled(false)
    onBannerRef.current(true)

    const rig = camRig.current
    hardCutCamera(11.6, 16.5, 14.5, 0.0, 1.1, -1.2, 43, -0.05)

    const targetRook = allCleared ? getRoutePos(totalProblems) : rookHome
    rook.position.set(targetRook.x, 5.4, targetRook.z)
    rook.scale.set(0.15, 0.15, 0.15)
    rook.rotation.set(0, 0, 0)

    if (!allCleared) {
      enemy.position.set(enemyHome.x, 5.9, enemyHome.z)
      enemy.scale.set(0.15, 0.15, 0.15)
      enemy.rotation.set(0, 0, 0)
    }
    if (guards) {
      guards.position.set(0, 3.9, 0)
      guards.scale.set(0.85, 0.01, 0.85)
    }
    if (upcoming) {
      upcoming.position.set(0, 5.2, 0)
      upcoming.scale.set(0.85, 0.01, 0.85)
    }

    const timeScale = speedMode === '2x' ? 2.0 : 1.0
    const tl = gsap.timeline({
      onComplete: () => {
        entranceTlRef.current = null
        inCutsceneRef.current = false
        onBannerRef.current(false)
        camRig.current.roll = 0
        camera.position.copy(defaultCamPos)
        if (camera instanceof THREE.PerspectiveCamera) {
          camera.fov = 36
          camera.updateProjectionMatrix()
        }
        if (controlsRef.current) {
          controlsRef.current.target.copy(defaultLookAt)
          controlsRef.current.update()
        }
        setOrbitEnabled(true)
      },
    })
    tl.timeScale(timeScale)
    entranceTlRef.current = tl

    // 1. Grand High->Low & Far->Near dive through the volumetric god rays & celestial rings
    tl.to(
      rig,
      {
        posX: defaultCamPos.x,
        posY: defaultCamPos.y,
        posZ: defaultCamPos.z,
        lookX: defaultLookAt.x,
        lookY: defaultLookAt.y,
        lookZ: defaultLookAt.z,
        fov: 36,
        roll: 0,
        duration: 1.55,
        ease: 'power3.inOut',
      },
      0,
    )

    // 2. White HP Guard Pawns assemble along rank 1
    if (guards) {
      tl.to(guards.position, { y: 0, duration: 0.36, ease: 'power3.in' }, 0.24)
      tl.to(guards.scale, { x: 1, y: 1, z: 1, duration: 0.36, ease: 'back.out(1.4)' }, 0.24)
      tl.add(() => soundEngine.playMoveClick(), 0.56)
    }

    // 3. White Rook slams down with HDR cyan pulse
    tl.to(rook.scale, { x: 1, y: 1, z: 1, duration: 0.26, ease: 'power2.out' }, 0.48)
    tl.to(rook.position, { y: 0, duration: 0.34, ease: 'power4.in' }, 0.48)
    tl.add(() => {
      soundEngine.playMoveClick()
      fireClashFX(targetRook, 0.28, HDR_CYAN, 0.78)
    }, 0.82)
    tl.to(rook.scale, { x: 1.15, y: 0.84, z: 1.15, duration: 0.07 }, 0.82)
    tl.to(rook.scale, { x: 1, y: 1, z: 1, duration: 0.22, ease: 'elastic.out(1, 0.5)' }, 0.89)

    // 4. Active Black Enemy drops onto its exact target square
    if (!allCleared) {
      tl.to(enemy.scale, { x: 1, y: 1, z: 1, duration: 0.26, ease: 'power2.out' }, 0.74)
      tl.to(enemy.position, { y: 0, duration: 0.34, ease: 'power4.in' }, 0.74)
      tl.add(() => {
        soundEngine.playMoveClick()
        fireClashFX(enemyHome, 0.28, HDR_CRIMSON, 0.85)
      }, 1.08)
      tl.to(enemy.scale, { x: 1.15, y: 0.84, z: 1.15, duration: 0.07 }, 1.08)
      tl.to(enemy.scale, { x: 1, y: 1, z: 1, duration: 0.22, ease: 'elastic.out(1, 0.5)' }, 1.15)
    }

    // 5. Remaining black pieces + Final Boss Iron King drop crisply into formation with golden chime!
    if (upcoming && upcomingEnemies.length > 0) {
      tl.to(upcoming.position, { y: 0, duration: 0.38, ease: 'power4.in' }, 0.96)
      tl.to(upcoming.scale, { x: 1, y: 1, z: 1, duration: 0.38, ease: 'back.out(1.4)' }, 0.96)
      const lastPos = upcomingEnemies[upcomingEnemies.length - 1].pos
      tl.add(() => {
        soundEngine.playShieldClang()
        fireClashFX(new THREE.Vector3(lastPos[0], 0, lastPos[2]), 0.35, HDR_GOLD, 1.05)
        traumaRef.current = 0.36
      }, 1.34)
    }

    tl.to({}, { duration: 0.14 }, 1.66)

    return () => {
      tl.kill()
      entranceTlRef.current = null
      inCutsceneRef.current = false
      onBannerRef.current(false)
      setOrbitEnabled(true)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [entranceNonce])

  // ---------- 100x CINEMATIC COMBAT CHOREOGRAPHY (Slow-Mo Bullet-Time + Slash Arc + Dutch Roll!) ----------
  useEffect(() => {
    if (!animationEvent || animationEvent.type === 'none' || eventNonce === 0) return
    if (eventNonce === lastPlayedNonceRef.current) return
    lastPlayedNonceRef.current = eventNonce

    if (entranceTlRef.current) {
      entranceTlRef.current.progress(1).kill()
      entranceTlRef.current = null
    }

    const outcome: CombatOutcome =
      animationEvent.combatOutcome ||
      (animationEvent.type === 'white_advance_attack'
        ? 'perfect_strike'
        : animationEvent.type === 'black_timeout_strike'
          ? 'timeout_overrun'
          : 'trap_punish')

    const isDemoRehearsal = Boolean((animationEvent as unknown as { isDemo?: boolean }).isDemo)
    onCalloutRef.current(outcome)
    const calloutTimer = window.setTimeout(() => onCalloutRef.current(null), 2650)

    const prefersReduced =
      typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

    if (speedMode === 'skip' || prefersReduced) {
      if (outcome === 'perfect_strike' || outcome === 'parry_riposte') {
        soundEngine.playStoneShatter()
        onFlashRef.current('rgba(255,255,255,0.28)')
      } else if (outcome === 'near_miss_blocked') {
        soundEngine.playShieldClang()
        onFlashRef.current('rgba(251,146,60,0.28)')
      } else {
        soundEngine.playEnemyPunish()
        onFlashRef.current('rgba(225,29,72,0.3)')
      }
      const skipDoneTimer = window.setTimeout(() => {
        if (!isDemoRehearsal) onDoneRef.current?.()
      }, 260)
      return () => {
        clearTimeout(calloutTimer)
        clearTimeout(skipDoneTimer)
      }
    }

    const rook = rookRef.current
    const enemy = enemyRef.current
    if (!rook || !enemy) return () => clearTimeout(calloutTimer)

    const startRook = rookHome.clone()
    const targetEnemy = enemyHome.clone()
    const dir = targetEnemy.clone().sub(startRook)
    const dist = Math.max(1.0, dir.length())
    dir.normalize()
    const perp = new THREE.Vector3(-dir.z, 0, dir.x).normalize()
    const mid = startRook.clone().add(targetEnemy).multiplyScalar(0.5)
    const rookYaw = Math.atan2(-dir.z, dir.x)
    const enemyYaw = Math.atan2(dir.z, -dir.x)

    inCutsceneRef.current = true
    setOrbitEnabled(false)
    setEnemyVisible(true)
    setSacrificePawnVisible(false)
    setLeapingPawnSlot(null)
    shardsRef.current = []
    whiteShardsRef.current = []
    embersRef.current = []

    rook.position.copy(startRook)
    rook.rotation.set(0, rookYaw, 0)
    rook.scale.set(1, 1, 1)
    enemy.position.copy(targetEnemy)
    enemy.rotation.set(0, enemyYaw, 0)
    enemy.scale.set(1, 1, 1)

    const baseTimeScale = speedMode === '2x' ? 2.0 : 1.0
    const tl = gsap.timeline({
      onComplete: () => {
        if (laserRef.current) laserRef.current.visible = false
        if (slashRef.current) slashRef.current.visible = false
        camRig.current.roll = 0
        inCutsceneRef.current = false
        if (controlsRef.current) {
          controlsRef.current.target.copy(defaultLookAt)
          controlsRef.current.update()
        }
        setOrbitEnabled(true)
        setSacrificePawnVisible(false)
        setLeapingPawnSlot(null)
        if (!isDemoRehearsal) {
          onDoneRef.current?.()
        } else {
          setEnemyVisible(true)
          rook.position.copy(startRook)
          rook.rotation.set(0, 0, 0)
          rook.scale.set(1, 1, 1)
          enemy.position.copy(targetEnemy)
          enemy.rotation.set(0, 0, 0)
        }
      },
    })
    tl.timeScale(baseTimeScale)

    // Start smoothly from actual current camera position (zero snap!)
    const curTarget = controlsRef.current?.target || defaultLookAt
    const rig = camRig.current
    hardCutCamera(
      camera.position.x,
      camera.position.y,
      camera.position.z,
      curTarget.x,
      curTarget.y,
      curTarget.z,
      camera instanceof THREE.PerspectiveCamera ? camera.fov : 36,
      0,
    )

    const returnToOverview = (delayTag = '+=0.2') => {
      tl.to(
        rig,
        {
          posX: defaultCamPos.x,
          posY: defaultCamPos.y,
          posZ: defaultCamPos.z,
          lookX: defaultLookAt.x,
          lookY: defaultLookAt.y,
          lookZ: defaultLookAt.z,
          fov: 36,
          roll: 0,
          duration: 0.58,
          ease: 'power3.inOut',
        },
        delayTag,
      )
    }

    const localCam = (base: THREE.Vector3, fwd: number, side: number, height: number) => ({
      posX: base.x + dir.x * fwd + perp.x * side,
      posY: height,
      posZ: base.z + dir.z * fwd + perp.z * side,
    })

    // Trigger genuine 180ms Slow-Mo Bullet-Time dip at impact!
    const triggerBulletTime = () => {
      tl.timeScale(baseTimeScale * 0.25)
      window.setTimeout(() => {
        if (tl.isActive()) tl.timeScale(baseTimeScale)
      }, 175)
    }

    /**
     * DISNEY 12 PRINCIPLES OF ANIMATION — "小兵弧线飞扑替王挡刀 + 白王急退缓冲回位"
     * Applies: Anticipation, Squash & Stretch, Arcs, Slow-In/Slow-Out, Secondary Action,
     * Overlapping Action, Follow-Through, Staging, Timing/Hitstop & Exaggeration!
     */
    const choreographPawnBodyguardSacrifice = (
      modeKind: 'near_miss_blocked' | 'trap_punish' | 'timeout_overrun',
    ) => {
      const pawn = sacrificePawnRef.current
      if (!pawn) return

      // Choose the exact outermost loyal rank-1 White Guard Pawn to sprint forward!
      const slotIdx = isDemoRehearsal
        ? Math.max(0, Math.min(WHITE_HP_SQUARES.length - 1, hp - 1))
        : Math.max(0, Math.min(WHITE_HP_SQUARES.length - 1, hp))
      const [pc, pr] = WHITE_HP_SQUARES[slotIdx]
      const [px, py, pz] = sqToWorld(pc, pr)
      const pawnStart = new THREE.Vector3(px, py, pz)

      // Exact intercept square right in front of the White King, and safe King retreat position behind!
      const interceptPos = startRook.clone().addScaledVector(dir, 0.56)
      const retreatPos = startRook.clone().addScaledVector(dir, -0.82)
      const pawnFaceYaw = Math.atan2(-dir.z, dir.x)

      // Initialize the launching White Guard Pawn cleanly on its rank-1 square
      pawn.position.copy(pawnStart)
      pawn.scale.set(1, 1, 1)
      pawn.rotation.set(0, pawnFaceYaw, 0)
      setSacrificePawnVisible(true)
      if (isDemoRehearsal) setLeapingPawnSlot(slotIdx)

      // PHASE 1: STAGING & ANTICIPATION (0.00s–0.28s)
      const stageCam = localCam(mid, -0.8, 5.8, 5.4)
      tl.to(
        rig,
        { ...stageCam, lookX: startRook.x + dir.x * 0.45, lookY: 0.72, lookZ: startRook.z + dir.z * 0.45, fov: 35, roll: -0.03, duration: 0.34, ease: 'power3.inOut' },
        0,
      )

      if (modeKind === 'near_miss_blocked') {
        // White King tests a strike -> Black blocks CLANG! -> prepares lethal counter!
        const probePos = targetEnemy.clone().addScaledVector(dir, -0.95)
        tl.to(rook.scale, { x: 1.12, y: 0.84, z: 1.12, duration: 0.1 }, 0.05)
        tl.to(rook.position, { x: probePos.x, z: probePos.z, duration: 0.18, ease: 'power3.in' })
        tl.add(() => {
          soundEngine.playShieldClang()
          flashShield(enemyShieldRef.current, 0.32)
          fireClashFX(targetEnemy.clone().addScaledVector(dir, -0.45), 0.92, HDR_EMBER, 1.15)
          traumaRef.current = 0.52
        })
        tl.to(rook.position, { x: startRook.x, y: 0.25, z: startRook.z, duration: 0.16, ease: 'power2.out' })
        tl.to(rook.position, { y: 0, duration: 0.08, ease: 'power2.in' })
      } else if (modeKind === 'trap_punish') {
        // White King over-commits slightly -> Black sidesteps with crimson target lock!
        const dodgePos = targetEnemy.clone().addScaledVector(dir, -0.15).addScaledVector(perp, -1.05)
        tl.to(rook.position, { x: startRook.x + dir.x * 0.42, z: startRook.z + dir.z * 0.42, duration: 0.18, ease: 'power2.out' }, 0.06)
        tl.to(enemy.position, { x: dodgePos.x, z: dodgePos.z, duration: 0.18, ease: 'expo.out' }, 0.1)
        tl.add(() => {
          showLaser(
            new THREE.Vector3(dodgePos.x, 1.15, dodgePos.z),
            new THREE.Vector3(startRook.x, 1.0, startRook.z),
            HDR_CRIMSON,
            1.35,
          )
        })
      }

      // Deep Anticipation Crouch (both Black attacker AND heroic rank-1 White Guard Pawn coil low!)
      const leapStartTag = tl.duration()
      tl.to(enemy.scale, { x: 1.22, y: 0.72, z: 1.22, duration: 0.16, ease: 'power2.inOut' }, leapStartTag)
      tl.to(pawn.scale, { x: 1.26, y: 0.68, z: 1.26, duration: 0.16, ease: 'power2.inOut' }, leapStartTag)
      tl.to(rook.scale, { x: 1.12, y: 0.86, z: 1.12, duration: 0.14 }, leapStartTag)

      // PHASE 2: HEROIC PARABOLIC ARC DIVE + SIMULTANEOUS WHITE KING RETREAT (Overlapping Action + Arcs + Squash/Stretch!)
      const flightTag = leapStartTag + 0.16
      tl.add(() => soundEngine.playMoveClick(), flightTag)

      // 2a. Loyal White Guard Pawn rockets across the board in a dramatic parabolic arc!
      tl.to(pawn.scale, { x: 0.78, y: 1.34, z: 0.78, duration: 0.14, ease: 'power2.out' }, flightTag)
      tl.to(pawn.position, { x: interceptPos.x, z: interceptPos.z, duration: 0.32, ease: 'power2.inOut' }, flightTag)
      tl.to(pawn.position, { y: 1.78, duration: 0.16, ease: 'power2.out' }, flightTag)
      tl.to(pawn.position, { y: 0, duration: 0.16, ease: 'power3.in' }, flightTag + 0.16)
      tl.to(pawn.rotation, { z: -0.34, duration: 0.16, ease: 'power2.out' }, flightTag)
      tl.to(pawn.rotation, { z: 0.08, duration: 0.16, ease: 'power2.in' }, flightTag + 0.16)

      // 2b. Simultaneous White King Quick Retreat (Secondary Action + Arc Hop + Cushion Squash!)
      tl.to(rook.scale, { x: 0.88, y: 1.16, z: 0.88, duration: 0.14 }, flightTag + 0.04)
      tl.to(rook.position, { x: retreatPos.x, z: retreatPos.z, duration: 0.28, ease: 'power3.out' }, flightTag + 0.04)
      tl.to(rook.position, { y: 0.46, duration: 0.13, ease: 'power2.out' }, flightTag + 0.04)
      tl.to(rook.position, { y: 0, duration: 0.15, ease: 'power3.in' }, flightTag + 0.17)
      tl.to(rook.rotation, { z: 0.22, duration: 0.14 }, flightTag + 0.04)
      // King lands with subtle weight cushion squash-and-recover
      tl.to(rook.scale, { x: 1.14, y: 0.84, z: 1.14, duration: 0.07 }, flightTag + 0.32)
      tl.to(rook.rotation, { z: 0, duration: 0.18, ease: 'power2.out' }, flightTag + 0.32)
      tl.to(rook.scale, { x: 1, y: 1, z: 1, duration: 0.24, ease: 'elastic.out(1, 0.5)' }, flightTag + 0.39)

      // 2c. Black Enemy Launches Lethal Strike right onto interceptPos!
      const strikePos = interceptPos.clone().addScaledVector(dir, 0.42)
      if (modeKind === 'timeout_overrun') {
        tl.to(enemy.scale, { x: 0.84, y: 1.28, z: 0.84, duration: 0.16 }, flightTag + 0.04)
        tl.to(enemy.position, { x: strikePos.x, z: strikePos.z, duration: 0.32, ease: 'power2.in' }, flightTag + 0.04)
        tl.to(enemy.position, { y: 2.25, duration: 0.16, ease: 'power2.out' }, flightTag + 0.04)
        tl.to(enemy.position, { y: 0, duration: 0.16, ease: 'power4.in' }, flightTag + 0.2)
      } else {
        tl.to(enemy.scale, { x: 0.86, y: 1.24, z: 0.86, duration: 0.14 }, flightTag + 0.12)
        tl.to(enemy.position, { x: strikePos.x, z: strikePos.z, duration: 0.22, ease: 'power4.in' }, flightTag + 0.14)
      }

      // PHASE 3: HEROIC SHIELD INTERCEPT -> HITSTOP -> BULLET-TIME PAWN SACRIFICE SHATTER!
      const impactTag = flightTag + 0.33
      // Pawn lands in deep brace squash + raises HDR Cyan Hex Shield!
      tl.to(pawn.scale, { x: 1.28, y: 0.72, z: 1.28, duration: 0.05 }, impactTag - 0.03)
      tl.add(() => {
        if (laserRef.current) laserRef.current.visible = false
        soundEngine.playShieldClang()
        flashShield(pawnShieldRef.current, 0.26)
        const clashCam = localCam(interceptPos, -3.4, 4.4, 4.7)
        hardCutCamera(clashCam.posX, clashCam.posY, clashCam.posZ, interceptPos.x, 0.72, interceptPos.z, 34, 0.05)
        fireClashFX(interceptPos, 0.78, HDR_CYAN, 1.15)
        hitstopRef.current = 0.05
        traumaRef.current = 0.72
      }, impactTag)

      // Shield breaks -> Loyal Pawn SHATTERS heroically into 40 ivory porcelain shards + HDR sparks!
      tl.add(() => {
        soundEngine.playEnemyPunish()
        fireClashFX(interceptPos, 0.85, HDR_CRIMSON, 1.52)
        hitstopRef.current = 0.065
        traumaRef.current = 0.96
        onFlashRef.current(modeKind === 'near_miss_blocked' ? 'rgba(251, 146, 60, 0.32)' : 'rgba(225, 29, 72, 0.34)')
        spawnShatterBurst(interceptPos, dir.clone().negate(), true, true)
        triggerBulletTime()
      }, impactTag + 0.13)

      // PHASE 4: FOLLOW-THROUGH & RESOLVE (Enemy rebounds, White King steps resolutely back onto battle square!)
      const recoverTag = impactTag + 0.36
      tl.to(enemy.position, { x: targetEnemy.x, y: 0, z: targetEnemy.z, duration: 0.38, ease: 'power2.inOut' }, recoverTag)
      tl.to(enemy.scale, { x: 1, y: 1, z: 1, duration: 0.26, ease: 'elastic.out(1, 0.5)' }, recoverTag)

      // White King anticipates slightly, then steps firmly forward back onto startRook!
      tl.to(rook.scale, { x: 1.09, y: 0.9, z: 1.09, duration: 0.1 }, recoverTag + 0.12)
      tl.to(rook.position, { x: startRook.x, z: startRook.z, duration: 0.3, ease: 'power2.inOut' }, recoverTag + 0.22)
      tl.to(rook.position, { y: 0.22, duration: 0.14, ease: 'power2.out' }, recoverTag + 0.22)
      tl.to(rook.position, { y: 0, duration: 0.16, ease: 'power3.in' }, recoverTag + 0.36)
      tl.add(() => soundEngine.playMoveClick(), recoverTag + 0.52)
      tl.to(rook.scale, { x: 1.1, y: 0.88, z: 1.1, duration: 0.06 }, recoverTag + 0.52)
      tl.to(rook.scale, { x: 1, y: 1, z: 1, duration: 0.24, ease: 'elastic.out(1, 0.5)' }, recoverTag + 0.58)

      returnToOverview('+=0.08')
    }

    // =========================================================================
    // 1. PERFECT STRIKE:
    //    Elevated High-Angle Tactical Swoop (y = 4.6~5.4, pulled back 1.8x so pieces stay crisp & regal!)
    //    -> Sidestep Flank -> Slash Arc Lunge -> High-Angle Dutch Bullet-Time Shatter!
    // =========================================================================
    if (outcome === 'perfect_strike') {
      const diveCam = localCam(startRook, -4.4, 3.8, 4.9)
      tl.to(
        rig,
        { ...diveCam, lookX: mid.x, lookY: 0.65, lookZ: mid.z, fov: 35, roll: -0.04, duration: 0.38, ease: 'power3.inOut' },
        0,
      )
      tl.add(() => soundEngine.playMoveClick(), 0.12)
      tl.to(rook.scale, { x: 1.14, y: 0.78, z: 1.14, duration: 0.14 }, 0.14)

      const flankPos = startRook.clone().addScaledVector(dir, dist * 0.26).addScaledVector(perp, 1.08)
      tl.to(rook.position, { x: flankPos.x, z: flankPos.z, duration: 0.2, ease: 'expo.out' })

      const strikePos = targetEnemy.clone().addScaledVector(dir, -0.75)
      const trackCam = localCam(mid, -2.2, 5.4, 5.2)
      tl.to(rig, { ...trackCam, lookX: targetEnemy.x, lookY: 0.7, lookZ: targetEnemy.z, fov: 34, roll: 0.05, duration: 0.22, ease: 'power2.out' })
      tl.to(rook.scale, { x: 0.88, y: 1.2, z: 0.88, duration: 0.15 }, '<')
      tl.to(rook.position, { x: strikePos.x, y: 0.24, z: strikePos.z, duration: 0.17, ease: 'power4.in' }, '<')

      // Shield Lock + Crimson Beam
      tl.add(() => {
        soundEngine.playShieldClang()
        flashShield(enemyShieldRef.current, 0.22)
        showLaser(
          new THREE.Vector3(strikePos.x, 1.12, strikePos.z),
          new THREE.Vector3(targetEnemy.x, 0.92, targetEnemy.z),
          HDR_CRIMSON,
          1.35,
        )
        fireClashFX(targetEnemy.clone().addScaledVector(dir, -0.32), 0.92, HDR_GOLD, 1.0)
        hitstopRef.current = 0.045
        traumaRef.current = 0.62
      })

      // HARD CUT Elevated Tactical Impact Angle + Arcane Slash Arc + Bullet-Time 60-Shard Shatter!
      tl.add(() => {
        const cutCam = localCam(targetEnemy, 3.0, 4.3, 4.6)
        hardCutCamera(cutCam.posX, cutCam.posY, cutCam.posZ, targetEnemy.x, 0.7, targetEnemy.z, 34, -0.06)
        if (laserRef.current) laserRef.current.visible = false
        fireSlashArc(targetEnemy, rookYaw)
        fireClashFX(targetEnemy, 0.95, HDR_CYAN, 1.45)
        hitstopRef.current = 0.06
        traumaRef.current = 0.88
        onFlashRef.current('rgba(200, 250, 255, 0.32)')
        spawnShatterBurst(targetEnemy, dir, false, true)
        triggerBulletTime()
      }, '+=0.13')

      // Smooth elevated orbit around the shattering debris during slow-mo!
      const orbitCut = localCam(targetEnemy, 4.0, -1.8, 5.4)
      tl.to(rig, { ...orbitCut, fov: 35, roll: 0, duration: 0.36, ease: 'power2.out' })
      tl.to(rook.position, { x: targetEnemy.x, y: 0, z: targetEnemy.z, duration: 0.14, ease: 'power2.out' }, '<')
      tl.to(rook.scale, { x: 1, y: 1, z: 1, duration: 0.25, ease: 'elastic.out(1, 0.5)' }, '<')
      tl.add(() => soundEngine.playMoveClick())
      if (isDemoRehearsal) {
        tl.to(rook.position, { x: startRook.x, z: startRook.z, duration: 0.34, ease: 'power2.inOut' }, '+=0.18')
      }
      returnToOverview('+=0.16')
    }

    // =========================================================================
    // 2. PARRY & RIPOSTE: Elevated High-Angle Parry -> High Arc Slash Slam!
    // =========================================================================
    else if (outcome === 'parry_riposte') {
      const diveCam = localCam(targetEnemy, 3.8, 4.2, 5.0)
      tl.to(rig, { ...diveCam, lookX: mid.x, lookY: 0.65, lookZ: mid.z, fov: 35, roll: 0.04, duration: 0.34, ease: 'power3.inOut' }, 0)
      const enemyCharge = startRook.clone().addScaledVector(dir, 0.86)
      tl.to(enemy.scale, { x: 1.14, y: 0.8, z: 1.14, duration: 0.12 }, 0.14)
      tl.to(enemy.position, { x: enemyCharge.x, z: enemyCharge.z, duration: 0.19, ease: 'power3.in' })

      tl.add(() => {
        soundEngine.playShieldClang()
        const parryCam = localCam(startRook, -3.9, 4.1, 4.6)
        hardCutCamera(parryCam.posX, parryCam.posY, parryCam.posZ, startRook.x + dir.x * 0.55, 0.72, startRook.z + dir.z * 0.55, 34, -0.05)
        flashShield(whiteShieldRef.current, 0.4)
        fireClashFX(startRook.clone().addScaledVector(dir, 0.45), 0.92, HDR_CYAN, 1.28)
        hitstopRef.current = 0.055
        traumaRef.current = 0.78
        onFlashRef.current('rgba(186, 250, 255, 0.32)')
      })
      tl.to(rook.scale, { x: 1.18, y: 0.76, z: 1.18, duration: 0.1 }, '<')
      const knockback = targetEnemy.clone().addScaledVector(dir, 0.24)
      tl.to(enemy.position, { x: knockback.x, y: 0.28, z: knockback.z, duration: 0.22, ease: 'power3.out' })
      tl.to(enemy.position, { y: 0, duration: 0.12, ease: 'bounce.out' })

      const arcCam = localCam(mid, 1.2, 6.4, 6.0)
      tl.to(rig, { ...arcCam, lookX: targetEnemy.x, lookY: 0.8, lookZ: targetEnemy.z, fov: 36, roll: 0.04, duration: 0.26 })
      tl.to(rook.scale, { x: 0.86, y: 1.24, z: 0.86, duration: 0.18 }, '<')
      tl.to(rook.position, { x: mid.x, y: 2.35, z: mid.z, duration: 0.23, ease: 'power2.out' }, '<')
      tl.to(rook.position, { x: targetEnemy.x, y: 0.12, z: targetEnemy.z, duration: 0.15, ease: 'power4.in' })
      tl.add(() => {
        const smashCam = localCam(targetEnemy, 3.2, 4.4, 4.7)
        hardCutCamera(smashCam.posX, smashCam.posY, smashCam.posZ, targetEnemy.x, 0.7, targetEnemy.z, 34, 0.06)
        fireSlashArc(targetEnemy, rookYaw)
        fireClashFX(targetEnemy, 0.55, HDR_GOLD, 1.5)
        hitstopRef.current = 0.065
        traumaRef.current = 0.9
        onFlashRef.current('rgba(254, 240, 138, 0.36)')
        spawnShatterBurst(targetEnemy, dir, false, true)
        triggerBulletTime()
      })
      tl.to(rook.position, { y: 0, duration: 0.08 })
      tl.to(rook.scale, { x: 1.22, y: 0.72, z: 1.22, duration: 0.08 }, '<')
      tl.to(rook.scale, { x: 1, y: 1, z: 1, duration: 0.26, ease: 'elastic.out(1, 0.5)' })
      if (isDemoRehearsal) {
        tl.to(rook.position, { x: startRook.x, z: startRook.z, duration: 0.34, ease: 'power2.inOut' }, '+=0.18')
      }
      returnToOverview('+=0.18')
    }

    // =========================================================================
    // 3, 4, 5. ALL ENEMY ATTACKS (Near Miss / Trap Punish / Timeout):
    //    Disney 12-Principle "Loyal White Pawn Leaps in Arc to Shield & Sacrifice for Retreating White King!"
    // =========================================================================
    else if (outcome === 'near_miss_blocked') {
      choreographPawnBodyguardSacrifice('near_miss_blocked')
    } else if (outcome === 'trap_punish') {
      choreographPawnBodyguardSacrifice('trap_punish')
    } else {
      choreographPawnBodyguardSacrifice('timeout_overrun')
    }

    return () => {
      clearTimeout(calloutTimer)
      tl.kill()
      camRig.current.roll = 0
      inCutsceneRef.current = false
      setOrbitEnabled(true)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [eventNonce])

  // Frame loop: Cinematic Camera Rig + Dutch Roll + Dual-Layer Stone & Glowing Ember Shatter Physics
  useFrame((state, rawDelta) => {
    const dt = Math.min(0.05, rawDelta)
    if (paused) return
    if (hitstopRef.current > 0) {
      hitstopRef.current -= dt
      return
    }

    const t = state.clock.elapsedTime
    const speedMul = speedMode === '2x' ? 2.0 : 1.0

    if (inCutsceneRef.current) {
      const rig = camRig.current
      camera.position.set(rig.posX, rig.posY, rig.posZ)
      if (traumaRef.current > 0.005) {
        const s = traumaRef.current * traumaRef.current
        camera.position.x += Math.sin(t * 72) * 0.24 * s
        camera.position.y += Math.cos(t * 81) * 0.17 * s
        traumaRef.current = Math.max(0, traumaRef.current - dt * 1.85)
      }
      if (camera instanceof THREE.PerspectiveCamera && Math.abs(camera.fov - rig.fov) > 0.1) {
        camera.fov = rig.fov
        camera.updateProjectionMatrix()
      }
      camera.lookAt(rig.lookX, rig.lookY, rig.lookZ)
      if (Math.abs(rig.roll) > 0.001) {
        camera.rotateZ(rig.roll)
      }
    } else if (traumaRef.current > 0.005) {
      traumaRef.current = Math.max(0, traumaRef.current - dt * 2.2)
    }

    if (enemyRef.current && enemyVisible && urgencyRatio > 0 && !focusMode && !inCutsceneRef.current) {
      enemyRef.current.position.x = enemyHome.x + Math.sin(t * 50) * urgencyRatio * 0.035
    }

    const stepDebris = (group: THREE.Group | null, list: ShardState[], decay: number) => {
      if (!group) return
      const children = group.children
      for (let i = 0; i < children.length; i++) {
        const mesh = children[i] as THREE.Mesh
        const sh = list[i]
        if (!sh || sh.life <= 0) {
          mesh.visible = false
          continue
        }
        const pdt = dt * speedMul
        if (!sh.settled) {
          sh.vel.y -= 18.5 * pdt
          sh.pos.addScaledVector(sh.vel, pdt)
          sh.rot.x += sh.vrot.x * pdt
          sh.rot.y += sh.vrot.y * pdt
          sh.rot.z += sh.vrot.z * pdt
          if (sh.pos.y < 0.09) {
            sh.pos.y = 0.09
            if (Math.abs(sh.vel.y) > 1.0) {
              sh.vel.y = -sh.vel.y * 0.42
              sh.vel.x *= 0.68
              sh.vel.z *= 0.68
              sh.vrot.multiplyScalar(0.68)
            } else {
              sh.settled = true
            }
          }
        }
        sh.life -= pdt * decay
        mesh.visible = true
        mesh.position.copy(sh.pos)
        mesh.rotation.copy(sh.rot)
        const sc = sh.scale * Math.min(1, sh.life * 2.4)
        mesh.scale.set(sc, sc * 0.72, sc)
      }
    }
    stepDebris(shardsGroupRef.current, shardsRef.current, 0.24)
    stepDebris(whiteShardsGroupRef.current, whiteShardsRef.current, 0.24)
    stepDebris(embersGroupRef.current, embersRef.current, 0.34)
  })

  return (
    <>
      {/* Calibrated Studio Key & Rim Lighting (Marble stays < 0.95 luminance -> ZERO Selective Bloom blowout!) */}
      <hemisphereLight args={['#a9c2e8', '#0a101d', 0.42]} />
      <directionalLight position={[-5.5, 11.2, 5.5]} intensity={1.08} color="#fff6e6" castShadow />
      <directionalLight position={[6.5, 7.2, -6.2]} intensity={0.54} color="#94b8e0" />
      <pointLight
        position={[enemyHome.x, 2.2, enemyHome.z]}
        intensity={focusMode ? 1.4 : 2.8 + urgencyRatio * 10}
        color="#ff2a4b"
        distance={7.0}
      />

      {/* Unified 100x 3D Magic Clockwork Sanctuary (Sky Dome + God Rays + Rim-Lit Gears + Obelisks + Particles) */}
      <AxiomEnvironment3D regionId={regionId} paused={paused} />

      {/* Thick Beveled Obsidian & Embossed Champagne-Gold 8x8 Border Frame */}
      <mesh position={[0, -0.23, 0]} receiveShadow>
        <boxGeometry args={[8.84, 0.26, 8.84]} />
        <meshPhysicalMaterial color="#0b0f18" roughness={0.32} metalness={0.46} clearcoat={0.35} />
      </mesh>
      <mesh position={[0, -0.085, 0]}>
        <boxGeometry args={[8.34, 0.09, 8.34]} />
        <meshStandardMaterial color="#ba943b" metalness={0.8} roughness={0.34} />
      </mesh>
      {/* Subtle HDR Cyan-Gold Perimeter Inlay Rails around the 8x8 Board */}
      {[
        { pos: [0, -0.03, 4.43] as [number, number, number], args: [8.86, 0.035, 0.035] as [number, number, number] },
        { pos: [0, -0.03, -4.43] as [number, number, number], args: [8.86, 0.035, 0.035] as [number, number, number] },
        { pos: [4.43, -0.03, 0] as [number, number, number], args: [0.035, 0.035, 8.86] as [number, number, number] },
        { pos: [-4.43, -0.03, 0] as [number, number, number], args: [0.035, 0.035, 8.86] as [number, number, number] },
      ].map((rail, i) => (
        <mesh key={i} position={rail.pos}>
          <boxGeometry args={rail.args} />
          <meshBasicMaterial color={HDR_CYAN} transparent opacity={0.7} toneMapped={false} />
        </mesh>
      ))}
      {/* Front A–H & Left 1–8 Embossed Gold Coordinate Strips */}
      <mesh position={[0, 0.037, 4.2]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[8.0, 0.34]} />
        <meshStandardMaterial map={goldFilesTex} metalness={0.7} roughness={0.34} />
      </mesh>
      <mesh position={[-4.2, 0.037, 0]} rotation={[-Math.PI / 2, 0, Math.PI / 2]}>
        <planeGeometry args={[8.0, 0.34]} />
        <meshStandardMaterial map={goldRanksTex} metalness={0.7} roughness={0.34} />
      </mesh>

      {/* Standard 64-Square High-Def 512px Bump-Mapped Marble Tiles (glare-free!) */}
      {tiles.map((t) => (
        <mesh key={`${t.col}_${t.row}`} position={[t.x, 0.01, t.z]} receiveShadow>
          <boxGeometry args={[0.985, 0.048, 0.985]} />
          <meshPhysicalMaterial
            map={t.light ? lightMarble.map : darkMarble.map}
            bumpMap={t.light ? lightMarble.bumpMap : darkMarble.bumpMap}
            bumpScale={0.014}
            roughness={t.light ? 0.36 : 0.24}
            metalness={t.light ? 0.02 : 0.16}
            clearcoat={0.42}
            clearcoatRoughness={0.26}
          />
        </mesh>
      ))}

      {/* Glowing Holographic Move Laser Rail along the Active Capture Lane */}
      <CaptureLaserRail from={rookHome} to={enemyHome} visible={!allCleared && enemyVisible} />

      {/* Challenge Mode HP-Linked White Guard Pawns (exact count === remaining HP; losing 1 HP shatters 1 pawn!) */}
      <group ref={whiteGuardsRef}>
        {visibleWhitePawns.map((wp) => (
          <group key={wp.idx} position={wp.pos}>
            <SculptedPawn isWhite />
          </group>
        ))}
      </group>

      {/* STRICT 1:1 Upcoming Black Enemy Pieces (Final Problem IS the Towering Black Iron King Boss!) */}
      <group ref={upcomingGroupRef}>
        {upcomingEnemies.map((ue) => (
          <group key={ue.idx} position={ue.pos}>
            <BlackEnemySculpted role={ue.role} isActive={false} urgencyRatio={0} shieldRef={{ current: null }} />
          </group>
        ))}
      </group>

      {/* Heroic Sacrificing White Guard Pawn (leaps in parabolic arc to block lethal attacks for White King!) */}
      <group ref={sacrificePawnRef} visible={sacrificePawnVisible}>
        <SculptedPawn isWhite shieldRef={pawnShieldRef} />
      </group>

      {/* Sculpted Glazed Porcelain White King (Hero Sovereign Piece with Imperial Gold Cross & Combo Halo!) */}
      <group ref={rookRef} position={[rookHome.x, 0, rookHome.z]}>
        <WhiteKingHeroSculpted shieldRef={whiteShieldRef} combo={combo} />
      </group>

      {/* Active Obsidian Black Enemy Piece (or Black Iron King on Final Problem!) */}
      <group ref={enemyRef} position={[enemyHome.x, 0, enemyHome.z]} visible={enemyVisible && !allCleared}>
        <BlackEnemySculpted
          role={effectiveActiveRole}
          isActive
          urgencyRatio={focusMode ? 0 : urgencyRatio}
          shieldRef={enemyShieldRef}
        />
      </group>

      {/* Targeting / Strike HDR Laser Beam */}
      <mesh ref={laserRef} visible={false}>
        <cylinderGeometry args={[0.046, 0.046, 1, 14]} />
        <meshBasicMaterial color={laserColor} toneMapped={false} />
      </mesh>

      {/* HDR Arcane Crescent Slash Arc Mesh */}
      <mesh ref={slashRef} visible={false}>
        <torusGeometry args={[1.18, 0.065, 8, 36, Math.PI * 0.85]} />
        <meshBasicMaterial color={HDR_CYAN} transparent opacity={0.95} toneMapped={false} />
      </mesh>

      {/* Clash Impact Flare */}
      <mesh ref={clashFlashRef} visible={false}>
        <icosahedronGeometry args={[0.38, 1]} />
        <meshBasicMaterial color={clashColor} transparent opacity={0.95} toneMapped={false} />
      </mesh>

      {/* Dual Ground Impact Shockwaves (hidden by default) */}
      <mesh ref={shockRef} visible={false} position={[0, 0.056, 0]} rotation={[-Math.PI / 2, 0, 0]} scale={[0.01, 0.01, 0.01]}>
        <ringGeometry args={[0.36, 0.5, 36]} />
        <meshBasicMaterial color={clashColor} transparent opacity={0.82} toneMapped={false} />
      </mesh>
      <mesh ref={shock2Ref} visible={false} position={[0, 0.054, 0]} rotation={[-Math.PI / 2, 0, 0]} scale={[0.01, 0.01, 0.01]}>
        <ringGeometry args={[0.42, 0.48, 36]} />
        <meshBasicMaterial color={HDR_GOLD} transparent opacity={0.68} toneMapped={false} />
      </mesh>

      {/* 40-Piece Sculpted Obsidian Debris Pool (Black Enemy Shatter) */}
      <group ref={shardsGroupRef}>
        {Array.from({ length: 40 }).map((_, i) => (
          <mesh key={i} geometry={shardGeo} visible={false} castShadow>
            <meshPhysicalMaterial
              color={i % 4 === 0 ? '#3f1d28' : '#161a24'}
              roughness={0.26}
              metalness={0.24}
              clearcoat={0.7}
            />
          </mesh>
        ))}
      </group>

      {/* 40-Piece Sculpted Glazed Ivory-Porcelain Debris Pool (White Rook Shatter on Wrong Answer/Timeout!) */}
      <group ref={whiteShardsGroupRef}>
        {Array.from({ length: 40 }).map((_, i) => (
          <mesh key={i} geometry={shardGeo} visible={false} castShadow>
            <meshPhysicalMaterial
              color={i % 5 === 0 ? '#d2a847' : '#e0ddd4'}
              roughness={0.24}
              metalness={i % 5 === 0 ? 0.78 : 0.05}
              clearcoat={0.6}
            />
          </mesh>
        ))}
      </group>

      {/* 20-Piece HDR Molten-Gold & Cyan Glowing Shatter Embers (bloom crisply via Selective Bloom!) */}
      <group ref={embersGroupRef}>
        {Array.from({ length: 20 }).map((_, i) => (
          <mesh key={i} geometry={emberGeo} visible={false}>
            <meshBasicMaterial color={i % 2 === 0 ? HDR_EMBER : HDR_CYAN} toneMapped={false} />
          </mesh>
        ))}
      </group>

      <ContactShadows position={[0, 0.032, 0]} opacity={0.72} scale={12.5} blur={1.5} far={3.8} />
      <Environment resolution={128}>
        <Lightformer form="rect" intensity={1.05} color="#fff7eb" position={[-6, 9, 5]} scale={[9, 4, 1]} target={[0, 0, 0]} />
        <Lightformer form="rect" intensity={0.72} color="#cbd5e1" position={[6, 8, -6]} scale={[9, 4, 1]} target={[0, 0, 0]} />
        <Lightformer form="ring" intensity={0.42} color="#d4af37" position={[0, 11, 0]} rotation={[Math.PI / 2, 0, 0]} scale={[11, 11, 1]} />
      </Environment>

      {/* Selective Bloom: luminanceThreshold=1.25 guarantees ZERO white marble glare while ONLY HDR lasers/runes/crystals/embers glow! */}
      <EffectComposer multisampling={0}>
        <Bloom mipmapBlur luminanceThreshold={1.25} luminanceSmoothing={0.22} intensity={0.58} radius={0.68} />
      </EffectComposer>

      <OrbitControls
        ref={controlsRef}
        enabled={orbitEnabled}
        target={[0.0, 0.55, -0.55]}
        enablePan={false}
        enableZoom={false}
        maxPolarAngle={Math.PI / 2.25}
        minPolarAngle={Math.PI / 7}
      />
    </>
  )
}

class WebGLBoundary extends Component<{ children: ReactNode; fallback: ReactNode }, { hasError: boolean }> {
  state = { hasError: false }
  static getDerivedStateFromError() {
    return { hasError: true }
  }
  render() {
    return this.state.hasError ? this.props.fallback : this.props.children
  }
}

export function AxiomBoard3D(props: AxiomBoard3DProps) {
  const [flashBg, setFlashBg] = useState<string | null>(null)
  const [callout, setCallout] = useState<CombatOutcome | null>(null)
  const [showEntranceBanner, setShowEntranceBanner] = useState(false)
  const [entranceNonce, setEntranceNonce] = useState(0)
  const [skipEntranceNonce, setSkipEntranceNonce] = useState(0)
  const [demoEvent, setDemoEvent] = useState<(AnimationEvent & { isDemo?: boolean }) | null>(null)
  const [demoNonce, setDemoNonce] = useState(0)
  const [showDirectorBar, setShowDirectorBar] = useState(false)
  const [showDialogue, setShowDialogue] = useState(true)
  const [muted, setMuted] = useState(false)
  const [isMobile, setIsMobile] = useState(false)

  const regionMeta = REGION_BACKDROPS[props.regionId || 'axiom'] || REGION_BACKDROPS.axiom
  const onEntranceStateRef = useRef(props.onEntranceStateChange)
  onEntranceStateRef.current = props.onEntranceStateChange

  useEffect(() => {
    const check = () => setIsMobile(window.innerWidth < 640)
    check()
    window.addEventListener('resize', check)
    return () => window.removeEventListener('resize', check)
  }, [])

  const lastBattleEntranceRef = useRef<string | null>(null)
  useEffect(() => {
    const key = props.battleId || 'default-battle'
    if (lastBattleEntranceRef.current === key) return
    lastBattleEntranceRef.current = key
    setEntranceNonce((n) => n + 1)
  }, [props.battleId])

  const handleEntranceBanner = useCallback((visible: boolean) => {
    setShowEntranceBanner(visible)
    onEntranceStateRef.current?.(visible)
  }, [])

  const [activePayload, setActivePayload] = useState<{ event: (AnimationEvent & { isDemo?: boolean }) | null; nonce: number }>({
    event: null,
    nonce: 0,
  })
  const globalNonceRef = useRef(0)

  useEffect(() => {
    if (props.eventNonce > 0 && props.animationEvent) {
      globalNonceRef.current += 1
      setActivePayload({ event: props.animationEvent, nonce: globalNonceRef.current })
    }
  }, [props.eventNonce, props.animationEvent])

  useEffect(() => {
    if (demoNonce > 0 && demoEvent) {
      globalNonceRef.current += 1
      setActivePayload({ event: demoEvent, nonce: globalNonceRef.current })
    }
  }, [demoNonce, demoEvent])

  const fireDemo = (outcome: CombatOutcome) => {
    setDemoEvent({
      type:
        outcome === 'perfect_strike' || outcome === 'parry_riposte'
          ? 'white_advance_attack'
          : outcome === 'timeout_overrun'
            ? 'black_timeout_strike'
            : 'black_counter',
      combatOutcome: outcome,
      comboTier: outcome === 'perfect_strike' ? 3 : 2,
      isDemo: true,
    })
    setDemoNonce((n) => n + 1)
  }

  const triggerFlash = useCallback((color: string) => {
    setFlashBg(color)
    setTimeout(() => setFlashBg(null), 150)
  }, [])

  const toggleMute = () => {
    const next = !muted
    setMuted(next)
    soundEngine.setMuted(next)
  }

  const remainingEnemies = Math.max(0, props.totalProblems - props.currentIndex)
  const isFinalBossNow = props.currentIndex === props.totalProblems - 1
  const rookSq = squareNotation(Math.min(props.currentIndex, props.totalProblems))
  const enemySq = squareNotation(Math.min(props.currentIndex + 1, CHESS_ROUTE.length - 1))

  return (
    <div
      className={`relative w-full rounded-xl overflow-hidden border border-amber-400/40 bg-[#071020] shadow-[0_18px_55px_rgba(0,0,0,0.82)] transition-all duration-300 ${
        props.theaterMode ? 'h-[470px] sm:h-[580px]' : 'h-[350px] sm:h-[460px]'
      }`}
    >
      {/* Top HUD Pills */}
      <div className="absolute top-2.5 left-2.5 right-2.5 sm:left-3 sm:right-3 z-10 flex items-center justify-between gap-1.5 sm:gap-2 pointer-events-none">
        <div className="flex flex-wrap items-center gap-1.5 min-w-0">
          <span className="hidden md:inline-flex px-2.5 py-0.5 rounded bg-black/75 border border-amber-400/45 text-[11px] text-amber-200 font-medium backdrop-blur-sm whitespace-nowrap">
            阿克西姆 · 8×8 秩序圣殿
          </span>
          <span className="hidden sm:inline-flex px-2 py-0.5 rounded bg-black/75 border border-cyan-400/40 text-[11px] text-cyan-200 font-mono backdrop-blur-sm whitespace-nowrap">
            白王 {rookSq} → {enemySq}
          </span>
          <span className="px-2 py-0.5 rounded bg-black/80 border border-rose-500/45 text-[11px] text-rose-200 backdrop-blur-sm truncate max-w-[190px] sm:max-w-none">
            {isFinalBossNow ? '👑 铁笼黑王' : `${props.activePieceName}`} · 剩 {remainingEnemies}/{props.totalProblems}
          </span>
        </div>

        <div className="flex items-center gap-1 sm:gap-1.5 shrink-0 pointer-events-auto">
          {props.inGameDialogue && (
            <button
              type="button"
              onClick={() => setShowDialogue((v) => !v)}
              className={`px-2 py-1 rounded border text-[11px] flex items-center gap-1 cursor-pointer backdrop-blur-sm whitespace-nowrap shrink-0 ${
                showDialogue
                  ? 'bg-black/80 border-white/40 text-white'
                  : 'bg-black/65 border-slate-700 text-slate-400'
              }`}
              title={showDialogue ? '隐藏游戏内对话' : '显示游戏内对话'}
            >
              <MessageSquare className="w-3.5 h-3.5 sm:w-3 sm:h-3" />
              <span className="hidden sm:inline">对话</span>
            </button>
          )}
          {props.onToggleTheater && (
            <button
              type="button"
              onClick={props.onToggleTheater}
              className="hidden sm:flex px-2 py-1 rounded bg-black/80 hover:bg-slate-900 border border-cyan-400/35 text-[11px] text-cyan-200 items-center gap-1 cursor-pointer backdrop-blur-sm whitespace-nowrap shrink-0"
              title={props.theaterMode ? '退出剧场宽屏' : '开启剧场宽屏视角'}
            >
              {props.theaterMode ? <Minimize2 className="w-3 h-3" /> : <Maximize2 className="w-3 h-3" />}
              <span>{props.theaterMode ? '标准' : '剧场'}</span>
            </button>
          )}
          <button
            type="button"
            onClick={toggleMute}
            className="p-1.5 sm:p-1 rounded bg-black/80 hover:bg-slate-900 border border-slate-700 text-slate-300 hover:text-cyan-200 cursor-pointer backdrop-blur-sm shrink-0"
            title={muted ? '开启打击音效' : '静音'}
          >
            {muted ? <VolumeX className="w-3.5 h-3.5 text-slate-500" /> : <Volume2 className="w-3.5 h-3.5 text-cyan-300" />}
          </button>
          <button
            type="button"
            onClick={() => setShowDirectorBar((v) => !v)}
            className="px-2 py-1 sm:py-0.5 rounded bg-black/80 hover:bg-slate-900 border border-amber-400/40 text-[11px] text-amber-200 cursor-pointer backdrop-blur-sm whitespace-nowrap shrink-0"
            title={showDirectorBar ? '收起演示控制台' : '展开演示控制台'}
          >
            <span className="sm:hidden">{showDirectorBar ? '收起' : '🎬 演示'}</span>
            <span className="hidden sm:inline">{showDirectorBar ? '收起演示控制台' : '🎬 演示控制台'}</span>
          </button>
        </div>
      </div>

      {/* Entrance Cinematic Region Title Overlay (click-to-skip enabled) */}
      {showEntranceBanner && (
        <div
          onClick={() => setSkipEntranceNonce((n) => n + 1)}
          className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-gradient-to-b from-black/45 via-transparent to-black/40 cursor-pointer select-none"
        >
          <div className="px-7 py-3.5 rounded-xl bg-black/70 border-y border-amber-400/60 backdrop-blur-md text-center animate-dialogue-rise shadow-[0_0_45px_rgba(0,229,255,0.3)]">
            <div className="text-[10px] tracking-[0.4em] text-cyan-300 uppercase">{regionMeta.subTitle}</div>
            <div className="text-2xl sm:text-3xl font-black tracking-wider text-white mt-0.5">{regionMeta.regionName}</div>
            <div className="text-[11px] text-amber-300/95 mt-1">
              棋局降临 · 对阵 {props.totalProblems} 枚黑棋（压轴：铁笼谬误君主）· 点击可跳过
            </div>
          </div>
        </div>
      )}

      {/* Live Combat Callout Banner */}
      {callout && (
        <div className="absolute top-12 left-1/2 -translate-x-1/2 z-20 pointer-events-none animate-comic-pop">
          <div className={`px-4 py-1.5 rounded-full border text-xs font-bold shadow-xl whitespace-nowrap ${OUTCOME_LABELS[callout].tone}`}>
            {OUTCOME_LABELS[callout].text}
          </div>
        </div>
      )}

      {/* In-Game Staggered Anime Comic Dialogue Overlay (inside the 3D game viewport!) */}
      {showDialogue && props.inGameDialogue && !showEntranceBanner && !showDirectorBar && !props.paused && (
        <AnimeDialogueBox {...props.inGameDialogue} speedMode={props.speedMode} />
      )}

      {/* Collapsible Demo Director Console */}
      {showDirectorBar && (
        <div className="absolute bottom-8 left-3 right-3 z-20 bg-black/90 border border-amber-400/35 rounded-xl p-2 backdrop-blur-md space-y-1.5">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[10px] text-slate-400 font-semibold px-1">5套镜头交互：</span>
            <button type="button" onClick={() => fireDemo('perfect_strike')} className="px-2 py-1 rounded bg-cyan-500/20 hover:bg-cyan-500/35 text-cyan-200 text-[11px] cursor-pointer">
              1.侧移破盾
            </button>
            <button type="button" onClick={() => fireDemo('parry_riposte')} className="px-2 py-1 rounded bg-amber-500/20 hover:bg-amber-500/35 text-amber-200 text-[11px] cursor-pointer">
              2.举盾弹反
            </button>
            <button type="button" onClick={() => fireDemo('near_miss_blocked')} className="px-2 py-1 rounded bg-orange-500/20 hover:bg-orange-500/35 text-orange-200 text-[11px] cursor-pointer">
              3.接近格挡
            </button>
            <button type="button" onClick={() => fireDemo('trap_punish')} className="px-2 py-1 rounded bg-rose-500/20 hover:bg-rose-500/35 text-rose-200 text-[11px] cursor-pointer">
              4.侧闪反杀
            </button>
            <button type="button" onClick={() => fireDemo('timeout_overrun')} className="px-2 py-1 rounded bg-red-600/25 hover:bg-red-600/40 text-red-200 text-[11px] cursor-pointer">
              5.超时重砸
            </button>
          </div>
          <div className="flex flex-wrap items-center gap-1.5 border-t border-slate-800 pt-1.5">
            <span className="text-[10px] text-amber-300 font-semibold px-1">评委快捷演示：</span>
            <button
              type="button"
              onClick={() => setEntranceNonce((n) => n + 1)}
              className="px-2 py-1 rounded bg-indigo-500/20 hover:bg-indigo-500/35 border border-indigo-400/40 text-indigo-200 text-[11px] cursor-pointer"
            >
              🏛 重播棋局降临入场
            </button>
            {props.onDemoAutoFill && (
              <button
                type="button"
                onClick={props.onDemoAutoFill}
                className="px-2 py-1 rounded bg-emerald-500/20 hover:bg-emerald-500/35 border border-emerald-400/35 text-emerald-200 text-[11px] cursor-pointer"
              >
                ✨ 一键填入本题标准解
              </button>
            )}
            {props.onDemoFinisher && (
              <button
                type="button"
                onClick={props.onDemoFinisher}
                className="px-2 py-1 rounded bg-amber-400/20 hover:bg-amber-400/35 border border-amber-400/40 text-amber-200 text-[11px] cursor-pointer"
              >
                ⚔ 试看2D动画处决
              </button>
            )}
            {props.onDemoComic && (
              <button
                type="button"
                onClick={props.onDemoComic}
                className="px-2 py-1 rounded bg-rose-500/20 hover:bg-rose-500/35 border border-rose-400/40 text-rose-200 text-[11px] cursor-pointer"
              >
                📖 试看剧情失败漫画
              </button>
            )}
          </div>
        </div>
      )}

      <div className="absolute bottom-1.5 left-2.5 right-2.5 sm:bottom-2 sm:left-3 sm:right-3 z-10 flex items-center justify-between text-[10px] sm:text-[11px] text-slate-300/90 pointer-events-none">
        <span className="px-1.5 py-0.5 rounded bg-black/55 backdrop-blur-xs">
          {props.mode === 'challenge' ? (
            <>
              护卫白兵 {props.hp ?? 5} 枚<span className="hidden sm:inline">（对应生命值）</span>
            </>
          ) : (
            '练习模式 · 单骑破阵'
          )}
        </span>
        <span className="px-1.5 py-0.5 rounded bg-black/55 backdrop-blur-xs">
          敌棋 {remainingEnemies}/{props.totalProblems}
          <span className="hidden sm:inline"> · 拖拽旋转3D视角</span>
        </span>
      </div>

      <WebGLBoundary
        fallback={
          <div className="w-full h-full flex flex-col items-center justify-center text-xs text-slate-400 gap-1">
            <span>当前设备未开启 WebGL，已自动切换为轻量化棋盘视图</span>
            <span className="text-cyan-400">
              敌棋剩余：{remainingEnemies}/{props.totalProblems} · 当前：{props.activePieceName}
            </span>
          </div>
        }
      >
        <Canvas
          dpr={isMobile ? [1, 1.25] : [1, 1.6]}
          shadows
          camera={{ position: [6.2, 8.1, 7.6], fov: 36 }}
          gl={{
            alpha: false,
            antialias: true,
            toneMapping: THREE.ACESFilmicToneMapping,
            toneMappingExposure: 0.96,
          }}
        >
          <BoardScene
            {...props}
            animationEvent={activePayload.event}
            eventNonce={activePayload.nonce}
            entranceNonce={entranceNonce}
            skipEntranceNonce={skipEntranceNonce}
            onFlash={triggerFlash}
            onCallout={setCallout}
            onEntranceBanner={handleEntranceBanner}
          />
        </Canvas>
      </WebGLBoundary>

      {flashBg && (
        <div
          className="absolute inset-0 pointer-events-none transition-opacity duration-150"
          style={{ backgroundColor: flashBg }}
        />
      )}

      {props.paused && (
        <div className="absolute inset-0 z-20 bg-black/75 backdrop-blur-sm flex items-center justify-center">
          <span className="px-4 py-2 rounded-lg border border-amber-400/40 bg-slate-900/90 text-amber-200 text-sm font-medium">
            ⏸ 棋局已暂停 · 计时与3D机械城已冻结
          </span>
        </div>
      )}
    </div>
  )
}
