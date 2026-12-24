/**
 * Hands: the one way things are looked at, taken, carried, put down, opened, slid, turned, pressed and plugged.
 * A usable thing is a piece of data. Hands keeps no truth of its own: it shows the state it is given and works out
 * the next one with the thing's own rules. See docs/hands.md.
 */
import * as THREE from 'three'
import type { Deed } from './sound'

export type V3 = [number, number, number]
export type Weight = 'light' | 'medium' | 'heavy'
export type Verb = 'look' | 'press' | 'plug' | 'open' | 'slide' | 'turn' | 'take' | 'put'
/** Anything with a position from 0 to 1. The movers of the shared props are these. */
export type Mover = { object: THREE.Object3D; set: (v: number) => void; value: () => number }
/** Something that can be in the hand. The model's origin is its middle. */
export type Carried = { name: string; weight?: Weight; model: () => THREE.Object3D }

export type Item<S> = {
  id: string
  name: string
  /** Where it is aimed at, and how large a target that is. */
  at: V3
  box: V3
  verb: Verb
  weight?: Weight
  /** Whether it is open, on, out or plugged in now. */
  is?: (s: S) => boolean
  /** What using it does. A thing without it can only be looked at. */
  use?: (s: S) => S
  /** Why it will not do that just now. Said to the player, and the part twitches. */
  refuse?: (s: S) => string | undefined
  /** The prompt, when the verb and name are not enough. */
  say?: (s: S) => string
  shown?: (s: S) => boolean
  /** The moving piece: a prop's mover, or one made with `motion`. */
  mover?: Mover
  /** For a place something is put: what is there, and where it lies. Hands draws it. */
  holds?: (s: S) => Carried | null
  rest?: V3
}

/** A mover for any object: from where it stands now, `by` metres and `turn` radians when fully used. */
export function motion(object: THREE.Object3D, { by = [0, 0, 0], turn = [0, 0, 0] }: { by?: V3; turn?: V3 }): Mover {
  const from = object.position.clone(), angle = object.rotation.clone()
  let now = 0
  return {
    object,
    value: () => now,
    set(v) {
      now = v
      object.position.set(from.x + by[0] * v, from.y + by[1] * v, from.z + by[2] * v)
      object.rotation.set(angle.x + turn[0] * v, angle.y + turn[1] * v, angle.z + turn[2] * v)
    },
  }
}

/** How fast something moves, how far it lags behind the eye and how it sounds when it arrives. */
const HEFT = {
  light: { speed: 5, follow: 18, low: 0.21, settle: 'plug' },
  medium: { speed: 3, follow: 11, low: 0.25, settle: 'switch' },
  heavy: { speed: 1.6, follow: 6, low: 0.33, settle: 'thud' },
} as const

/** Where a carried thing is held, and how small it is drawn there, so the view stays clear. */
const ASIDE = 0.37, SMALL = 0.45, DROP = 0.06
const WORDS: Record<Verb, [string, string]> = {
  look: ['Look at', 'Look at'], press: ['Press', 'Press'], plug: ['Plug in', 'Unplug'], open: ['Open', 'Close'],
  slide: ['Slide out', 'Slide back'], turn: ['Switch on', 'Switch off'], take: ['Take', 'Take'], put: ['Put down on', 'Put down on'],
}

export const prompt = <S>(item: Item<S>, s: S) => item.say?.(s) ?? `${WORDS[item.verb][item.is?.(s) ? 1 : 0]} ${item.name}`

/** What using a thing comes to: the next state, or why not. */
export function attempt<S>(item: Item<S>, s: S): { next?: S; why?: string } {
  const why = item.refuse?.(s)
  return why ? { why } : { next: item.use?.(s) }
}

