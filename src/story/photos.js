// Loads her photos for the memory frames.
// Drop files in public/photos/ named photo-1, photo-2, … photo-8 (jpg, jpeg, png or webp).
// If a file is missing, a soft placeholder card is shown instead, so the site still runs.
import * as THREE from 'three'
import { CAPTIONS } from './config'

const EXTS = ['jpg', 'jpeg', 'png', 'webp', 'JPG', 'JPEG', 'PNG']
const W = 720, H = 900

function tryImage(url) {
  return new Promise((resolve) => {
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = () => resolve(null)
    img.src = url
  })
}

function makeTexture(canvas) {
  const t = new THREE.CanvasTexture(canvas)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 4
  return t
}

/** centre-crop the photo to 4:5 on a canvas */
function coverCanvas(img) {
  const c = document.createElement('canvas')
  c.width = W; c.height = H
  const g = c.getContext('2d')
  const s = Math.max(W / img.width, H / img.height)
  const w = img.width * s, h = img.height * s
  g.drawImage(img, (W - w) / 2, (H - h) / 2, w, h)
  // small warm vignette so the photos sit in the golden garden
  const v = g.createRadialGradient(W / 2, H / 2, H * 0.32, W / 2, H / 2, H * 0.72)
  v.addColorStop(0, 'rgba(0,0,0,0)')
  v.addColorStop(1, 'rgba(40,20,10,0.22)')
  g.fillStyle = v
  g.fillRect(0, 0, W, H)
  return c
}

function placeholderCanvas(i) {
  const c = document.createElement('canvas')
  c.width = W; c.height = H
  const g = c.getContext('2d')
  const bg = g.createLinearGradient(0, 0, W, H)
  bg.addColorStop(0, '#ffe3ee')
  bg.addColorStop(0.55, '#ffd2e3')
  bg.addColorStop(1, '#ffeede')
  g.fillStyle = bg
  g.fillRect(0, 0, W, H)
  // soft blobs
  for (let k = 0; k < 5; k++) {
    const x = (k * 173 + 90) % W, y = (k * 241 + 140) % H, r = 110 + k * 22
    const b = g.createRadialGradient(x, y, 0, x, y, r)
    b.addColorStop(0, 'rgba(255,255,255,0.5)')
    b.addColorStop(1, 'rgba(255,255,255,0)')
    g.fillStyle = b
    g.fillRect(x - r, y - r, r * 2, r * 2)
  }
  // heart
  g.save()
  g.translate(W / 2, H / 2 - 40)
  g.scale(4.6, 4.6)
  g.beginPath()
  g.moveTo(0, 12)
  g.bezierCurveTo(-22, -4, -12, -24, 0, -10)
  g.bezierCurveTo(12, -24, 22, -4, 0, 12)
  g.closePath()
  g.fillStyle = '#ff8fb5'
  g.fill()
  g.restore()
  g.fillStyle = '#b85a7a'
  g.textAlign = 'center'
  g.font = 'italic 40px Georgia, serif'
  g.fillText(CAPTIONS[i] || 'A memory', W / 2, H / 2 + 130)
  g.font = '26px system-ui, sans-serif'
  g.fillStyle = 'rgba(150,80,105,0.8)'
  g.fillText(`add public/photos/photo-${i + 1}.jpg`, W / 2, H / 2 + 180)
  return c
}

function captionCanvas(text) {
  const c = document.createElement('canvas')
  c.width = 512; c.height = 80
  const g = c.getContext('2d')
  g.clearRect(0, 0, 512, 80)
  g.fillStyle = '#9a4a63'
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  g.font = 'italic 42px Georgia, "Times New Roman", serif'
  g.fillText(text, 256, 42, 480)
  return makeTexture(c)
}

export { captionCanvas }

export async function loadPhoto(i) {
  for (const ext of EXTS) {
    const url = `${import.meta.env.BASE_URL}photos/photo-${i + 1}.${ext}`
    const img = await tryImage(url)
    if (img) return { texture: makeTexture(coverCanvas(img)), url, missing: false }
  }
  return { texture: makeTexture(placeholderCanvas(i)), url: null, missing: true }
}
