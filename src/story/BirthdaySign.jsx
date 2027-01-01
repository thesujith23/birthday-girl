// A cloth banner across the path: "Happy Birthday, NAME", held up by two wooden posts.
import { useMemo } from 'react'
import * as THREE from 'three'
import { SIGN } from './layout'
import { NAME } from './config'

function bannerTexture() {
  const W = 1024, H = 256
  const c = document.createElement('canvas')
  c.width = W; c.height = H
  const g = c.getContext('2d')

  // cloth with a gentle pink gradient
  const bg = g.createLinearGradient(0, 0, 0, H)
  bg.addColorStop(0, '#fff3ea')
  bg.addColorStop(0.55, '#ffe1ec')
  bg.addColorStop(1, '#ffc9dd')
  g.fillStyle = bg
  g.beginPath()
  g.moveTo(26, 22); g.lineTo(W - 26, 22); g.lineTo(W - 58, H / 2); g.lineTo(W - 26, H - 22); g.lineTo(26, H - 22); g.lineTo(58, H / 2); g.closePath()
  g.fill()
  g.lineWidth = 5
  g.strokeStyle = '#e58aa8'
  g.stroke()

  // a few flower dots in the corners
  const dot = (x, y, r, col) => { g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fillStyle = col; g.fill() }
  for (const [x, y, col] of [[108, 62, '#ff9ec2'], [W - 108, 62, '#ffc27a'], [108, H - 64, '#ffc27a'], [W - 108, H - 64, '#ff9ec2']]) {
    dot(x, y, 11, col); dot(x - 14, y + 4, 8, '#ffd9a8'); dot(x + 13, y + 6, 8, '#ffd9a8')
  }

  g.textAlign = 'center'
  g.textBaseline = 'middle'
  g.fillStyle = '#c2456f'
  g.font = 'italic 500 98px "Cormorant Garamond", Georgia, serif'
  g.fillText('Happy Birthday', W / 2, 96)

  g.fillStyle = '#8f3656'
  g.font = '600 40px "Manrope", system-ui, sans-serif'
  g.fillText(NAME, W / 2, 186, W - 240)

  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 4
  return t
}

const BANNER_Y = 1.98 // banner centre above the ground
const BANNER_W = 4.2, BANNER_H = 1.05

export default function BirthdaySign() {
  const tex = useMemo(bannerTexture, [])
  const M = useMemo(() => ({
    wood: new THREE.MeshStandardMaterial({ color: '#8a5a34', roughness: 0.85 }),
    gold: new THREE.MeshStandardMaterial({ color: '#e9c27a', roughness: 0.35, metalness: 0.5 }),
    cloth: new THREE.MeshStandardMaterial({ map: tex, roughness: 0.85, side: THREE.DoubleSide, emissive: '#ffd6e4', emissiveMap: tex, emissiveIntensity: 0.16 }),
    rope: new THREE.MeshStandardMaterial({ color: '#d9c39a', roughness: 0.9 }),
  }), [tex])

  return (
    <group position={[SIGN.x, SIGN.y, SIGN.z]} rotation={[0, SIGN.yaw, 0]}>
      {/* posts, either side of the path */}
      {[-1, 1].map((s) => (
        <group key={s} position={[s * 2.05, 0, 0]}>
          <mesh material={M.wood} position={[0, 1.25, 0]} castShadow>
            <cylinderGeometry args={[0.055, 0.07, 2.5, 10]} />
          </mesh>
          <mesh material={M.gold} position={[0, 2.56, 0]}>
            <sphereGeometry args={[0.07, 10, 8]} />
          </mesh>
        </group>
      ))}
      {/* banner */}
      <mesh material={M.cloth} position={[0, BANNER_Y, 0]} castShadow>
        <planeGeometry args={[BANNER_W, BANNER_H, 24, 1]} />
      </mesh>
      {/* rope ends from the banner corners to the posts */}
      {[-1, 1].map((s) => (
        <mesh key={s} material={M.rope} position={[s * 2.045, BANNER_Y + 0.5, 0]} rotation={[0, 0, s * 0.42]}>
          <cylinderGeometry args={[0.012, 0.012, 0.72, 6]} />
        </mesh>
      ))}
    </group>
  )
}