export function createHands<S>(scene: THREE.Scene, camera: THREE.Camera, play: (deed: Deed, at: V3) => void, items: Item<S>[], hand: (s: S) => Carried | null) {
  let state: S | undefined, last: Item<S> | undefined
  const moving = items.map((item) => ({ item, t: 0, want: 0, pulse: 0, shake: 0 }))
  const slots = items.flatMap((item) => item.holds ? [{ item, name: '', object: undefined as THREE.Object3D | undefined }] : [])
  const held = new THREE.Group()
  held.userData.held = true
  held.scale.setScalar(SMALL)
  camera.add(held)
  scene.add(camera)
  let carried: Carried | null = null
  /** A thing on its way from the hand to where it was put. */
  let flight: { object: THREE.Object3D; from: THREE.Vector3; to: THREE.Vector3; t: number; speed: number; weight: Weight; after?: THREE.Object3D } | undefined
  const before = new THREE.Vector3(), turned = new THREE.Euler()
  let stride = 0

  const set = (next: S) => {
    const first = state === undefined
    state = next
    for (const m of moving) {
      if (!m.item.mover || !m.item.is) continue
      m.want = m.item.is(next) ? 1 : 0
      if (first) m.item.mover.set((m.t = m.want))
    }
    const holding = hand(next)
    let landed: THREE.Object3D | undefined
    for (const slot of slots) {
      const there = slot.item.holds!(next)
      if ((there?.name ?? '') === slot.name) continue
      slot.name = there?.name ?? ''
      if (slot.object) scene.remove(slot.object)
      slot.object = there?.model()
      if (slot.object) {
        slot.object.position.set(...slot.item.rest!)
        scene.add(slot.object)
        landed = slot.object
      }
    }
    if ((holding?.name ?? '') === (carried?.name ?? '')) return
    held.clear()
    if (carried && !first && last) {
      // It flies to where it went, and only then does the place show it.
      const object = carried.model(), weight = carried.weight ?? 'light'
      object.position.copy(camera.localToWorld(new THREE.Vector3(ASIDE, -HEFT[weight].low - DROP, -0.6)))
      scene.add(object)
      if (landed) landed.visible = false
      flight = { object, from: object.position.clone(), to: new THREE.Vector3(...(last.rest ?? last.at)), t: 0, speed: HEFT[weight].speed, weight, after: landed }
    }
    carried = holding
    if (holding) {
      held.add(holding.model())
      // It starts where it was picked up and comes to the hand.
      if (first || !last) held.position.set(ASIDE, -HEFT[holding.weight ?? 'light'].low - DROP, -0.6)
      else held.position.copy(camera.worldToLocal(new THREE.Vector3(...(last.rest ?? last.at))))
    }
  }

  return {
    set,
    spots: items.map(({ id, name, at, box }) => ({ id, name, at, box })),
    active: (id: string) => state !== undefined && (items.find((i) => i.id === id)?.shown?.(state) ?? true),
    /** Use a thing. Returns the next state for whoever keeps it, or why not. */
    use(id: string): { next?: S; why?: string } {
      const m = moving.find((m) => m.item.id === id)
      if (!m || state === undefined) return {}
      const result = attempt(m.item, state)
      if (result.why) {
        m.shake = 0.35
        play('refused', m.item.at)
        return result
      }
      last = m.item
      if (m.item.verb === 'press' && m.item.mover) m.pulse = 1
      if (m.item.verb === 'press' || m.item.verb === 'take') play(m.item.verb === 'press' ? 'switch' : HEFT[m.item.weight ?? 'light'].settle, m.item.at)
      return result
    },
    tick(dt: number) {
      for (const m of moving) {
        const { item } = m
        if (!item.mover) continue
        const heft = HEFT[item.weight ?? 'light']
        if (m.pulse > 0) {
          m.pulse = Math.max(0, m.pulse - dt * 5)
          item.mover.set(Math.sin(m.pulse * Math.PI))
        } else if (m.shake > 0) {
          m.shake = Math.max(0, m.shake - dt)
          item.mover.set(THREE.MathUtils.clamp(m.t + Math.sin(m.shake * 60) * 0.06 * (m.t > 0.5 ? -1 : 1) * Math.min(1, m.shake * 4), 0, 1))
        } else if (m.t !== m.want) {
          m.t += Math.sign(m.want - m.t) * Math.min(Math.abs(m.want - m.t), dt * heft.speed)
          item.mover.set(m.t * m.t * (3 - 2 * m.t))
          if (m.t === m.want) play(heft.settle, item.at)
        }
      }
      if (flight) {
        flight.t = Math.min(1, flight.t + dt * flight.speed * 1.3)
        flight.object.position.lerpVectors(flight.from, flight.to, flight.t * flight.t * (3 - 2 * flight.t))
        flight.object.position.y += Math.sin(flight.t * Math.PI) * 0.12
        if (flight.t === 1) {
          scene.remove(flight.object)
          if (flight.after) flight.after.visible = true
          play(HEFT[flight.weight].settle, flight.to.toArray())
          flight = undefined
        }
      }
      if (carried) {
        // The heavier it is, the lower it hangs and the longer it takes to follow.
        const heft = HEFT[carried.weight ?? 'light']
        const walked = Math.min(0.2, before.distanceTo(camera.position))
        stride += walked * 7
        const bob = walked > 0.001 ? Math.sin(stride) * 0.012 : 0
        const swing = THREE.MathUtils.clamp(camera.rotation.y - turned.y, -0.1, 0.1)
        held.position.lerp(new THREE.Vector3(ASIDE + swing * 0.5, -heft.low - DROP + bob, -0.6), 1 - Math.exp(-heft.follow * dt))
      }
      before.copy(camera.position)
      turned.copy(camera.rotation)
    },
  }
}
