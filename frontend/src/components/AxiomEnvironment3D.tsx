import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'

export interface RegionBackdropMeta {
  regionId: string
  regionName: string
  subTitle: string
  fogColor: string
  fogNear: number
  fogFar: number
}

export const REGION_BACKDROPS: Record<string, RegionBackdropMeta> = {
  axiom: {
    regionId: 'axiom',
    regionName: '阿克西姆文明 · 秩序圣殿',
    subTitle: 'AXIOM SANCTUARY · CLOCKWORK CITADEL',
    fogColor: '#0c1629',
    fogNear: 19,
    fogFar: 46,
  },
}

/** Procedural soft radial glow sprite texture for smooth luminous energy motes (no harsh squares!) */
function createGlowDotTexture(): THREE.CanvasTexture {
  const size = 64
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')!
  const grad = ctx.createRadialGradient(32, 32, 0, 32, 32, 32)
  grad.addColorStop(0, 'rgba(255, 255, 255, 1.0)')
  grad.addColorStop(0.28, 'rgba(255, 255, 255, 0.85)')
  grad.addColorStop(0.65, 'rgba(255, 255, 255, 0.22)')
  grad.addColorStop(1, 'rgba(255, 255, 255, 0.0)')
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, size, size)
  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}

/** Procedural true-3D extruded mechanical gear with trapezoidal teeth, hollow bore & spoke cutouts */
function createGearGeometry(
  outerR: number,
  innerR: number,
  teeth: number,
  thickness: number,
): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape()
  const rootR = outerR - Math.min(0.3, outerR * 0.14)
  const step = (Math.PI * 2) / teeth

  for (let i = 0; i < teeth; i++) {
    const a0 = i * step
    const a1 = a0 + step * 0.18
    const a2 = a0 + step * 0.34
    const a3 = a0 + step * 0.66
    const a4 = a0 + step * 0.82

    const pts: [number, number][] = [
      [Math.cos(a0) * rootR, Math.sin(a0) * rootR],
      [Math.cos(a1) * rootR, Math.sin(a1) * rootR],
      [Math.cos(a2) * outerR, Math.sin(a2) * outerR],
      [Math.cos(a3) * outerR, Math.sin(a3) * outerR],
      [Math.cos(a4) * rootR, Math.sin(a4) * rootR],
    ]
    pts.forEach(([px, py], idx) => {
      if (i === 0 && idx === 0) shape.moveTo(px, py)
      else shape.lineTo(px, py)
    })
  }
  shape.closePath()

  const hole = new THREE.Path()
  hole.absarc(0, 0, innerR, 0, Math.PI * 2, true)
  shape.holes.push(hole)

  if (rootR - innerR > 0.6) {
    const midInner = innerR + (rootR - innerR) * 0.24
    const midOuter = rootR - (rootR - innerR) * 0.2
    const cutouts = 5
    const cStep = (Math.PI * 2) / cutouts
    for (let k = 0; k < cutouts; k++) {
      const sA = k * cStep + 0.15
      const eA = (k + 1) * cStep - 0.15
      const win = new THREE.Path()
      win.absarc(0, 0, midOuter, sA, eA, false)
      win.absarc(0, 0, midInner, eA, sA, true)
      win.closePath()
      shape.holes.push(win)
    }
  }

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: thickness,
    bevelEnabled: true,
    bevelThickness: 0.035,
    bevelSize: 0.028,
    bevelSegments: 2,
    curveSegments: 10,
  })
  geo.translate(0, 0, -thickness * 0.5)
  geo.computeVertexNormals()
  return geo
}

// Custom GLSL Atmospheric Cosmic-Gold & Sapphire Sky Dome Shader
const SKY_VERTEX = /* glsl */ `
  varying vec3 vWorldPos;
  void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`

