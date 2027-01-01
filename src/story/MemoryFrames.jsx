// The photo gallery: framed photos on wooden posts along the path, at the start of the walk.
// All 8 photos are on both sides of the path so she sees every one as she walks forward.
// Tap a frame to open the photo big.
import { useEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import { RoundedBox } from '@react-three/drei'
import { GALLERY_SPOTS } from './layout'
import { CAPTIONS } from './config'
import { loadPhoto, captionCanvas } from './photos'
import { useValley } from '../store'

const BOARD_W = 1.14, BOARD_H = 1.5, BOARD_D = 0.05
const CENTER_Y = 1.52 // board centre above the ground
const PHOTO_W = 0.95, PHOTO_H = 1.19, PHOTO_Y = CENTER_Y + 0.1

function Frame({ spot, index, photo }) {
  const down = useRef(null)
  const caption = useMemo(() => captionCanvas(CAPTIONS[index] || ''), [index])
  const wood = useMemo(() => new THREE.MeshStandardMaterial({ color: '#8a5a34', roughness: 0.85 }), [])
  const board = useMemo(() => new THREE.MeshStandardMaterial({ color: '#fff6ea', roughness: 0.7, emissive: '#ffe6cc', emissiveIntensity: 0.05 }), [])
  const empty = useMemo(() => new THREE.MeshStandardMaterial({ color: '#ffe9f0', roughness: 0.8 }), [])
  const bulb = useMemo(() => new THREE.MeshBasicMaterial({ color: '#ffd98a', toneMapped: false }), [])
  const open = () => useValley.getState().set({ photo: index })
  const bulbs = useMemo(() => [-0.44, -0.33, -0.22, -0.11, 0, 0.11, 0.22, 0.33, 0.44], [])

  return (
    <group position={[spot.x, spot.y, spot.z]} rotation={[0, spot.yaw, 0]}>
      {/* post */}
      <mesh material={wood} position={[0, CENTER_Y / 2, -0.05]} castShadow>
        <cylinderGeometry args={[0.032, 0.042, CENTER_Y, 10]} />
      </mesh>
      {/* board */}
      <RoundedBox args={[BOARD_W, BOARD_H, BOARD_D]} radius={0.055} smoothness={3} position={[0, CENTER_Y, 0]} material={board} castShadow receiveShadow />
      {/* photo */}
      <mesh
        position={[0, PHOTO_Y, BOARD_D / 2 + 0.006]}
        onPointerDown={(e) => { down.current = { x: e.clientX, y: e.clientY } }}
        onPointerUp={(e) => {
          const d = down.current
          down.current = null
          if (d && Math.hypot(e.clientX - d.x, e.clientY - d.y) < 12) open()
        }}
      >
        <planeGeometry args={[PHOTO_W, PHOTO_H]} />
        {photo && photo.texture ? <meshBasicMaterial map={photo.texture} /> : <primitive object={empty} attach="material" />}
      </mesh>
      {/* caption on the board */}
      <mesh position={[0, CENTER_Y - 0.63, BOARD_D / 2 + 0.007]}>
        <planeGeometry args={[1.0, 0.15]} />
        <meshBasicMaterial map={caption} transparent depthWrite={false} />
      </mesh>
      {/* little fairy lights along the top edge */}
      {bulbs.map((x, i) => (
        <mesh key={i} material={bulb} position={[x, CENTER_Y + 0.69, BOARD_D / 2 + 0.02]}>
          <sphereGeometry args={[0.016, 8, 6]} />
        </mesh>
      ))}
    </group>
  )
}

export default function MemoryFrames() {
  const [photos, setPhotos] = useState(() => GALLERY_SPOTS.map(() => null))
  useEffect(() => {
    let alive = true
    Promise.all(GALLERY_SPOTS.map((_, i) => loadPhoto(i))).then((res) => {
      if (!alive) return
      setPhotos(res)
      useValley.getState().set({ photoUrls: res.map((r) => r.url) })
    })
    return () => { alive = false }
  }, [])
  return (
    <group>
      {GALLERY_SPOTS.map((spot, i) => (
        <Frame key={i} spot={spot} index={i} photo={photos[i]} />
      ))}
    </group>
  )
}
