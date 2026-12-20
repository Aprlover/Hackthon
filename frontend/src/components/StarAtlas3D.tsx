import { Component, Suspense, type MutableRefObject, type ReactNode, useEffect, useMemo, useRef, useState } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { OrbitControls, useTexture } from '@react-three/drei'
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib'
import * as THREE from 'three'
import { RotateCcw } from 'lucide-react'
import { AXIOMVERSE_DOMAINS, type AxiomverseDomain } from '../data/axiomverseDomains'

interface Props {
  focusedWorldId: string
  onFocusWorld: (worldId: string) => void
  /** Per-world restoration percentage 0..100 (drives purified / restoring / eroded visual states & Black King fade) */
  restorationByWorld?: Record<string, number>
  /** Edge-to-edge full-bleed cosmic layout on mobile */
  fullBleed?: boolean
}

type IslandState = 'purified' | 'restoring' | 'eroded'

const CHAPTER_CN = ['一', '二', '三', '四', '五', '六', '七', '八', '九']

interface IslandSlot {
  pos: [number, number, number]
  size: number
  phase: number
  shortGlyph: string
}

// Portrait-optimized staggered 3D vertical constellation (balanced breathing room, zero overlap in 390px!)
const ISLAND_SLOTS: Record<string, IslandSlot> = {
  axiom: { pos: [0.0, 0.36, 0.58], size: 2.18, phase: 0.0, shortGlyph: '数学' },
  babel: { pos: [-1.22, 3.66, -1.75], size: 1.52, phase: 4.1, shortGlyph: '英语' },
  chronos: { pos: [1.28, 3.56, -1.8], size: 1.52, phase: 4.9, shortGlyph: '历史' },
  entropy: { pos: [-1.82, 1.74, -0.45], size: 1.62, phase: 0.9, shortGlyph: '物理' },
  cybermatrix: { pos: [1.86, 1.66, -0.52], size: 1.6, phase: 1.7, shortGlyph: '编程' },
  elementia: { pos: [-1.78, -1.04, 0.18], size: 1.58, phase: 2.5, shortGlyph: '化学' },
  ark: { pos: [1.82, -1.08, 0.25], size: 1.58, phase: 3.3, shortGlyph: '建筑' },
  eden: { pos: [-1.14, -2.60, -1.35], size: 1.52, phase: 5.5, shortGlyph: '生物' },
  terra: { pos: [1.2, -2.54, -1.42], size: 1.52, phase: 6.2, shortGlyph: '地理' },
}

const ISLAND_TEXTURE_URLS = AXIOMVERSE_DOMAINS.map((d) => `/assets/islands/${d.worldId}.webp`)

const OVERVIEW_CAM = new THREE.Vector3(0, -0.92, 12.75)
const OVERVIEW_TARGET = new THREE.Vector3(0, -1.16, -0.35)

function getIslandState(domain: AxiomverseDomain, pct: number): IslandState {
  if (pct >= 100) return 'purified'
  if (domain.status === 'playable' || domain.status === 'lab' || pct > 0) return 'restoring'
  return 'eroded'
}

/** Deterministic hash helper so star positions are stable across re-renders */
function seeded(i: number, salt: number): number {
  const x = Math.sin(i * 127.1 + salt * 311.7) * 43758.5453123
  return x - Math.floor(x)
}

class CanvasErrorBoundary extends Component<{ children: ReactNode; fallback: ReactNode }, { hasError: boolean }> {
  state = { hasError: false }
  static getDerivedStateFromError() {
    return { hasError: true }
  }
  render() {
    return this.state.hasError ? this.props.fallback : this.props.children
  }
}

/**
 * True 360° Spherical Deep-Space Star SkyDome (BackSide sphere).
 * Uses 3D unit direction `normalize(vDir)` — rotates seamlessly in true 3D with the camera.
 * Keeps obsidian midnight-navy tones + whisper-soft astronomical Milky Way dust so the 9 AI islands pop cleanly.
 */
function DeepSpaceSkyDome() {
  const matRef = useRef<THREE.ShaderMaterial>(null)
  const uniforms = useMemo(
    () => ({
      uTime: { value: 0 },
    }),
    [],
  )

  useFrame((_, delta) => {
    if (matRef.current) {
      matRef.current.uniforms.uTime.value += delta * 0.06
    }
  })

  return (
    <mesh renderOrder={0}>
      <sphereGeometry args={[48, 48, 32]} />
      <shaderMaterial
        ref={matRef}
        side={THREE.BackSide}
        depthWrite={false}
        uniforms={uniforms}
        vertexShader={`
          varying vec3 vDir;
          void main() {
            vDir = position;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `}
        fragmentShader={`
          varying vec3 vDir;
          uniform float uTime;

          float hash31(vec3 p) {
            p = fract(p * 0.1031);
            p += dot(p, p.yzx + 33.33);
            return fract((p.x + p.y) * p.z);
          }

          float noise3(vec3 p) {
            vec3 i = floor(p);
            vec3 f = fract(p);
            f = f * f * (3.0 - 2.0 * f);
            float n000 = hash31(i + vec3(0.0, 0.0, 0.0));
            float n100 = hash31(i + vec3(1.0, 0.0, 0.0));
            float n010 = hash31(i + vec3(0.0, 1.0, 0.0));
            float n110 = hash31(i + vec3(1.0, 1.0, 0.0));
            float n001 = hash31(i + vec3(0.0, 0.0, 1.0));
            float n101 = hash31(i + vec3(1.0, 0.0, 1.0));
            float n011 = hash31(i + vec3(0.0, 1.0, 1.0));
            float n111 = hash31(i + vec3(1.0, 1.0, 1.0));
            float nx00 = mix(n000, n100, f.x);
            float nx10 = mix(n010, n110, f.x);
            float nx01 = mix(n001, n101, f.x);
            float nx11 = mix(n011, n111, f.x);
            return mix(mix(nx00, nx10, f.y), mix(nx01, nx11, f.y), f.z);
          }

          float fbm3(vec3 p) {
            float v = 0.0;
            float a = 0.5;
            for (int i = 0; i < 4; i++) {
              v += a * noise3(p);
              p = p * 2.08 + vec3(1.3, 4.7, 2.9);
              a *= 0.5;
            }
            return v;
          }

          void main() {
            vec3 d = normalize(vDir);

            // Pitch-deep obsidian midnight sky gradient
            vec3 zenith = vec3(0.008, 0.014, 0.036);
            vec3 horizon = vec3(0.018, 0.030, 0.072);
            vec3 col = mix(zenith, horizon, smoothstep(-0.6, 0.55, -d.y) * 0.55);

            // Whisper-soft tilted 3D Milky Way galactic plane (subtle, restrained luminance)
            vec3 galNormal = normalize(vec3(0.46, 0.78, -0.42));
            float galDist = abs(dot(d, galNormal));
            float band = exp(-pow(galDist * 4.4, 2.0));
            float coreBand = exp(-pow(galDist * 9.5, 2.0));

            vec3 sp = d * 3.8 + vec3(uTime * 0.12, -uTime * 0.05, 0.0);
            float dust = fbm3(sp);
            float rift = fbm3(d * 8.5 + vec3(2.4, 1.1, 5.2));
            float darkLane = smoothstep(0.42, 0.72, rift) * coreBand;

            vec3 milkyBlue = vec3(0.045, 0.088, 0.195);
            vec3 milkySilver = vec3(0.105, 0.140, 0.235);
            vec3 subtleGold = vec3(0.145, 0.125, 0.175);

            col += milkyBlue * band * smoothstep(0.28, 0.80, dust) * 0.82;
            col += milkySilver * coreBand * smoothstep(0.36, 0.84, dust) * 0.62;
            col += subtleGold * coreBand * smoothstep(0.55, 0.90, dust * (1.0 - darkLane)) * 0.36;
            // Subtle astronomical dark dust lane splitting the Milky Way core
            col *= (1.0 - darkLane * 0.36);

            // Ultra-fine circular deep-space micro-star powder (smooth radial pinpoint, zero square voxels!)
            vec3 grid = d * 185.0;
            vec3 cell = floor(grid);
            vec3 local = fract(grid) - 0.5;
            float h = hash31(cell);
            if (h > 0.988) {
              float dist = length(local);
              float dotShape = smoothstep(0.26, 0.03, dist);
              float tw = 0.65 + 0.35 * sin(uTime * 18.0 + h * 900.0);
              float intensity = smoothstep(0.988, 0.9995, h) * dotShape * tw * (0.55 + 0.85 * band);
              vec3 starTint = mix(vec3(0.75, 0.88, 1.0), vec3(1.0, 0.93, 0.80), fract(h * 73.1));
              col += starTint * intensity * 0.95;
            }

            gl_FragColor = vec4(col, 1.0);
          }
        `}
      />
    </mesh>
  )
}

