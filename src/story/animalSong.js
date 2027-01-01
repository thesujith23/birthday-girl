// The pals around the cake sing "Happy Birthday" in their own language:
// dogs go "bow-wow", cats go "meow", rabbits go "squeak-squeak".
// No audio files: every sound is made with the Web Audio API.
import { live } from '../store'
import { PALS } from './pals'

const BEAT = 0.5 // seconds per beat (120 bpm)
const REST = 0.8 // beats of breath between the lines

// "Happy Birthday" in C major, as MIDI notes with a length in beats
const LINES = [
  [[67, 0.75], [67, 0.25], [69, 1], [67, 1], [72, 1], [71, 2]],
  [[67, 0.75], [67, 0.25], [69, 1], [67, 1], [74, 1], [72, 2]],
  [[67, 0.75], [67, 0.25], [79, 1], [76, 1], [72, 1], [71, 1], [69, 2]],
  [[74, 0.75], [74, 0.25], [76, 1], [72, 1], [74, 1], [72, 2]],
]
const NOTES = []
{
  let b = 0
  for (const line of LINES) {
    line.forEach(([m, d], j) => { NOTES.push({ m, b, d, lineStart: j === 0 }); b += d })
    b += REST
  }
}
const SONG_BEATS = NOTES[NOTES.length - 1].b + NOTES[NOTES.length - 1].d
const GAP = 4.5 // seconds of quiet between two songs

// per-pal visual trigger (read by CakePals): when to open the mouth, for how long, how many syllables
export const palSing = PALS.map(() => ({ t: -99, dur: 0, syl: 2 }))
// per-pal tap trigger: live.time when she last tapped the animal
export const palPoke = PALS.map(() => -99)

let ctx = null, master = null, panners = []
let nearNow = false, stopped = false, ducked = false
let loopTimer = 0, generation = 0

function ensure() {
  if (ctx) return true
  const AC = window.AudioContext || window.webkitAudioContext
  if (!AC) return false
  ctx = new AC()
  master = ctx.createGain()
  master.gain.value = 0
  master.connect(ctx.destination)
  panners = PALS.map((_, i) => {
    if (!ctx.createStereoPanner) return master
    const p = ctx.createStereoPanner()
    p.pan.value = PALS.length > 1 ? (i / (PALS.length - 1)) * 1.5 - 0.75 : 0
    p.connect(master)
    return p
  })
  // the browser may start the audio paused until the next touch or key
  const resume = () => { if (ctx && ctx.state === 'suspended' && nearNow && !stopped) ctx.resume() }
  window.addEventListener('pointerdown', resume, { passive: true })
  window.addEventListener('touchstart', resume, { passive: true })
  window.addEventListener('keydown', resume)
  return true
}

/* ---------------------------------------------------------------- animal voices */

// dog: "bow-wow", two short falling growls
function dogVoice(t, f, dur, out) {
  const d1 = Math.min(0.2, dur * 0.34)
  const d2 = Math.min(0.42, Math.max(d1, dur - d1 - 0.06))
  const syl = (t0, d, f0, f1, g) => {
    const o = ctx.createOscillator(), o2 = ctx.createOscillator(), mix = ctx.createGain()
    const lp = ctx.createBiquadFilter(), env = ctx.createGain()
    o.type = 'sawtooth'
    o.frequency.setValueAtTime(f0 * 1.2, t0)
    o.frequency.exponentialRampToValueAtTime(f0, t0 + 0.035)
    o.frequency.exponentialRampToValueAtTime(f1, t0 + d)
    o2.type = 'square'
    o2.frequency.setValueAtTime(f0 * 2.4, t0)
    o2.frequency.exponentialRampToValueAtTime(f1 * 2, t0 + d)
    mix.gain.value = 0.3
    lp.type = 'lowpass'
    lp.Q.value = 3
    lp.frequency.setValueAtTime(Math.min(4200, f0 * 8 + 700), t0)
    lp.frequency.exponentialRampToValueAtTime(600, t0 + d)
    o.connect(lp)
    o2.connect(mix).connect(lp)
    env.gain.setValueAtTime(0.0001, t0)
    env.gain.exponentialRampToValueAtTime(g, t0 + 0.02)
    env.gain.exponentialRampToValueAtTime(0.0001, t0 + d)
    lp.connect(env).connect(out)
    o.start(t0); o.stop(t0 + d + 0.03)
    o2.start(t0); o2.stop(t0 + d + 0.03)
  }
  syl(t, d1, f, f * 0.8, 0.85) // "bow"
  syl(t + d1 + 0.05, d2, f * 1.15, f * 0.78, 0.9) // "wow"
}

