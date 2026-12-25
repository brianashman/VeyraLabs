/**
 * Small things that can be used for no reason but that a place with people in it has them. Each factory draws one
 * and says what using it does, so every place picks its own few. None of them matters to a job.
 */
import * as THREE from 'three'
import { own, type Kit } from '../night/kit'
import type { Deed } from './sound'

export type Thing = {
  id: string
  /** What it says when looked at, after the key: "Make a coffee". */
  name: string
  at: [number, number, number]; box: [number, number, number]
  deed: Deed
  /** Does it, and says in a line what happened. */
  use: () => string
  update?: (seconds: number) => void
}

type At = { x: number; y?: number; z: number; turn?: number }
const steel = 0x8b9197, dark = 0x2b3033, white = 0xf4f1e8
const lines = (...all: string[]) => {
  let i = 0
  return () => all[i++ % all.length]
}
const solid = (color: number, rough = 0.5, metal = 0) => new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal })
const mesh = (scene: THREE.Object3D, shape: THREE.BufferGeometry, material: THREE.Material, x: number, y: number, z: number) => {
  const made = new THREE.Mesh(shape, material)
  made.position.set(x, y, z)
  scene.add(made)
  return made
}

/** A coffee machine on whatever is at height y. */
export function coffee(kit: Kit, at: At & { y: number }): Thing {
  const k = kit.at(at.x, at.y, at.z, at.turn ?? 0)
  own('coffee', () => {
    k.box(0, 0, -0.06, 0.26, 0.38, 0.14, dark, { surface: 'satin' })
    k.box(0, 0.26, 0.05, 0.26, 0.12, 0.12, dark, { surface: 'satin' })
    k.box(0, 0, 0.05, 0.26, 0.03, 0.14, steel, { surface: 'metal' })
    k.box(0, 0.03, 0.06, 0.08, 0.1, 0.08, white, { surface: 'satin' })
    k.box(0.07, 0.31, 0.112, 0.022, 0.022, 0.008, 0xefb85f, { surface: 'glow', power: 1.6 })
  })
  return { id: 'coffee', name: 'Make a coffee', at: [at.x, at.y + 0.2, at.z], box: [0.34, 0.42, 0.34], deed: 'coffee', use: lines('The machine grinds and hisses. It smells of morning.', 'A second one. No judgement here.', 'Out of milk. It is in the fridge, apparently.') }
}

/** A water cooler standing on the floor. */
export function cooler(kit: Kit, at: At): Thing {
  const k = kit.at(at.x, 0, at.z, at.turn ?? 0)
  own('cooler', () => {
    k.box(0, 0, 0, 0.34, 0.95, 0.34, 0xd9d8d0, { surface: 'satin' })
    k.box(0, 0.95, 0, 0.26, 0.4, 0.26, 0x7fb3d0, { surface: 'metal' })
    k.box(0, 0.72, 0.19, 0.05, 0.05, 0.03, 0x2f6fb0)
  })
  return { id: 'cooler', name: 'Pour a cup of water', at: [at.x, 0.9, at.z], box: [0.42, 1, 0.42], deed: 'pour', use: lines('Cold. Three bubbles rise.', 'You are now very well hydrated.') }
}

/** A brass counter bell at height y. */
export function bell(scene: THREE.Scene, at: At & { y: number }): Thing {
  const brass = solid(0xc4a45c, 0.3, 0.8), group = new THREE.Group()
  group.userData.object = 'bell'
  scene.add(group)
  mesh(group, new THREE.CylinderGeometry(0.075, 0.08, 0.02, 14), solid(0x2b3033), at.x, at.y + 0.01, at.z)
  mesh(group, new THREE.SphereGeometry(0.068, 14, 7, 0, Math.PI * 2, 0, Math.PI / 2), brass, at.x, at.y + 0.02, at.z)
  mesh(group, new THREE.CylinderGeometry(0.012, 0.012, 0.03, 8), brass, at.x, at.y + 0.1, at.z)
  return { id: 'bell', name: 'Ring the bell', at: [at.x, at.y + 0.06, at.z], box: [0.2, 0.16, 0.2], deed: 'bell', use: lines('Ding.', 'Ding. Ana does not look amused.', 'Ding ding ding. Please stop.') }
}