/**
 * Crisp 3D Astronomical Starfield Shader (Far 360° Celestial Shell + Mid/Foreground 3D Parallax Dust).
 * Renders pinpoint astronomical stars (no blurry giant snowballs) with organic per-star blackbody tint & twinkle.
 */
function AstronomicalStarLayer({
  count,
  mode,
  renderOrder,
}: {
  count: number
  mode: 'far-sphere' | 'back-volume' | 'front-volume'
  renderOrder: number
}) {
  const matRef = useRef<THREE.ShaderMaterial>(null)
  const pointsRef = useRef<THREE.Points>(null)

  const { geometry, uniforms } = useMemo(() => {
    const positions = new Float32Array(count * 3)
    const colors = new Float32Array(count * 3)
    const sizes = new Float32Array(count)
    const phases = new Float32Array(count)

    // True astronomical blackbody star colors (O/B blue-white, A pure white, F/G soft ivory, K champagne gold)
    const palette = [
      new THREE.Color('#cce4ff'),
      new THREE.Color('#f4f8ff'),
      new THREE.Color('#ffffff'),
      new THREE.Color('#dbeafe'),
      new THREE.Color('#fef3c7'),
      new THREE.Color('#93c5fd'),
      new THREE.Color('#fde6b4'),
    ]

    for (let i = 0; i < count; i++) {
      const u = seeded(i, 1.3 + renderOrder)
      const v = seeded(i, 2.7 + renderOrder)
      const w = seeded(i, 4.1 + renderOrder)
      const s = seeded(i, 6.9 + renderOrder)

      if (mode === 'far-sphere') {
        // Concentrate 42% of stars slightly along the tilted galactic plane for authentic night-sky richness
        const theta = u * Math.PI * 2.0
        const useBand = s < 0.42
        const phi = useBand
          ? Math.PI * 0.5 + (v - 0.5) * 0.52
          : Math.acos(2.0 * v - 1.0)
        const r = 20.0 + w * 22.0
        let x = r * Math.sin(phi) * Math.cos(theta)
        let y = r * Math.cos(phi)
        let z = r * Math.sin(phi) * Math.sin(theta)
        if (useBand) {
          // Tilt band to match DeepSpaceSkyDome galactic plane
          const ty = y * 0.78 - x * 0.46
          const tx = x * 0.88 + y * 0.42
          x = tx
          y = ty
        }
        positions[i * 3] = x
        positions[i * 3 + 1] = y
        positions[i * 3 + 2] = z
        // Crisp astronomical magnitude distribution (mostly tiny pinpoints, rare bright stars)
        const mag = Math.pow(seeded(i, 9.2), 3.4)
        sizes[i] = 4.2 + mag * 14.5
      } else if (mode === 'back-volume') {
        // 3D stardust behind and around the rear islands
        positions[i * 3] = (u - 0.5) * 16.5
        positions[i * 3 + 1] = (v - 0.5) * 15.0
        positions[i * 3 + 2] = -9.5 + w * 7.2
        sizes[i] = 3.2 + Math.pow(s, 2.4) * 9.0
      } else {
        // Foreground 3D parallax stardust drifting IN FRONT of the 9 islands!
        positions[i * 3] = (u - 0.5) * 9.8
        positions[i * 3 + 1] = (v - 0.5) * 10.4
        positions[i * 3 + 2] = 1.15 + w * 4.85
        sizes[i] = 2.6 + Math.pow(s, 2.2) * 6.5
      }

      const col = palette[Math.floor(seeded(i, 11.7) * palette.length)]
      colors[i * 3] = col.r
      colors[i * 3 + 1] = col.g
      colors[i * 3 + 2] = col.b
      phases[i] = seeded(i, 15.3) * Math.PI * 2.0
    }

    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(positions, 3))
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3))
    g.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1))
    g.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1))

    return {
      geometry: g,
      uniforms: {
        uTime: { value: 0 },
        uOpacity: { value: mode === 'front-volume' ? 0.62 : 0.94 },
        uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
      },
    }
  }, [count, mode, renderOrder])

  useFrame((_, delta) => {
    if (matRef.current) {
      matRef.current.uniforms.uTime.value += delta
    }
    if (pointsRef.current) {
      if (mode === 'far-sphere') {
        pointsRef.current.rotation.y += delta * 0.0045
      } else if (mode === 'front-volume') {
        pointsRef.current.rotation.z += delta * 0.008
        pointsRef.current.position.y = Math.sin(performance.now() * 0.00025) * 0.16
      } else {
        pointsRef.current.rotation.z -= delta * 0.004
      }
    }
  })

  return (
    <points ref={pointsRef} geometry={geometry} renderOrder={renderOrder}>
      <shaderMaterial
        ref={matRef}
        transparent
        depthWrite={false}
        blending={THREE.AdditiveBlending}
        vertexColors
        uniforms={uniforms}
        vertexShader={`
          attribute float aSize;
          attribute float aPhase;
          varying vec3 vColor;
          varying float vTwinkle;
          uniform float uTime;
          uniform float uPixelRatio;

          void main() {
            vColor = color;
            float speed = 1.1 + fract(aPhase * 1.73) * 1.9;
            vTwinkle = 0.58 + 0.42 * sin(uTime * speed + aPhase);
            vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
            gl_PointSize = clamp(aSize * uPixelRatio * (11.5 / max(-mvPosition.z, 1.5)), 1.4, 22.0);
            gl_Position = projectionMatrix * mvPosition;
          }
        `}
        fragmentShader={`
          varying vec3 vColor;
          varying float vTwinkle;
          uniform float uOpacity;

          void main() {
            vec2 p = gl_PointCoord - 0.5;
            float d2 = dot(p, p);
            if (d2 > 0.25) discard;
            // Razor-crisp pinpoint core + tight astronomical halo
            float core = exp(-d2 * 44.0);
            float halo = exp(-d2 * 11.0) * 0.34;
            float alpha = clamp((core + halo) * vTwinkle * uOpacity, 0.0, 1.0);
            vec3 finalCol = mix(vColor, vec3(1.0), core * 0.65);
            gl_FragColor = vec4(finalCol, alpha);
          }
        `}
      />
    </points>
  )
}

