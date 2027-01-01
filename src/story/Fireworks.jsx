// Fireworks in the night sky above the cake clearing, after she blows the candles.
// All bursts live in one Points draw call; the show loops every 16 seconds with
// many large bursts in bright rainbow colours across the whole sky.
// Every 15 seconds the sparks also form "HAPPY BIRTHDAY" and her name in the sky.
import { useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { CAKE } from './layout'
import { PATH, rng } from '../world/terrain'
import { useValley, live } from '../store'
import { NAME } from './config'

const BURSTS = 52
const PER = 88
const CYCLE = 16 // seconds per show loop

// When the sky writing starts, how long it stays, and how often it returns (seconds after the blow)
const WISH_START = 6.0
const WISH_SHOW = 9.0
const WISH_PERIOD = 15.0

const WISH_W = 1600, WISH_H = 640
const WISH_ASPECT = WISH_W / WISH_H
const sstep = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

/** 0..1 envelope for the sky writing, plus seconds since this showing began */
function wishPhase(age) {
  if (age < WISH_START) return { on: 0, showTime: 0 }
  const k = (age - WISH_START) % WISH_PERIOD
  if (k >= WISH_SHOW) return { on: 0, showTime: 0 }
  const on = Math.min(sstep(0, 0.45, k), 1 - sstep(WISH_SHOW - 0.9, WISH_SHOW, k))
  return { on, showTime: k }
}

/* ---------------------------------------------------------------- normal colourful bursts */

function useBursts() {
  return useMemo(() => {
    const R = rng(77)
    const N = BURSTS * PER
    const pos = new Float32Array(N * 3), dir = new Float32Array(N * 3), col = new Float32Array(N * 3), dat = new Float32Array(N * 4)

    // outward direction: from the path, through the cake, into the sky beyond
    const c = PATH.getPointAt(CAKE.p)
    let ox = CAKE.x - c.x, oz = CAKE.z - c.z
    const l = Math.hypot(ox, oz) || 1
    ox /= l; oz /= l
    const px = -oz, pz = ox // sideways

    // bright, saturated colours: pink, orange, gold, yellow, green, turquoise,
    // electric blue, violet, magenta and rose
    const pal = [
      [1.0, 0.18, 0.58], [1.0, 0.38, 0.2], [1.0, 0.78, 0.18], [1.0, 0.95, 0.5],
      [0.38, 1.0, 0.5], [0.16, 0.95, 0.9], [0.24, 0.6, 1.0], [0.58, 0.34, 1.0],
      [1.0, 0.24, 0.88], [1.0, 0.56, 0.74],
    ]
    let i = 0
    for (let b = 0; b < BURSTS; b++) {
      const start = 0.25 + b * (CYCLE / BURSTS) + R() * 0.25
      const side = (R() - 0.5) * 8
      const depth = 13 + R() * 9
      const h = 8.5 + R() * 8.5
      const bx = CAKE.x + ox * depth + px * side
      const bz = CAKE.z + oz * depth + pz * side
      const by = CAKE.y + h
      // step through the palette so each wave of bursts has several colours
      const ci = (b * 3 + Math.floor(R() * 2)) % pal.length
      const cA = pal[ci]
      const cB = R() < 0.6 ? pal[ci] : pal[(ci + 1 + Math.floor(R() * (pal.length - 1))) % pal.length]
      const rad = 1.9 + R() * 2.3
      const isRing = R() < 0.4
      const life = 2.0 + R() * 0.85
      for (let k = 0; k < PER; k++) {
        let dx, dy, dz
        if (isRing) {
          const a = (k / PER) * Math.PI * 2 + R() * 0.08
          dx = Math.cos(a); dy = Math.sin(a); dz = (R() - 0.5) * 0.25
        } else {
          const u = R() * 2 - 1, th = R() * Math.PI * 2
          const s = Math.sqrt(Math.max(0, 1 - u * u))
          dx = s * Math.cos(th); dy = u; dz = s * Math.sin(th) * 0.45
        }
        const sp = rad * (0.78 + R() * 0.3)
        pos.set([bx, by, bz], i * 3)
        dir.set([dx * sp, dy * sp, dz * sp], i * 3)
        const r = R()
        const mix = R() * 0.45
        const tint = r > 0.96 ? 1.25 : 1
        col.set([
          Math.min(1.4, (cA[0] * (1 - mix) + cB[0] * mix) * tint),
          Math.min(1.4, (cA[1] * (1 - mix) + cB[1] * mix) * tint),
          Math.min(1.4, (cA[2] * (1 - mix) + cB[2] * mix) * tint),
        ], i * 3)
        dat.set([start, life, 220 + R() * 220, R()], i * 4)
        i++
      }
    }

    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
    g.setAttribute('aDir', new THREE.BufferAttribute(dir, 3))
    g.setAttribute('aCol', new THREE.BufferAttribute(col, 3))
    g.setAttribute('aDat', new THREE.BufferAttribute(dat, 4))

    const m = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: -1 },
        uPx: { value: Math.min(window.devicePixelRatio || 1, 2) },
        uCycle: { value: CYCLE },
        uDim: { value: 1 },
      },
      vertexShader: /* glsl */ `
        uniform float uTime, uPx, uCycle;
        attribute vec3 aDir, aCol;
        attribute vec4 aDat; // burst start, life, size, seed
        varying vec3 vCol; varying float vA;
        void main() {
          float raw = uTime - aDat.x;
          float local = raw - floor(raw / uCycle) * uCycle;
          float on = step(0.0, raw);
          // expand fast, slow down, then drift down a little
          float grow = 1.0 - exp(-local * 3.1);
          vec3 p = position + aDir * (grow * 1.25);
          p.y -= 0.85 * local * local;
          p.x += sin(local * 3.0 + aDat.w * 30.0) * 0.06 * local;
          vec4 mv = viewMatrix * vec4(p, 1.0);
          float fade = 1.0 - smoothstep(aDat.y * 0.5, aDat.y, local);
          float tw = 0.55 + 0.45 * sin(local * 26.0 + aDat.w * 60.0);
          gl_PointSize = clamp(aDat.z * uPx * (0.35 + 0.65 * fade) / max(-mv.z, 0.5), 1.0, 46.0 * uPx);
          vCol = aCol;
          vA = on * smoothstep(0.0, 0.07, local) * fade * (0.5 + 0.5 * tw);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */ `
        uniform float uDim;
        varying vec3 vCol; varying float vA;
        void main() {
          float d = length(gl_PointCoord - 0.5);
          float core = smoothstep(0.5, 0.02, d);
          gl_FragColor = vec4(vCol * core * vA * 2.3 * uDim, 1.0);
        }`,
    })
    return { geo: g, mat: m }
  }, [])
}

/* ---------------------------------------------------------------- fireworks that write in the sky */

const WISH_PAL = [
  [1.0, 0.2, 0.56], [1.0, 0.55, 0.22], [1.0, 0.86, 0.26], [0.4, 1.0, 0.52],
  [0.18, 0.94, 0.94], [0.34, 0.56, 1.0], [0.72, 0.4, 1.0], [1.0, 0.26, 0.86],
]
function wishColor(t) {
  const u = Math.min(0.9999, Math.max(0, t)) * (WISH_PAL.length - 1)
  const i = Math.floor(u), k = u - i
  const a = WISH_PAL[i], b = WISH_PAL[Math.min(WISH_PAL.length - 1, i + 1)]
  return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k]
}

function useWishSpell() {
  return useMemo(() => {
    // Draw the two lines in thick white letters and turn the lit pixels into sparks.
    const c = document.createElement('canvas')
    c.width = WISH_W; c.height = WISH_H
    const g = c.getContext('2d', { willReadFrequently: true })
    g.clearRect(0, 0, WISH_W, WISH_H)
    g.fillStyle = '#ffffff'
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    const fitText = (text, y, maxW, base) => {
      g.font = `900 ${base}px "Arial Black", "Manrope", Impact, sans-serif`
      const w = g.measureText(text).width
      const size = Math.min(base, base * (maxW / Math.max(1, w)))
      g.font = `900 ${size}px "Arial Black", "Manrope", Impact, sans-serif`
      g.fillText(text, WISH_W / 2, y, maxW)
    }
    fitText('HAPPY BIRTHDAY', 212, WISH_W * 0.86, 170)
    fitText(String(NAME).toUpperCase(), 458, WISH_W * 0.86, 185)

    const data = g.getImageData(0, 0, WISH_W, WISH_H).data
    const R = rng(1234)
    const pos = [], col = [], seed = [], along = [], size = []
    const step = 4
    for (let py = 0; py < WISH_H; py += step) {
      for (let px = 0; px < WISH_W; px += step) {
        if (data[(py * WISH_W + px) * 4 + 3] < 120) continue
        if (R() > 0.5) continue
        const x = px + (R() - 0.5) * 3
        const y = py + (R() - 0.5) * 3
        pos.push(x - WISH_W / 2, WISH_H / 2 - y, (R() - 0.5) * 14)
        const cc = wishColor(px / WISH_W * 0.94 + R() * 0.06)
        col.push(cc[0], cc[1], cc[2])
        seed.push(R())
        along.push(px / WISH_W)
        size.push(0.075 + R() * 0.095)
      }
    }

    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
    geo.setAttribute('aCol', new THREE.Float32BufferAttribute(col, 3))
    geo.setAttribute('aSeed', new THREE.Float32BufferAttribute(seed, 1))
    geo.setAttribute('aAlong', new THREE.Float32BufferAttribute(along, 1))
    geo.setAttribute('aSize', new THREE.Float32BufferAttribute(size, 1))

    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uOn: { value: 0 },
        uShow: { value: 0 },
        uPxPerUnit: { value: 30 },
      },
      vertexShader: /* glsl */ `
        uniform float uTime, uOn, uShow, uPxPerUnit;
        attribute vec3 aCol;
        attribute float aSeed, aAlong, aSize;
        varying vec3 vCol; varying float vA;
        void main() {
          vec3 p = position;
          // each spark shoots in from slightly outside, in a quick wave from left to right
          float start = aAlong * 0.45 + aSeed * 0.12;
          float t = uShow - start;
          float reveal = smoothstep(0.0, 0.3, t);
          float settle = 1.0 - smoothstep(0.0, 0.55, t);
          p.x += sin(uTime * 1.5 + aSeed * 41.0) * 2.6 + settle * sin(aSeed * 30.0) * 70.0;
          p.y += cos(uTime * 1.8 + aSeed * 57.0) * 2.6 + settle * (aSeed - 0.5) * 100.0;
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          float tw = 0.62 + 0.38 * sin(uTime * 6.5 + aSeed * 75.0);
          gl_PointSize = clamp(aSize * (0.68 + 0.32 * tw) * uPxPerUnit, 1.2, 24.0);
          vCol = aCol;
          vA = uOn * reveal * (0.52 + 0.48 * tw);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */ `
        varying vec3 vCol; varying float vA;
        void main() {
          float d = length(gl_PointCoord - 0.5);
          float core = smoothstep(0.36, 0.0, d);
          float halo = smoothstep(0.5, 0.1, d);
          float a = (core * 0.85 + halo * 0.28) * vA;
          gl_FragColor = vec4(vCol * a * 2.1 + vec3(1.0, 0.94, 0.84) * core * a * 0.35, 1.0);
        }`,
    })
    return { geo, mat }
  }, [])
}

