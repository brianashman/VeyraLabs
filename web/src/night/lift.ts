import * as THREE from 'three'
import { FLOOR } from './floor'
import { Kit, panel } from './kit'
import type { Walls } from './room'
import { screenMaterial, sign } from './textures'
import { loose, type Effect } from './wings'

/** The lift in reception: a cabin that stands out from the left wall. Its doors open on a call, and a button inside goes down to the lower ground. */
const Z = 7.4, WIDTH = 2.1, OPEN = 1.2
const BACK = -FLOOR.x, FRONT = BACK + 1.45

export function buildLift(walls: Walls, arrive: () => void) {
  const group = new THREE.Group()
  walls.left.add(group)
  const shell = new Kit()
  const metal = { surface: 'metal' } as const
  for (const side of [-1, 1]) {
    shell.box((BACK + FRONT) / 2, 0, Z + side * (WIDTH / 2 - 0.04), FRONT - BACK, 2.42, 0.08, 0x6f767c, metal)
    shell.box(FRONT - 0.04, 0, Z + side * (OPEN + WIDTH) / 4, 0.08, 2.42, (WIDTH - OPEN) / 2, 0x8b9197, metal)
  }
  shell.box((BACK + FRONT) / 2, 2.34, Z, FRONT - BACK, 0.1, WIDTH, 0x55595e, metal)
  shell.box(FRONT - 0.04, 2.24, Z, 0.08, 0.12, OPEN, 0x8b9197, metal)
  // Inside: warm light, a rail, a floor of its own and the panel of buttons on the right.
  shell.box(BACK + 0.012, 0, Z, 0.02, 2.34, WIDTH - 0.16, 0xd9b483, { surface: 'glow', power: 0.28 })
  shell.box((BACK + FRONT) / 2, 2.33, Z, 0.7, 0.01, 0.9, 0xfff0d8, { surface: 'glow', power: 0.9 })
  shell.box(BACK + 0.06, 1.0, Z, 0.04, 0.04, 1.6, 0xc9a45a, metal)
  shell.box((BACK + FRONT) / 2, 0.001, Z, FRONT - BACK - 0.1, 0.008, WIDTH - 0.2, 0x3a3f45, { surface: 'satin' })
  const face = Z - WIDTH / 2 + 0.09
  shell.box(BACK + 0.8, 0.95, face, 0.3, 0.55, 0.02, 0x23262a, metal)
  for (let row = 0; row < 4; row++) for (const u of [-0.06, 0.06]) shell.box(BACK + 0.8 + u, 1.05 + row * 0.1, face + 0.012, 0.045, 0.045, 0.008, 0xffc46a, { surface: 'glow', power: 1.1 })
  // The call button outside.
  shell.box(FRONT + 0.008, 1.02, Z + 0.85, 0.016, 0.24, 0.14, 0x23262a, metal)
  shell.box(FRONT + 0.02, 1.12, Z + 0.85, 0.01, 0.05, 0.05, 0xffc46a, { surface: 'glow', power: 1.2 })
  shell.build(group)
  // Baked, so it costs nothing to draw.
  const lamp = new THREE.PointLight(0xffe2b8, 2.4, 2.4)
  lamp.position.set((BACK + FRONT) / 2, 2.15, Z)
  lamp.userData.bake = true
  group.add(lamp)
  panel(group, 0.4, 0.12, screenMaterial(sign('LOWER GROUND', '#10161a', '#ffc46a', 256, 80, 44), 1.1), new THREE.Vector3(BACK + 0.8, 1.62, face + 0.02))
  panel(walls.left, 0.42, 0.16, screenMaterial(sign('▼ LG', '#10161a', '#ffb765', 256, 96, 60), 1.1), new THREE.Vector3(FRONT + 0.012, 2.3, Z), Math.PI / 2)

  const doors = [-1, 1].map((side) => {
    const door = loose(group, [FRONT - 0.1, 0, Z + side * 0.3], (leaf) => {
      leaf.box(0, 0.01, 0, 0.04, 2.22, 0.6, 0x747b80, metal)
      leaf.box(0.022, 0.1, -side * 0.27, 0.006, 2.05, 0.012, 0x2a2e33, metal)
    })
    door.traverse((o) => { o.userData.moves = o.userData.gate = true })
    return door
  })

  // `open` runs from shut to open and turns round wherever it is.
  let open = 0, goal = 0, wait = 0, riding = false
  const call: Effect = {
    run: () => {
      riding = false
      goal = goal ? 0 : 1
      wait = goal ? 6 : 0
    },
  }
  const ride: Effect = { run: () => { riding = true; goal = 0; wait = 0 } }
  const inside = (p: { x: number; z: number }) => p.x < FRONT && Math.abs(p.z - Z) < WIDTH / 2
  const inDoorway = (p: { x: number; z: number }) => Math.abs(p.x - (FRONT - 0.1)) < 0.45 && Math.abs(p.z - Z) < WIDTH / 2
  let here = { x: 0, z: 0 }
  call.tick = (delta) => {
    if (!riding) {
      // The doors wait for whoever is inside or in the way.
      if (inDoorway(here) || inside(here)) { if (wait > 0 || open > 0) { goal = 1; wait = 6 } }
      else if (wait > 0 && (wait -= delta) <= 0) goal = 0
    }
    open = goal > open ? Math.min(goal, open + delta * 0.9) : Math.max(goal, open - delta * 0.9)
    const eased = THREE.MathUtils.smoothstep(open, 0, 1)
    doors.forEach((door, i) => (door.position.z = Z + (i ? 1 : -1) * (0.3 + eased * 0.48)))
    if (riding && open === 0) {
      riding = false
      arrive()
    }
  }

  return {
    effects: { lift: call, 'lift-floors': ride },
    get open() { return open > 0.6 },
    /** The walker may not pass through doors that are shut. */
    gate(before: THREE.Vector3, after: THREE.Vector3) {
      // They stop a person a step short, so the doors can still be aimed at.
      const stop = FRONT + 0.22
      if (open <= 0.6 && before.x >= stop && after.x < stop && Math.abs(after.z - Z) < WIDTH / 2) after.x = before.x
      here = after
    },
    /** Whether shut doors are between the eye and what it aims at. */
    hides(ray: THREE.Ray, distance: number) {
      const t = (FRONT - 0.1 - ray.origin.x) / ray.direction.x
      return open <= 0.6 && t > 0 && t < distance - 0.2 && Math.abs(ray.origin.z + ray.direction.z * t - Z) < OPEN / 2
    },
    /** Coming back to someone standing inside: the doors are already open. */
    standing(at: THREE.Vector3) {
      here = at
      if (inside(at)) { open = goal = 1; wait = 6; call.tick!(0, 0) }
    },
  }
}
