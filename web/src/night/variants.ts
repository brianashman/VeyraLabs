import * as THREE from 'three'
import { companies } from './company'
import { random, type Kit } from './kit'
import * as P from './parts'
import { rackRow, rackType } from './racktypes'

/**
 * How the office and the server room differ between visits. Each spot has a few handmade layouts; 0 is the one first
 * drawn in office.ts or servers.ts, and the functions here return false for it so it is drawn there. Nothing that
 * answers a click moves, and the servers in rackList.ts are never touched.
 */
export function varied(seed: number, scene: THREE.Scene, kit: Kit) {
  const rng = random(seed ^ 0x77c1)
  const choose = (n: number) => Math.floor(rng() * n)
  const group = new THREE.Group()
  scene.add(group)
  const draw: P.Draw = { kit, group, rng, company: companies[choose(companies.length)], lights: [], leds: [] }
  const at = { second: choose(4), third: choose(3), corner: choose(3), racks: choose(4), bench: choose(3), floor: choose(8) }

  return {
    draw,
    floor: at.floor,
    rackSeed: choose(1000),
    company: draw.company,
    /** Which clickable things this visit has drawn; a thing not listed is always there. */
    has: { bookshelf: at.corner === 0, phone: at.second === 0 } as Partial<Record<string, boolean>>,

    /** The second desk by the back windows. */
    secondDesk() {
      if (at.second === 0) return false
      if (at.second === 1) {
        const desk = kit.at(-2.3, 0, -3.75)
        P.desk(draw, desk, 'white', 1.9)
        P.chair(draw, desk.at(0.1, 0, 0.8, -0.2))
      } else if (at.second === 2) {
        const desk = kit.at(-2.5, 0, -3.75)
        P.desk(draw, desk, 'standing', 1.5)
        P.stool(desk.at(0.2, 0, 0.75), draw.company.fabric)
        P.plant(draw, kit.at(-1.25, 0, -3.9), 1.5)
      } else {
        const desk = kit.at(-2.3, 0, -3.75)
        P.table(draw, desk, 1.9, 0.8)
        P.laptop(draw, desk, -0.5, 0.775, 0, 0.3)
        P.clutter(draw, desk, 0.25, 0.775, 0, 1.1)
        for (const [x, turn] of [[-0.45, -0.2], [0.5, 0.3]]) P.chair(draw, desk.at(x, 0, 0.75, turn), draw.company.fabric2)
      }
      return true
    },

    /** The desk facing the server room, with the rug under it. */
    thirdDesk() {
      if (at.third === 0) return false
      const desk = kit.at(-4.3, 0, 0.35, -Math.PI / 2)
      P.rug(draw, kit.at(-4.7, 0, 0.35), 2.7, 3)
      if (at.third === 1) {
        P.desk(draw, desk, 'bench', 2)
        P.chair(draw, desk.at(0.2, 0, 0.85, 0.25))
        P.drawers(desk.at(1.35, 0, 0), 0.45, 2)
      } else {
        for (const [x, style] of [[-0.75, 'white'], [0.75, 'plank']] as const) {
          P.desk(draw, desk.at(x, 0, 0), style, 1.4)
          P.chair(draw, desk.at(x + 0.1, 0, 0.8, (rng() - 0.5) * 0.8))
        }
      }
      return true
    },

    /** The corner beside the back windows. */
    corner() {
      if (at.corner === 0) return false
      const wall = kit.at(-7.74, 0, -4.6, Math.PI / 2)
      if (at.corner === 1) P.shelving(draw, wall, 1.4, 2.1)
      else {
        P.cabinet(draw, wall, 1.3, 1.1, draw.company.woodDark)
        P.plant(draw, kit.at(-7.15, 0, -5.05), 1.8)
      }
      return true
    },

    /** The row of racks behind the servers. */
    backRow() {
      if (at.racks === 0) return false
      if (at.racks === 1) rackRow(draw, kit.at(4.5, 0, -3.85), 5, ['blade', 'meshed'])
      else if (at.racks === 2) {
        rackRow(draw, kit.at(4.0, 0, -3.85), 3, ['array'])
        rackType('tape').draw(draw, kit.at(5.85, 0, -3.95))
      } else {
        rackType('towers').draw(draw, kit.at(3.3, 0, -4.0))
        rackRow(draw, kit.at(5.15, 0, -3.85), 3, ['frame', 'pale'])
      }
      return true
    },

    /** The far side of the server room. */
    bench() {
      if (at.bench === 0) return false
      if (at.bench === 1) for (const x of [4.5, 6.0]) P.shelving(draw, kit.at(x, 0, 4.7, Math.PI), 1.4, 1.9)
      else {
        rackType('frame').draw(draw, kit.at(4.4, 0, 4.5, Math.PI))
        rackType('towers').draw(draw, kit.at(5.8, 0, 4.7, Math.PI))
        P.stack(draw, kit.at(3.4, 0, 4.7, 0.3), 3)
      }
      return true
    },
  }
}

export type Variation = ReturnType<typeof varied>
