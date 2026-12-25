/**
 * The patch lead in somebody's hand: one end stays in its panel socket, the other follows the eye. It hangs and drags
 * over whatever is there, and the hand end stops where the lead runs out. Nothing is simulated while no lead is held.
 */
import * as THREE from 'three'
import type { V3 } from '../../stage/geom'
import { createRope, type Rope } from '../../stage/rope'
import { stageOf } from '../../stage/stage'

const LENGTH = 1.8

export function createHeldLead(scene: THREE.Scene, camera: THREE.Camera) {
  const material = new THREE.MeshStandardMaterial({ roughness: 0.55 })
  const cord = new THREE.Mesh(new THREE.BufferGeometry(), material)
  const plug = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.035, 0.045), material)
  const shown = new THREE.Group()
  shown.add(cord, plug)
  shown.visible = false
  // It moves all over the room, so where it was first drawn says nothing about where it is.
  cord.frustumCulled = false
  let rope: Rope | undefined, held: string | undefined

  /** Where the hand is: low and to the right of the eye. */
  const hand = (): V3 => camera.localToWorld(new THREE.Vector3(0.16, -0.22, -0.55)).toArray()

  function draw() {
    const points = rope!.points().map((p) => new THREE.Vector3(...p))
    cord.geometry.dispose()
    cord.geometry = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), points.length * 2, 0.009, 6)
    plug.position.copy(points[points.length - 1])
    plug.lookAt(points[points.length - 2])
    shown.visible = true
    // Added only now: the place is finished and measured while there is still nothing here to stumble on.
    if (!shown.parent) scene.add(shown)
  }

  return {
    /** Which lead is in the hand, and the panel socket it hangs from. Nothing when the hand is empty. */
    take(id: string | undefined, anchor?: V3, color = 0x2a6fd6) {
      if (id === held) return
      held = id
      rope?.dispose()
      rope = undefined
      shown.visible = false
      if (!id || !anchor) return
      material.color.set(color)
      const to = new THREE.Vector3(...hand()).sub(new THREE.Vector3(...anchor)).clampLength(0, LENGTH * 0.95).add(new THREE.Vector3(...anchor))
      void createRope(stageOf(scene).running?.statics() ?? [], anchor, to.toArray(), LENGTH).then((made) => {
        if (held !== id || rope) return made.dispose()
        rope = made
      })
    },
    tick(seconds: number) {
      if (!rope) return
      rope.hold(hand())
      rope.step(seconds)
      draw()
    },
  }
}
