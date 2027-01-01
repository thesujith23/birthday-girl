import { create } from 'zustand'

// tiny shared state for UI <-> 3D. Per-frame values live in refs/uniforms, never here.
export const useValley = create((set) => ({
  started: false,      // intro flight finished
  scrolled: 0,         // journey progress (0..WALK_MAX, coarse, for the UI)
  focus: null,         // { name, latin, position } while exploring a flower
  sound: false,
  atCake: false,       // camera is in front of the cake
  blown: false,        // she blew the candles
  blowTime: 0,         // live.time when the candles went out
  photo: null,         // index of the open photo (lightbox)
  photoUrls: [],       // discovered photo urls (null for a missing photo)
  set: (p) => set(p),
  blow: () => set((s) => (s.blown ? {} : { blown: true, blowTime: live.time })),
}))

// per-frame shared values (no React re-renders)
export const live = {
  time: 0,
  pointer: { x: 0, y: -100, z: 0, active: 0 },
  flowerHeads: [],     // [{ x, y, z, type, scale }] — butterflies land on these, clicks pick them
  headSets: {},        // flowerHeads is the union of these (3D flowers + photo flowers)
}
export function setHeads(key, list) {
  live.headSets[key] = list
  live.flowerHeads = Object.values(live.headSets).flat()
}