/** Honkai: Star Rail signature 4-point diamond diffraction sparkle stars in deep space */
function HeroDiamondSparkleStars() {
  const matRef = useRef<THREE.ShaderMaterial>(null)

  const { geometry, uniforms } = useMemo(() => {
    const count = 46
    const positions = new Float32Array(count * 3)
    const colors = new Float32Array(count * 3)
    const sizes = new Float32Array(count)
    const phases = new Float32Array(count)
    const palette = [
      new THREE.Color('#e0f2fe'),
      new THREE.Color('#fef08a'),
      new THREE.Color('#bfdbfe'),
      new THREE.Color('#ffffff'),
    ]

    for (let i = 0; i < count; i++) {
      const theta = seeded(i, 21.4) * Math.PI * 2.0
      const phi = Math.acos(2.0 * seeded(i, 22.9) - 1.0)
      const r = 17.5 + seeded(i, 24.1) * 14.0
      positions[i * 3] = r * Math.sin(phi) * Math.cos(theta)
      positions[i * 3 + 1] = r * Math.cos(phi)
      positions[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta)
      const col = palette[i % palette.length]
      colors[i * 3] = col.r
      colors[i * 3 + 1] = col.g
      colors[i * 3 + 2] = col.b
      sizes[i] = 24.0 + seeded(i, 27.3) * 20.0
      phases[i] = seeded(i, 29.8) * Math.PI * 2.0
    }

    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(positions, 3))
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3))
    g.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1))
    g.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1))

    return {
      geometry: g,
      uniforms: {
        uTime: { value: 0 },
        uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
      },
    }
  }, [])

  useFrame((_, delta) => {
    if (matRef.current) {
      matRef.current.uniforms.uTime.value += delta
    }
  })

  return (
    <points geometry={geometry} renderOrder={1}>
      <shaderMaterial
        ref={matRef}
        transparent
        depthWrite={false}
        blending={THREE.AdditiveBlending}
        vertexColors
        uniforms={uniforms}
        vertexShader={`
          attribute float aSize;
          attribute float aPhase;
          varying vec3 vColor;
          varying float vPulse;
          uniform float uTime;
          uniform float uPixelRatio;

          void main() {
            vColor = color;
            vPulse = 0.45 + 0.55 * pow(0.5 + 0.5 * sin(uTime * 1.45 + aPhase), 2.0);
            vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
            gl_PointSize = clamp(aSize * uPixelRatio * (12.0 / max(-mvPosition.z, 2.0)), 8.0, 38.0);
            gl_Position = projectionMatrix * mvPosition;
          }
        `}
        fragmentShader={`
          varying vec3 vColor;
          varying float vPulse;

          void main() {
            vec2 p = (gl_PointCoord - 0.5) * 2.0;
            float r = length(p);
            if (r > 1.0) discard;
            // Crisp 4-point celestial cross diffraction spikes + radiant center
            float spikeH = exp(-abs(p.y) * 18.0) * exp(-abs(p.x) * 3.4);
            float spikeV = exp(-abs(p.x) * 18.0) * exp(-abs(p.y) * 3.4);
            float core = exp(-r * r * 26.0);
            float alpha = clamp((core * 1.15 + (spikeH + spikeV) * 0.72) * vPulse, 0.0, 1.0);
            vec3 finalCol = mix(vColor, vec3(1.0), clamp(core + 0.35, 0.0, 1.0));
            gl_FragColor = vec4(finalCol, alpha);
          }
        `}
      />
    </points>
  )
}

