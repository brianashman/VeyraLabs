/** Finds arms and hands that are inside the body, the desk or the chair, from the drawn shape itself. */
import * as THREE from 'three'
import { ringAt, SQUARE, type Ring } from '../src/places/body'
import { createPerson, type Pose, type Spec } from '../src/places/people'

type Trunk = { rings: Ring[]; waist: number; hips: THREE.Object3D; torso: THREE.Object3D; arms: { arm: THREE.Object3D; elbow: THREE.Object3D; wrist: THREE.Object3D; roll: THREE.Object3D; fingers: THREE.Object3D[] }[] }
const DEEP = 0.012

/** How deep, in metres, the worst point of an arm is in each thing; nothing listed is fine. `solids` are boxes, turned as they are. */
export function clips(person: THREE.Object3D, solids: { name: string; mesh: THREE.Mesh }[]) {
  const trunk = person.userData.trunk as Trunk, found: Record<string, number> = {}
  person.updateMatrixWorld(true)
  let body: THREE.SkinnedMesh | undefined
  person.traverse((o) => { if (o instanceof THREE.SkinnedMesh) body = o })
  const mesh = body!, bones = mesh.skeleton.bones as THREE.Object3D[], who = mesh.geometry.attributes.skinIndex, share = mesh.geometry.attributes.skinWeight
  const rest = mesh.geometry.attributes.position, world = new THREE.Vector3(), p = new THREE.Vector3()
  const lower = new Set(trunk.arms.flatMap((a) => [bones.indexOf(a.elbow), bones.indexOf(a.roll), bones.indexOf(a.wrist), ...a.fingers.map((f) => bones.indexOf(f))]))
  const note = (name: string, deep: number) => { if (deep > DEEP) found[name] = Math.max(found[name] ?? 0, +deep.toFixed(3)) }
  const boxes = solids.map((s) => {
    s.mesh.geometry.computeBoundingBox()
    s.mesh.updateWorldMatrix(true, false)
    return { name: s.name, box: s.mesh.geometry.boundingBox!, from: s.mesh.matrixWorld.clone().invert() }
  })
  for (let i = 0; i < rest.count; i++) {
    let held = 0
    for (let k = 0; k < 4; k++) if (lower.has(who.getComponent(i, k))) held += share.getComponent(i, k)
    if (held < 0.8) continue
    mesh.getVertexPosition(i, world).applyMatrix4(mesh.matrixWorld)
    // The trunk above the waist goes with the shoulders, below it with the hips.
    for (const upper of [true, false]) {
      const bone = upper ? trunk.torso : trunk.hips
      bone.worldToLocal(p.copy(world))
      const y = p.y + (upper ? trunk.waist : trunk.waist - trunk.torso.position.y)
      const [low, high] = upper ? [trunk.waist, trunk.rings[8][0]] : [trunk.rings[0][0] + 0.1, trunk.waist]
      if (y < low || y > high) continue
      const [, w, front, back] = ringAt(trunk.rings, y), d = p.z >= 0 ? front : back
      const out = (Math.abs(p.x / w) ** SQUARE + Math.abs(p.z / d) ** SQUARE) ** (1 / SQUARE)
      if (out < 1) note('body', (1 - out) * Math.min(w, d))
    }
    for (const { name, box, from } of boxes) {
      p.copy(world).applyMatrix4(from)
      if (box.containsPoint(p)) note(name, Math.min(box.max.x - p.x, p.x - box.min.x, box.max.y - p.y, p.y - box.min.y, box.max.z - p.z, p.z - box.min.z))
    }
  }
  return found
}

/**
 * A quick look at anybody's arms, talked to from eight sides in the poses that bring arms close to the body. The whole
 * check, with moods and a desk, is tools/people-check.mjs.
 */
export function arms(spec: Spec) {
  const worst = new Map<string, number>(), missed = new Map<string, number>()
  for (const pose of ['stand', 'armsCrossed', 'phone', 'sit', 'write', 'note', 'scan', 'lift', 'drive', 'cup'] as Pose[]) {
    const person = createPerson(spec, { pose })
    for (let i = 0; i < 8; i++) {
      const angle = (i / 8) * Math.PI * 2, eye = new THREE.Vector3(Math.sin(angle) * 1.3, 1.5, Math.cos(angle) * 1.3)
      person.address(eye)
      for (let k = 0; k < 24; k++) {
        person.update(1 / 20)
        if (k === 7 || k === 23) for (const deep of Object.values(clips(person.group, []))) worst.set(pose, Math.max(worst.get(pose) ?? 0, deep))
      }
      // An arm that misses its work altogether would be clear of the body too.
      const miss = person.typist().miss
      if (miss > 0.06) missed.set(pose, Math.max(missed.get(pose) ?? 0, miss))
      person.address(undefined)
    }
  }
  return [...worst].map(([pose, deep]) => `an arm goes ${Math.round(deep * 1000)} mm into the body (${pose})`)
    .concat([...missed].map(([pose, far]) => `a hand is ${Math.round(far * 100)} cm from its work (${pose})`))
}
