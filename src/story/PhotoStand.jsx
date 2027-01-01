// Her hero photo on a small wooden stand at the back of the clearing, behind the cake.
// There is no tent, so the sky stays open for the fireworks.
// After she blows the candles, the photo lights up and sparkles.
import { useEffect, useMemo, useRef, useState } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { RoundedBox } from '@react-three/drei'
import { CAKE } from './layout'
import { HERO_PHOTO } from './config'
import { loadPhoto } from './photos'
import { useValley, live } from '../store'
import { rng } from '../world/terrain'

function glowTexture() {
  const c = document.createElement('canvas')
  c.width = c.height = 128
  const g = c.getContext('2d')
  const grd = g.createRadialGradient(64, 64, 0, 64, 64, 64)
  grd.addColorStop(0, 'rgba(255,220,235,0.95)')
  grd.addColorStop(0.45, 'rgba(255,170,210,0.45)')
  grd.addColorStop(1, 'rgba(255,150,200,0)')
  g.fillStyle = grd
  g.fillRect(0, 0, 128, 128)
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  return t
}

/* ---------------------------------------------------------------- sparkles around the hero photo */
function Sparkles({ halfW, halfH }) {
  const N = 190
  const { geo, mat } = useMemo(() => {
    const R = rng(19)
    const pos = new Float32Array(N * 3), col = new Float32Array(N * 3), seed = new Float32Array(N)
    const pal = [[1.0, 0.86, 0.55], [1.0, 0.62, 0.8], [1.0, 0.96, 0.9], [1.0, 0.78, 0.42]].map((c) => new THREE.Color().setRGB(c[0], c[1], c[2]))
    for (let i = 0; i < N; i++) {
      // points on and just outside the photo border
      let x, y
      const side = Math.floor(R() * 4)
      const u = R() * 2 - 1
      if (side === 0) { x = u * halfW * 1.12; y = halfH * 1.08 + R() * 0.14 }
      else if (side === 1) { x = u * halfW * 1.12; y = -halfH * 1.08 - R() * 0.14 }
      else if (side === 2) { x = halfW * 1.1 + R() * 0.14; y = u * halfH * 1.1 }
      else { x = -halfW * 1.1 - R() * 0.14; y = u * halfH * 1.1 }
      pos.set([x, y, 0.05 + R() * 0.06], i * 3)
      const c = pal[Math.floor(R() * pal.length)]
      col.set([c.r, c.g, c.b], i * 3)
      seed[i] = R()
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
    g.setAttribute('aCol', new THREE.BufferAttribute(col, 3))
    g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1))
    const m = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: { uTime: { value: 0 }, uOn: { value: 0 }, uPx: { value: Math.min(window.devicePixelRatio || 1, 2) } },
      vertexShader: /* glsl */ `
        uniform float uTime, uOn, uPx;
        attribute vec3 aCol; attribute float aSeed;
        varying vec3 vCol; varying float vA;
        void main() {
          float s = aSeed;
          vec3 p = position;
          p.x += sin(uTime * (0.6 + s) + s * 40.0) * 0.035;
          p.y += sin(uTime * (0.5 + s * 0.8) + s * 25.0) * 0.05 + sin(uTime * 0.7 + s * 60.0) * 0.02;
          vec4 mv = viewMatrix * modelMatrix * vec4(p, 1.0);
          float tw = pow(max(0.0, sin(uTime * (2.2 + s * 3.4) + s * 50.0)), 6.0);
          float size = (0.028 + s * 0.045) * (0.55 + tw) * uPx * 620.0 / max(-mv.z, 0.3);
          gl_PointSize = size;
          vCol = aCol;
          vA = uOn * (0.18 + 0.82 * tw);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */ `
        varying vec3 vCol; varying float vA;
        void main() {
          vec2 q = gl_PointCoord - 0.5;
          // four-point star: bright core with a thin cross
          float d = length(q);
          float core = smoothstep(0.26, 0.0, d);
          float ray = smoothstep(0.06, 0.0, abs(q.x)) * smoothstep(0.5, 0.0, abs(q.y)) + smoothstep(0.06, 0.0, abs(q.y)) * smoothstep(0.5, 0.0, abs(q.x));
          float a = clamp(core + ray * 0.55, 0.0, 1.0) * vA;
          gl_FragColor = vec4(vCol * a * 2.2, 1.0);
        }`,
    })
    return { geo: g, mat: m }
  }, [halfW, halfH])
  useFrame(() => {
    const st = useValley.getState()
    const g = st.blown ? Math.min(1, Math.max(0, (live.time - st.blowTime - 0.2) / 1.4)) : 0
    mat.uniforms.uOn.value = g
    mat.uniforms.uTime.value = live.time
  })
  return <points geometry={geo} material={mat} frustumCulled={false} />
}

/* ---------------------------------------------------------------- the hero photo frame on the stand */
const HW = 0.58, HH = 0.68 // half size of the photo
const PHOTO_Y = 1.32 // centre of the photo above the ground
const PHOTO_Z = -0.85 // behind the cake table, away from the walker

function HeroFrame({ photo }) {
  const group = useRef()
  const matRef = useRef()
  const glowRef = useRef()
  const lightRef = useRef()
  const glowTex = useMemo(glowTexture, [])
  const boardMat = useMemo(() => new THREE.MeshStandardMaterial({ color: '#fff6ea', roughness: 0.65, emissive: '#ffd9e6', emissiveIntensity: 0.12 }), [])
  const emptyMat = useMemo(() => new THREE.MeshStandardMaterial({ color: '#ffe9f0', roughness: 0.8 }), [])

  useFrame(() => {
    const st = useValley.getState()
    const raw = st.blown ? Math.min(1, Math.max(0, (live.time - st.blowTime - 0.2) / 1.5)) : 0
    const g = raw * raw * (3 - 2 * raw)
    // the photo brightens so it shines out of the night scene
    if (matRef.current) matRef.current.color.setScalar(1 + 0.4 * g)
    if (glowRef.current) glowRef.current.material.opacity = 0.75 * g
    if (lightRef.current) lightRef.current.intensity = 1.1 * g
    if (group.current) {
      const t = live.time
      group.current.rotation.y = Math.sin(t * 0.5) * 0.015
      const s = 1 + 0.045 * g
      group.current.scale.setScalar(s)
    }
  })

  return (
    <group ref={group} position={[0, PHOTO_Y, PHOTO_Z]}>
      {/* soft glow behind the frame */}
      <mesh ref={glowRef} position={[0, 0, -0.06]}>
        <planeGeometry args={[2.6, 3.0]} />
        <meshBasicMaterial map={glowTex} transparent opacity={0} depthWrite={false} blending={THREE.AdditiveBlending} fog={false} />
      </mesh>
      {/* board */}
      <RoundedBox args={[HW * 2 + 0.2, HH * 2 + 0.22, 0.055]} radius={0.065} smoothness={3} material={boardMat} castShadow receiveShadow />
      {/* photo */}
      <mesh position={[0, 0.035, 0.034]}>
        <planeGeometry args={[HW * 2, HH * 2]} />
        {photo && photo.texture
          ? <meshBasicMaterial ref={matRef} map={photo.texture} color={[1, 1, 1]} toneMapped={false} fog={false} />
          : <primitive object={emptyMat} attach="material" />}
      </mesh>
      <Sparkles halfW={HW} halfH={HH} />
      <pointLight ref={lightRef} position={[0, 0.05, 0.9]} color="#ffb3d1" intensity={0} distance={4.5} decay={2} />
    </group>
  )
}

/* ---------------------------------------------------------------- the wooden stand that holds the photo */
export default function PhotoStand() {
  const [hero, setHero] = useState(null)
  useEffect(() => {
    let alive = true
    loadPhoto(HERO_PHOTO).then((p) => { if (alive) setHero(p) })
    return () => { alive = false }
  }, [])

  const M = useMemo(() => ({
    wood: new THREE.MeshStandardMaterial({ color: '#8a5a34', roughness: 0.85 }),
    gold: new THREE.MeshStandardMaterial({ color: '#e9c27a', roughness: 0.35, metalness: 0.5 }),
    base: new THREE.MeshStandardMaterial({ color: '#ffd6e4', roughness: 0.95 }),
  }), [])

  // two wooden posts either side of the photo, a crossbar under it and two small round feet
  const POST_X = 0.5, POST_H = 1.42
  const FRAME_BOTTOM = PHOTO_Y - (HH + 0.11)

  return (
    <group position={[CAKE.x, CAKE.y, CAKE.z]} rotation={[0, CAKE.yaw, 0]}>
      {[POST_X, -POST_X].map((x, i) => (
        <group key={i} position={[x, 0, PHOTO_Z - 0.04]}>
          <mesh material={M.wood} position={[0, POST_H / 2, 0]} castShadow>
            <cylinderGeometry args={[0.045, 0.055, POST_H, 10]} />
          </mesh>
          <mesh material={M.gold} position={[0, POST_H + 0.04, 0]}>
            <sphereGeometry args={[0.06, 10, 8]} />
          </mesh>
          <mesh material={M.base} position={[0, 0.04, 0]} scale={[0.16, 0.06, 0.2]} receiveShadow>
            <sphereGeometry args={[1, 14, 10]} />
          </mesh>
        </group>
      ))}
      {/* crossbar that holds the bottom of the frame */}
      <mesh material={M.wood} position={[0, FRAME_BOTTOM - 0.04, PHOTO_Z - 0.01]} castShadow receiveShadow>
        <boxGeometry args={[POST_X * 2 + 0.16, 0.07, 0.1]} />
      </mesh>
      <HeroFrame photo={hero} />
    </group>
  )
}