/** Graceful occasional shooting stars streaking across the far 3D night sky */
function ShootingStars() {
  const streaks = useMemo(
    () => [
      {
        start: new THREE.Vector3(-8.5, 6.2, -14.5),
        dir: new THREE.Vector3(1.0, -0.58, 0.12).normalize(),
        speed: 14.0,
        period: 8.5,
        offset: 1.4,
        len: 2.8,
      },
      {
        start: new THREE.Vector3(7.2, 5.4, -17.0),
        dir: new THREE.Vector3(-1.0, -0.46, 0.08).normalize(),
        speed: 15.5,
        period: 11.2,
        offset: 5.8,
        len: 3.2,
      },
      {
        start: new THREE.Vector3(-5.8, -1.8, -15.5),
        dir: new THREE.Vector3(1.0, -0.35, -0.1).normalize(),
        speed: 13.0,
        period: 13.6,
        offset: 9.2,
        len: 2.5,
      },
    ],
    [],
  )

  const meshRefs = useRef<(THREE.Mesh | null)[]>([])
  const matRefs = useRef<(THREE.ShaderMaterial | null)[]>([])

  useFrame((state) => {
    const t = state.clock.elapsedTime
    for (let i = 0; i < streaks.length; i++) {
      const s = streaks[i]
      const mesh = meshRefs.current[i]
      const mat = matRefs.current[i]
      if (!mesh || !mat) continue

      const localT = (t + s.offset) % s.period
      const duration = 0.95
      if (localT < duration) {
        mesh.visible = true
        const p = localT / duration
        const pos = s.start.clone().addScaledVector(s.dir, localT * s.speed)
        mesh.position.copy(pos)
        // Orient strip along flight direction
        const angle = Math.atan2(s.dir.y, s.dir.x)
        mesh.rotation.set(0, 0, angle)
        const fade = Math.sin(p * Math.PI)
        mat.uniforms.uOpacity.value = fade * 0.85
      } else {
        mesh.visible = false
      }
    }
  })

  return (
    <group>
      {streaks.map((s, i) => (
        <mesh
          key={i}
          ref={(el) => {
            meshRefs.current[i] = el
          }}
          visible={false}
          renderOrder={1}
        >
          <planeGeometry args={[s.len, 0.045]} />
          <shaderMaterial
            ref={(el) => {
              matRefs.current[i] = el
            }}
            transparent
            depthWrite={false}
            blending={THREE.AdditiveBlending}
            uniforms={{ uOpacity: { value: 0 } }}
            vertexShader={`
              varying vec2 vUv;
              void main() {
                vUv = uv;
                gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
              }
            `}
            fragmentShader={`
              varying vec2 vUv;
              uniform float uOpacity;
              void main() {
                // Bright head at vUv.x = 1.0, razor-tapered tail fading to 0.0
                float along = pow(vUv.x, 2.4);
                float across = exp(-pow((vUv.y - 0.5) * 4.8, 2.0));
                float a = along * across * uOpacity;
                vec3 col = mix(vec3(0.45, 0.78, 1.0), vec3(1.0, 0.98, 0.95), pow(vUv.x, 3.0));
                gl_FragColor = vec4(col, a);
              }
            `}
          />
        </mesh>
      ))}
    </group>
  )
}

/** Fine 3D Constellation Star-Tracks with gently gliding starlight pulse beads */
function ConstellationStarTracks({ focusedWorldId }: { focusedWorldId: string }) {
  const center = ISLAND_SLOTS.axiom.pos
  const pulseRef = useRef<THREE.Points>(null)

  const tracks = useMemo(() => {
    return AXIOMVERSE_DOMAINS.filter((d) => d.worldId !== 'axiom').map((d, idx) => {
      const end = ISLAND_SLOTS[d.worldId].pos
      const p0 = new THREE.Vector3(...center)
      const p2 = new THREE.Vector3(...end)
      const mid = p0.clone().lerp(p2, 0.5)
      mid.z += 0.28
      mid.y += 0.24
      const curve = new THREE.QuadraticBezierCurve3(p0, mid, p2)
      const geom = new THREE.TubeGeometry(curve, 32, 0.0085, 6, false)
      return { worldId: d.worldId, accent: d.accent, geom, curve, phase: idx * 0.13 }
    })
  }, [center])

  // 2 gliding light pulses per star-track (16 pulses total)
  const pulseGeo = useMemo(() => {
    const count = tracks.length * 2
    const positions = new Float32Array(count * 3)
    const colors = new Float32Array(count * 3)
    tracks.forEach((tr, i) => {
      const col = new THREE.Color(tr.accent).lerp(new THREE.Color('#ffffff'), 0.45)
      for (let k = 0; k < 2; k++) {
        const idx = i * 2 + k
        colors[idx * 3] = col.r
        colors[idx * 3 + 1] = col.g
        colors[idx * 3 + 2] = col.b
      }
    })
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(positions, 3))
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3))
    return g
  }, [tracks])

  const tmpVec = useMemo(() => new THREE.Vector3(), [])

  useFrame((state) => {
    if (!pulseRef.current) return
    const posAttr = pulseRef.current.geometry.getAttribute('position') as THREE.BufferAttribute
    const t = state.clock.elapsedTime
    tracks.forEach((tr, i) => {
      for (let k = 0; k < 2; k++) {
        const u = (t * 0.14 + tr.phase + k * 0.5) % 1
        tr.curve.getPoint(u, tmpVec)
        posAttr.setXYZ(i * 2 + k, tmpVec.x, tmpVec.y, tmpVec.z)
      }
    })
    posAttr.needsUpdate = true
  })

  return (
    <group>
      {tracks.map((a) => {
        const active = focusedWorldId === a.worldId || focusedWorldId === 'axiom'
        return (
          <mesh key={a.worldId} geometry={a.geom} renderOrder={2}>
            <meshBasicMaterial
              color={active ? a.accent : '#6d88be'}
              transparent
              opacity={active ? 0.42 : 0.13}
              blending={THREE.AdditiveBlending}
              depthWrite={false}
            />
          </mesh>
        )
      })}
      <points ref={pulseRef} geometry={pulseGeo} renderOrder={3}>
        <shaderMaterial
          transparent
          depthWrite={false}
          blending={THREE.AdditiveBlending}
          vertexColors
          vertexShader={`
            varying vec3 vColor;
            void main() {
              vColor = color;
              vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
              gl_PointSize = clamp(95.0 / max(-mvPos.z, 1.5), 4.0, 14.0);
              gl_Position = projectionMatrix * mvPos;
            }
          `}
          fragmentShader={`
            varying vec3 vColor;
            void main() {
              vec2 p = gl_PointCoord - 0.5;
              float d2 = dot(p, p);
              if (d2 > 0.25) discard;
              float a = exp(-d2 * 22.0) * 0.9;
              gl_FragColor = vec4(mix(vColor, vec3(1.0), 0.45), a);
            }
          `}
        />
      </points>
    </group>
  )
}