// cat: "meow", one smooth syllable whose mouth opens, then closes
function catVoice(t, f, dur, out) {
  const d = Math.min(0.8, Math.max(0.34, dur * 0.8))
  const o = ctx.createOscillator(), o2 = ctx.createOscillator(), mix = ctx.createGain()
  const bp = ctx.createBiquadFilter(), lp = ctx.createBiquadFilter(), env = ctx.createGain()
  const vib = ctx.createOscillator(), vg = ctx.createGain()
  o.type = 'sawtooth'
  o.frequency.setValueAtTime(f * 1.2, t)
  o.frequency.exponentialRampToValueAtTime(f * 1.55, t + d * 0.35)
  o.frequency.exponentialRampToValueAtTime(f * 0.88, t + d)
  o2.type = 'triangle'
  o2.frequency.setValueAtTime(f * 2.4, t)
  o2.frequency.exponentialRampToValueAtTime(f * 3.1, t + d * 0.35)
  o2.frequency.exponentialRampToValueAtTime(f * 1.76, t + d)
  mix.gain.value = 0.35
  o.connect(bp)
  o2.connect(mix).connect(bp)
  bp.type = 'bandpass'
  bp.Q.value = 4
  bp.frequency.setValueAtTime(f * 1.3, t) // "m", mouth nearly closed
  bp.frequency.exponentialRampToValueAtTime(f * 3.6, t + d * 0.4) // "e"
  bp.frequency.exponentialRampToValueAtTime(f * 1.4, t + d) // "ow"
  lp.type = 'lowpass'
  lp.frequency.value = 3200
  env.gain.setValueAtTime(0.0001, t)
  env.gain.exponentialRampToValueAtTime(0.8, t + 0.06)
  env.gain.setValueAtTime(0.72, t + d * 0.55)
  env.gain.exponentialRampToValueAtTime(0.0001, t + d)
  vib.frequency.value = 6.5
  vg.gain.value = f * 0.025
  vib.connect(vg).connect(o.frequency)
  bp.connect(lp).connect(env).connect(out)
  o.start(t); o2.start(t); vib.start(t)
  o.stop(t + d + 0.05); o2.stop(t + d + 0.05); vib.stop(t + d + 0.05)
}

// rabbit: "squeak-squeak", two tiny high chirps
function rabbitVoice(t, f, dur, out) {
  const F = Math.min(f * 2.4, 2800)
  const d = Math.min(0.18, Math.max(0.1, dur * 0.3))
  const sq = (t0, g) => {
    const o = ctx.createOscillator(), env = ctx.createGain()
    o.type = 'sine'
    o.frequency.setValueAtTime(F * 0.82, t0)
    o.frequency.exponentialRampToValueAtTime(F * 1.14, t0 + d * 0.45)
    o.frequency.exponentialRampToValueAtTime(F * 0.96, t0 + d)
    env.gain.setValueAtTime(0.0001, t0)
    env.gain.exponentialRampToValueAtTime(g, t0 + 0.015)
    env.gain.exponentialRampToValueAtTime(0.0001, t0 + d)
    o.connect(env).connect(out)
    o.start(t0); o.stop(t0 + d + 0.03)
  }
  sq(t, 0.8)
  sq(t + d + 0.06, 0.7)
}

/* ---------------------------------------------------------------- the song */

function kindFreq(kind, midi) {
  const off = kind === 'dog' ? -7 : kind === 'rabbit' ? 12 : 0 // dogs sing low, rabbits sing high
  return 440 * Math.pow(2, (midi + off - 69) / 12)
}

function voiceAt(kind, t, f, dur, out) {
  if (kind === 'dog') dogVoice(t, f, dur, out)
  else if (kind === 'cat') catVoice(t, f, dur, out)
  else rabbitVoice(t, f, dur, out)
}

