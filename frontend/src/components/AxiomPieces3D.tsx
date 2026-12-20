import { useMemo, useRef, type RefObject } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'

const marbleTextureCache = new Map<string, { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture }>()
const coordTextureCache = new Map<string, THREE.CanvasTexture>()

/**
 * Multi-octave Carrara ivory & Nero Marquina gold-veined obsidian marble
 * returning BOTH diffuse map AND micro-vein bumpMap (cached across battles; 512px on mobile for fast first-frame).
 */
export function createLuxuryMarbleTextures(
  isLight: boolean,
  compact = false,
): {
  map: THREE.CanvasTexture
  bumpMap: THREE.CanvasTexture
} {
  const cacheKey = `${isLight ? 'L' : 'D'}_${compact ? 512 : 1024}`
  const cached = marbleTextureCache.get(cacheKey)
  if (cached) return cached

  const size = compact ? 512 : 1024
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')!

  const bumpCanvas = document.createElement('canvas')
  bumpCanvas.width = size
  bumpCanvas.height = size
  const bCtx = bumpCanvas.getContext('2d')!

  const grad = ctx.createLinearGradient(0, 0, size, size)
  if (isLight) {
    grad.addColorStop(0, '#dbd8d0')
    grad.addColorStop(0.5, '#cfccc4')
    grad.addColorStop(1, '#c3c0b7')
  } else {
    grad.addColorStop(0, '#181c26')
    grad.addColorStop(0.5, '#0e1118')
    grad.addColorStop(1, '#080a0f')
  }
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, size, size)

  bCtx.fillStyle = '#808080'
  bCtx.fillRect(0, 0, size, size)

  // Multi-layered organic marble veining + matching subtle bump channels
  ctx.save()
  bCtx.save()
  for (let i = 0; i < 28; i++) {
    const startX = ((i * 73) % size) + (Math.random() - 0.5) * 40
    const startY = ((i * 119) % size) + (Math.random() - 0.5) * 40
    ctx.beginPath()
    bCtx.beginPath()
    let x = startX
    let y = startY
    ctx.moveTo(x, y)
    bCtx.moveTo(x, y)
    for (let s = 0; s < 10; s++) {
      x += (Math.random() - 0.34) * 74
      y += (Math.random() - 0.34) * 74
      ctx.lineTo(x, y)
      bCtx.lineTo(x, y)
    }
    const isGoldVein = !isLight && i % 3 === 0
    ctx.strokeStyle = isLight
      ? `rgba(92, 106, 126, ${0.07 + Math.random() * 0.11})`
      : isGoldVein
        ? `rgba(214, 174, 62, ${0.09 + Math.random() * 0.12})`
        : `rgba(148, 163, 184, ${0.04 + Math.random() * 0.06})`
    const lw = 0.8 + Math.random() * 2.2
    ctx.lineWidth = lw
    ctx.stroke()

    bCtx.strokeStyle = isLight ? 'rgba(60, 60, 60, 0.25)' : 'rgba(180, 180, 180, 0.25)'
    bCtx.lineWidth = lw * 1.15
    bCtx.stroke()
  }

  // Chamfered stone tile border bevel
  ctx.strokeStyle = isLight ? 'rgba(255, 255, 255, 0.35)' : 'rgba(212, 175, 55, 0.14)'
  ctx.lineWidth = 4
  ctx.strokeRect(3, 3, size - 6, size - 6)
  bCtx.strokeStyle = '#404040'
  bCtx.lineWidth = 5
  bCtx.strokeRect(3, 3, size - 6, size - 6)
  ctx.restore()
  bCtx.restore()

  const map = new THREE.CanvasTexture(canvas)
  map.colorSpace = THREE.SRGBColorSpace
  map.anisotropy = compact ? 4 : 8
  map.minFilter = THREE.LinearMipmapLinearFilter
  map.magFilter = THREE.LinearFilter

  const bumpMap = new THREE.CanvasTexture(bumpCanvas)
  bumpMap.anisotropy = compact ? 4 : 8
  bumpMap.minFilter = THREE.LinearMipmapLinearFilter
  const result = { map, bumpMap }
  marbleTextureCache.set(cacheKey, result)
  return result
}