function SkyWish() {
  const { geo, mat } = useWishSpell()
  const ref = useRef()
  const { camera, size, gl } = useThree()
  const tmp = useMemo(() => ({ up: new THREE.Vector3() }), [])

  // the centre of the sky writing: out beyond the cake, high above the night
  const centre = useMemo(() => {
    const c = PATH.getPointAt(CAKE.p)
    let ox = CAKE.x - c.x, oz = CAKE.z - c.z
    const l = Math.hypot(ox, oz) || 1
    ox /= l; oz /= l
    return new THREE.Vector3(CAKE.x + ox * 26, CAKE.y + 14.2, CAKE.z + oz * 26)
  }, [])

  useFrame(() => {
    const st = useValley.getState()
    if (!st.blown || !ref.current) {
      mat.uniforms.uOn.value = 0
      return
    }
    const phase = wishPhase(live.time - st.blowTime)
    mat.uniforms.uTime.value = live.time
    mat.uniforms.uOn.value = phase.on
    mat.uniforms.uShow.value = phase.showTime

    // face the camera like a sky banner, and scale to fit phones and laptops
    const dist = camera.position.distanceTo(centre)
    const vh = 2 * dist * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2)
    const vw = vh * camera.aspect
    const targetW = Math.min(vw * 0.94, vh * 0.42 * WISH_ASPECT)
    const g = ref.current
    tmp.up.set(0, 1, 0).applyQuaternion(camera.quaternion)
    g.quaternion.copy(camera.quaternion)
    g.position.copy(centre).addScaledVector(tmp.up, vh * 0.15)
    g.scale.setScalar(targetW / WISH_W)
    mat.uniforms.uPxPerUnit.value = (size.height * gl.getPixelRatio()) / vh
  })

  return (
    <group ref={ref}>
      <points geometry={geo} material={mat} frustumCulled={false} renderOrder={5} />
    </group>
  )
}

