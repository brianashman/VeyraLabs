/**
 * How a hand holds things. A hold says which way the fingers point and the palm faces, which part of the hand touches,
 * and where that is; from it comes where the wrist must be. What stays in a hand (a pen, a phone, a scanner, a cup) has
 * its place in that hand here too, worked out from the same bent fingers, so that they touch it.
 */
import * as THREE from 'three'
import { pads, postures, type PostureName } from './handShape'

/** Which part of the hand is on the thing, in hand lengths, for the hand whose palm is turned to -x. */
const touch = (() => {
  const mean = (...points: THREE.Vector3[]) => points.reduce((sum, p) => sum.add(p), new THREE.Vector3()).divideScalar(points.length)
  const keys = pads(postures.keys), mouse = pads(postures.mouse), lie = pads(postures.lie), pen = pads(postures.pen)
  const pinch = pen[0].clone().addScaledVector(pen[4].clone().sub(pen[0]).normalize(), 0.024)
  // The pen lies in the fork of the hand and comes out between thumb and index.
  const fork = new THREE.Vector3(0.035, -0.45, 0.225), along = pinch.clone().sub(fork).normalize()
  return {
    keys: mean(keys[0], keys[1], keys[2]), mouse: mean(mouse[0], mouse[1]), lie: mean(lie[1], lie[2], new THREE.Vector3(-0.08, -0.3, 0)),
    pinch, along, tip: pinch.clone().addScaledVector(along, 0.225),
    /** Flat on the palm and the lower joints of the fingers. */
    palm: new THREE.Vector3(-0.08, -0.47, 0), phone: new THREE.Vector3(-0.098, -0.505, 0.18),
    /** The middle of what a closed hand is round. */
    fist: new THREE.Vector3(-0.13, -0.47, 0), cup: new THREE.Vector3(-0.295, -0.56, 0.07),
  }
})()
export type Touch = Exclude<keyof typeof touch, 'along' | 'pinch'>

export type Hold = { posture: PostureName; touch: Touch; at: THREE.Vector3; fingers: THREE.Vector3; palm: THREE.Vector3 }
export const hold = (): Hold => ({ posture: 'rest', touch: 'palm', at: new THREE.Vector3(), fingers: new THREE.Vector3(0, -1, 0), palm: new THREE.Vector3(-1, 0, 0) })

const x = new THREE.Vector3(), y = new THREE.Vector3(), z = new THREE.Vector3(), basis = new THREE.Matrix4(), spot = new THREE.Vector3()
/** The wrist for a hold: how it is turned and where it is, in the space the hold is given in. `s` is the side, 1 at +x. */
export function wristFor(h: Hold, s: number, long: number, turn: THREE.Quaternion, at: THREE.Vector3) {
  y.copy(h.fingers).normalize().negate()
  x.copy(h.palm).addScaledVector(y, -h.palm.dot(y)).normalize().multiplyScalar(-s)
  z.crossVectors(x, y)
  turn.setFromRotationMatrix(basis.makeBasis(x, y, z))
  return at.copy(h.at).sub(touching(h.touch, s, long, spot).applyQuaternion(turn))
}
/** Where the touching part is from the wrist, in the hand's own space. */
export const touching = (part: Touch, s: number, long: number, into: THREE.Vector3) => into.copy(touch[part]).multiplyScalar(long).multiply(y.set(s, 1, 1))

const DOWN = new THREE.Vector3(0, -1, 0)
/** Puts a thing in a hand for good. Its own -y is the way it points; `reach` is how far its point is below its middle. */
export function inHand(thing: THREE.Object3D, kind: 'pen' | 'phone' | 'scanner' | 'cup', s: number, long: number, reach = 0) {
  if (kind === 'pen') {
    const along = touch.along.clone().multiply(new THREE.Vector3(s, 1, 1))
    thing.quaternion.setFromUnitVectors(DOWN, along)
    touching('tip', s, long, thing.position).addScaledVector(along, -reach)
    return
  }
  touching(kind === 'phone' ? 'phone' : kind === 'cup' ? 'cup' : 'fist', s, long, thing.position)
  // A phone leans across the palm: one long edge at the root of the thumb, the fingers round the other, its foot on the little one.
  if (kind === 'phone') thing.rotation.set(2.1, 0, 0)
}