/** True 3D Tilted Planetary Orbital Ring that anchors ONLY the focused island in 3D space */
function FocusedOrbitalAnchor({
  radius,
  accent,
  renderOrder,
}: {
  radius: number
  accent: string
  renderOrder: number
}) {
  const outerRingRef = useRef<THREE.Group>(null)
  const innerRingRef = useRef<THREE.Mesh>(null)

  useFrame((_, delta) => {
    if (outerRingRef.current) outerRingRef.current.rotation.z += delta * 0.42
    if (innerRingRef.current) innerRingRef.current.rotation.z -= delta * 0.65
  })

  return (
    <group position={[0, -radius * 0.34, -0.05]} rotation={[1.22, 0.14, -0.08]}>
      {/* Outer whisper-thin 3D celestial ring + orbiting starlet */}
      <group ref={outerRingRef}>
        <mesh renderOrder={renderOrder}>
          <torusGeometry args={[radius * 0.62, 0.011, 8, 72]} />
          <meshBasicMaterial
            color={accent}
            transparent
            opacity={0.72}
            blending={THREE.AdditiveBlending}
            depthWrite={false}
          />
        </mesh>
        <mesh position={[radius * 0.62, 0, 0]} renderOrder={renderOrder + 1}>
          <sphereGeometry args={[0.042, 10, 10]} />
          <meshBasicMaterial color="#ffffff" transparent opacity={0.95} depthWrite={false} />
        </mesh>
      </group>
      {/* Secondary fine silver-gold counter-orbit */}
      <mesh ref={innerRingRef} rotation={[0.16, -0.18, 0]} renderOrder={renderOrder}>
        <torusGeometry args={[radius * 0.47, 0.007, 8, 64]} />
        <meshBasicMaterial
          color="#e2e8f0"
          transparent
          opacity={0.34}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
        />
      </mesh>
    </group>
  )
}

/**
 * Distant Obsidian Black King Silhouette looming behind the constellation.
 * Breathes slowly with crimson fissures and fades out as the student restores more realms.
 */
function DistantBlackKingSilhouette({ overallPct }: { overallPct: number }) {
  const matRef = useRef<THREE.ShaderMaterial>(null)
  const uniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uIntensity: { value: Math.max(0.16, 0.62 - overallPct * 0.0046) },
    }),
    [],
  )

  useEffect(() => {
    if (matRef.current) {
      matRef.current.uniforms.uIntensity.value = Math.max(0.16, 0.62 - overallPct * 0.0046)
    }
  }, [overallPct])

  useFrame((_, delta) => {
    if (matRef.current) {
      matRef.current.uniforms.uTime.value += delta
    }
  })

  return (
    <mesh position={[0, 1.35, -13.5]} renderOrder={2}>
      <planeGeometry args={[10.5, 14.5]} />
      <shaderMaterial
        ref={matRef}
        transparent
        depthWrite={false}
        uniforms={uniforms}
        vertexShader={`
          varying vec2 vUv;
          void main() {
            vUv = uv;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `}
        fragmentShader={`
          varying vec2 vUv;
          uniform float uTime;
          uniform float uIntensity;

          float sdBox(vec2 p, vec2 b) {
            vec2 d = abs(p) - b;
            return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0);
          }

          void main() {
            vec2 p = vUv * 2.0 - 1.0;
            p.x *= 0.78;
            float breathe = sin(uTime * 1.05) * 0.015;
            p.y += breathe;

            // Monumental Gothic Chess King Silhouette SDF
            float crossV = sdBox(p - vec2(0.0, 0.72), vec2(0.022, 0.11));
            float crossH = sdBox(p - vec2(0.0, 0.75), vec2(0.072, 0.020));
            float crownBase = sdBox(p - vec2(0.0, 0.50), vec2(0.17 + max(0.0, p.y - 0.42) * 0.42, 0.11));
            float spikeL = sdBox(p - vec2(-0.18, 0.60), vec2(0.026, 0.06));
            float spikeR = sdBox(p - vec2(0.18, 0.60), vec2(0.026, 0.06));
            float collar = sdBox(p - vec2(0.0, 0.34), vec2(0.21, 0.032));
            float torsoW = mix(0.32, 0.14, clamp((p.y + 0.55) / 0.88, 0.0, 1.0));
            float torso = sdBox(p - vec2(0.0, -0.10), vec2(torsoW, 0.44));

            float d = min(min(min(crossV, crossH), min(crownBase, min(spikeL, spikeR))), min(collar, torso));

            float body = smoothstep(0.025, -0.015, d);
            float rim = exp(-abs(d) * 18.0) * smoothstep(-0.62, 0.55, p.y);
            float outerAura = exp(-max(d, 0.0) * 4.5) * smoothstep(-0.65, 0.4, p.y);

            float eyeL = exp(-length((p - vec2(-0.07, 0.47)) * vec2(12.0, 26.0)) * 2.5);
            float eyeR = exp(-length((p - vec2(0.07, 0.47)) * vec2(12.0, 26.0)) * 2.5);
            float crack = exp(-abs(p.x - sin(p.y * 12.0) * 0.025) * 65.0) * body * smoothstep(-0.4, 0.32, p.y);

            float pulse = 0.78 + 0.22 * sin(uTime * 1.7);
            float bottomFade = smoothstep(-0.62, -0.08, p.y);

            vec3 col = vec3(0.015, 0.018, 0.032) * body;
            vec3 crimson = vec3(1.0, 0.30, 0.24);
            col += crimson * (rim * 0.42 + outerAura * 0.18 + (eyeL + eyeR) * 1.15 + crack * 0.55) * pulse;

            float alpha = clamp((body * 0.56 + rim * 0.42 + outerAura * 0.22) * bottomFade * uIntensity, 0.0, 0.78);
            if (alpha < 0.004) discard;
            gl_FragColor = vec4(col, alpha);
          }
        `}
      />
    </mesh>
  )
}

