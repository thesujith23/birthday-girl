// Cute animals sit in a ring around the cake table: rabbits, cats and dogs of
// different breeds. When she comes near the cake they sing "Happy Birthday"
// in their own language (bow-wow, meow, squeak) and bob their heads.
import { useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { CAKE } from './layout'
import { PALS } from './pals'
import { palSing, palPoke, pokePal, updateSong } from './animalSong'
import { live, useValley } from '../store'

const COLORS = {
  snow: { fur: '#f7f4ee', belly: '#ffffff', ear: '#f4b3c1', nose: '#e88a97', eye: '#1a1210' },
  lop: { fur: '#b7885c', belly: '#eddfc8', ear: '#e3a79e', nose: '#d98b8b', eye: '#1a1210' },
  tabby: { fur: '#ea9a4c', belly: '#fff2e2', ear: '#f3b2a4', nose: '#d97b86', eye: '#1a1210' },
  tuxedo: { fur: '#3b3b44', belly: '#f6f6f6', ear: '#d99c9c', nose: '#c98686', eye: '#f2d36a' },
  black: { fur: '#23232b', belly: '#2e2e38', ear: '#b98484', nose: '#a56b6b', eye: '#cfe36a' },
  golden: { fur: '#e2ac60', belly: '#f5dfbd', ear: '#c68a43', nose: '#3a2a22', eye: '#1a1210' },
  corgi: { fur: '#e59c4e', belly: '#fff4e6', ear: '#d8823c', nose: '#2e211c', eye: '#1a1210' },
  husky: { fur: '#808b99', belly: '#f4f5f8', ear: '#6a7482', nose: '#22201f', eye: '#8ec7ea' },
}

const S = (props) => <mesh castShadow {...props}><sphereGeometry args={[1, 16, 12]} /></mesh>

// ring around the cake table, with a small gap at the front so the cake stays in view
const N = PALS.length
const RING = PALS.map((_, i) => ({
  angle: 0.42 + (i / (N - 1)) * (Math.PI * 2 - 0.84),
  radius: 1.04 + (i % 3) * 0.07,
}))

// where each pal stands in the world, and which way it faces
const CY = Math.cos(CAKE.yaw), SY = Math.sin(CAKE.yaw)
const WORLD = RING.map((p) => {
  const x = Math.sin(p.angle) * p.radius, z = Math.cos(p.angle) * p.radius
  return {
    x: CAKE.x + x * CY + z * SY,
    z: CAKE.z - x * SY + z * CY,
    yaw: CAKE.yaw + Math.atan2(-x, -z),
  }
})
// her position (the camera), shared with every pal so they can look at her
const VIEW = { x: 0, y: 0, z: 0, near: false }

function Pal({ i, angle, radius }) {
  const { kind, variant } = PALS[i]
  const C = COLORS[variant]
  const r = useRef({})
  const ref = (k) => (o) => { r.current[k] = o }

  const x = Math.sin(angle) * radius, z = Math.cos(angle) * radius
  const yaw = Math.atan2(-x, -z) // face the cake

  const M = useMemo(() => ({
    fur: new THREE.MeshStandardMaterial({ color: C.fur, roughness: 0.95 }),
    belly: new THREE.MeshStandardMaterial({ color: C.belly, roughness: 0.92 }),
    ear: new THREE.MeshStandardMaterial({ color: C.ear, roughness: 0.85 }),
    nose: new THREE.MeshStandardMaterial({ color: C.nose, roughness: 0.45 }),
    eye: new THREE.MeshStandardMaterial({ color: C.eye, roughness: 0.12, metalness: 0.1 }),
    glint: new THREE.MeshBasicMaterial({ color: '#ffffff' }),
    mouth: new THREE.MeshStandardMaterial({ color: '#5a2a35', roughness: 0.7 }),
  }), [C])

  const dog = kind === 'dog', cat = kind === 'cat', rabbit = kind === 'rabbit'
  const earType = rabbit
    ? (variant === 'lop' ? 'lop' : 'long')
    : cat || variant === 'corgi' || variant === 'husky' ? 'pointy' : 'floppy'
  const earPos = earType === 'floppy' ? [0.115, 0.045, 0] : [0.052, 0.085, -0.01]
  const earBase = earType === 'lop' ? { x: 0.12, z: 1.0 }
    : earType === 'floppy' ? { x: 0.02, z: 0.3 }
      : earType === 'long' ? { x: 0.05, z: 0.14 } : { x: 0.05, z: 0.12 }

  const sc = dog ? (variant === 'husky' ? 1.12 : variant === 'golden' ? 1.06 : 0.98) : cat ? 0.88 : 0.94
  const torso = dog ? [0.195, 0.18, 0.23] : cat ? [0.155, 0.145, 0.19] : [0.17, 0.165, 0.205]
  const headY = dog ? 0.4 : cat ? 0.35 : 0.36
  const headS = dog ? [0.142, 0.13, 0.136] : cat ? [0.125, 0.118, 0.12] : [0.112, 0.105, 0.115]
  const muzzle = dog ? { s: [0.082, 0.06, 0.08], y: -0.045, z: 0.1 }
    : cat ? { s: [0.062, 0.048, 0.055], y: -0.04, z: 0.093 }
      : { s: [0.055, 0.042, 0.05], y: -0.035, z: 0.085 }

  const wp = WORLD[i]
  const headWorldY = CAKE.y + 0.062 + (headY + 0.13) * sc

  useFrame((_, dtRaw) => {
    const o = r.current
    if (!o.root || !o.body || !o.head) return
    const dt = Math.min(dtRaw, 0.05)
    const t = live.time
    const sing = palSing[i]
    const lt = t - sing.t
    const singNow = lt >= 0 && lt < sing.dur
    let v = 0
    if (singNow) {
      const k = lt / sing.dur
      const ph = k * sing.syl
      const f = ph - Math.floor(ph)
      v = Math.pow(Math.sin(Math.PI * f), 0.7) * Math.pow(Math.sin(Math.PI * Math.min(1, k)), 0.45)
    }

    // look at her: turn the whole body toward her (the camera), then the head finishes the turn
    const dx = VIEW.x - wp.x, dz = VIEW.z - wp.z
    const dist = Math.hypot(dx, dz)
    const seeing = dist < 9
    let da = 0, wantP = 0
    if (seeing) {
      da = Math.atan2(dx, dz) - wp.yaw
      da = Math.atan2(Math.sin(da), Math.cos(da))
      wantP = -THREE.MathUtils.clamp(Math.atan2(VIEW.y - headWorldY, Math.max(dist, 0.7)), -0.4, 0.28)
    }
    o.gw = THREE.MathUtils.damp(o.gw || 0, seeing ? 1 : 0, 3, dt)
    o.turn = THREE.MathUtils.damp(o.turn || 0, seeing ? THREE.MathUtils.clamp(da, -2.5, 2.5) : 0, seeing ? 2.8 : 1.2, dt)
    o.gy = THREE.MathUtils.damp(o.gy || 0, seeing ? THREE.MathUtils.clamp(da - o.turn, -0.8, 0.8) : 0, 4, dt)
    o.gp = THREE.MathUtils.damp(o.gp || 0, seeing ? wantP : 0, 3.5, dt)
    o.root.rotation.y = yaw + o.turn

    // clap the front paws: while singing, when she is near, and when she taps them
    const pk = t - palPoke[i]
    const poked = pk >= 0 && pk < 0.9
    const nearOn = VIEW.near && dist < 7.5
    const burst = Math.sin(t * 0.55 + i * 1.9) > -0.35
    const clapping = nearOn && (singNow || poked || burst)
    o.pw = THREE.MathUtils.damp(o.pw || 0, clapping ? 1 : 0, 8, dt)
    const rate = singNow || poked ? 4.0 : 3.0 // claps per second
    const open = Math.abs(Math.sin(t * Math.PI * rate + i))
    const pw = o.pw

    const breathe = Math.sin(t * 2.2 + i * 1.7) * 0.012
    const beat = singNow ? Math.abs(Math.sin(t * 6.4 + i)) * 0.02 : 0
    const hop = poked ? Math.sin((pk / 0.9) * Math.PI) * 0.16 : 0
    o.body.position.y = 0.02 + v * 0.035 + beat + hop
    o.body.scale.set(1 + breathe, 1 + breathe - v * 0.02, 1)
    o.head.rotation.x = -0.05 - v * 0.3 + o.gp * o.gw - (poked ? 0.15 : 0) + (singNow ? Math.sin(t * 6.4 + i) * 0.05 : Math.sin(t * 1.2 + i * 2) * 0.03)
    o.head.rotation.y = o.gy * o.gw + (singNow ? Math.sin(t * 3.2 + i * 1.4) * 0.1 : 0) + (seeing ? 0 : Math.sin(t * 0.7 + i * 2.1) * 0.08)
    o.head.rotation.z = poked ? Math.sin(pk * 14) * 0.14 : (singNow ? Math.sin(t * 6.4 + i * 0.7) * 0.09 : 0)
    if (o.mouth) o.mouth.scale.set(0.03 + v * 0.008, 0.008 + v * 0.05, 0.02 + v * 0.012)
    if (o.tail) o.tail.rotation.y = Math.sin(t * (singNow || poked ? 9 : 2.6) + i * 1.3) * (singNow || poked ? 0.6 : 0.28)

    // front paws: rest on the ground, or lift and tap together
    const px = 0.02 + 0.055 * open
    if (o.pawL) {
      o.pawL.position.set(0.065 + (px - 0.065) * pw, 0.05 + 0.11 * pw, 0.19 - 0.015 * pw)
      o.pawL.rotation.x = -0.75 * pw
    }
    if (o.pawR) {
      o.pawR.position.set(-0.065 + (-px + 0.065) * pw, 0.05 + 0.11 * pw, 0.19 - 0.015 * pw)
      o.pawR.rotation.x = -0.75 * pw
    }

    const perk = singNow || poked ? 0.3 : 0
    if (o.earL) o.earL.rotation.set(earBase.x - v * 0.25 - perk * 0.3, 0, earBase.z + Math.sin(t * 3 + i) * 0.05 + v * 0.1 - o.gp * o.gw * 0.15)
    if (o.earR) o.earR.rotation.set(earBase.x - v * 0.25 - perk * 0.3, 0, -earBase.z - Math.sin(t * 3 + i + 1) * 0.05 - v * 0.1 + o.gp * o.gw * 0.15)
  })

  return (
    <group
      ref={ref('root')} position={[x, 0.062, z]} rotation={[0, yaw, 0]} scale={sc}
      onPointerDown={(e) => { if (!VIEW.near) return; e.stopPropagation(); pokePal(i) }}
    >
      {/* easy-to-tap invisible hit area */}
      <mesh position={[0, 0.3, 0.04]}>
        <sphereGeometry args={[0.36, 8, 6]} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} />
      </mesh>
      <group ref={ref('body')} position={[0, 0.02, 0]}>
        <S material={M.fur} position={[0, 0.2, -0.02]} scale={torso} />
        <S material={M.belly} position={[0, 0.15, 0.09]} scale={[0.125, 0.12, 0.115]} />
        {/* haunches */}
        <S material={M.fur} position={[0.115, 0.12, -0.05]} scale={[0.08, 0.105, 0.135]} />
        <S material={M.fur} position={[-0.115, 0.12, -0.05]} scale={[0.08, 0.105, 0.135]} />
        {/* front paws: they lift and clap together */}
        <group ref={ref('pawL')} position={[0.065, 0.05, 0.19]}>
          <S material={dog ? M.belly : M.fur} scale={[0.05, 0.055, 0.07]} />
        </group>
        <group ref={ref('pawR')} position={[-0.065, 0.05, 0.19]}>
          <S material={dog ? M.belly : M.fur} scale={[0.05, 0.055, 0.07]} />
        </group>
        {/* tail */}
        <group ref={ref('tail')} position={[0, 0.16, -0.2]}>
          {rabbit && <S material={M.belly} scale={0.062} />}
          {cat && <>
            <S material={M.fur} position={[0, -0.03, -0.08]} scale={[0.036, 0.036, 0.12]} />
            <S material={M.fur} position={[0, 0.02, -0.17]} scale={[0.036, 0.05, 0.04]} />
          </>}
          {dog && <>
            <S material={M.fur} position={[0, variant === 'golden' ? -0.02 : 0.04, -0.1]} scale={variant === 'golden' ? [0.06, 0.065, 0.14] : [0.045, 0.1, 0.07]} />
            <S material={M.belly} position={[0, variant === 'golden' ? -0.03 : 0.05, -0.2]} scale={variant === 'golden' ? [0.045, 0.05, 0.07] : [0.03, 0.065, 0.045]} />
          </>}
        </group>
        {/* head */}
        <group ref={ref('head')} position={[0, headY, 0.13]}>
          <S material={M.fur} scale={headS} />
          {/* muzzle and cheeks */}
          <S material={M.belly} position={[0, muzzle.y, muzzle.z]} scale={muzzle.s} />
          <S material={M.belly} position={[0.035, muzzle.y - 0.012, muzzle.z + 0.015]} scale={[0.042, 0.038, 0.042]} />
          <S material={M.belly} position={[-0.035, muzzle.y - 0.012, muzzle.z + 0.015]} scale={[0.042, 0.038, 0.042]} />
          {/* nose */}
          <S material={M.nose} position={[0, muzzle.y + 0.022, muzzle.z + 0.066]} scale={[0.023, 0.017, 0.016]} />
          {/* mouth: opens while singing */}
          <mesh ref={ref('mouth')} material={M.mouth} position={[0, muzzle.y - 0.036, muzzle.z + 0.052]} scale={[0.03, 0.008, 0.02]}>
            <sphereGeometry args={[1, 12, 10]} />
          </mesh>
          {/* eyes */}
          {[1, -1].map((s) => (
            <group key={s} position={[s * 0.06, 0.028, 0.1]}>
              <S material={M.eye} scale={0.023} />
              <mesh position={[s * 0.004, 0.009, 0.017]} material={M.glint}><sphereGeometry args={[0.0055, 6, 4]} /></mesh>
            </group>
          ))}
          {/* ears */}
          {[1, -1].map((s) => (
            <group key={s} ref={s === 1 ? ref('earL') : ref('earR')} position={[s * earPos[0], earPos[1], earPos[2]]}>
              {earType === 'long' || earType === 'lop' ? <>
                <S material={M.fur} position={[0, 0.11, 0]} scale={[0.034, 0.125, 0.018]} />
                <S material={M.ear} position={[0, 0.11, 0.011]} scale={[0.019, 0.095, 0.008]} />
              </> : earType === 'floppy' ? <>
                <S material={M.fur} position={[0, -0.055, 0.012]} scale={[0.045, 0.078, 0.032]} />
              </> : <>
                <mesh material={M.fur} position={[0, 0.055, 0]} rotation={[0, Math.PI / 4, 0]} castShadow><coneGeometry args={[0.058, 0.13, 4]} /></mesh>
                <mesh material={M.ear} position={[0, 0.05, 0.012]} rotation={[0, Math.PI / 4, 0]}><coneGeometry args={[0.034, 0.09, 4]} /></mesh>
              </>}
            </group>
          ))}
        </group>
      </group>
    </group>
  )
}

export default function CakePals() {
  const { camera } = useThree()
  const near = useRef(false)
  useFrame(() => {
    VIEW.x = camera.position.x
    VIEW.y = camera.position.y
    VIEW.z = camera.position.z
    const dx = VIEW.x - CAKE.x, dz = VIEW.z - CAKE.z
    const d = Math.hypot(dx, dz)
    if (d < 4.2) near.current = true
    else if (d > 5.6) near.current = false
    VIEW.near = d < 7
    updateSong(near.current, useValley.getState().blown)
  })
  return (
    <group position={[CAKE.x, CAKE.y, CAKE.z]} rotation={[0, CAKE.yaw, 0]}>
      {RING.map((p, i) => <Pal key={i} i={i} angle={p.angle} radius={p.radius} />)}
    </group>
  )
}