/* ---------------------------------------------------------------- floating sky lanterns */

// Warm paper lanterns that rise and drift across the whole sky after the message opens.
function useLanterns() {
  return useMemo(() => {
    const R = rng(4242)
    const COUNT = 120
    const c = PATH.getPointAt(CAKE.p)
    let ox = CAKE.x - c.x, oz = CAKE.z - c.z
    const l = Math.hypot(ox, oz) || 1
    ox /= l; oz /= l
    const px = -oz, pz = ox

    const pal = [
      [1.0, 0.62, 0.26], [1.0, 0.46, 0.2], [1.0, 0.78, 0.42],
      [1.0, 0.44, 0.52], [1.0, 0.88, 0.62], [1.0, 0.56, 0.3],
    ]
    const pos = new Float32Array(COUNT * 3), col = new Float32Array(COUNT * 3), dat = new Float32Array(COUNT * 4)
    for (let i = 0; i < COUNT; i++) {
      const d = 6 + R() * 80
      const spread = 12 + d * 0.85
      const side = (R() - 0.5) * 2 * spread
      pos.set([CAKE.x + ox * d + px * side, CAKE.y, CAKE.z + oz * d + pz * side], i * 3)
      const cc = pal[Math.floor(R() * pal.length)]
      col.set([cc[0], cc[1], cc[2]], i * 3)
      dat.set([R(), 0.3 + R() * 0.45, 1.8 + R() * 1.9, R()], i * 4)
    }

    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
    g.setAttribute('aCol', new THREE.BufferAttribute(col, 3))
    g.setAttribute('aDat', new THREE.BufferAttribute(dat, 4))

    const m = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: {
        uAge: { value: -1 },
        uPx: { value: 600 },
        uDim: { value: 1 },
      },
      vertexShader: /* glsl */ `
        uniform float uAge, uPx;
        attribute vec3 aCol;
        attribute vec4 aDat; // seed, rise speed, size, start height offset
        varying vec3 vCol; varying float vA;
        void main() {
          vec3 p = position;
          // rise slowly and wrap around, so lanterns keep coming from the horizon
          float h = mod(aDat.w * 34.0 + uAge * aDat.y, 34.0);
          p.y += 2.0 + h;
          p.x += sin(uAge * 0.35 + aDat.x * 40.0) * 1.6;
          p.z += cos(uAge * 0.28 + aDat.x * 55.0) * 1.6;
          // fade in one by one a little after the message card, and fade at the wrap ends
          float appear = smoothstep(0.0, 2.5, uAge - 2.0 - aDat.x * 3.5);
          float wrapFade = smoothstep(0.0, 2.5, h) * (1.0 - smoothstep(31.0, 34.0, h));
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          float size = aDat.z * uPx / max(-mv.z, 1.0);
          gl_PointSize = clamp(size, 2.5, 130.0);
          vCol = aCol;
          vA = appear * wrapFade * (0.86 + 0.14 * sin(uAge * 3.0 + aDat.x * 30.0));
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */ `
        uniform float uDim;
        varying vec3 vCol; varying float vA;
        void main() {
          vec2 q = gl_PointCoord - vec2(0.5);
          float v = -q.y * 2.0; // -1 bottom .. 1 top
          float halfW = mix(0.30, 0.22, smoothstep(-0.9, 0.9, v));
          float ax = abs(q.x) / halfW;
          // paper body: soft rounded shape, a little narrower at the top
          float body = smoothstep(1.0, 0.78, ax) * smoothstep(-0.82, -0.55, v) * (1.0 - smoothstep(0.62, 0.86, v));
          float core = exp(-6.0 * (ax * ax * 0.6 + (v + 0.15) * (v + 0.15) * 1.6));
          float halo = smoothstep(0.34, 0.08, length(q));
          float a = (body * (0.5 + 0.6 * core) + halo * 0.2) * vA;
          vec3 col = mix(vCol, vec3(1.0, 0.94, 0.72), core * 0.55);
          gl_FragColor = vec4(col * a * 1.7 * uDim, 1.0);
        }`,
    })
    return { geo: g, mat: m }
  }, [])
}

function SkyLanterns() {
  const { geo, mat } = useLanterns()
  const { camera, size, gl } = useThree()

  useFrame(() => {
    const st = useValley.getState()
    const age = st.blown ? live.time - st.blowTime : -1
    mat.uniforms.uAge.value = age
    mat.uniforms.uPx.value = (size.height * gl.getPixelRatio()) / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2))
    mat.uniforms.uDim.value = 1 - 0.35 * wishPhase(age).on
  })

  return <points geometry={geo} material={mat} frustumCulled={false} renderOrder={4} />
}

/* ---------------------------------------------------------------- both together */

export default function Fireworks() {
  const { geo, mat } = useBursts()

  useFrame(() => {
    const st = useValley.getState()
    const age = st.blown ? live.time - st.blowTime : -1
    mat.uniforms.uTime.value = age
    // let the sky writing shine: make the other bursts softer while it is showing
    mat.uniforms.uDim.value = 1 - 0.8 * wishPhase(age).on
  })

  return (
    <>
      <points geometry={geo} material={mat} frustumCulled={false} />
      <SkyLanterns />
      <SkyWish />
    </>
  )
}