/** Subtle crimson erosion mist halo behind corrupted domains */
function ErodedMistAura({ radius, renderOrder }: { radius: number; renderOrder: number }) {
  const matRef = useRef<THREE.ShaderMaterial>(null)
  const uniforms = useMemo(() => ({ uTime: { value: 0 } }), [])
  useFrame((_, delta) => {
    if (matRef.current) matRef.current.uniforms.uTime.value += delta
  })
  return (
    <mesh position={[0, 0, -0.04]} renderOrder={renderOrder}>
      <planeGeometry args={[radius * 1.38, radius * 1.38]} />
      <shaderMaterial
        ref={matRef}
        transparent
        depthWrite={false}
        blending={THREE.AdditiveBlending}
        uniforms={uniforms}
        vertexShader={`
          varying vec2 vUv;
          void main() {
            vUv = uv;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `}
        fragmentShader={`
          varying vec2 vUv;
          uniform float uTime;
          void main() {
            vec2 p = vUv * 2.0 - 1.0;
            float r = length(p);
            float ang = atan(p.y, p.x);
            float ring = smoothstep(0.95, 0.42, r) * smoothstep(0.18, 0.52, r);
            float wisps = 0.65 + 0.35 * sin(ang * 5.0 + uTime * 1.4) * cos(r * 6.0 - uTime * 0.9);
            float flicker = 0.72 + 0.28 * sin(uTime * 2.3);
            float a = ring * wisps * flicker * 0.22;
            if (a < 0.004) discard;
            gl_FragColor = vec4(1.0, 0.28, 0.22, a);
          }
        `}
      />
    </mesh>
  )
}