/** Procedural gold embossed coordinate strip texture (A–H files or 1–8 ranks, cached) */
export function createGoldCoordTexture(labels: string[]): THREE.CanvasTexture {
  const key = labels.join('')
  const cached = coordTextureCache.get(key)
  if (cached) return cached

  const canvas = document.createElement('canvas')
  canvas.width = 1024
  canvas.height = 96
  const ctx = canvas.getContext('2d')!
  const grad = ctx.createLinearGradient(0, 0, 1024, 0)
  grad.addColorStop(0, '#826120')
  grad.addColorStop(0.5, '#d6b04e')
  grad.addColorStop(1, '#826120')
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, 1024, 96)

  ctx.fillStyle = 'rgba(18, 13, 5, 0.82)'
  ctx.font = '700 34px Georgia, serif'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  const cell = 1024 / labels.length
  labels.forEach((lbl, idx) => {
    ctx.fillText(lbl, cell * (idx + 0.5), 48)
  })

  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 8
  tex.minFilter = THREE.LinearMipmapLinearFilter
  coordTextureCache.set(key, tex)
  return tex
}

function makeLathe(profile: [number, number][], segs = 36): THREE.LatheGeometry {
  const pts = profile.map(([r, y]) => new THREE.Vector2(r, y))
  const geo = new THREE.LatheGeometry(pts, segs)
  geo.computeVertexNormals()
  return geo
}

/** Classic Staunton-inspired sculpted 3D Knight horse head */
function createStauntonKnightHead(): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape()
  shape.moveTo(-0.23, 0.0)
  shape.lineTo(0.24, 0.0)
  shape.lineTo(0.21, 0.28)
  shape.lineTo(0.32, 0.44)
  shape.lineTo(0.39, 0.57)
  shape.lineTo(0.23, 0.65)
  shape.lineTo(0.37, 0.76)
  shape.lineTo(0.29, 0.89)
  shape.lineTo(0.11, 0.99)
  shape.lineTo(0.06, 1.15)
  shape.lineTo(-0.06, 1.01)
  shape.lineTo(-0.24, 0.87)
  shape.lineTo(-0.31, 0.58)
  shape.lineTo(-0.27, 0.28)
  shape.closePath()

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.24,
    bevelEnabled: true,
    bevelThickness: 0.055,
    bevelSize: 0.04,
    bevelSegments: 3,
  })
  geo.translate(0, 0, -0.12)
  geo.computeVertexNormals()
  return geo
}

// Calibrated luxury satin-porcelain & obsidian materials (luminance < 0.95 -> ZERO Selective Bloom blowout!)
const WHITE_PORCELAIN_MAT = {
  color: '#dddad1',
  roughness: 0.25,
  metalness: 0.04,
  clearcoat: 0.55,
  clearcoatRoughness: 0.18,
  reflectivity: 0.72,
}

const BLACK_OBSIDIAN_MAT = {
  color: '#171b26',
  roughness: 0.2,
  metalness: 0.2,
  clearcoat: 0.75,
  clearcoatRoughness: 0.14,
  reflectivity: 0.85,
}

const CHAMPAGNE_GOLD_MAT = {
  color: '#cfa742',
  roughness: 0.27,
  metalness: 0.86,
  clearcoat: 0.28,
}

const HDR_CYAN_GLOW = new THREE.Color(0.22, 2.25, 2.85)
const HDR_CRIMSON_GLOW = new THREE.Color(2.9, 0.28, 0.48)
const HDR_GOLD_GLOW = new THREE.Color(2.55, 1.85, 0.42)

/** HDR Translucent Hexagonal Energy Shield (glows cleanly under Selective Bloom on parry/block!) */
export function HexEnergyShield({
  shieldRef,
  color,
  position,
  rotationY = 0,
}: {
  shieldRef: RefObject<THREE.Group | null>
  color: string
  position: [number, number, number]
  rotationY?: number
}) {
  const hdrRing = useMemo(() => {
    const c = new THREE.Color(color)
    return c.multiplyScalar(2.2)
  }, [color])

  return (
    <group ref={shieldRef} position={position} rotation={[0, rotationY, 0]} visible={false} scale={[0.01, 0.01, 0.01]}>
      <mesh>
        <circleGeometry args={[0.82, 6]} />
        <meshBasicMaterial color={hdrRing} transparent opacity={0.34} side={THREE.DoubleSide} toneMapped={false} />
      </mesh>
      <mesh>
        <ringGeometry args={[0.72, 0.84, 6]} />
        <meshBasicMaterial color={hdrRing} transparent opacity={0.95} side={THREE.DoubleSide} toneMapped={false} />
      </mesh>
    </group>
  )
}