/** A telephone that is already in the room. */
export function handset(at: At & { y: number }, ...said: string[]): Thing {
  return { id: 'handset', name: 'Pick up the desk phone', at: [at.x, at.y, at.z], box: [0.3, 0.16, 0.26], deed: 'ring', use: lines(...said) }
}

/** A light switch on a wall. `set` turns the lights it works on or off. */
export function lights(at: At & { y: number }, set: (on: boolean) => void): Thing {
  let on = true
  return { id: 'lights', name: 'Lights', at: [at.x, at.y, at.z], box: [0.18, 0.18, 0.18], deed: 'switch', use: () => { set((on = !on)); return on ? 'Lights on.' : 'Lights off. Daylight only.' } }
}

/** A waste bin; using it throws a ball of paper in. */
export function bin(kit: Kit, scene: THREE.Scene, at: At): Thing {
  const k = kit.at(at.x, 0, at.z, at.turn ?? 0)
  for (const [u, v, w, d] of [[0, -0.14, 0.3, 0.02], [0, 0.14, 0.3, 0.02], [-0.14, 0, 0.02, 0.26], [0.14, 0, 0.02, 0.26]]) k.box(u, 0, v, w, 0.34, d, 0x4a5258, { surface: 'metal' })
  const paper = solid(0xe8e6dc, 0.9)
  let ball: THREE.Mesh | undefined, t = 1, thrown = 0
  const from = k.point(0, 1.25, 0.9)
  return {
    id: 'paper-bin', name: 'Throw a paper ball', at: [at.x, 0.25, at.z], box: [0.36, 0.5, 0.36], deed: 'paper',
    use: () => {
      ball ??= mesh(scene, new THREE.IcosahedronGeometry(0.05, 0), paper, 0, 0, 0)
      t = 0
      return `In. That is ${++thrown} out of ${thrown}.`
    },
    update: (seconds) => {
      if (!ball || t >= 1) return
      t = Math.min(1, t + seconds * 1.5)
      ball.position.set(from.x + (at.x - from.x) * t, from.y + (0.06 - from.y) * t + Math.sin(t * Math.PI) * 0.5, from.z + (at.z - from.z) * t)
      ball.rotation.set(t * 9, t * 5, 0)
    },
  }
}

/** A fish tank on its stand. Feeding it brings the fish up. */
export function fishTank(kit: Kit, scene: THREE.Scene, at: At): Thing {
  const turn = at.turn ?? 0, k = kit.at(at.x, 0, at.z, turn)
  own('fish tank', () => {
  k.box(0, 0, 0, 0.8, 0.82, 0.34, 0x9a7552, { surface: 'satin' })
  k.box(0, 0.82, 0, 0.76, 0.03, 0.32, dark, { surface: 'satin' })
  k.box(0, 0.85, 0, 0.72, 0.04, 0.28, 0xb9a47c)
  k.box(0, 1.27, 0, 0.76, 0.04, 0.32, dark, { surface: 'satin' })
  for (const u of [-0.368, 0.368]) for (const v of [-0.148, 0.148]) k.box(u, 0.85, v, 0.022, 0.42, 0.022, dark, { surface: 'satin' })
  k.box(0, 1.255, 0, 0.6, 0.012, 0.06, 0xbfe6ff, { surface: 'glow', power: 1.2 })
  for (let i = 0; i < 5; i++) k.box(-0.28 + i * 0.05, 0.89, -0.07 + (i % 2) * 0.03, 0.012, 0.12 + (i % 3) * 0.05, 0.012, 0x4f8a52, { jitter: 0.3 })
  })
  const water = mesh(scene, new THREE.BoxGeometry(0.73, 0.38, 0.29), new THREE.MeshStandardMaterial({ color: 0x6fc3df, transparent: true, opacity: 0.22, roughness: 0.05, depthWrite: false }), at.x, 1.07, at.z)
  water.rotation.y = turn
  water.userData.object = 'fish tank'
  const body = new THREE.ConeGeometry(0.022, 0.075, 6).rotateX(Math.PI / 2)
  const tail = new THREE.ConeGeometry(0.018, 0.03, 4).rotateX(Math.PI / 2).translate(0, 0, -0.048)
  const fish = [0xe8833a, 0xe8833a, 0xf2c14e, 0x4a90d9, 0xd9534f].map((color, i) => {
    const one = new THREE.Group()
    one.userData.object = 'fish tank'
    one.add(new THREE.Mesh(body, solid(color)), new THREE.Mesh(tail, solid(color)))
    scene.add(one)
    return { one, speed: 0.5 + i * 0.13, phase: i * 1.7, y: 0.97 + (i % 3) * 0.08, z: -0.07 + (i % 4) * 0.045 }
  })
  let time = 0, fed = 0
  const swim = (seconds: number) => {
    time += seconds
    fed = Math.max(0, fed - seconds)
    for (const f of fish) {
      const a = time * f.speed + f.phase, u = Math.sin(a) * 0.28
      const up = fed > 0 ? Math.min(1, fed, 6 - fed) : 0
      f.one.position.copy(k.point(u, f.y + Math.sin(a * 2.3) * 0.015 + (1.2 - f.y) * up, f.z))
      f.one.rotation.y = turn + (Math.cos(a) > 0 ? Math.PI / 2 : -Math.PI / 2)
    }
  }
  swim(0)
  return { id: 'fish', name: 'Feed the fish', at: [at.x, 1.07, at.z], box: [0.8, 0.5, 0.4], deed: 'splash', use: () => { fed = 6; return 'A pinch of flakes. Everyone comes up.' }, update: swim }
}