/** Single 2.5D Transparent Concept-Art Floating Island + World State + Focused 3D Orbital Anchor */
function ParallaxIslandNode({
  domain,
  slot,
  tex,
  isFocused,
  islandState,
  beaconElMap,
  onSelect,
}: {
  domain: AxiomverseDomain
  slot: IslandSlot
  tex: THREE.Texture
  isFocused: boolean
  islandState: IslandState
  beaconElMap: MutableRefObject<Record<string, HTMLButtonElement | null>>
  onSelect: () => void
}) {
  const groupRef = useRef<THREE.Group>(null)
  const billboardRef = useRef<THREE.Group>(null)
  const downPos = useRef<{ x: number; y: number } | null>(null)
  const projVec = useMemo(() => new THREE.Vector3(), [])

  useMemo(() => {
    tex.colorSpace = THREE.SRGBColorSpace
    tex.anisotropy = 4
  }, [tex])

  // Strict back-to-front renderOrder based on Z depth so Unmult glows blend over stars cleanly
  const islandOrder = 10 + Math.round((slot.pos[2] + 3.0) * 8)
  const drawScale = isFocused ? slot.size * 1.12 : slot.size
  const tintColor =
    islandState === 'eroded' ? (isFocused ? '#bac4d8' : '#73809a') : '#ffffff'
  const orbitAccent =
    islandState === 'purified' ? '#e6c36a' : islandState === 'eroded' ? '#ff5a4e' : domain.accent

  useFrame((state) => {
    const t = state.clock.elapsedTime
    const bobY = slot.pos[1] + Math.sin(t * 1.1 + slot.phase) * 0.09
    if (groupRef.current) {
      groupRef.current.position.y = bobY
    }
    if (billboardRef.current) {
      billboardRef.current.quaternion.copy(state.camera.quaternion)
    }
    // Project 3D beacon anchor directly to 2D canvas pixels -> 0 React portals, 0 removeChild errors, 9/9 guaranteed!
    const btn = beaconElMap.current[domain.worldId]
    if (btn) {
      projVec.set(slot.pos[0], bobY - drawScale * 0.46, slot.pos[2] + 0.12)
      projVec.project(state.camera)
      const inView = projVec.z >= -1 && projVec.z <= 1
      const x = (projVec.x * 0.5 + 0.5) * state.size.width
      const y = (-projVec.y * 0.5 + 0.5) * state.size.height
      btn.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) translate(-50%, -50%)`
      btn.style.opacity = inView ? '1' : '0'
      btn.style.pointerEvents = inView ? 'auto' : 'none'
    }
  })

  return (
    <group ref={groupRef} position={slot.pos}>
      {/* True 3D tilted orbital ring in world space: always on purified realms (gold) or currently focused island */}
      {(isFocused || islandState === 'purified') && (
        <FocusedOrbitalAnchor radius={drawScale} accent={orbitAccent} renderOrder={islandOrder - 1} />
      )}

      <group
        ref={billboardRef}
        onPointerDown={(e) => {
          e.stopPropagation()
          downPos.current = { x: e.clientX, y: e.clientY }
        }}
        onPointerUp={(e) => {
          e.stopPropagation()
          if (!downPos.current) return
          const dist = Math.hypot(e.clientX - downPos.current.x, e.clientY - downPos.current.y)
          downPos.current = null
          if (dist < 8) onSelect()
        }}
      >
        {islandState === 'eroded' && <ErodedMistAura radius={drawScale} renderOrder={islandOrder - 1} />}
        {/* Clean High-Craft Transparent 2.5D Island Artwork */}
        <mesh position={[0, 0, 0.02]} renderOrder={islandOrder}>
          <planeGeometry args={[drawScale, drawScale]} />
          <meshBasicMaterial
            map={tex}
            color={tintColor}
            transparent
            depthWrite={false}
            toneMapped={false}
          />
        </mesh>
      </group>
    </group>
  )
}

/**
 * Enhanced Cinematic 3D Parallax Camera Rig:
 * - Smooth curved dive with stereoscopic yaw/pitch offset when focusing a domain
 * - Subtle autonomous cosmic breathing drift when idle (brings 3D foreground/background starfield alive!)
 * - Optional mobile deviceorientation gyroscope micro-parallax (safely clamped & damped)
 */
function CinematicParallaxCameraRig({
  focusedWorldId,
  resetNonce,
}: {
  focusedWorldId: string
  resetNonce: number
}) {
  const controlsRef = useRef<OrbitControlsImpl | null>(null)
  const { camera } = useThree()
  const basePos = useRef(OVERVIEW_CAM.clone())
  const baseTarget = useRef(OVERVIEW_TARGET.clone())
  const animating = useRef(false)
  const userInteracting = useRef(false)
  const idleDriftEnabled = useRef(true)
  const lastKey = useRef(`${focusedWorldId}-${resetNonce}`)
  const gyroRef = useRef({ x: 0, y: 0 })

  // Listen to subtle mobile gyroscope tilt when supported (no intrusive permission popup)
  useEffect(() => {
    const onOrient = (e: DeviceOrientationEvent) => {
      if (e.gamma == null || e.beta == null) return
      const nx = Math.max(-1, Math.min(1, e.gamma / 30))
      const ny = Math.max(-1, Math.min(1, (e.beta - 45) / 30))
      gyroRef.current.x = nx
      gyroRef.current.y = ny
    }
    window.addEventListener('deviceorientation', onOrient, true)
    return () => window.removeEventListener('deviceorientation', onOrient, true)
  }, [])

  const curKey = `${focusedWorldId}-${resetNonce}`
  if (curKey !== lastKey.current) {
    lastKey.current = curKey
    idleDriftEnabled.current = true
    if (focusedWorldId === '__overview__') {
      basePos.current.copy(OVERVIEW_CAM)
      baseTarget.current.copy(OVERVIEW_TARGET)
      animating.current = true
    } else {
      const slot = ISLAND_SLOTS[focusedWorldId] || ISLAND_SLOTS.axiom
      // Frame focused island slightly higher so the bottom Codex drawer never overlaps it
      const target = new THREE.Vector3(slot.pos[0], slot.pos[1] - 0.52, slot.pos[2])
      // Cinematic 3/4 establishing offset: stronger horizontal parallax + elevated downward pitch
      const sideSign = slot.pos[0] >= 0 ? 1 : -1
      const offset = new THREE.Vector3(
        slot.pos[0] * 0.24 + sideSign * 0.45,
        0.72,
        5.85,
      )
      baseTarget.current.copy(target)
      basePos.current.copy(target.clone().add(offset))
      animating.current = true
    }
  }

  const desiredPos = useMemo(() => new THREE.Vector3(), [])

  useFrame((state, delta) => {
    if (!controlsRef.current || userInteracting.current) return
    const t = state.clock.elapsedTime
    const isOverview = focusedWorldId === '__overview__'

    // Subtle cosmic breathing + phone tilt parallax around basePos
    const driftAmpX = isOverview ? 0.52 : 0.34
    const driftAmpY = isOverview ? 0.26 : 0.16
    const offsetX = Math.sin(t * 0.38) * driftAmpX + gyroRef.current.x * 0.65
    const offsetY = Math.cos(t * 0.29) * driftAmpY - gyroRef.current.y * 0.38

    if (animating.current) {
      desiredPos.set(basePos.current.x + offsetX, basePos.current.y + offsetY, basePos.current.z)
      const k = Math.min(1, delta * 3.8)
      camera.position.lerp(desiredPos, k)
      controlsRef.current.target.lerp(baseTarget.current, k)
      controlsRef.current.update()
      if (
        camera.position.distanceTo(desiredPos) < 0.05 &&
        controlsRef.current.target.distanceTo(baseTarget.current) < 0.04
      ) {
        animating.current = false
      }
    } else if (idleDriftEnabled.current) {
      // Silky gentle autonomous parallax float so 3D starfield depth stays perpetually alive
      desiredPos.set(basePos.current.x + offsetX, basePos.current.y + offsetY, basePos.current.z)
      const k = Math.min(1, delta * 1.8)
      camera.position.lerp(desiredPos, k)
      controlsRef.current.update()
    }
  })

  return (
    <OrbitControls
      ref={controlsRef}
      makeDefault
      enablePan={false}
      enableDamping
      dampingFactor={0.07}
      rotateSpeed={0.58}
      minDistance={4.8}
      maxDistance={13.2}
      minAzimuthAngle={-0.76}
      maxAzimuthAngle={0.76}
      minPolarAngle={0.84}
      maxPolarAngle={1.78}
      onStart={() => {
        userInteracting.current = true
        animating.current = false
        idleDriftEnabled.current = false
      }}
      onEnd={() => {
        userInteracting.current = false
        // Capture user's chosen vantage point as new gentle breathing anchor
        basePos.current.copy(camera.position)
        if (controlsRef.current) {
          baseTarget.current.copy(controlsRef.current.target)
        }
        idleDriftEnabled.current = true
      }}
    />
  )
}

function AtlasScene({
  focusedWorldId,
  activeCameraKey,
  resetNonce,
  restorationByWorld,
  beaconElMap,
  onSelectIsland,
}: {
  focusedWorldId: string
  activeCameraKey: string
  resetNonce: number
  restorationByWorld: Record<string, number>
  beaconElMap: MutableRefObject<Record<string, HTMLButtonElement | null>>
  onSelectIsland: (wid: string) => void
}) {
  // Single atomic batch texture load
  const islandTextures = useTexture(ISLAND_TEXTURE_URLS) as THREE.Texture[]
  const overallPct = useMemo(() => {
    const sum = AXIOMVERSE_DOMAINS.reduce((acc, d) => acc + (restorationByWorld[d.worldId] ?? 0), 0)
    return Math.round(sum / Math.max(1, AXIOMVERSE_DOMAINS.length))
  }, [restorationByWorld])

  return (
    <>
      <color attach="background" args={['#02040b']} />
      {/* 360° Spherical Deep-Space SkyDome + Whisper-Soft Milky Way */}
      <DeepSpaceSkyDome />
      {/* 3 True-3D Depth Starfield Layers (1900 Far Sphere + 520 Rear Volume + 260 Foreground Parallax Dust) */}
      <AstronomicalStarLayer count={1900} mode="far-sphere" renderOrder={1} />
      <AstronomicalStarLayer count={520} mode="back-volume" renderOrder={1} />
      {/* Distant Obsidian Black King Silhouette — looms behind the nine realms, fades as order returns */}
      <DistantBlackKingSilhouette overallPct={overallPct} />
      <HeroDiamondSparkleStars />
      <ShootingStars />
      <ConstellationStarTracks focusedWorldId={focusedWorldId} />
      {/* 9 High-Craft 2.5D Concept-Art Floating Islands */}
      {AXIOMVERSE_DOMAINS.map((domain, idx) => (
        <ParallaxIslandNode
          key={domain.worldId}
          domain={domain}
          slot={ISLAND_SLOTS[domain.worldId] || ISLAND_SLOTS.axiom}
          tex={islandTextures[idx]}
          isFocused={focusedWorldId === domain.worldId}
          islandState={getIslandState(domain, restorationByWorld[domain.worldId] ?? 0)}
          beaconElMap={beaconElMap}
          onSelect={() => onSelectIsland(domain.worldId)}
        />
      ))}
      {/* Foreground 3D Stardust drifting IN FRONT of the islands for rich stereo depth */}
      <AstronomicalStarLayer count={260} mode="front-volume" renderOrder={50} />
      <CinematicParallaxCameraRig focusedWorldId={activeCameraKey} resetNonce={resetNonce} />
    </>
  )
}

export function StarAtlas3D({
  focusedWorldId,
  onFocusWorld,
  restorationByWorld = {},
  fullBleed = false,
}: Props) {
  const [resetNonce, setResetNonce] = useState(0)
  const [cameraModeWorld, setCameraModeWorld] = useState<string>('__overview__')
  const beaconElMap = useRef<Record<string, HTMLButtonElement | null>>({})

  const activeCameraKey = cameraModeWorld === '__overview__' ? '__overview__' : focusedWorldId

  const handleSelectIsland = (wid: string) => {
    setCameraModeWorld(wid)
    onFocusWorld(wid)
  }

  const handleResetOverview = () => {
    setCameraModeWorld('__overview__')
    setResetNonce((n) => n + 1)
  }

  return (
    <div
      className={
        fullBleed
          ? 'relative flex-1 min-h-[360px] w-full max-w-full rounded-none md:rounded-[20px] overflow-hidden md:border md:border-[var(--border-subtle)] bg-[#02040b]'
          : 'relative flex-1 min-h-[330px] w-full max-w-full rounded-[20px] overflow-hidden border border-[var(--border-subtle)] bg-[#02040b] shadow-md'
      }
    >
      {/* Subtle Top-Left Atmospheric Tag */}
      <div
        className={`pointer-events-none absolute left-3 z-20 flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#050918]/72 border border-cyan-300/20 backdrop-blur-md ${
          fullBleed ? 'top-[54px] md:top-3' : 'top-3'
        }`}
      >
        <span className="w-1.5 h-1.5 rounded-full bg-[#3fe0ee] animate-pulse" />
        <span className="text-[10px] font-semibold tracking-wider text-slate-200">
          真理之穹 · 黑王侵蚀警戒
        </span>
      </div>

      {/* Top-Right Quick Panoramic Reset Button */}
      <button
        type="button"
        onClick={handleResetOverview}
        className={`absolute right-3 z-20 px-2.5 py-1 rounded-full bg-[#050918]/78 hover:bg-[#0e1730] border border-white/15 text-[10px] font-semibold text-slate-200 flex items-center gap-1 backdrop-blur-md cursor-pointer transition active:scale-95 ${
          fullBleed ? 'top-[54px] md:top-3' : 'top-3'
        }`}
      >
        <RotateCcw className="w-3 h-3" />
        <span>全景</span>
      </button>

      {/* Native React 2D-Projected Star Beacons Overlay (Zero Drei Html Portals -> 0 removeChild errors, 9/9 guaranteed!) */}
      <div className="pointer-events-none absolute inset-0 z-10 overflow-hidden">
        {AXIOMVERSE_DOMAINS.map((domain, idx) => {
          const slot = ISLAND_SLOTS[domain.worldId] || ISLAND_SLOTS.axiom
          const isFocused = focusedWorldId === domain.worldId
          const pct = restorationByWorld[domain.worldId] ?? 0
          const st = getIslandState(domain, pct)
          const dotColor = st === 'purified' ? '#e6c36a' : st === 'restoring' ? '#3fe0ee' : '#ff5a4e'
          const focusBg =
            domain.worldId === 'axiom'
              ? 'linear-gradient(135deg, #12c4d6 0%, #0a8a9c 100%)'
              : st === 'eroded'
                ? 'rgba(30, 18, 24, 0.92)'
                : domain.accent

          return (
            <button
              key={domain.worldId}
              ref={(el) => {
                beaconElMap.current[domain.worldId] = el
              }}
              type="button"
              onClick={() => handleSelectIsland(domain.worldId)}
              title={`${domain.subject} · ${domain.name}`}
              className={
                isFocused
                  ? 'absolute top-0 left-0 cursor-pointer select-none whitespace-nowrap px-2.5 py-0.5 rounded-full text-[11px] font-bold font-display text-white flex items-center gap-1.5 shadow-[0_0_18px_rgba(0,0,0,0.85)] border will-change-transform'
                  : 'absolute top-0 left-0 cursor-pointer select-none whitespace-nowrap px-2 py-[2px] rounded-full flex items-center gap-1 text-[9.5px] font-bold font-display text-slate-100 border shadow-md will-change-transform'
              }
              style={
                isFocused
                  ? {
                      opacity: 0,
                      zIndex: 15,
                      background: focusBg,
                      borderColor: st === 'eroded' ? '#ff5a4e' : 'rgba(255,255,255,0.85)',
                    }
                  : {
                      opacity: 0,
                      zIndex: 10,
                      background: 'rgba(5, 9, 20, 0.86)',
                      borderColor: st === 'eroded' ? 'rgba(255,90,78,0.45)' : `${dotColor}99`,
                      boxShadow: `0 0 10px ${dotColor}44`,
                    }
              }
            >
              <span
                className="w-1.5 h-1.5 rounded-full shrink-0"
                style={{ background: dotColor, boxShadow: `0 0 5px ${dotColor}` }}
              />
              {isFocused ? (
                <>
                  <span>第{CHAPTER_CN[idx] || idx + 1}章</span>
                  <span className="opacity-95 text-[10.5px]">· {domain.name}</span>
                </>
              ) : (
                <span>{slot.shortGlyph}</span>
              )}
            </button>
          )
        })}
      </div>

      <CanvasErrorBoundary
        fallback={
          <div className="w-full h-full flex flex-col items-center justify-center p-6 text-center text-slate-300 space-y-2">
            <div className="text-sm font-bold font-display">真理之穹 · 九界星穹</div>
            <div className="text-xs text-slate-400">当前设备未启用 WebGL，请使用下方典籍抽屉直接翻开章节</div>
          </div>
        }
      >
        <Canvas
          dpr={[1, 1.75]}
          camera={{ position: OVERVIEW_CAM.toArray(), fov: 46, near: 0.1, far: 120 }}
          gl={{
            antialias: true,
            toneMapping: THREE.ACESFilmicToneMapping,
            toneMappingExposure: 1.0,
            powerPreference: 'high-performance',
          }}
          style={{ width: '100%', height: '100%', maxWidth: '100%', display: 'block' }}
        >
          <Suspense fallback={null}>
            <AtlasScene
              focusedWorldId={focusedWorldId}
              activeCameraKey={activeCameraKey}
              resetNonce={resetNonce}
              restorationByWorld={restorationByWorld}
              beaconElMap={beaconElMap}
              onSelectIsland={handleSelectIsland}
            />
          </Suspense>
        </Canvas>
      </CanvasErrorBoundary>
    </div>
  )
}
