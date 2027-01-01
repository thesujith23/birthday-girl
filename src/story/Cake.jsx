// The birthday cake on a small round table, at the end of the walk.
// When she blows, the candle flames waver and go out (the night and fireworks are handled elsewhere).
import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { CAKE } from './layout'
import { useValley, live } from '../store'

const TAU = Math.PI * 2
const R1 = 0.4, H1 = 0.24 // bottom tier
const R2 = 0.27, H2 = 0.19 // top tier
const TABLE_TOP = 0.76
const BOARD_Y = TABLE_TOP + 0.01
const BOARD_T = 0.04
const BASE = BOARD_Y + BOARD_T / 2 // top of the cake board
const T1 = BASE + H1
const T2 = T1 + H2

export default function Cake() {
  const flames = useRef([])

  const M = useMemo(() => ({
    cloth: new THREE.MeshStandardMaterial({ color: '#fff0f3', roughness: 0.95 }),
    runner: new THREE.MeshStandardMaterial({ color: '#ffc9dd', roughness: 0.85 }),
    board: new THREE.MeshStandardMaterial({ color: '#f2dcae', roughness: 0.45, metalness: 0.2 }),
    pink: new THREE.MeshStandardMaterial({ color: '#ffb9d3', roughness: 0.6, emissive: '#ff9cc4', emissiveIntensity: 0.08 }),
    cream: new THREE.MeshStandardMaterial({ color: '#fff1dc', roughness: 0.65, emissive: '#ffe2c0', emissiveIntensity: 0.06 }),
    drip: new THREE.MeshStandardMaterial({ color: '#fffaf2', roughness: 0.4, emissive: '#fff0dc', emissiveIntensity: 0.1 }),
    berry: new THREE.MeshStandardMaterial({ color: '#e62546', roughness: 0.32 }),
    candleA: new THREE.MeshStandardMaterial({ color: '#ff9ec2', roughness: 0.6 }),
    candleB: new THREE.MeshStandardMaterial({ color: '#fff6ea', roughness: 0.6 }),
    wick: new THREE.MeshStandardMaterial({ color: '#4a3524', roughness: 0.8 }),
    flame: new THREE.MeshBasicMaterial({ color: '#ffc45e', toneMapped: false }),
  }), [])

  // cream drips around the top edges
  const drips = useMemo(() => {
    const out = []
    const add = (r, y, n, size) => {
      for (let i = 0; i < n; i++) {
        const th = (i / n) * TAU
        out.push({ x: Math.sin(th) * r, y, z: Math.cos(th) * r, s: size * (0.85 + (i % 3) * 0.12), l: 0.75 + (i % 4) * 0.13 })
      }
    }
    add(R1, T1 - 0.015, 28, 0.028)
    add(R2, T2 - 0.012, 16, 0.022)
    return out
  }, [])

  const berries = useMemo(() => {
    return [0.5, 1.1, 1.7, 2.3, 2.9, 3.5, 4.1, 4.7, 5.3, 5.9].map((th, i) => ({
      x: Math.sin(th) * (R2 + 0.075), y: T1 + 0.035, z: Math.cos(th) * (R2 + 0.075), s: 0.032 + (i % 2) * 0.006,
    }))
  }, [])

  const candles = useMemo(() => {
    return [2.094, Math.PI, 4.189].map((th, i) => ({ x: Math.sin(th) * 0.13, z: Math.cos(th) * 0.13, mat: i === 1 ? M.candleB : M.candleA }))
  }, [M])

  useFrame(() => {
    const st = useValley.getState()
    const t = live.time
    const age = st.blown ? t - st.blowTime : -1
    // a puff of breath: the flames waver hard and die in about half a second
    let out = 1
    if (age >= 0) {
      const k = Math.max(0, 1 - age / 0.55)
      out = k * (0.5 + 0.5 * Math.abs(Math.sin(t * 42)))
    }
    for (const f of flames.current) {
      if (!f) continue
      const fl = 0.86 + 0.14 * Math.sin(t * 13 + f.position.x * 40) * Math.sin(t * 7.3 + f.position.z * 30)
      const bend = age >= 0 ? Math.sin(t * 30 + f.position.x * 30) * 0.012 * Math.max(0, 1 - age / 0.55) : 0
      f.scale.set(0.019 * out, 0.052 * fl * out, 0.019 * out)
      f.position.x = bend
    }
  })

  return (
    <group position={[CAKE.x, CAKE.y, CAKE.z]} rotation={[0, CAKE.yaw, 0]}>
      {/* table with cloth */}
      <mesh material={M.cloth} position={[0, 0.37, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.5, 0.6, 0.74, 40]} />
      </mesh>
      <mesh material={M.runner} position={[0, 0.745, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.52, 0.52, 0.03, 40]} />
      </mesh>
      {/* cake board */}
      <mesh material={M.board} position={[0, BOARD_Y, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.47, 0.47, BOARD_T, 40]} />
      </mesh>

      {/* bottom tier */}
      <mesh material={M.pink} position={[0, BASE + H1 / 2, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[R1, R1, H1, 40]} />
      </mesh>
      {/* top tier */}
      <mesh material={M.cream} position={[0, T1 + H2 / 2, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[R2, R2, H2, 40]} />
      </mesh>

      {/* cream drips */}
      {drips.map((d, i) => (
        <mesh key={i} material={M.drip} position={[d.x, d.y, d.z]} scale={[d.s, d.s * d.l * 2.1, d.s]}>
          <sphereGeometry args={[1, 10, 8]} />
        </mesh>
      ))}
      {/* strawberries on the ledge */}
      {berries.map((b, i) => (
        <mesh key={i} material={M.berry} position={[b.x, b.y, b.z]} scale={[b.s, b.s * 1.15, b.s]} castShadow>
          <sphereGeometry args={[1, 12, 10]} />
        </mesh>
      ))}

      {/* candles + flames */}
      {candles.map((c, i) => (
        <group key={i} position={[c.x, T2, c.z]}>
          <mesh material={c.mat} position={[0, 0.12, 0]} castShadow>
            <cylinderGeometry args={[0.017, 0.018, 0.24, 12]} />
          </mesh>
          <mesh material={M.wick} position={[0, 0.245, 0]}>
            <cylinderGeometry args={[0.003, 0.003, 0.03, 6]} />
          </mesh>
          <mesh ref={(r) => (flames.current[i] = r)} material={M.flame} position={[0, 0.3, 0]} scale={[0.022, 0.058, 0.022]}>
            <sphereGeometry args={[1, 12, 10]} />
          </mesh>
        </group>
      ))}
    </group>
  )
}