const SKY_FRAGMENT = /* glsl */ `
  uniform float uTime;
  uniform float uLightMode;
  varying vec3 vWorldPos;

  void main() {
    vec3 dir = normalize(vWorldPos);
    float h = dir.y;

    // Dark Mode: 4-stop cinematic palette (sapphire zenith -> mystic navy -> warm antique-gold horizon -> cyan abyss)
    vec3 abyssCol = vec3(0.02, 0.09, 0.14);
    vec3 horizonGold = vec3(0.17, 0.13, 0.09);
    vec3 midNavy = vec3(0.055, 0.105, 0.21);
    vec3 zenithCol = vec3(0.03, 0.06, 0.14);

    vec3 darkCol = mix(abyssCol, horizonGold, smoothstep(-0.42, 0.02, h));
    darkCol = mix(darkCol, midNavy, smoothstep(0.0, 0.32, h));
    darkCol = mix(darkCol, zenithCol, smoothstep(0.32, 0.85, h));

    float wave1 = sin(dir.x * 4.5 + uTime * 0.18) * cos(dir.z * 4.0 - uTime * 0.14);
    float wave2 = sin((dir.x + dir.z) * 6.5 - uTime * 0.22);
    float band = smoothstep(-0.08, 0.22, h) * (1.0 - smoothstep(0.25, 0.65, h));
    darkCol += vec3(0.015, 0.09, 0.14) * max(0.0, wave1) * band * 0.75;
    darkCol += vec3(0.11, 0.08, 0.03) * max(0.0, wave2) * band * 0.5;

    float backGlow = pow(max(0.0, -dir.z), 3.0) * (1.0 - abs(h) * 1.9);
    darkCol += vec3(0.14, 0.095, 0.04) * max(0.0, backGlow);

    // Light Mode: Bright Daylight Ivory-Cloud Marble Sanctuary (crisp daylight blue-ivory sky + warm champagne horizon)
    vec3 lightFloor = vec3(0.84, 0.88, 0.94);
    vec3 lightHorizon = vec3(0.96, 0.94, 0.90);
    vec3 lightMid = vec3(0.89, 0.92, 0.97);
    vec3 lightZenith = vec3(0.79, 0.85, 0.95);

    vec3 lightCol = mix(lightFloor, lightHorizon, smoothstep(-0.42, 0.04, h));
    lightCol = mix(lightCol, lightMid, smoothstep(0.02, 0.34, h));
    lightCol = mix(lightCol, lightZenith, smoothstep(0.34, 0.88, h));
    lightCol += vec3(0.03, 0.035, 0.045) * max(0.0, wave1) * band * 0.65;
    lightCol += vec3(0.04, 0.03, 0.015) * max(0.0, backGlow);

    vec3 col = mix(darkCol, lightCol, uLightMode);
    gl_FragColor = vec4(col, 1.0);
  }
`

// Custom GLSL Soft Fresnel Volumetric God-Ray Shader (zero hard edges!)
const GODRAY_VERTEX = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vNormal;
  varying vec3 vViewDir;
  void main() {
    vUv = uv;
    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    vNormal = normalize(normalMatrix * normal);
    vViewDir = normalize(-mvPos.xyz);
    gl_Position = projectionMatrix * mvPos;
  }
`

const GODRAY_FRAGMENT = /* glsl */ `
  uniform vec3 uColor;
  uniform float uTime;
  uniform float uPhase;
  varying vec2 vUv;
  varying vec3 vNormal;
  varying vec3 vViewDir;

  void main() {
    // Edge softness via dot product + smooth top/bottom longitudinal fade
    float fresnel = pow(abs(dot(vNormal, vViewDir)), 1.9);
    float verticalFade = smoothstep(0.0, 0.35, vUv.y) * (1.0 - smoothstep(0.55, 1.0, vUv.y));
    float pulse = 0.72 + 0.28 * sin(uTime * 0.85 + uPhase);
    float alpha = fresnel * verticalFade * pulse * 0.14;
    gl_FragColor = vec4(uColor, alpha);
  }