/** Rotating Holographic Arcane Target Reticle beneath the Active Black Enemy */
export function ActiveTargetReticle({ isBoss, urgencyRatio }: { isBoss: boolean; urgencyRatio: number }) {
  const outerRef = useRef<THREE.Mesh>(null)
  const innerRef = useRef<THREE.Mesh>(null)

  useFrame((_, dt) => {
    const speed = 1.0 + urgencyRatio * 2.5
    if (outerRef.current) outerRef.current.rotation.z += dt * 0.85 * speed
    if (innerRef.current) innerRef.current.rotation.z -= dt * 1.4 * speed
  })

  return (
    <group position={[0, 0.044, 0]}>
      <mesh ref={outerRef} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.45, 0.51, isBoss ? 8 : 6]} />
        <meshBasicMaterial
          color={isBoss ? HDR_GOLD_GLOW : HDR_CRIMSON_GLOW}
          transparent
          opacity={0.78}
          side={THREE.DoubleSide}
          toneMapped={false}
        />
      </mesh>
      <mesh ref={innerRef} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.34, 0.37, 24]} />
        <meshBasicMaterial color={HDR_CRIMSON_GLOW} transparent opacity={0.55 + urgencyRatio * 0.35} toneMapped={false} />
      </mesh>
    </group>
  )
}

/** Sculpted Staunton White Guard Pawn (represents 1 HP; leaps out to block lethal blows for the White King!) */
export function SculptedPawn({
  isWhite,
  shieldRef,
}: {
  isWhite: boolean
  shieldRef?: RefObject<THREE.Group | null>
}) {
  const pawnGeo = useMemo(
    () =>
      makeLathe([
        [0.01, 0],
        [0.34, 0],
        [0.36, 0.06],
        [0.30, 0.12],
        [0.32, 0.17],
        [0.23, 0.24],
        [0.16, 0.42],
        [0.13, 0.62],
        [0.21, 0.68],
        [0.14, 0.73],
        [0.01, 0.73],
      ], 28),
    [],
  )
  const mat = isWhite ? WHITE_PORCELAIN_MAT : BLACK_OBSIDIAN_MAT

  return (
    <group>
      <mesh geometry={pawnGeo} castShadow receiveShadow>
        <meshPhysicalMaterial {...mat} />
      </mesh>
      <mesh position={[0, 0.19, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.27, 0.018, 10, 28]} />
        <meshPhysicalMaterial {...CHAMPAGNE_GOLD_MAT} />
      </mesh>
      <mesh position={[0, 0.87, 0]} castShadow>
        <sphereGeometry args={[0.175, 22, 22]} />
        <meshPhysicalMaterial {...mat} />
      </mesh>
      {shieldRef && (
        <HexEnergyShield shieldRef={shieldRef} color="#38e8ff" position={[0.56, 0.68, 0]} rotationY={Math.PI / 2} />
      )}
    </group>
  )
}

/**
 * Glazed Ivory-Porcelain White King (Hero Piece of Order Restorer!)
 * Tall Staunton sovereign with Champagne-Gold Imperial Cross Finial, rotating Cyan Axiom Base Aura & Combo Golden Halo.
 */
