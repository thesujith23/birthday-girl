// Where the story things stand along the walk:
//  1. the photo gallery (first half of the walk)
//  2. the Happy Birthday banner across the path
//  3. the cake on a table in a clearing, with her photo on a stand behind it (end of the walk)
import { PATH, heightAt } from '../world/terrain'

/** a spot beside the path: p = position along the walk (0..1), side = +1 right / -1 left */
function spotAt(p, side, off) {
  const c = PATH.getPointAt(p)
  const t = PATH.getTangentAt(p).setY(0).normalize()
  const rx = -t.z, rz = t.x // right of the walking direction
  const x = c.x + rx * off * side
  const z = c.z + rz * off * side
  // face back toward the path
  const yaw = Math.atan2(-rx * side, -rz * side)
  return { x, z, y: heightAt(x, z), yaw }
}

// -- 1. photo gallery: eight framed photos, alternating sides of the path
const GALLERY_P = [0.085, 0.13, 0.175, 0.22, 0.265, 0.31, 0.355, 0.40]
export const GALLERY_SPOTS = GALLERY_P.map((p, i) => ({ p, ...spotAt(p, i % 2 ? -1 : 1, 2.55), radius: 1.55 }))

// -- 2. Happy Birthday banner: two posts either side of the path, the banner across it
export const SIGN_P = 0.468
const SIGN_C = PATH.getPointAt(SIGN_P)
const SIGN_T = PATH.getTangentAt(SIGN_P).setY(0).normalize()
const SIGN_RX = -SIGN_T.z, SIGN_RZ = SIGN_T.x
const signPost = (side) => {
  const x = SIGN_C.x + SIGN_RX * 2.05 * side
  const z = SIGN_C.z + SIGN_RZ * 2.05 * side
  return { x, z, y: heightAt(x, z), radius: 0.8 }
}
export const SIGN = {
  p: SIGN_P,
  x: SIGN_C.x,
  z: SIGN_C.z,
  y: heightAt(SIGN_C.x, SIGN_C.z),
  // the banner faces back toward the walker
  yaw: Math.atan2(-SIGN_T.x, -SIGN_T.z),
  posts: [signPost(-1), signPost(1)],
}

// -- 3. the cake and the photo stand, in a clearing beside the path (end of the walk)
export const CAKE_P = 0.565
export const CAKE = { p: CAKE_P, ...spotAt(CAKE_P, 1, 3.1), radius: 4.9 }

// the walk ends in front of the cake
export const WALK_MAX = CAKE_P + 0.012

const CLEARINGS = [CAKE, ...GALLERY_SPOTS, ...SIGN.posts]

/** true inside the cake clearing, around a photo frame or a banner post: no flowers grow there */
export function isCleared(x, z, margin = 0) {
  for (const c of CLEARINGS) {
    const dx = x - c.x, dz = z - c.z, r = c.radius + margin
    if (dx * dx + dz * dz < r * r) return true
  }
  return false
}
