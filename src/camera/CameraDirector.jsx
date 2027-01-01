import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import gsap from 'gsap'
import { PATH, heightAt } from '../world/terrain'
import { useValley, live } from '../store'
import { windUniforms } from '../shaders/wind'
import { SPECIES } from '../flowers/geometry'
import { CAKE, GALLERY_SPOTS, SIGN, WALK_MAX } from '../story/layout'

const damp = THREE.MathUtils.damp
const smoothstep = THREE.MathUtils.smoothstep
const clamp = THREE.MathUtils.clamp

/**
 * Cinematic camera:
 *  - intro: a wide view over the garden glides down to flower-head height
 *  - desktop: scroll / arrow keys walk the path;  mobile: one-finger swipe walks (with glide) and turns
 *  - drag: look around   - mouse move: flowers bend away from the cursor
 *  - the view turns gently toward each photo frame, the birthday banner and the cake
 *  - after the candles are blown, the view lifts toward the night sky and fireworks
 *  - click / tap a flower: fly in to explore it; click empty space, scroll, Esc or the button to return
 */
export default function CameraDirector() {
  const { camera, gl, size } = useThree()
  const focus = useValley((s) => s.focus)
  const s = useMemo(() => ({
    p: 0, pT: 0, intro: 0, yaw: 0, pitch: 0, yawT: 0, pitchT: 0, f: 0,
    lastInput: 0, drag: null, moved: 0, pointerT: 0, cx: 0, cy: 0, cxS: 0, cyS: 0,
    touchVel: 0, touching: false, skyB: 0,
    pos: new THREE.Vector3(), look: new THREE.Vector3(), focusPos: new THREE.Vector3(), focusLook: new THREE.Vector3(),
  }), [])
  const tmp = useMemo(() => ({ a: new THREE.Vector3(), b: new THREE.Vector3(), ray: new THREE.Raycaster(), ndc: new THREE.Vector2(), q: new THREE.Vector3(), c: new THREE.Vector3() }), [])
  const fTween = useRef()

  // intro flight
  useEffect(() => {
    const q = new URLSearchParams(window.location.search)
    if (q.has('p')) { s.intro = 1; s.p = s.pT = clamp(Number(q.get('p')), 0, WALK_MAX); useValley.getState().set({ started: true }); return }
    const tw = gsap.to(s, { intro: 1, duration: 5, ease: 'power2.inOut', delay: 0.4, onComplete: () => useValley.getState().set({ started: true }) })
    return () => tw.kill()
  }, [])

  // focus in / out on a flower
  useEffect(() => {
    fTween.current?.kill()
    if (focus) {
      const h = focus.position
      const dir = tmp.a.set(camera.position.x - h.x, 0, camera.position.z - h.z).normalize()
      s.focusLook.set(h.x, h.y + 0.02, h.z)
      s.focusPos.set(h.x + dir.x * 0.75, h.y + 0.3, h.z + dir.z * 0.75)
      fTween.current = gsap.to(s, { f: 1, duration: 1.8, ease: 'power3.inOut' })
    } else {
      fTween.current = gsap.to(s, { f: 0, duration: 1.6, ease: 'power3.inOut' })
    }
  }, [focus])

  // input
  useEffect(() => {
    const el = gl.domElement
    const leaveFocus = () => useValley.getState().focus && useValley.getState().set({ focus: null })
    const walkBy = (d) => { s.pT = clamp(s.pT + d, 0, WALK_MAX) }

    const onWheel = (e) => {
      e.preventDefault()
      if (s.intro < 0.98) return
      leaveFocus()
      s.touchVel = 0
      walkBy(e.deltaY * 0.00013)
      s.lastInput = live.time
    }
    const pointerToRay = (clientX, clientY) => {
      const r = el.getBoundingClientRect()
      tmp.ndc.set(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1)
      tmp.ray.setFromCamera(tmp.ndc, camera)
      return tmp.ray.ray
    }
    const groundHit = (ray) => {
      // march the height field
      let prev = 0
      for (let t = 0.5; t < 90; t += t < 10 ? 0.15 : 0.6) {
        ray.at(t, tmp.q)
        if (tmp.q.y < heightAt(tmp.q.x, tmp.q.z) + 0.35) {
          ray.at((t + prev) / 2, tmp.q)
          return tmp.q
        }
        prev = t
      }
      return null
    }
    const nearestFlower = (ray) => {
      let best = null, bd = 1e9
      for (const h of live.flowerHeads) {
        tmp.b.set(h.x - camera.position.x, h.y - camera.position.y, h.z - camera.position.z)
        const along = tmp.b.dot(ray.direction)
        if (along < 0.3 || along > 22) continue
        const perp = Math.sqrt(Math.max(0, tmp.b.lengthSq() - along * along))
        const tol = 0.06 + 0.1 * h.s + along * 0.004
        if (perp < tol && along < bd) { bd = along; best = h }
      }
      return best
    }
    const tapFlower = (clientX, clientY) => {
      const h = nearestFlower(pointerToRay(clientX, clientY))
      if (h) {
        const sp = SPECIES[h.type]
        useValley.getState().set({ focus: { name: sp.name, latin: sp.latin, position: { x: h.x, y: h.y, z: h.z }, id: Math.random() } })
      } else leaveFocus()
    }

    // ---- mouse (pointer) look + click
    const onDown = (e) => {
      if (e.pointerType === 'touch') return
      s.drag = { x: e.clientX, y: e.clientY, yaw: s.yawT, pitch: s.pitchT }
      s.moved = 0
      el.setPointerCapture?.(e.pointerId)
    }
    const onMove = (e) => {
      if (e.pointerType === 'touch') return
      if (s.drag) {
        const dx = e.clientX - s.drag.x, dy = e.clientY - s.drag.y
        s.moved = Math.max(s.moved, Math.hypot(dx, dy))
        s.yawT = s.drag.yaw - dx * 0.004
        s.pitchT = clamp(s.drag.pitch - dy * 0.003, -0.5, 0.45)
        s.lastInput = live.time
        el.style.cursor = 'grabbing'
        return
      }
      const rr = el.getBoundingClientRect()
      s.cx = ((e.clientX - rr.left) / rr.width) * 2 - 1
      s.cy = -(((e.clientY - rr.top) / rr.height) * 2 - 1)
      const ray = pointerToRay(e.clientX, e.clientY)
      const hit = groundHit(ray)
      if (hit) {
        windUniforms.uPointer.value.copy(hit)
        s.pointerT = live.time
      }
      el.style.cursor = nearestFlower(ray) ? 'pointer' : 'grab'
    }
    const onUp = (e) => {
      if (e.pointerType === 'touch') return
      const wasClick = s.drag && s.moved < 6
      s.drag = null
      el.style.cursor = 'grab'
      if (!wasClick || s.intro < 0.98) return
      tapFlower(e.clientX, e.clientY)
    }
    const onKey = (e) => {
      if (e.key === 'Escape') leaveFocus()
      if (s.intro < 0.98) return
      if (e.key === 'ArrowDown' || e.key === 'ArrowRight' || e.key === 'PageDown') { s.touchVel = 0; walkBy(0.035); leaveFocus() }
      if (e.key === 'ArrowUp' || e.key === 'ArrowLeft' || e.key === 'PageUp') { s.touchVel = 0; walkBy(-0.035); leaveFocus() }
      s.lastInput = live.time
    }

    // ---- touch: one finger. Swipe up/down walks (with glide), swipe left/right turns. Tap picks a flower.
    let touch = null
    const onTouchStart = (e) => {
      if (e.touches.length !== 1) { touch = null; s.touching = false; return }
      const t = e.touches[0]
      touch = { x: t.clientX, y: t.clientY, yaw: s.yawT, moved: 0, vy: 0, lastY: t.clientY, lastT: performance.now() }
      s.touching = true
      s.touchVel = 0
    }
    const onTouchMove = (e) => {
      if (!touch || e.touches.length !== 1) return
      if (e.cancelable) e.preventDefault()
      const t = e.touches[0]
      const dx = t.clientX - touch.x, dy = t.clientY - touch.y
      touch.moved = Math.max(touch.moved, Math.hypot(dx, dy))
      if (s.intro < 0.98) return
      const now = performance.now()
      const dt = Math.max(8, now - touch.lastT)
      const stepY = t.clientY - touch.lastY
      touch.vy = -stepY / dt // progress per ms, positive = finger up = walk forward
      touch.lastY = t.clientY
      touch.lastT = now
      leaveFocus()
      walkBy(-stepY * 0.00009)
      s.yawT = touch.yaw - dx * 0.0045
      s.lastInput = live.time
      // mouse-pointer look is off on touch
      s.cx = 0; s.cy = 0
    }
    const onTouchEnd = (e) => {
      const t0 = touch
      touch = null
      s.touching = false
      if (!t0) return
      if (t0.moved < 10 && s.intro >= 0.98 && e.changedTouches && e.changedTouches.length) {
        const t = e.changedTouches[0]
        tapFlower(t.clientX, t.clientY)
        s.touchVel = 0
        return
      }
      // glide on after the finger lifts
      s.touchVel = clamp(t0.vy * 1000 * 0.15, -0.05, 0.05)
      s.lastInput = live.time
    }
    const onTouchCancel = () => { touch = null; s.touching = false; s.touchVel = 0 }

    el.style.cursor = 'grab'
    el.addEventListener('wheel', onWheel, { passive: false })
    el.addEventListener('pointerdown', onDown)
    el.addEventListener('pointermove', onMove)
    el.addEventListener('pointerup', onUp)
    el.addEventListener('touchstart', onTouchStart, { passive: true })
    el.addEventListener('touchmove', onTouchMove, { passive: false })
    el.addEventListener('touchend', onTouchEnd, { passive: true })
    el.addEventListener('touchcancel', onTouchCancel, { passive: true })
    window.addEventListener('keydown', onKey)
    return () => {
      el.removeEventListener('wheel', onWheel)
      el.removeEventListener('pointerdown', onDown)
      el.removeEventListener('pointermove', onMove)
      el.removeEventListener('pointerup', onUp)
      el.removeEventListener('touchstart', onTouchStart)
      el.removeEventListener('touchmove', onTouchMove)
      el.removeEventListener('touchend', onTouchEnd)
      el.removeEventListener('touchcancel', onTouchCancel)
      window.removeEventListener('keydown', onKey)
    }
  }, [camera, gl])

  useFrame((_, dtRaw) => {
    const dt = Math.min(dtRaw, 0.05), t = live.time
    const state = useValley.getState()

    // glide after a touch swipe
    if (Math.abs(s.touchVel) > 0.001 && !s.drag) {
      s.touchVel *= Math.exp(-dt * 2.4)
      if (s.intro >= 0.98) s.pT = clamp(s.pT + s.touchVel * dt, 0, WALK_MAX)
    }

    // idle: let the look relax back and drift very slowly forward and around
    const idle = t - s.lastInput
    if (!s.drag && !s.touching && idle > 6) {
      s.yawT = damp(s.yawT, Math.sin(t * 0.05) * 0.3, 0.4, dt)
      s.pitchT = damp(s.pitchT, -0.04 + Math.sin(t * 0.07) * 0.03, 0.4, dt)
      // the slow idle drift waits in front of the cake
      const holdCake = Math.abs(s.pT - CAKE.p) < 0.034
      if (s.intro >= 1 && !state.focus && !holdCake) s.pT = Math.min(WALK_MAX, s.pT + dt * 0.0016)
    }
    s.p = damp(s.p, s.pT, 1.2, dt)
    // the view follows the cursor slightly, on top of any drag-look
    s.cxS = damp(s.cxS, s.cx, 2, dt)
    s.cyS = damp(s.cyS, s.cy, 2, dt)
    s.yaw = damp(s.yaw, s.yawT - s.cxS * 0.2, 5, dt)
    s.pitch = damp(s.pitch, s.pitchT + s.cyS * 0.1, 5, dt)
    windUniforms.uPointerOn.value = damp(windUniforms.uPointerOn.value, t - s.pointerT < 1.5 ? 1 : 0, 3, dt)

    // path pose
    const p = Math.min(s.p, WALK_MAX)
    const a = PATH.getPointAt(p, tmp.a)
    a.y = heightAt(a.x, a.z) + 0.88 + Math.sin(t * 0.6) * 0.025 // flower-head height
    const ahead = PATH.getPointAt(Math.min(p + 0.03, 1), tmp.b)
    const dir = ahead.sub(a).setY(0).normalize()
    // drag-look: turn the forward direction
    const cy = Math.cos(s.yaw), sy = Math.sin(s.yaw)
    const fx = dir.x * cy - dir.z * sy, fz = dir.x * sy + dir.z * cy
    const lookPath = tmp.q.set(a.x + fx * 6, a.y - 0.24 + Math.tan(s.pitch) * 6, a.z + fz * 6)

    // gaze: each photo frame, then the birthday banner
    const gz = tmp.c
    for (const m of GALLERY_SPOTS) {
      const d = Math.abs(p - m.p)
      if (d > 0.034) continue
      const w = (1 - smoothstep(d, 0, 0.034)) * 0.99
      lookPath.lerp(gz.set(m.x, m.y + 1.45, m.z), w)
    }
    {
      // look at the banner from about 6 m before the gate, so the whole banner fits the phone screen
      const d = Math.abs(p - (SIGN.p - 0.05))
      if (d < 0.038) {
        const w = (1 - smoothstep(d, 0, 0.038)) * 0.9
        lookPath.lerp(gz.set(SIGN.x, SIGN.y + 1.95, SIGN.z), w)
      }
    }
    // the cake at the end of the walk
    const cw = smoothstep(p, CAKE.p - 0.06, CAKE.p - 0.028) * (1 - smoothstep(p, CAKE.p + 0.012, CAKE.p + 0.045))
    if (cw > 0) lookPath.lerp(gz.set(CAKE.x, CAKE.y + 1.3, CAKE.z), cw)

    // after the candles are blown, lift the view toward the night sky and the fireworks
    s.skyB = damp(s.skyB, state.blown ? cw : 0, 1.0, dt)
    if (s.skyB > 0.001) {
      const dx = CAKE.x - a.x, dz = CAKE.z - a.z, dl = Math.hypot(dx, dz) || 1
      lookPath.lerp(gz.set(a.x + (dx / dl) * 26, a.y + 12, a.z + (dz / dl) * 26), s.skyB * 0.9)
    }

    // intro: a wide view across the garden, gliding forward and down into the flowers
    const e = s.intro
    s.pos.set(THREE.MathUtils.lerp(a.x + 3, a.x, e), THREE.MathUtils.lerp(a.y + 4.2, a.y, e), THREE.MathUtils.lerp(a.z + 16, a.z, e))
    s.look.set(THREE.MathUtils.lerp(a.x - 1, lookPath.x, e), THREE.MathUtils.lerp(a.y - 1.2, lookPath.y, e), THREE.MathUtils.lerp(a.z - 14, lookPath.z, e))
    // exploring a flower
    if (s.f > 0) {
      s.pos.lerp(s.focusPos, s.f)
      s.look.lerp(s.focusLook, s.f)
    }
    camera.position.copy(s.pos)
    camera.lookAt(s.look)

    const atCake = s.intro >= 0.98 && Math.abs(p - CAKE.p) < 0.034
    if (state.atCake !== atCake) state.set({ atCake })
    if (Math.abs(state.scrolled - s.p) > 0.008) state.set({ scrolled: s.p })
  })
  return null
}