/** Hidden: a rubber duck to explain things to. */
export function duck(scene: THREE.Scene, at: At & { y: number }): Thing {
  const yellow = solid(0xf2c531, 0.4), group = new THREE.Group()
  const part = (shape: THREE.BufferGeometry, material: THREE.Material, x: number, y: number, z: number) => {
    const made = new THREE.Mesh(shape, material)
    made.position.set(x, y, z)
    group.add(made)
  }
  part(new THREE.SphereGeometry(0.05, 10, 7).scale(1, 0.72, 1.25), yellow, 0, 0.038, 0)
  part(new THREE.SphereGeometry(0.031, 10, 7), yellow, 0, 0.095, 0.035)
  part(new THREE.ConeGeometry(0.014, 0.03, 6).rotateX(Math.PI / 2), solid(0xe8833a), 0, 0.09, 0.072)
  for (const s of [-1, 1]) part(new THREE.SphereGeometry(0.005, 6, 6), solid(0x1d1a19), s * 0.017, 0.103, 0.059)
  group.position.set(at.x, at.y, at.z)
  group.rotation.y = at.turn ?? 0
  group.userData.object = 'duck'
  scene.add(group)
  return { id: 'duck', name: 'Explain the problem to the duck', at: [at.x, at.y + 0.06, at.z], box: [0.16, 0.16, 0.16], deed: 'squeak', use: lines('The duck listens. It suggests you read the error again.', '“And what changed last?” the duck does not say, loudly.', 'The duck has seen this before. It is nearly always permissions or DNS.') }
}

/** Hidden: the server nobody dares to switch off. */
export function oldServer(kit: Kit, at: At): Thing {
  const k = kit.at(at.x, 0, at.z, at.turn ?? 0)
  own('old-server', () => {
    k.box(0, 0, 0, 0.24, 0.48, 0.42, 0xc9bea0, { surface: 'satin' })
    for (const y of [0.36, 0.29]) k.box(0, y, 0.212, 0.16, 0.045, 0.006, 0x8f866f)
    k.box(-0.06, 0.2, 0.212, 0.03, 0.03, 0.008, 0x6b6450)
    k.box(0.05, 0.21, 0.212, 0.012, 0.012, 0.006, 0x5dd68a, { surface: 'glow', power: 2 })
    for (let i = 0; i < 6; i++) k.box(0, 0.04 + i * 0.022, 0.212, 0.18, 0.006, 0.004, 0x8f866f)
    k.box(0.02, 0.4, 0.214, 0.14, 0.05, 0.002, 0xf2df7a)
  })
  return { id: 'old-server', name: 'Read the note on the old server', at: [at.x, 0.3, at.z], box: [0.28, 0.5, 0.46], deed: 'paper', use: () => '“DO NOT SWITCH OFF. Nobody knows what it does. Uptime: 2,847 days.”' }
}
