/** What lies about the security room and can be moved. Each is drawn around its own origin; the stage places it. */
import * as THREE from 'three'
import { panel, type Kit } from '../night/kit'
import { screenMaterial, sign } from '../night/textures'
import { officeChair } from '../cases/props'
import type { Stage } from '../stage/stage'
import type { Relation } from '../stage/layout'

const dark = 0x1f2429, steel = 0x7d858d
const satin = { surface: 'satin' } as const, metal = { surface: 'metal' } as const

const block = (group: THREE.Group, w: number, h: number, d: number, color: number, x: number, y: number, z: number) => {
  const part = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshStandardMaterial({ color, roughness: 0.6 }))
  part.position.set(x, y, z)
  group.add(part)
}

export const mug = (stage: Stage, id: string, color: number, rel: Relation) => stage.thing(id, { rel, mass: 0.35, name: 'the mug' }, (k) => {
  k.box(0, 0, 0, 0.085, 0.11, 0.085, color, satin)
  k.box(0.055, 0.03, 0, 0.025, 0.06, 0.02, color, satin)
})

/** A sheet or a note: it lies where it is put, and is not worth simulating. */
export const paper = (stage: Stage, id: string, color: number, w: number, d: number, rel: Relation) => stage.thing(id, { rel, kind: 'fixed' }, (k) => {
  k.box(0, 0, 0, w, 0.005, d, color)
})

export const headset = (stage: Stage, rel: Relation) => stage.thing('headset', { rel, mass: 0.3, name: 'the headset' }, (k) => {
  k.box(0, 0.045, 0, 0.2, 0.03, 0.05, dark, satin)
  for (const u of [-0.1, 0.1]) k.box(u, 0, 0, 0.06, 0.06, 0.09, 0x101316, satin)
})

export const takeaway = (stage: Stage, id: string, rel: Relation) => stage.thing(id, { rel, mass: 0.4, name: 'the takeaway box' }, (k) => {
  k.box(0, 0, 0, 0.22, 0.09, 0.18, 0xc9a36a)
})

export const pizza = (stage: Stage, rel: Relation) => stage.thing('pizza box', { rel, mass: 0.5, name: 'the pizza box' }, (k) => {
  k.box(0, 0, 0, 0.38, 0.05, 0.38, 0xc9a36a)
})

export const deskLamp = (stage: Stage, rel: Relation) => stage.thing('desk lamp', { rel, mass: 1.6, name: 'the desk lamp' }, (k) => {
  k.box(0, 0, 0, 0.18, 0.04, 0.16, dark, metal)
  k.box(0, 0.04, 0, 0.025, 0.38, 0.025, steel, metal)
  k.box(0.05, 0.4, 0, 0.16, 0.07, 0.12, 0xd9a52e, satin)
  k.box(0.07, 0.395, 0, 0.1, 0.008, 0.08, 0xffe2b0, { surface: 'glow', power: 1.6 })
})

export const books = (stage: Stage, id: string, colors: number[], rel: Relation) => stage.thing(id, { rel, mass: 1.5, name: 'the books' }, (k) => {
  colors.forEach((c, i) => k.box(0, i * 0.035, 0, 0.2, 0.035, 0.26, c, { turn: i * 0.12 }))
})

export const report = (stage: Stage, rel: Relation) => stage.thing('incident report', { rel, kind: 'fixed' }, (k, group) => {
  k.box(0, 0, 0, 0.34, 0.03, 0.26, 0x8e3b30, satin)
  panel(group as unknown as THREE.Scene, 0.24, 0.07, screenMaterial(sign('INCIDENT REPORT', '#f4f1e8', '#23302e', 512, 150, 50), 0.85), new THREE.Vector3(0, 0.032, 0), 0, -Math.PI / 2)
})

/** The duty phone. Returns its lamp, which the room lights while it rings. */
export function dutyPhone(stage: Stage, rel: Relation) {
  const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.022, 10, 10), new THREE.MeshBasicMaterial({ color: 0x3a2a20 }))
  // It is rung and answered where it lies, so it is not there to be carried off.
  stage.thing('duty phone', { rel, kind: 'fixed' }, (_, group) => {
    block(group, 0.24, 0.06, 0.2, 0x23282e, 0, 0.03, 0)
    block(group, 0.07, 0.05, 0.22, 0x2f353d, -0.07, 0.085, 0)
    block(group, 0.1, 0.012, 0.07, 0x86b8a0, 0.04, 0.066, -0.04)
    lamp.position.set(0.08, 0.07, 0.06)
    group.add(lamp)
  })
  return lamp
}

export const telephone = (stage: Stage, rel: Relation) => stage.thing('front desk phone', { rel, mass: 0.9, name: 'the phone' }, (k) => {
  k.box(0, 0, 0, 0.22, 0.06, 0.18, dark, satin)
})

export const bag = (stage: Stage, id: string, color: number, [w, h, d]: [number, number, number], rel: Relation) => stage.thing(id, { rel, mass: 3, name: 'the bag' }, (k) => {
  k.box(0, 0, 0, w, h, d, color)
})

export const carton = (stage: Stage, id: string, [w, h, d]: [number, number, number], rel: Relation) => stage.thing(id, { rel, mass: 4, friction: 0.8, name: 'the box' }, (k) => {
  k.box(0, 0, 0, w, h, d, 0x8a6a45, { jitter: 0.2 })
})

/** The shared office chair; `turn` 0 faces north, toward a desk. */
export const chair = (stage: Stage, id: string, x: number, z: number, turn: number) =>
  stage.thing(id, { rel: { floor: [x, z], yaw: turn + Math.PI }, mass: 9, friction: 0.35, name: 'the chair' }, (k: Kit) => officeChair(k))

export const stool = (stage: Stage, id: string, x: number, z: number) => stage.thing(id, { rel: { floor: [x, z] }, mass: 5, name: 'the stool' }, (k) => {
  k.box(0, 0, 0, 0.3, 0.02, 0.3, steel, metal)
  k.box(0, 0.02, 0, 0.07, 0.68, 0.07, steel, metal)
  k.box(0, 0.7, 0, 0.34, 0.06, 0.34, 0x2c4a57, satin)
})