`

const GEAR_GOLD_MAT = {
  color: '#d4ab48',
  metalness: 0.86,
  roughness: 0.26,
  clearcoat: 0.32,
}

const GEAR_BRONZE_OBSIDIAN_MAT = {
  color: '#20283a',
  metalness: 0.72,
  roughness: 0.3,
  clearcoat: 0.4,
}

const OBELISK_STONE_MAT = {
  color: '#131b2c',
  metalness: 0.44,
  roughness: 0.38,
}

// HDR Colors strictly > 1.25 so Selective Bloom makes ONLY energy elements glow (zero marble blowout!)
const HDR_CYAN = new THREE.Color(0.25, 2.15, 2.7)
const HDR_GOLD = new THREE.Color(2.4, 1.75, 0.45)

export function AxiomEnvironment3D({
  regionId = 'axiom',
  paused,
  lightMode = false,
}: {
  regionId?: string
  paused: boolean
  lightMode?: boolean
}) {
  const meta = REGION_BACKDROPS[regionId] || REGION_BACKDROPS.axiom
  const fogColor = lightMode ? '#e6edf6' : meta.fogColor

  const daisGearTopRef = useRef<THREE.Mesh>(null)
  const daisGearBotRef = useRef<THREE.Mesh>(null)
  const daisRunesRef = useRef<THREE.Group>(null)

  const wallGear1Ref = useRef<THREE.Mesh>(null)
  const wallGear2Ref = useRef<THREE.Mesh>(null)
  const wallGear3Ref = useRef<THREE.Mesh>(null)
  const rightGear1Ref = useRef<THREE.Mesh>(null)
  const rightGear2Ref = useRef<THREE.Mesh>(null)
  const rightGear3Ref = useRef<THREE.Mesh>(null)

  const astroOuterRef = useRef<THREE.Group>(null)
  const astroMidRef = useRef<THREE.Group>(null)
  const astroInnerRef = useRef<THREE.Group>(null)

  const obelisksGroupRef = useRef<THREE.Group>(null)
  const crystalsGroupRef = useRef<THREE.Group>(null)
  const goldParticlesRef = useRef<THREE.Points>(null)
  const cyanParticlesRef = useRef<THREE.Points>(null)

  const glowDotTex = useMemo(() => createGlowDotTexture(), [])

  const skyMaterial = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: { uTime: { value: 0 }, uLightMode: { value: 0 } },
        vertexShader: SKY_VERTEX,
        fragmentShader: SKY_FRAGMENT,
        side: THREE.BackSide,
        depthWrite: false,
      }),
    [],
  )

  const godRayMats = useMemo(
    () => [
      new THREE.ShaderMaterial({
        uniforms: { uColor: { value: new THREE.Color('#ffd479') }, uTime: { value: 0 }, uPhase: { value: 0.0 } },
        vertexShader: GODRAY_VERTEX,
        fragmentShader: GODRAY_FRAGMENT,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
      }),
      new THREE.ShaderMaterial({
        uniforms: { uColor: { value: new THREE.Color('#38e8ff') }, uTime: { value: 0 }, uPhase: { value: 2.1 } },
        vertexShader: GODRAY_VERTEX,
        fragmentShader: GODRAY_FRAGMENT,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
      }),
      new THREE.ShaderMaterial({
        uniforms: { uColor: { value: new THREE.Color('#ffd479') }, uTime: { value: 0 }, uPhase: { value: 4.2 } },
        vertexShader: GODRAY_VERTEX,
        fragmentShader: GODRAY_FRAGMENT,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
      }),
    ],
    [],
  )

  const gearGeos = useMemo(
    () => ({
      daisMain: createGearGeometry(5.85, 4.0, 30, 0.18),
      daisSub: createGearGeometry(6.85, 5.4, 38, 0.16),
      wallLarge: createGearGeometry(2.8, 0.78, 18, 0.24),
      wallMed: createGearGeometry(1.75, 0.48, 12, 0.22),
      wallSmall: createGearGeometry(1.15, 0.32, 10, 0.2),
    }),
    [],
  )

  const obelisks = useMemo(
    () => [
      { pos: [-7.4, -0.6, -6.4] as [number, number, number], h: 7.8, phase: 0.0 },
      { pos: [-2.6, -1.0, -9.6] as [number, number, number], h: 9.0, phase: 1.1 },
      { pos: [3.2, -0.9, -9.4] as [number, number, number], h: 8.6, phase: 2.2 },
      { pos: [7.8, -0.5, -5.8] as [number, number, number], h: 7.5, phase: 3.3 },
      { pos: [-9.2, -1.2, -0.4] as [number, number, number], h: 6.8, phase: 4.1 },
      { pos: [9.4, -1.3, 0.6] as [number, number, number], h: 6.4, phase: 5.0 },
      { pos: [-7.8, -1.6, 5.4] as [number, number, number], h: 5.6, phase: 1.8 },
      { pos: [8.4, -1.8, 5.2] as [number, number, number], h: 5.2, phase: 2.9 },
    ],
    [],
  )

  // 320 luminous soft-sprite particles spiraling upward around the sanctuary (2 draw calls)
  const particleData = useMemo(() => {
    const makeStream = (count: number, seedOffset: number) => {
      const positions = new Float32Array(count * 3)
      const metaArr: { angle: number; radius: number; speedY: number; swirl: number }[] = []
      for (let i = 0; i < count; i++) {
        const s1 = Math.sin((i + seedOffset) * 12.9898) * 43758.5453
        const s2 = Math.sin((i + seedOffset) * 78.233) * 24634.6345
        const s3 = Math.sin((i + seedOffset) * 39.425) * 19283.1234
        const r1 = s1 - Math.floor(s1)
        const r2 = s2 - Math.floor(s2)
        const r3 = s3 - Math.floor(s3)

        const angle = r1 * Math.PI * 2
        const radius = 4.9 + r2 * 10.2
        const y = -4.2 + r3 * 14.5
        positions[i * 3] = Math.cos(angle) * radius
        positions[i * 3 + 1] = y
        positions[i * 3 + 2] = Math.sin(angle) * radius
        metaArr.push({
          angle,
          radius,
          speedY: 0.55 + r2 * 0.72,
          swirl: (0.11 + r1 * 0.16) * (i % 2 === 0 ? 1 : -1),
        })
      }
      const geo = new THREE.BufferGeometry()
      geo.setAttribute('position', new THREE.BufferAttribute(positions, 3))
      return { geo, metaArr }
    }
    return {
      gold: makeStream(170, 17),
      cyan: makeStream(150, 97),
    }
  }, [])

  const clockRef = useRef(0)

  useFrame((_, rawDelta) => {
    skyMaterial.uniforms.uLightMode.value = lightMode ? 1.0 : 0.0
    if (paused) return
    const dt = Math.min(0.05, rawDelta)
    clockRef.current += dt
    const t = clockRef.current

    skyMaterial.uniforms.uTime.value = t
    godRayMats.forEach((m) => {
      m.uniforms.uTime.value = t
    })

    // 1. Under-board clockwork dais
    if (daisGearTopRef.current) daisGearTopRef.current.rotation.z += dt * 0.25
    if (daisGearBotRef.current) daisGearBotRef.current.rotation.z -= dt * 0.16
    if (daisRunesRef.current) daisRunesRef.current.rotation.y += dt * 0.2

    // 2. Meshed 3D Golden Clockwork Towers
    if (wallGear1Ref.current) wallGear1Ref.current.rotation.z += dt * 0.38
    if (wallGear2Ref.current) wallGear2Ref.current.rotation.z -= dt * 0.58
    if (wallGear3Ref.current) wallGear3Ref.current.rotation.z += dt * 0.78
    if (rightGear1Ref.current) rightGear1Ref.current.rotation.z -= dt * 0.34
    if (rightGear2Ref.current) rightGear2Ref.current.rotation.z += dt * 0.55
    if (rightGear3Ref.current) rightGear3Ref.current.rotation.z -= dt * 0.76

    // 3. Celestial Astrolabe Rings (tilted downward in front & high in back so rings NEVER cross the camera sightline!)
    if (astroOuterRef.current) {
      astroOuterRef.current.rotation.y += dt * 0.09
      astroOuterRef.current.rotation.z = Math.sin(t * 0.24) * 0.05
    }
    if (astroMidRef.current) {
      astroMidRef.current.rotation.y -= dt * 0.16
      astroMidRef.current.rotation.x = -0.28 + Math.cos(t * 0.3) * 0.04
    }
    if (astroInnerRef.current) {
      astroInnerRef.current.rotation.y += dt * 0.23
      astroInnerRef.current.rotation.z = -0.14 + Math.sin(t * 0.36) * 0.04
    }

    // 4. Floating Obelisks & Spinning HDR Crystals
    if (obelisksGroupRef.current) {
      obelisksGroupRef.current.children.forEach((child, idx) => {
        const ob = obelisks[idx]
        if (!ob) return
        child.position.y = ob.pos[1] + Math.sin(t * 0.9 + ob.phase) * 0.42
      })
    }
    if (crystalsGroupRef.current) {
      crystalsGroupRef.current.children.forEach((child, idx) => {
        const ob = obelisks[idx]
        if (!ob) return
        child.position.y = ob.pos[1] + ob.h * 0.5 + 0.95 + Math.sin(t * 1.55 + ob.phase) * 0.48
        child.rotation.y += dt * 1.35
        child.rotation.x = Math.sin(t * 0.95 + ob.phase) * 0.28
      })
    }

    // 5. Spiraling Ascending Particles
    const updateStream = (
      pts: THREE.Points | null,
      metaArr: { angle: number; radius: number; speedY: number; swirl: number }[],
    ) => {
      if (!pts) return
      const attr = pts.geometry.getAttribute('position') as THREE.BufferAttribute
      const arr = attr.array as Float32Array
      for (let i = 0; i < metaArr.length; i++) {
        const m = metaArr[i]
        m.angle += m.swirl * dt
        let y = arr[i * 3 + 1] + m.speedY * dt
        if (y > 10.2) y = -4.2
        arr[i * 3] = Math.cos(m.angle) * m.radius
        arr[i * 3 + 1] = y
        arr[i * 3 + 2] = Math.sin(m.angle) * m.radius
      }
      attr.needsUpdate = true
    }
    updateStream(goldParticlesRef.current, particleData.gold.metaArr)
    updateStream(cyanParticlesRef.current, particleData.cyan.metaArr)
  })

  return (
    <group>
      {/* Atmospheric Volumetric Cosmic-Gold Sky Dome + Harmonized Depth Fog */}
      <mesh scale={[48, 48, 48]} material={skyMaterial}>
        <sphereGeometry args={[1, 32, 24]} />
      </mesh>
      <fog attach="fog" args={[fogColor, lightMode ? 22 : meta.fogNear, lightMode ? 52 : meta.fogFar]} />

      {/* Dedicated Architectural Rim Lights illuminating 3D Clockwork Gears & Obelisks (keeps board glare-free!) */}
      <pointLight position={[-6.8, 3.6, -5.6]} intensity={lightMode ? 12 : 22} color="#ffd074" distance={16} decay={2} />
      <pointLight position={[7.2, 3.2, -5.4]} intensity={lightMode ? 10 : 18} color="#3ceaff" distance={16} decay={2} />
      <pointLight position={[0, -2.6, 0]} intensity={lightMode ? 8 : 14} color="#38e8ff" distance={13} decay={2} />
      <pointLight position={[0, 4.2, -10.5]} intensity={lightMode ? 10 : 16} color="#f5b84c" distance={18} decay={2} />

      {/* Volumetric God-Ray Light Shafts (subtle in dark mode, hidden in crisp daylight mode so sky stays clean) */}
      {!lightMode && (
        <>
          <mesh position={[-3.2, 6.2, -3.5]} rotation={[0.18, 0, -0.28]} material={godRayMats[0]}>
            <cylinderGeometry args={[0.7, 3.6, 15, 24, 1, true]} />
          </mesh>
          <mesh position={[3.6, 6.6, -4.0]} rotation={[0.14, 0, 0.24]} material={godRayMats[1]}>
            <cylinderGeometry args={[0.6, 3.2, 15, 24, 1, true]} />
          </mesh>
          <mesh position={[0.2, 7.2, -6.2]} rotation={[0.24, 0, 0.04]} material={godRayMats[2]}>
            <cylinderGeometry args={[0.9, 4.2, 16, 24, 1, true]} />
          </mesh>
        </>
      )}

      {/* 1. Under-Board Floating Clockwork Dais (giant illuminated gears + HDR cyan/gold arcane rings) */}
      <group position={[0, -0.58, 0]}>
        <mesh ref={daisGearTopRef} geometry={gearGeos.daisMain} rotation={[-Math.PI / 2, 0, 0]}>
          <meshPhysicalMaterial {...GEAR_GOLD_MAT} />
        </mesh>
        <mesh ref={daisGearBotRef} geometry={gearGeos.daisSub} position={[0, -0.48, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <meshPhysicalMaterial {...GEAR_BRONZE_OBSIDIAN_MAT} />
        </mesh>
        <group ref={daisRunesRef} position={[0, -0.22, 0]}>
          <mesh rotation={[-Math.PI / 2, 0, 0]}>
            <ringGeometry args={[6.95, 7.08, 72]} />
            <meshBasicMaterial color={HDR_CYAN} transparent opacity={0.68} side={THREE.DoubleSide} toneMapped={false} />
          </mesh>
          <mesh rotation={[-Math.PI / 2, 0, 0]}>
            <ringGeometry args={[7.55, 7.64, 72]} />
            <meshBasicMaterial color={HDR_GOLD} transparent opacity={0.58} side={THREE.DoubleSide} toneMapped={false} />
          </mesh>
          {Array.from({ length: 16 }).map((_, i) => {
            const a = (i / 16) * Math.PI * 2
            return (
              <mesh key={i} position={[Math.cos(a) * 7.3, 0, Math.sin(a) * 7.3]} rotation={[0, -a, 0]}>
                <boxGeometry args={[0.45, 0.04, 0.07]} />
                <meshBasicMaterial
                  color={i % 2 === 0 ? HDR_CYAN : HDR_GOLD}
                  transparent
                  opacity={0.78}
                  toneMapped={false}
                />
              </mesh>
            )
          })}
        </group>
      </group>

      {/* 2. Back-Left Meshed 3D Golden Clockwork Tower */}
      <group position={[-6.4, 2.2, -6.2]} rotation={[0.08, 0.54, 0]}>
        <mesh ref={wallGear1Ref} geometry={gearGeos.wallLarge} position={[0, 0, 0]}>
          <meshPhysicalMaterial {...GEAR_GOLD_MAT} />
        </mesh>
        <mesh ref={wallGear2Ref} geometry={gearGeos.wallMed} position={[4.05, 1.55, 0.16]}>
          <meshPhysicalMaterial {...GEAR_BRONZE_OBSIDIAN_MAT} />
        </mesh>
        <mesh ref={wallGear3Ref} geometry={gearGeos.wallSmall} position={[-3.0, 2.2, 0.24]}>
          <meshPhysicalMaterial {...GEAR_GOLD_MAT} />
        </mesh>
      </group>

      {/* 3. Back-Right Meshed Arcane Clockwork Tower */}
      <group position={[6.8, 1.8, -6.1]} rotation={[-0.06, -0.58, 0]}>
        <mesh ref={rightGear1Ref} geometry={gearGeos.wallLarge} position={[0, 0, 0]}>
          <meshPhysicalMaterial {...GEAR_BRONZE_OBSIDIAN_MAT} />
        </mesh>
        <mesh ref={rightGear2Ref} geometry={gearGeos.wallMed} position={[-3.95, 1.6, 0.16]}>
          <meshPhysicalMaterial {...GEAR_GOLD_MAT} />
        </mesh>
        <mesh ref={rightGear3Ref} geometry={gearGeos.wallSmall} position={[2.8, 2.15, 0.22]}>
          <meshPhysicalMaterial {...GEAR_GOLD_MAT} />
        </mesh>
      </group>

      {/* Grand Sanctuary Horizon Halo Arch behind the Boss side */}
      <group position={[0, 2.4, -10.8]}>
        <mesh rotation={[0, 0, 0]}>
          <torusGeometry args={[6.4, 0.12, 12, 84, Math.PI]} />
          <meshPhysicalMaterial {...GEAR_GOLD_MAT} />
        </mesh>
        <mesh rotation={[0, 0, 0]}>
          <torusGeometry args={[5.95, 0.045, 10, 72, Math.PI]} />
          <meshBasicMaterial color={HDR_CYAN} toneMapped={false} />
        </mesh>
      </group>

      {/* 4. Giant Counter-Rotating Celestial Astrolabe Rings (framing high behind the board, never crossing camera front!) */}
      <group position={[0, -0.3, -1.8]}>
        <group ref={astroOuterRef} rotation={[-0.32, 0, 0.06]}>
          <mesh rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[12.8, 0.085, 10, 96]} />
            <meshPhysicalMaterial {...GEAR_GOLD_MAT} />
          </mesh>
          <mesh position={[12.8, 0, 0]}>
            <octahedronGeometry args={[0.32, 0]} />
            <meshBasicMaterial color={HDR_CYAN} toneMapped={false} />
          </mesh>
          <mesh position={[-12.8, 0, 0]}>
            <octahedronGeometry args={[0.32, 0]} />
            <meshBasicMaterial color={HDR_GOLD} toneMapped={false} />
          </mesh>
        </group>

        <group ref={astroMidRef} rotation={[-0.28, 0.6, -0.1]}>
          <mesh rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[10.6, 0.055, 10, 84]} />
            <meshBasicMaterial color={HDR_CYAN} transparent opacity={0.52} toneMapped={false} />
          </mesh>
          <mesh position={[0, 0, 10.6]}>
            <sphereGeometry args={[0.24, 14, 14]} />
            <meshBasicMaterial color={HDR_CYAN} toneMapped={false} />
          </mesh>
        </group>

        <group ref={astroInnerRef} rotation={[-0.24, 0.2, -0.14]}>
          <mesh rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[8.6, 0.05, 10, 72]} />
            <meshPhysicalMaterial {...GEAR_GOLD_MAT} />
          </mesh>
        </group>
      </group>

      {/* 5. Floating Obsidian & Champagne-Gold Monolith Obelisks */}
      <group ref={obelisksGroupRef}>
        {obelisks.map((ob, idx) => (
          <group key={idx} position={ob.pos}>
            <mesh>
              <cylinderGeometry args={[0.38, 0.58, ob.h, 6]} />
              <meshStandardMaterial {...OBELISK_STONE_MAT} />
            </mesh>
            <mesh position={[0, ob.h * 0.34, 0]}>
              <cylinderGeometry args={[0.47, 0.47, 0.16, 6]} />
              <meshPhysicalMaterial {...GEAR_GOLD_MAT} />
            </mesh>
            <mesh position={[0, -ob.h * 0.12, 0]}>
              <cylinderGeometry args={[0.55, 0.55, 0.14, 6]} />
              <meshPhysicalMaterial {...GEAR_GOLD_MAT} />
            </mesh>
            {/* Glowing HDR cyan rune slit */}
            <mesh position={[0, ob.h * 0.12, 0.44]}>
              <boxGeometry args={[0.075, ob.h * 0.34, 0.04]} />
              <meshBasicMaterial color={HDR_CYAN} toneMapped={false} />
            </mesh>
          </group>
        ))}
      </group>

      {/* Hovering Rotating HDR Arcane Crystals Atop Each Obelisk */}
      <group ref={crystalsGroupRef}>
        {obelisks.map((ob, idx) => (
          <mesh key={idx} position={[ob.pos[0], ob.pos[1] + ob.h * 0.5 + 0.95, ob.pos[2]]}>
            <octahedronGeometry args={[0.28, 0]} />
            <meshBasicMaterial color={idx % 2 === 0 ? HDR_CYAN : HDR_GOLD} toneMapped={false} />
          </mesh>
        ))}
      </group>

      {/* 6. Rich Ascending Soft-Glow Golden & Cyan Particle Vortex */}
      <points ref={goldParticlesRef} geometry={particleData.gold.geo}>
        <pointsMaterial
          map={glowDotTex}
          color={lightMode ? '#d49a2a' : HDR_GOLD}
          size={lightMode ? 0.24 : 0.34}
          sizeAttenuation
          transparent
          opacity={lightMode ? 0.55 : 0.92}
          depthWrite={false}
          blending={lightMode ? THREE.NormalBlending : THREE.AdditiveBlending}
          toneMapped={lightMode}
        />
      </points>
      <points ref={cyanParticlesRef} geometry={particleData.cyan.geo}>
        <pointsMaterial
          map={glowDotTex}
          color={lightMode ? '#6346f5' : HDR_CYAN}
          size={lightMode ? 0.22 : 0.3}
          sizeAttenuation
          transparent
          opacity={lightMode ? 0.45 : 0.85}
          depthWrite={false}
          blending={lightMode ? THREE.NormalBlending : THREE.AdditiveBlending}
          toneMapped={lightMode}
        />
      </points>
    </group>
  )
}