export function WhiteKingHeroSculpted({
  shieldRef,
  combo = 0,
}: {
  shieldRef: RefObject<THREE.Group | null>
  combo?: number
}) {
  const auraRef = useRef<THREE.Mesh>(null)
  const haloRef = useRef<THREE.Mesh>(null)

  const kingGeo = useMemo(
    () =>
      makeLathe([
        [0.01, 0], [0.49, 0], [0.51, 0.12], [0.41, 0.24], [0.28, 0.62],
        [0.32, 1.12], [0.41, 1.46], [0.30, 1.59], [0.01, 1.54],
      ], 36),
    [],
  )

  useFrame((_, dt) => {
    if (auraRef.current) auraRef.current.rotation.z += dt * 0.9
    if (haloRef.current) haloRef.current.rotation.y += dt * 1.45
  })

  return (
    <group>
      <mesh geometry={kingGeo} castShadow receiveShadow>
        <meshPhysicalMaterial {...WHITE_PORCELAIN_MAT} />
      </mesh>

      {/* Brushed Champagne-Gold Base & Crown Collars */}
      <mesh position={[0, 0.26, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.39, 0.025, 12, 36]} />
        <meshPhysicalMaterial {...CHAMPAGNE_GOLD_MAT} />
      </mesh>
      <mesh position={[0, 1.14, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.33, 0.022, 12, 36]} />
        <meshPhysicalMaterial {...CHAMPAGNE_GOLD_MAT} />
      </mesh>

      {/* Imperial Gold Cross Finial */}
      <mesh position={[0, 1.82, 0]} castShadow>
        <boxGeometry args={[0.082, 0.4, 0.082]} />
        <meshPhysicalMaterial {...CHAMPAGNE_GOLD_MAT} />
      </mesh>
      <mesh position={[0, 1.89, 0]} castShadow>
        <boxGeometry args={[0.27, 0.082, 0.082]} />
        <meshPhysicalMaterial {...CHAMPAGNE_GOLD_MAT} />
      </mesh>

      {/* Rotating HDR Cyan Axiom Base Aura */}
      <mesh ref={auraRef} position={[0, 0.044, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.48, 0.53, 6]} />
        <meshBasicMaterial color={HDR_CYAN_GLOW} transparent opacity={0.76} side={THREE.DoubleSide} toneMapped={false} />
      </mesh>

      {/* Sovereign Combo Golden Halo (ignites at Combo >= 2!) */}
      {combo >= 2 && (
        <mesh ref={haloRef} position={[0, 1.38, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[0.56, 0.02, 10, 40]} />
          <meshBasicMaterial color={HDR_GOLD_GLOW} toneMapped={false} />
        </mesh>
      )}

      {/* White Parry Shield */}
      <HexEnergyShield shieldRef={shieldRef} color="#38e8ff" position={[0.66, 0.95, 0]} rotationY={Math.PI / 2} />
    </group>
  )
}

/** Glazed Ivory-Porcelain White Rook (Hero Piece + Cyan Axiom Base Ring + Combo Golden Halo) */
export function WhiteRookSculpted({
  shieldRef,
  combo = 0,
}: {
  shieldRef: RefObject<THREE.Group | null>
  combo?: number
}) {
  const auraRef = useRef<THREE.Mesh>(null)
  const haloRef = useRef<THREE.Mesh>(null)

  const baseGeo = useMemo(
    () =>
      makeLathe([
        [0.01, 0], [0.46, 0], [0.48, 0.08], [0.42, 0.13], [0.44, 0.19],
        [0.35, 0.27], [0.27, 0.42], [0.22, 0.96], [0.33, 1.09], [0.38, 1.19],
        [0.36, 1.25], [0.25, 1.25], [0.25, 1.15], [0.01, 1.15],
      ]),
    [],
  )

  useFrame((_, dt) => {
    if (auraRef.current) auraRef.current.rotation.z += dt * 0.9
    if (haloRef.current) haloRef.current.rotation.y += dt * 1.4
  })

  return (
    <group>
      <mesh geometry={baseGeo} castShadow receiveShadow>
        <meshPhysicalMaterial {...WHITE_PORCELAIN_MAT} />
      </mesh>

      {/* Brushed Gold Base & Neck Rings */}
      <mesh position={[0, 0.23, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.37, 0.024, 12, 36]} />
        <meshPhysicalMaterial {...CHAMPAGNE_GOLD_MAT} />
      </mesh>
      <mesh position={[0, 1.09, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.32, 0.02, 12, 36]} />
        <meshPhysicalMaterial {...CHAMPAGNE_GOLD_MAT} />
      </mesh>

      {/* 6 Classic Crenelated Battlements */}
      {Array.from({ length: 6 }).map((_, i) => {
        const ang = (i / 6) * Math.PI * 2
        return (
          <mesh key={i} position={[Math.cos(ang) * 0.305, 1.33, Math.sin(ang) * 0.305]} rotation={[0, -ang, 0]} castShadow>
            <boxGeometry args={[0.105, 0.19, 0.145]} />
            <meshPhysicalMaterial {...WHITE_PORCELAIN_MAT} />
          </mesh>
        )
      })}

      {/* Rotating HDR Cyan Axiom Base Aura */}
      <mesh ref={auraRef} position={[0, 0.044, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.45, 0.5, 6]} />
        <meshBasicMaterial color={HDR_CYAN_GLOW} transparent opacity={0.72} side={THREE.DoubleSide} toneMapped={false} />
      </mesh>

      {/* Combo Sovereign Golden Halo (ignites at Combo >= 2!) */}
      {combo >= 2 && (
        <mesh ref={haloRef} position={[0, 1.62, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[0.36, 0.022, 10, 36]} />
          <meshBasicMaterial color={HDR_GOLD_GLOW} toneMapped={false} />
        </mesh>
      )}

      {/* White Parry Shield */}
      <HexEnergyShield shieldRef={shieldRef} color="#38e8ff" position={[0.64, 0.85, 0]} rotationY={Math.PI / 2} />
    </group>
  )
}

/**
 * Polished Jet-Obsidian Black Enemy Pieces — Strict 1:1 per Battle Problem!
 * Supports: 'bishop', 'knight', 'rook', 'queen', AND 'king' (Final Boss Problem = 铁笼谬误君主!).
 */
export function BlackEnemySculpted({
  role,
  isActive = true,
  urgencyRatio = 0,
  shieldRef,
}: {
  role: string
  isActive?: boolean
  urgencyRatio?: number
  shieldRef: RefObject<THREE.Group | null>
}) {
  const cageRing1Ref = useRef<THREE.Mesh>(null)
  const cageRing2Ref = useRef<THREE.Mesh>(null)

  const pedestalGeo = useMemo(
    () =>
      makeLathe([
        [0.01, 0], [0.46, 0], [0.49, 0.09], [0.41, 0.16], [0.43, 0.22],
        [0.33, 0.32], [0.25, 0.56], [0.01, 0.56],
      ]),
    [],
  )
  const knightHeadGeo = useMemo(() => createStauntonKnightHead(), [])
  const bishopBodyGeo = useMemo(
    () =>
      makeLathe([
        [0.01, 0.5], [0.26, 0.5], [0.21, 0.92], [0.31, 1.18], [0.26, 1.42],
        [0.12, 1.60], [0.05, 1.68], [0.01, 1.72],
      ], 32),
    [],
  )
  const queenBodyGeo = useMemo(
    () =>
      makeLathe([
        [0.01, 0.5], [0.26, 0.5], [0.20, 1.06], [0.35, 1.38], [0.28, 1.46], [0.01, 1.38],
      ], 32),
    [],
  )
  const kingBodyGeo = useMemo(
    () =>
      makeLathe([
        [0.01, 0], [0.52, 0], [0.54, 0.13], [0.43, 0.26], [0.29, 0.66],
        [0.34, 1.18], [0.44, 1.54], [0.32, 1.68], [0.01, 1.62],
      ], 32),
    [],
  )

  useFrame((_, dt) => {
    if (cageRing1Ref.current) cageRing1Ref.current.rotation.y += dt * 0.65
    if (cageRing2Ref.current) cageRing2Ref.current.rotation.y -= dt * 0.9
  })

  const isBoss = role === 'king'

  return (
    <group>
      {/* Active Rotating Holographic Target Reticle */}
      {isActive && <ActiveTargetReticle isBoss={isBoss} urgencyRatio={urgencyRatio} />}

      {/* FINAL BOSS KING ("铁笼谬误君主") — The final problem IS the Black King! */}
      {isBoss ? (
        <group>
          <mesh geometry={kingBodyGeo} castShadow receiveShadow>
            <meshPhysicalMaterial {...BLACK_OBSIDIAN_MAT} />
          </mesh>
          <mesh position={[0, 0.28, 0]} rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[0.42, 0.026, 12, 36]} />
            <meshPhysicalMaterial {...CHAMPAGNE_GOLD_MAT} />
          </mesh>
          {/* Imperial Gold Cross Finial */}
          <mesh position={[0, 1.92, 0]} castShadow>
            <boxGeometry args={[0.088, 0.44, 0.088]} />
            <meshPhysicalMaterial {...CHAMPAGNE_GOLD_MAT} />
          </mesh>
          <mesh position={[0, 2.0, 0]} castShadow>
            <boxGeometry args={[0.3, 0.088, 0.088]} />
            <meshPhysicalMaterial {...CHAMPAGNE_GOLD_MAT} />
          </mesh>
          {/* Revolving Dual HDR Golden-Crimson Iron Cage Rings */}
          <mesh ref={cageRing1Ref} position={[0, 1.12, 0]} rotation={[0.28, 0, 0.18]}>
            <torusGeometry args={[0.72, 0.02, 10, 48]} />
            <meshBasicMaterial color={HDR_GOLD_GLOW} toneMapped={false} />
          </mesh>
          <mesh ref={cageRing2Ref} position={[0, 1.18, 0]} rotation={[-0.36, 0.5, -0.22]}>
            <torusGeometry args={[0.6, 0.015, 10, 48]} />
            <meshBasicMaterial color={HDR_CRIMSON_GLOW} toneMapped={false} />
          </mesh>
        </group>
      ) : (
        <>
          {/* Polished Obsidian Pedestal */}
          <mesh geometry={pedestalGeo} castShadow receiveShadow>
            <meshPhysicalMaterial {...BLACK_OBSIDIAN_MAT} />
          </mesh>
          <mesh position={[0, 0.25, 0]} rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[0.38, 0.022, 12, 36]} />
            <meshPhysicalMaterial {...CHAMPAGNE_GOLD_MAT} />
          </mesh>

          {role === 'knight' && (
            <group position={[0, 0.48, 0]} rotation={[0, Math.PI, 0]}>
              <mesh geometry={knightHeadGeo} castShadow receiveShadow>
                <meshPhysicalMaterial {...BLACK_OBSIDIAN_MAT} />
              </mesh>
              <mesh position={[0, 0.04, 0]} rotation={[Math.PI / 2, 0, 0]}>
                <torusGeometry args={[0.28, 0.025, 10, 28]} />
                <meshPhysicalMaterial {...CHAMPAGNE_GOLD_MAT} />
              </mesh>
            </group>
          )}

          {role === 'bishop' && (
            <group>
              <mesh geometry={bishopBodyGeo} castShadow receiveShadow>
                <meshPhysicalMaterial {...BLACK_OBSIDIAN_MAT} />
              </mesh>
              <mesh position={[-0.13, 1.28, 0]} rotation={[0, 0, 0.52]}>
                <boxGeometry args={[0.26, 0.036, 0.28]} />
                <meshPhysicalMaterial {...CHAMPAGNE_GOLD_MAT} />
              </mesh>
              <mesh position={[0, 1.75, 0]}>
                <sphereGeometry args={[0.075, 16, 16]} />
                <meshPhysicalMaterial {...BLACK_OBSIDIAN_MAT} />
              </mesh>
            </group>
          )}

          {role === 'rook' && (
            <group>
              <mesh position={[0, 0.92, 0]} castShadow receiveShadow>
                <cylinderGeometry args={[0.31, 0.25, 0.78, 28]} />
                <meshPhysicalMaterial {...BLACK_OBSIDIAN_MAT} />
              </mesh>
              {Array.from({ length: 6 }).map((_, i) => {
                const ang = (i / 6) * Math.PI * 2
                return (
                  <mesh key={i} position={[Math.cos(ang) * 0.29, 1.38, Math.sin(ang) * 0.29]} rotation={[0, -ang, 0]} castShadow>
                    <boxGeometry args={[0.1, 0.19, 0.14]} />
                    <meshPhysicalMaterial {...BLACK_OBSIDIAN_MAT} />
                  </mesh>
                )
              })}
            </group>
          )}

          {role === 'queen' && (
            <group>
              <mesh geometry={queenBodyGeo} castShadow receiveShadow>
                <meshPhysicalMaterial {...BLACK_OBSIDIAN_MAT} />
              </mesh>
              {Array.from({ length: 8 }).map((_, i) => {
                const ang = (i / 8) * Math.PI * 2
                return (
                  <mesh key={i} position={[Math.cos(ang) * 0.28, 1.5, Math.sin(ang) * 0.28]}>
                    <sphereGeometry args={[0.045, 12, 12]} />
                    <meshPhysicalMaterial {...CHAMPAGNE_GOLD_MAT} />
                  </mesh>
                )
              })}
              <mesh position={[0, 1.62, 0]}>
                <sphereGeometry args={[0.085, 16, 16]} />
                <meshPhysicalMaterial {...BLACK_OBSIDIAN_MAT} />
              </mesh>
            </group>
          )}
        </>
      )}

      {/* Crimson Barrier Shield */}
      <HexEnergyShield shieldRef={shieldRef} color="#ff2a4b" position={[-0.64, 0.88, 0]} rotationY={-Math.PI / 2} />
    </group>
  )
}