function playNote(note, i, tAt, dur, gain) {
  const out = ctx.createGain()
  out.gain.value = gain
  out.connect(panners[i])
  voiceAt(PALS[i].kind, tAt, kindFreq(PALS[i].kind, note.m), dur, out)
}

// a soft paw clap: a short burst of filtered noise
function clapAt(t, gain, i) {
  const len = 0.07
  const b = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * len), ctx.sampleRate)
  const d = b.getChannelData(0)
  for (let k = 0; k < d.length; k++) d[k] = (Math.random() * 2 - 1) * Math.pow(1 - k / d.length, 3)
  const s = ctx.createBufferSource()
  s.buffer = b
  const f = ctx.createBiquadFilter()
  f.type = 'bandpass'
  f.frequency.value = 1300 + Math.random() * 600
  f.Q.value = 1.1
  const e = ctx.createGain()
  e.gain.value = gain
  s.connect(f).connect(e).connect(panners[i])
  s.start(t)
}

// tap an animal: it hops and calls out in its own voice
export function pokePal(i) {
  if (!ensure()) return
  if (ctx.state === 'suspended') ctx.resume().catch(() => {})
  const now = ctx.currentTime
  master.gain.cancelScheduledValues(now)
  master.gain.setTargetAtTime(ducked ? 0.12 : 0.5, now, 0.1)
  const out = ctx.createGain()
  out.gain.value = 0.55
  out.connect(panners[i])
  const t = now + 0.03
  voiceAt(PALS[i].kind, t, kindFreq(PALS[i].kind, 72), 0.4, out)
  clapAt(t + 0.05, 0.12, i)
  palPoke[i] = live.time
}

function scheduleSong() {
  if (!ensure()) return
  if (ctx.state === 'suspended') ctx.resume().catch(() => {})
  const gen = ++generation
  const start = ctx.currentTime + 0.15
  const now = ctx.currentTime
  const mark = (j, sec, dur) => {
    palSing[j] = { t: live.time + sec, dur: Math.max(0.3, dur), syl: PALS[j].kind === 'cat' ? 1 : 2 }
  }
  NOTES.forEach((n, k) => {
    const dur = n.d * BEAT
    const tAt = start + n.b * BEAT
    const sec = Math.max(0, tAt - now)
    const last = k === NOTES.length - 1
    // a few paws clap at the start of each line of the song
    if (n.lineStart) for (let j = 0; j < 3; j++) clapAt(tAt + j * 0.045, 0.07, (k + j * 3) % PALS.length)
    if (last) {
      // everyone sings the last note together
      PALS.forEach((_, j) => {
        playNote(n, j, tAt + j * 0.035, dur, 0.22)
        clapAt(tAt + j * 0.03, 0.05, j)
        mark(j, sec + j * 0.035, dur)
      })
    } else {
      const i = k % PALS.length
      playNote(n, i, tAt, dur, 0.5)
      mark(i, sec, dur)
    }
  })
  loopTimer = setTimeout(() => {
    if (gen !== generation) return
    if (nearNow && !stopped) scheduleSong()
  }, (SONG_BEATS * BEAT + GAP) * 1000)
}

function startSong() {
  if (!ensure()) return
  if (ctx.state === 'suspended') ctx.resume().catch(() => {})
  master.gain.cancelScheduledValues(ctx.currentTime)
  master.gain.setTargetAtTime(ducked ? 0.12 : 0.5, ctx.currentTime, 0.25)
  scheduleSong()
}

function stopSong() {
  generation++
  clearTimeout(loopTimer)
  if (!ctx) return
  master.gain.cancelScheduledValues(ctx.currentTime)
  master.gain.setTargetAtTime(0, ctx.currentTime, 0.2)
}

/** call every frame: near = she is by the cake, blownNow = candles are out */
export function updateSong(near, blownNow) {
  stopped = blownNow
  if (stopped) {
    if (nearNow) { nearNow = false; stopSong() }
    return
  }
  if (near === nearNow) return
  nearNow = near
  if (nearNow) startSong()
  else stopSong()
}

/** make the song quiet while the mic listens for her breath (so the song does not blow the candles) */
export function duckSong(on) {
  ducked = on
  if (ctx && nearNow && !stopped) master.gain.setTargetAtTime(ducked ? 0.1 : 0.5, ctx.currentTime, 0.12)
}
