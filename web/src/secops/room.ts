import { wire } from '../places/wired'
import { bundle, lead, run as along } from '../places/lead'
import { cupboardBody, keyboardBody, monitorBody, printerBody } from '../night/gear'
import { workstation } from '../stage/typing'
import * as THREE from 'three'
import type { Mood } from '../places/finish'
import { sunThrough } from '../places/look'
import { own, Kit, panel, random } from '../night/kit'
import { cableTray, fill, posts, sides, type Unit } from '../night/racktypes'
import type { Draw } from '../night/parts'
import { corners } from '../cases/dressing'
import { cable } from '../cases/dataprops'
import { flatten } from '../night/flatten'
import { stageOf } from '../stage/stage'
import * as loose from './loose'
import { carpet, office } from './office'
import { calm, drawWall, type Trouble } from './videowall'
import { painted, screenMaterial, sign } from '../night/textures'
import { paintScreen, screenPicture, type Line, type Pane } from '../screens/picture'
import { plain } from '../world/plain'
import { badgeReader, securityCamera, slidingDoor } from '../cases/fittings'
import { mayEnter } from '../site/physical'
import { inPort, type Site } from '../site/model'
import { evidenceLocker, keyCabinet } from '../cases/equipment'
import { cast, createPerson, type Pose, type Spec } from '../places/people'
import { coatStand, filingCabinet, laptop, networkSwitch, officeChair, wallClock } from '../cases/props'

/**
 * Stonebridge's security operations room: a dim room lit by its screens. A video wall and two consoles face north,
 * the IT desk is in the west corner, the rack room behind glass to the east, and the way in is at the south.
 */
const SANS = '"Source Sans 3 Variable", sans-serif'
const MONO = '"JetBrains Mono Variable", ui-monospace, monospace'
const wall = 0x3a4450, foot = 0x252d36, frame = 0x8b939c, wood = 0x6e5138, dark = 0x1f2429, steel = 0x7d858d
const at = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)

export type Pinned = { when: string; host: string; summary: string; shows: string }
/** What the monitoring screen reports right now. */
export type Live = { rows: [string, boolean][]; night: boolean }

/** A wall from one point to another, along x or z, with a darker band at the foot. */
function run(kit: Kit, x1: number, z1: number, x2: number, z2: number) {
  const x = (x1 + x2) / 2, z = (z1 + z2) / 2, w = Math.abs(x2 - x1) || 0.14, d = Math.abs(z2 - z1) || 0.14
  kit.box(x, 0, z, w, 0.14, d, foot, { surface: 'satin' })
  kit.box(x, 0.14, z, w, 2.96, d, wall)
}

/** The shared office chair, turned so that `turn` 0 faces north, toward a desk. */
function chair(kit: Kit, x: number, z: number, turn: number) {
  officeChair(kit.at(x, 0, z, turn + Math.PI))
}

function desk(kit: Kit, x: number, z: number, turn: number, w = 1.6, top?: [THREE.Scene, string]) {
  const d = kit.at(x, 0, z, turn)
  if (top) stageOf(top[0]).support(top[1], d, 0, 0.77, 0, w, 0.78)
  d.box(0, 0.72, 0, w, 0.05, 0.78, wood, { surface: 'satin', jitter: 0.06 })
  for (const u of [-w / 2 + 0.05, w / 2 - 0.05]) d.box(u, 0, 0, 0.06, 0.72, 0.72, dark, { surface: 'satin' })
  d.box(0, 0.3, -0.33, w - 0.16, 0.38, 0.03, dark, { surface: 'satin' })
}

/** The programs on a machine's bar: its console, the live log and messages. */
const SERVER = ['#2f7f73', '#252b3a', '#7a5a9e', '#9a6a2f']

const MESSAGES: Pane = { title: 'Messages', at: [64, 6, 34, 72], mail: [['Elena Vance', ''], ['Marcus', ''], ['Ibrahim', ''], ['Reception', '']] }

/**
 * A desk computer as somebody left it: the window it is there for in front and large enough to read from the chair, and
 * what else they had open behind it.
 */
const deskPicture = (title: string, lines: Line[] | (() => Line[]), behind: Pane[] = [MESSAGES], name = title) => screenPicture(() => ({
  system: 'windows', name, tiles: SERVER,
  panes: [...behind, { title, at: [2, 14, 76, 82], terminal: true, size: 34, lines: (typeof lines === 'function' ? lines() : lines).map((one): Line => typeof one === 'string' && one.startsWith('Press E') ? [one, 'dim'] : one) }],
}), 768, 480)

/** A monitor on a stand, its screen facing +z of the builder it is drawn in, with a keyboard in front. */
function monitor(kit: Kit, scene: THREE.Scene, x: number, z: number, turn: number, texture: THREE.Texture, keys = 0.36) {
  const m = kit.at(x, 0.77, z, turn)
  const screen = own(`monitor ${x} ${z}`, () => {
    const at = monitorBody(m, 0.67, 0.41)
    return panel(scene, 0.66, 0.4, screenMaterial(texture, 0.95), m.point(0, at.y, at.z + 0.001), turn)
  })
  own(`keyboard ${x} ${z}`, () => keyboardBody(m.at(0, 0, keys), { shell: 0x2b3137, keys: 0x565f68 }))
  return screen
}

/** A builder for one column of the rack row: drawn facing +z, standing with its front to the west. */
function column(z: number, seed: number) {
  const kit = new Kit(), r = kit.at(6.45, 0, z, -Math.PI / 2)
  const d: Draw = { kit, group: undefined as never, rng: random(seed), company: undefined as never, lights: [], leds: [] }
  // Their lights are drawn as they stand, not blinked.
  const lights = (into: Kit) => {
    for (const l of d.leds) into.box(l.position.x, l.position.y - l.h / 2, l.position.z, l.w, l.h, 0.006, l.color, { surface: 'glow', power: 1.7, turn: l.turn })
    d.leds.length = 0
  }
  return { kit, r, d, lights }
}

/**
 * A rack filled with the same equipment as the night office's. `shelves` are heights something else is set on, which
 * the units stop short of.
 */
function rack(into: Kit, z: number, seed: number, mix: Unit[], shelves: [number, number][] = []) {
  // Where the name goes there is a blank plate, and no lead is drawn across it.
  const named: [number, number] = [1.552, 1.692]
  const { kit, r, d, lights } = column(z, seed)
  posts(r, 0.74, 0.8, 2.05, 0x3a444f)
  sides(r, 0.74, 0.8, 2.05, 0x1f262e)
  let from = 0.13
  for (const [under, above] of [...shelves, named].sort((a, b) => a[0] - b[0])) {
    fill(d, r, from, under, 0.63, 0.41, 0.42, mix)
    if (under === named[0]) r.box(0, under, 0.385, 0.66, above - under, 0.022, 0x23292f, { surface: 'metal' })
    else r.box(0, under, 0.2, 0.66, 0.012, 0.42, steel, { surface: 'metal' })
    from = above
  }
  fill(d, r, from, 2.0, 0.63, 0.41, 0.42, mix)
  for (let i = 0; i < 8; i++) r.box(0, 2.1, -0.26 + i * 0.075, 0.5, 0.006, 0.026, 0x0c0e10)
  lights(into)
  return kit
}

/** The narrow frame between two racks: patch strips, and the slack of every lead hung in loops. */
function cableManager(z: number, seed: number) {
  const { kit, r } = column(z, seed), rng = random(seed)
  const hues = [0x1f3f5e, 0x6e5626, 0x4a4f55, 0x1f3f5e, 0x15181b, 0x55261f]
  const loops = new THREE.Group()
  posts(r, 0.56, 0.8, 2.05, 0x3a444f)
  r.box(0, 0.1, -0.2, 0.5, 1.95, 0.02, 0x15181b, { surface: 'metal' })
  for (const y of [0.62, 1.28, 1.9]) {
    r.box(0, y, 0.34, 0.52, 0.09, 0.08, 0x23292f, { surface: 'metal' })
    for (let i = 0; i < 10; i++) r.box(-0.2 + i * 0.044, y + 0.03, 0.383, 0.026, 0.028, 0.008, 0x0a0d10)
    for (let i = 0; i < 7; i++) {
      if (rng() < 0.25) continue
      const x = -0.19 + i * 0.058 + (rng() - 0.5) * 0.02, drop = 0.1 + rng() * rng() * 0.42, side = 0.02 + rng() * 0.05
      const top = y + 0.045, out = 0.4 + rng() * 0.02, lean = (rng() - 0.5) * 0.04
      r.box(x, top - 0.007, 0.392, 0.018, 0.018, 0.016, 0x6b7178)
      const points = ([[x, top, 0.39], [x, top - 0.03, out], [x + lean, top - drop * 0.75, out + 0.012], [x + side / 2 + lean, top - drop, out + 0.014], [x + side + lean, top - drop * 0.7, out + 0.01], [x + side, top - 0.06, out - 0.01], [x + side, top - 0.03, 0.385]] as const)
        .map((p) => r.point(p[0], p[1], p[2]).toArray() as [number, number, number])
      cable(loops, points, lead_(hues[Math.floor(rng() * hues.length)]), 0.0042)
    }
    r.box(0, y - 0.2, 0.39, 0.52, 0.025, 0.04, steel, { surface: 'metal' })
  }
  return { kit, loops }
}

const leadPaints = new Map<number, THREE.MeshStandardMaterial>()
function lead_(color: number) {
  let made = leadPaints.get(color)
  if (!made) leadPaints.set(color, (made = new THREE.MeshStandardMaterial({ color, roughness: 0.55 })))
  return made
}

function card(scene: THREE.Scene, text: string, w: number, x: number, y: number, z: number, turn: number) {
  panel(scene, w, w * 0.22, screenMaterial(sign(text, '#e8edf2', '#1c2630', 512, 112, 54), 0.85), at(x, y, z), turn)
}

/** A printed sheet or poster: a heading band and a few short lines. */
function poster(scene: THREE.Scene, x: number, y: number, z: number, turn: number, w: number, h: number, head: string, lines: string[], color: string) {
  const drawn = painted(512, Math.round((512 * h) / w), (g, cw, ch) => {
    g.fillStyle = '#e9e5da'
    g.fillRect(0, 0, cw, ch)
    g.fillStyle = color
    g.fillRect(0, 0, cw, 96)
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.fillStyle = '#f4f1e8'
    g.font = `700 46px ${SANS}`
    g.fillText(head, cw / 2, 50, cw - 30)
    g.fillStyle = '#22292f'
    g.font = `600 36px ${SANS}`
    lines.forEach((line, i) => g.fillText(line, cw / 2, 148 + i * 58, cw - 40))
  })
  panel(scene, w, h, screenMaterial(drawn.texture, 0.75), at(x, y, z), turn)
}

/** What shows people work here. Nothing here is a clue, and the middle of the floor is left clear for people. */
function lived(kit: Kit, scene: THREE.Scene) {
  const stage = stageOf(scene)
  // IT desk: a lamp, a spare laptop part-way through a repair, loose cables.
  loose.deskLamp(stage, { on: 'IT desk', at: [-0.84, -0.26] })
  lead(scene, { at: [-6.905, 0.285, -0.205], out: [1, 0, 0] }, { at: [-6.76, 0.012, -1.5], out: [0, 0, 1] }, 0x2f6fb0, [[-6.85, 0.1, -0.25], [-6.82, 0.007, -0.42], [-6.86, 0.007, -0.8], [-6.79, 0.007, -1.15]], 0.004)
  kit.box(-6.76, 0, -1.535, 0.07, 0.03, 0.05, 0x23262a, { surface: 'satin' })
  kit.box(-6.92, 0.24, -0.205, 0.025, 0.09, 0.09, 0xd9dde0, { surface: 'satin' })
  ;(scene.userData.cables ??= []).push({ min: [-6.93, 0, -1.53], max: [-6.745, 0.26, -0.19], ends: [[-6.76, 0.01, -1.5], [-6.915, 0.25, -0.205]] })
  poster(scene, -6.925, 1.7, -0.3, Math.PI / 2, 1.2, 0.85, 'OFFICE NETWORK', ['internet → fw-edge-01', 'servers  10.20.1.x', 'STO-DC01 · STO-RDS01', 'staff  10.20.10.x'], '#2c4a57')
  // North-west: shelves of binders and the response card.
  for (const u of [-0.8, 0.8]) kit.box(-5.7 + u, 0, -4.25, 0.05, 1.8, 0.34, steel, { surface: 'metal' })
  for (let row = 0; row < 4; row++) {
    kit.box(-5.7, 0.2 + row * 0.45, -4.25, 1.6, 0.035, 0.34, steel, { surface: 'metal' })
    for (let i = 0; i < 15; i++) if ((i * 5 + row) % 7 && !(row === 2 && i >= 6 && i <= 9)) kit.box(-6.4 + i * 0.095, 0.235 + row * 0.45, -4.23, 0.075, 0.3 + ((i + row) % 3) * 0.02, 0.26, [0x2f6fb0, 0x8e3b30, 0x4f8a52, 0xd9a52e, 0x6b6f8a][(i + row) % 5], { jitter: 0.15 })
  }
  poster(scene, -3.0, 2.5, -4.42, 0, 0.55, 0.45, 'INCIDENT?', ['Write it down', 'Do not guess'], '#8e3b30')
  // Below the corkboard's far end: a printer on a cupboard, with pages in the tray and on the floor.
  cupboardBody(kit.at(-6.6, 0, 4.2, Math.PI / 2), 0.9, 0.7, 0.6, 0x46505a)
  printerBody(kit.at(-6.6, 0.7, 4.2, Math.PI / 2), 0.6, 0.26, 0.5, { shell: 0xaab0b6 })
  for (const [x, z, turn] of [[-6.05, 4.6, 0.4], [-5.95, 4.2, -0.3]]) kit.box(x, 0.004, z, 0.21, 0.004, 0.3, 0xd8d5cc, { turn })
  poster(scene, 3.9, 1.75, 7.925, Math.PI, 0.6, 0.75, 'ON CALL', ['Mon  IT', 'Tue  IT', 'Wed  IT', 'Weekend: nobody'], '#4a5a68')
  // Entrance: a bench, bags, coats on hooks and posters on the long wall.
  kit.box(-2.4, 0.42, 7.62, 1.4, 0.07, 0.42, wood, { surface: 'satin' })
  for (const u of [-0.62, 0.62]) kit.box(-2.4 + u, 0, 7.62, 0.06, 0.42, 0.36, dark, { surface: 'metal' })
  stage.support('entrance bench', kit, -2.4, 0.49, 7.62, 1.4, 0.42)
  loose.bag(stage, 'red bag', 0x8e3b30, [0.34, 0.36, 0.2], { on: 'entrance bench', at: [-0.4, 0.03], yaw: 0.2, margin: 0 })
  loose.bag(stage, 'blue bag', 0x2f5c8a, [0.3, 0.26, 0.22], { floor: [-2.0, 7.4], yaw: -0.3 })
  kit.box(-3.9, 1.7, 7.9, 1.0, 0.08, 0.05, wood, { surface: 'satin' })
  for (const [i, c] of [0x3d4f6b, 0x8a5a3a, 0x4a6b4a].entries()) {
    kit.box(-4.25 + i * 0.35, 1.58, 7.86, 0.14, 0.12, 0.08, c)
    for (let j = 0; j < 6; j++) kit.box(-4.25 + i * 0.35, 1.48 - j * 0.11, 7.84, 0.27 + j * 0.012, 0.115, 0.09, c, { jitter: 0.06 })
  }
  poster(scene, -1.55, 1.7, 7.925, Math.PI, 0.7, 0.85, 'BADGE IN', ['Every door', 'Every time', 'No tailgating'], '#2c4a57')
  poster(scene, 5.4, 1.7, 7.925, Math.PI, 0.8, 0.95, 'LOCK IT', ['Leaving your desk?', 'Win + L', 'Takes a second'], '#8e3b30')
  poster(scene, 6.925, 1.75, 7.3, -Math.PI / 2, 0.7, 0.85, 'PHISHING', ['Stop', 'Check the sender', 'Ask IT'], '#3f7a72')
  // Break corner: a high table with a late supper on it.
  kit.box(4.9, 0, 6.9, 0.1, 1.02, 0.1, dark, { surface: 'metal' })
  kit.box(4.9, 1.02, 6.9, 0.8, 0.04, 0.8, wood, { surface: 'satin' })
  stage.support('high table', kit, 4.9, 1.06, 6.9, 0.8, 0.8)
  loose.pizza(stage, { on: 'high table', at: [-0.19, 0], yaw: 0.08 })
  loose.mug(stage, 'mug on the high table', 0xf4f1e8, { on: 'high table', at: [0.06, -0.3] })
  loose.stool(stage, 'stool', 4.25, 6.75)
  loose.stool(stage, 'other stool', 5.5, 6.75)
  poster(scene, 6.925, 1.7, 2.6, -Math.PI / 2, 0.8, 0.6, 'ROTA', ['Coffee: you', 'Milk: also you'], '#6b5033')
  // Consoles: a night's worth of paper and a takeaway box.
  loose.takeaway(stage, 'takeaway box', { on: 'right console', at: [0.55, 0.22], yaw: 0.35 })
  loose.paper(stage, 'sticky note on the right console', 0xf2df7a, 0.07, 0.07, { on: 'right console', at: [-0.95, -0.34], yaw: 0.35 })
  loose.paper(stage, 'sticky note on the left console', 0xf2df7a, 0.07, 0.07, { on: 'left console', at: [0.85, -0.3], yaw: -0.45 })
}

export function makeRoom(bay: boolean) {
  let pinned: Pinned[] = []
  let trouble: Trouble = calm
  /** The screens on the floor, in the order they go dark. */
  const floor: THREE.Mesh[] = []
  /** A screen that can be taken over: its own picture, and what it shows while something is wrong. */
  let watched: { screen: THREE.Mesh; own: THREE.Material; taken: THREE.Material } | undefined
  let elenas: typeof watched
  let live: Live = { rows: [], night: false }
  let quiet = 0
  let site: Site | undefined
  // Where the incident goes on by itself, a red lamp answers to it.
  let alarm: THREE.PointLight | undefined
  let manager: ReturnType<typeof createPerson> | undefined
  let morgan: ReturnType<typeof createPerson> | undefined
  let atDoorNow = false
  let talking: { person: ReturnType<typeof createPerson>; pose: Pose; turned: number } | undefined
  let bell: THREE.Mesh<THREE.SphereGeometry, THREE.MeshBasicMaterial> | undefined
  /**
   * What the desks may show, by the wall's own rule (videowall.ts): what happened before the job began is for the player
   * to find, apart from the name lookups that brought them here.
   */
  const open = () => (site?.events ?? []).filter((e) => e.time > quiet || e.kind === 'dns')
  const newest = (): Line[] => open().slice(-5).reverse().map((e): Line => `${new Date(e.time).toISOString().slice(11, 16)}  ${plain(e)}`)
  const often = (): string[][] => {
    const count = new Map<string, number>()
    for (const e of open()) count.set(plain(e), (count.get(plain(e)) ?? 0) + 1)
    return [...count].slice(-6).reverse().map(([what, times]) => [what, String(times)])
  }
  const desks = {
    log: deskPicture('The week’s log', () => [...(newest().length ? newest() : ['No records yet']), '', 'Press E to read it all'], undefined, 'Analyst console'),
    queue: screenPicture(() => ({ system: 'windows', name: 'Alert queue', tiles: SERVER, panes: [
      { title: 'Shift notes', at: [60, 4, 38, 60], doc: 17 },
      { title: 'Newest records', at: [2, 12, 78, 84], terminal: true, size: 28, columns: [6, 1], table: [['What', 'Times'], ...(often().length ? often() : [['Nothing yet', '0']])] },
    ] }), 768, 480),
  }
  let recorded = -1
  // The rack room's door: it opens for a badge that may pass. Without badges in the incident it opens for you.
  let reader: ReturnType<typeof badgeReader> | undefined, doorRead: ((open: boolean) => void) | undefined
  const rackOpen = () => !site?.premises?.player || mayEnter(site, site.premises.player, 'rack')

  // The live monitor, which answers to what is done at the consoles.
  const monitorNow = painted(640, 400, (g, w, h) => {
    g.fillStyle = '#0a1018'
    g.fillRect(0, 0, w, h)
    g.textBaseline = 'middle'
    g.fillStyle = '#6fd3b0'
    g.font = `700 30px ${SANS}`
    g.fillText(live.night ? 'OVERNIGHT · simulated' : 'LIVE · simulated', 20, 30, w - 40)
    const tall = live.rows.length > 5
    live.rows.forEach(([text, good], i) => {
      g.fillStyle = good ? '#8fe0a8' : '#ff8a78'
      g.font = `600 ${tall ? 22 : 29}px ${MONO}`
      g.fillText(text, 20, (tall ? 74 : 88) + i * (tall ? 30 : 66), w - 40)
    })
  })

  /** The bay's switch as the wall shows it: a light for every port, following the simulation. Four to a panel. */
  function portMap(g: CanvasRenderingContext2D, w: number) {
    g.fillStyle = '#ffb65c'
    g.font = `700 36px ${SANS}`
    g.fillText('KESTREL FREIGHT  ·  sw-bay', 24, 52, w / 3 - 48)
    g.fillStyle = '#8fa3b5'
    g.font = `600 24px ${SANS}`
    g.fillText('green: in use   amber: up, empty   grey: shut', (w * 2) / 3 + 24, 52, w / 3 - 48)
    const sw = site?.switch
    if (!sw) return
    sw.running.ports.forEach((p, i) => {
      const x = Math.floor((i % 6) / 2) * (w / 3) + 20 + (i % 2) * 242, y = 110 + Math.floor(i / 6) * 195, there = inPort(site!, i + 1), up = p.up && !sw.tripped.includes(i + 1)
      g.fillStyle = '#152332'
      g.fillRect(x, y, 228, 175)
      g.fillStyle = !up ? '#4a5560' : there ? '#57d98a' : '#ffb65c'
      g.beginPath(); g.arc(x + 30, y + 34, 15, 0, 7); g.fill()
      g.fillStyle = '#c4d2de'
      g.font = `700 30px ${SANS}`
      g.fillText(`Port ${i + 1}`, x + 58, y + 34)
      g.font = `500 24px ${MONO}`
      g.fillText(p.mode === 'trunk' ? 'uplink' : sw.running.vlans[p.vlan] ?? '', x + 16, y + 84, 196)
      g.fillText(!up ? 'shut' : there ? there.mac : 'empty', x + 16, y + 124, 196)
      if (p.secure) g.fillText('secured', x + 16, y + 156)
    })
  }

  // The video wall, drawn from the simulation: three panels, never blank.
  const video = painted(1536, 520, (g, w, h) => {
    g.fillStyle = '#08111b'
    g.fillRect(0, 0, w, h)
    g.textBaseline = 'middle'
    if (bay) return portMap(g, w)
    drawWall(g, w, h, site, quiet, pinned, trouble)
  })

  // The server's own screen, on the cart in the rack room: the session, the files, and what is left on it.
  const serverScreen = painted(640, 400, (g, w, h) => {
    g.fillStyle = trouble.note || trouble.lost ? '#5c0f16' : '#0a1018'
    g.fillRect(0, 0, w, h)
    g.textBaseline = 'middle'
    const line = (text: string, y: number, size = 26, color = '#dbe6ef') => {
      g.font = `600 ${size}px ${MONO}`
      g.fillStyle = color
      g.fillText(text, 24, y, w - 48)
    }
    if (trouble.note || trouble.lost) {
      line('YOUR FILES ARE LOCKED', 80, 48, '#fff')
      line('Pay, or they stay that way.', 150)
      line('(part of the simulation)', 190, 22, '#ffb6ad')
      line('records\\*.locked', 290, 30, '#ffb6ad')
    } else if (trouble.inside) {
      line('Remote Desktop session', 36, 30, '#ff8a78')
      line(`it.admin from ${trouble.inside}`, 76)
      const files = ['accounts_2025.xlsx', 'clients.db', 'payroll_march.xlsx', 'returns_q1.pdf', 'letters.docx', 'scans.zip']
      const locked = trouble.renamed ? 4 : 0
      files.forEach((f, i) => line(i < locked ? `${f}.locked` : f, 140 + i * 38, 24, i < locked ? '#ff8a78' : '#b8c7d4'))
      // Somebody else's pointer, going from file to file.
      const at = Math.floor(performance.now() / 1000) % files.length
      g.fillStyle = '#fff'
      g.beginPath()
      g.moveTo(330, 132 + at * 38); g.lineTo(330, 160 + at * 38); g.lineTo(350, 152 + at * 38)
      g.fill()
    } else {
      paintScreen(g, w, h, { system: 'windows', name: 'STO-RDS01', tiles: SERVER, panes: [MESSAGES, { title: 'STO-RDS01 · remote desktop server', at: [2, 14, 76, 82], terminal: true, size: 44, lines: [['PS STO-RDS01> _', 'said'], '', ['Press E', 'dim']] }] })
    }
  })

  // The small screen beside it: the firewall's rules as they stand.
  const rules = painted(640, 400, (g, w, h) => {
    g.fillStyle = '#0a1018'
    g.fillRect(0, 0, w, h)
    g.textBaseline = 'middle'
    g.fillStyle = '#6fd3b0'
    g.font = `700 40px ${SANS}`
    g.fillText('fw-edge-01 rules', 24, 40, w - 48)
    const lines = [...(site?.firewall.forwards ?? []).map((f) => `wan  ${f.port}  ${f.from === 'any' ? 'from ANY' : f.from === 'off' || !f.from.length ? 'closed' : 'limited'}`),
      ...(site?.firewall.blocked ?? []).map((ip) => `wan  block ${ip}`), 'lan  pass  any']
    g.font = `600 30px ${MONO}`
    g.fillStyle = '#c4d2de'
    lines.slice(0, 6).forEach((line, i) => g.fillText(line, 24, 112 + i * 50, w - 48))
  })

  // The corkboard: whatever has been pinned, in order of time.
  const cork = painted(1300, 750, (g, w, h) => {
    g.fillStyle = '#8a6440'
    g.fillRect(0, 0, w, h)
    const speck = random(3)
    for (let i = 0; i < 2600; i++) { g.fillStyle = speck() > 0.5 ? '#9a744e' : '#765332'; g.fillRect(speck() * w, speck() * h, 4, 4) }
    g.textBaseline = 'middle'
    g.fillStyle = '#fff3df'
    g.font = `700 44px ${SANS}`
    g.fillText('EVIDENCE', 34, 46)
    if (!pinned.length) {
      g.font = `600 36px ${SANS}`
      g.fillText('Nothing pinned yet. Pin records at the analyst console.', 34, h / 2)
      return
    }
    pinned.slice(0, 12).forEach((p, i) => {
      const x = 30 + (i % 4) * 312, y = 92 + Math.floor(i / 4) * 214
      g.fillStyle = '#f4efe2'
      g.fillRect(x, y, 290, 196)
      g.fillStyle = '#c0453a'
      g.beginPath(); g.arc(x + 145, y + 4, 12, 0, 7); g.fill()
      g.fillStyle = '#4a5560'
      g.font = `600 22px ${MONO}`
      g.fillText(`${p.when}`, x + 14, y + 36, 262)
      g.fillText(p.host, x + 14, y + 64, 262)
      g.fillStyle = '#1c2227'
      g.font = `600 23px ${SANS}`
      let line = '', row = 0
      for (const word of p.summary.split(' ')) {
        if (g.measureText(`${line} ${word}`).width > 262 && line) { g.fillText(line, x + 14, y + 98 + row++ * 27, 262); line = word; if (row > 1) break } else line = line ? `${line} ${word}` : word
      }
      if (row <= 1) g.fillText(line, x + 14, y + 98 + row * 27, 262)
      g.fillStyle = p.shows ? '#8e3b30' : '#7b858f'
      g.font = `700 23px ${SANS}`
      g.fillText(p.shows || 'no label yet', x + 14, y + 172, 262)
    })
    if (pinned.length > 12) { g.fillStyle = '#fff3df'; g.fillText(`and ${pinned.length - 12} more`, w - 220, 46) }
  })

  const locker = evidenceLocker(), keys = keyCabinet(['RACK', 'BAY', 'CLOSET', 'ROOF'])

  /** The locker and the key cabinet, added at the first frame so the floor plan does not take their parts for walls. */
  function furnish(scene: THREE.Scene) {
    // An unseen box stops the walker at the locker.
    const unseen = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ visible: false }), 1)
    unseen.setMatrixAt(0, new THREE.Matrix4().makeScale(0.46, 1.6, 0.98).setPosition(6.66, 0.8, 4.6))
    scene.add(unseen)
    locker.group.position.set(6.68, 0, 4.6)
    keys.group.position.set(6.93, 1.45, 5.6)
    for (const thing of [locker.group, keys.group]) thing.rotation.y = -Math.PI / 2
    const before = scene.onBeforeRender
    let last = 0
    scene.onBeforeRender = function (...args) {
      before.apply(this, args)
      if (!locker.group.parent) scene.add(locker.group, keys.group)
      const now = performance.now(), delta = Math.min(0.05, (now - last) / 1000)
      last = now
      locker.tick(delta)
      keys.tick(delta)
    }
  }

  // The office manager at her desk: chair, keyboard and hands from the desk's south edge.
  const post = workstation([-5.2, 6.39], 0.77, Math.PI)

  /**
   * The two on the night shift. The manager types and now and then looks up from it; the other looks around the room.
   * Both look at whoever stands near them.
   */
  function life(people: ReturnType<typeof createPerson>[]) {
    const views = [[0, 1.9, -4.4], [-7, 1.8, 5.65], [1, 1.4, 6.5], [-2, 1.1, 0]].map((p) => new THREE.Vector3(...(p as [number, number, number])))
    let time = 0
    return (seconds: number, eye: THREE.Vector3) => {
      time += seconds
      people.forEach((person, i) => {
        // Each has a rhythm of their own: a few seconds at the work, then a look somewhere.
        const turn = time + i * 4.7, away = turn % (i ? 7 : 11) > (i ? 3 : 8)
        const near = person.group.position.distanceTo(eye.clone().setY(0)) < 2.6
        if (person !== talking?.person) person.lookAt(near ? eye : away ? views[Math.floor(turn / (i ? 7 : 11)) % views.length] : undefined)
        person.update(seconds)
      })
    }
  }

  function build(kit: Kit, scene: THREE.Scene) {
    const stage = stageOf(scene)
    // Floor: dark carpet tiles, a raised grey floor in the rack room, a warm mat by the door.
    for (let x = -6.75; x < 7; x += 0.5) for (let z = -4.25; z < 8; z += 0.5) {
      const odd = (Math.round(x * 2) + Math.round(z * 2)) & 1
      const racks = x > 3.6 && z < 1.5
      kit.box(x, -0.05, z, 0.495, 0.05, 0.495, racks ? (odd ? 0x626a73 : 0x59616a) : carpet(x, z), { surface: racks ? 'satin' : 'matte', jitter: 0.06 })
    }
    kit.box(0, 0.001, 7.3, 1.8, 0.008, 0.9, 0x55443a)
    for (const z of [-3.4, -2.0, -0.6]) for (let i = 0; i < 6; i++) kit.box(5.72, 0.001, z - 0.18 + i * 0.072, 0.36, 0.002, 0.03, 0x1b2026)
    // Shade where the walls meet the floor, the ceiling and each other.
    for (const [x1, z1, x2, z2] of [[-6.93, -4.43, 6.93, -4.43], [6.93, 7.93, -6.93, 7.93], [-6.93, 7.93, -6.93, -4.43], [6.93, -4.43, 6.93, 7.93]]) corners(scene, 3.1, x1, z1, x2, z2, 0.5)
    run(kit, -7, -4.5, 7, -4.5); run(kit, -7, 8, 7, 8); run(kit, -7, -4.5, -7, 8); run(kit, 7, -4.5, 7, 8)
    kit.box(0, 3.1, 1.75, 14.2, 0.1, 12.7, 0x2a3038)

    // Glass round the rack room, with a doorway: low solid base, posts and a pane one can see through.
    const glass = new THREE.MeshStandardMaterial({ color: 0x9fc4d6, transparent: true, opacity: 0.3, roughness: 0.1, depthWrite: false, side: THREE.DoubleSide })
    // The band across a glass wall that stops people walking into it, like the one on the door.
    const band = new THREE.MeshStandardMaterial({ color: 0xb9c6d6, transparent: true, opacity: 0.6, depthWrite: false, side: THREE.DoubleSide })
    const pane = (x: number, z: number, w: number, turn: number) => {
      const p = kit.at(x, 0, z, turn)
      p.box(0, 0, 0, w, 0.9, 0.08, foot, { surface: 'satin' })
      for (const u of [-w / 2 + 0.03, w / 2 - 0.03]) p.box(u, 0.9, 0, 0.06, 1.75, 0.08, frame, { surface: 'metal' })
      p.box(0, 2.62, 0, w, 0.06, 0.09, frame, { surface: 'metal' })
      panel(scene, w - 0.1, 1.72, glass, at(x, 1.76, z), turn)
      if (w > 0.5) panel(scene, w - 0.1, 0.09, band, at(x, 1.26, z), turn)
    }
    pane(3.6, -2.15, 4.7, Math.PI / 2); pane(3.6, 1.45, 0.1, Math.PI / 2); pane(4.45, 1.5, 1.7, 0); pane(6.15, 1.5, 1.7, 0)
    // The light over the door: a fixed pane above where it slides.
    panel(scene, 1.25, 0.4, glass, at(3.6, 2.475, 0.8), Math.PI / 2)
    // Solid from the top of the frames to the ceiling, over the doorway too.
    kit.box(3.6, 2.68, -1.5, 0.08, 0.42, 6, wall)
    kit.box(5.32, 2.68, 1.5, 3.36, 0.42, 0.08, wall)
    card(scene, 'Rack room', 0.9, 3.553, 2.62, 0.55, -Math.PI / 2)

    // The video wall.
    kit.box(0, 1.14, -4.41, 4.62, 1.64, 0.05, 0x0c0f13, { surface: 'metal' })
    panel(scene, 4.45, 1.5, screenMaterial(video.texture, 1.05), at(0, 1.96, -4.378))
    for (const u of [-1.48, 1.48]) kit.box(u / 2, 1.2, -4.372, 0.012, 1.5, 0.004, 0x0c0f13)
    kit.box(-3.9, 1.45, -4.41, 1.14, 0.74, 0.05, 0x0c0f13, { surface: 'metal' })
    panel(scene, 1.06, 0.66, screenMaterial(rules.texture, 0.95), at(-3.9, 1.82, -4.378))

    kit.box(3.0, 1.45, -4.41, 1.14, 0.74, 0.05, 0x0c0f13, { surface: 'metal' })
    panel(scene, 1.06, 0.66, screenMaterial(monitorNow.texture, 1), at(3.0, 1.82, -4.378))

    // What the desks' screens run from.
    const leads = new THREE.Group()
    scene.add(leads)

    // Two consoles facing the wall, each with its screens towards the chair on the south side.
    for (const x of [-1.3, 1.3]) {
      desk(kit, x, -2.2, 0, 2.2, [scene, x < 0 ? 'left console' : 'right console'])
      loose.chair(stage, x < 0 ? 'chair at the left console' : 'chair at the right console', x, -1.35, 0)
      const screens: [number, number][] = x < 0 ? [[0.3, -0.22], [-0.48, -0.16]] : [[0, -0.22], [-0.75, -0.16]]
      wire(leads, kit.at(x, 0, -2.2), { screens, top: 0.77, back: -0.43, tower: [Math.sign(x) * 0.82, -0.1] })
    }
    floor.push(monitor(kit, scene, 1.3, -2.42, 0, desks.log.texture))
    floor.push(monitor(kit, scene, 0.55, -2.36, 0.25, desks.queue.texture))
    floor.push(monitor(kit, scene, -1.0, -2.42, 0, deskPicture('Detection rules', ['> new rule', 'watch: ?', 'alert at: ?', '', 'Press E to write one'], [{ title: 'How rules work', at: [58, 4, 40, 70], doc: 9 }]).texture))
    floor.push(monitor(kit, scene, -1.78, -2.36, 0.25, bay ? deskPicture('Camera recordings', ['> Bay camera', '> Closet door camera', '', 'Press E to watch'], [{ title: 'Shift notes', at: [60, 4, 38, 60], doc: 23 }]).texture
      : screenPicture(() => ({ system: 'windows', name: 'Machines', tiles: SERVER, panes: [
        { title: 'Machines', at: [2, 4, 60, 90], terminal: true, charts: ['Processors', 'Memory', 'Disks'] },
        { title: 'Contacts', at: [58, 20, 40, 72], table: [['Who', 'Ring'], ['Reception', '100'], ['Facilities', '140'], ['Print room', '152']] },
      ] }), 768, 480).texture))
    // When somebody is in, this one shows their session, pointer and all.
    if (!bay) watched = { screen: floor[floor.length - 1], own: floor[floor.length - 1].material as THREE.Material, taken: screenMaterial(serverScreen.texture, 1) }
    loose.mug(stage, 'mug on the right console', 0xc0704a, { on: 'right console', at: [0.85, 0.2] })
    loose.mug(stage, 'mug on the left console', 0x3f7a72, { on: 'left console', at: [-0.9, 0.15] })
    loose.paper(stage, 'notes on the left console', 0xf4f1e8, 0.22, 0.3, { on: 'left console', at: [0.82, 0.21], yaw: 0.2 })
    loose.headset(stage, { on: 'right console', at: [-0.85, 0.25] })

    // The IT desk against the west wall: its screen faces east, to the chair.
    desk(kit, -6.4, -2.4, Math.PI / 2, 1.9, [scene, 'IT desk'])
    loose.chair(stage, 'IT chair', -5.55, -2.4, Math.PI / 2)
    floor.push(monitor(kit, scene, -6.55, -2.4, Math.PI / 2, deskPicture('Domain controller', [['PS DC> _', 'said'], '', 'Press E to type']).texture))
    // The IT computer stands on the desk with its label on it; the screen runs from it, and it from a strip on the floor.
    own('IT desk computer', () => {
      kit.box(-6.45, 0.77, -3.0, 0.34, 0.42, 0.2, 0x252b31, { surface: 'metal' })
      kit.box(-6.27, 1.12, -3.0, 0.006, 0.02, 0.02, 0x49d987, { surface: 'glow', power: 2 })
    })
    const it = kit.at(-6.4, 0, -2.4, Math.PI / 2)
    const spot = (x: number, y: number, z: number) => it.point(x, y, z).toArray() as [number, number, number]
    const rearward = it.point(0, 0, -1).sub(it.point(0, 0, 0)).toArray() as [number, number, number]
    const sideways = it.point(1, 0, 0).sub(it.point(0, 0, 0)).toArray() as [number, number, number]
    along(leads, { at: spot(0, 0.86, -0.2), out: rearward }, { at: spot(0.56, 0.85, -0.22), out: rearward }, 0x1d2024, [spot(0, 0.7745, -0.265), spot(0.56, 0.7745, -0.265)])
    it.box(0.3, 0, -0.48, 0.26, 0.036, 0.055, 0xd8dad6, { surface: 'satin' })
    it.box(0.2, 0.036, -0.48, 0.018, 0.004, 0.018, 0xff5b3a, { surface: 'glow', power: 1.6 })
    along(leads, { at: spot(0.64, 0.83, -0.22), out: rearward }, { at: spot(0.43, 0.02, -0.48), out: sideways }, 0x0e0f11, [spot(0.64, 0.7745, -0.3), spot(0.64, 0.7745, -0.43), spot(0.64, 0.0045, -0.43), spot(0.49, 0.0045, -0.48)])
    loose.books(stage, 'books on the IT desk', [0x8e3b30, 0x2f6fb0, 0x4f8a52], { on: 'IT desk', at: [-0.72, 0.06] })
    loose.mug(stage, 'mug on the IT desk', 0x2f6fb0, { on: 'IT desk', at: [-0.5, 0.3] })
    kit.box(-6.91, 1.7, -2.4, 0.04, 0.5, 1.3, 0x6b5033, { surface: 'satin' })
    card(scene, 'IT', 0.5, -6.927, 2.45, -2.4, Math.PI / 2)

    // The corkboard on the west wall.
    kit.box(-6.91, 0.75, 2, 0.03, 1.62, 2.72, wood, { surface: 'satin' })
    panel(scene, 2.6, 1.5, screenMaterial(cork.texture, 0.8), at(-6.885, 1.56, 2), Math.PI / 2)

    // The round table with the incident report on it.
    kit.box(0, 0, 1.8, 0.14, 0.7, 0.14, dark, { surface: 'metal' })
    kit.box(0, 0, 1.8, 0.6, 0.04, 0.6, dark, { surface: 'metal' })
    kit.box(0, 0.7, 1.8, 0.95, 0.045, 0.85, wood, { surface: 'satin' })
    stage.support('round table', kit, 0, 0.745, 1.8, 0.95, 0.85)
    loose.report(stage, { on: 'round table', yaw: 0.1 })
    loose.chair(stage, 'chair by the table', -0.85, 1.8, -Math.PI / 2)
    loose.chair(stage, 'other chair by the table', 0.85, 2.1, Math.PI / 2)

    // Rack room: the firewall in front of the servers, a small bench with the paperwork.
    // The row is its own builder, so that its fronts can be lifted out of the night without the room.
    const row = [
      rack(kit, -3.4, 11, ['server', 'server', 'storage', 'server', 'vent', 'blank']),
      // The firewall's box and the switch each sit on a shelf.
      rack(kit, -2.0, 12, ['switch', 'patch', 'switch', 'blank', 'vent', 'server'], [[1.088, 1.25], [1.808, 1.94]]),
      rack(kit, -0.6, 13, ['server', 'storage', 'server', 'switch', 'vent', 'patch']),
    ]
    const frames = [cableManager(-2.7, 31), cableManager(-1.3, 32)]
    row.push(...frames.map((f) => f.kit))
    flatten(scene, frames.map((f) => f.loops))
    for (const part of row) {
      const made = new THREE.Group()
      part.build(made)
      for (const mesh of [...made.children] as THREE.InstancedMesh[]) {
        if (mesh.material instanceof THREE.MeshStandardMaterial) mesh.material.color.setScalar(row.indexOf(part) < 3 ? 1.6 : 0.85)
        scene.add(mesh)
      }
    }
    // The tray over the row, on rods from the ceiling, dropping leads into each rack.
    const over: Draw = { kit, group: undefined as never, rng: random(9), company: undefined as never, lights: [], leds: [] }
    cableTray(over, kit.at(6.45, 0, -1.7, Math.PI / 2), 4.3, 2.505)
    for (const z of [-3.4, -2.0, -0.6]) for (let i = 0; i < 5; i++) kit.box(6.34 + i * 0.05, 2.04, z - 0.12 + i * 0.06, 0.016, 0.48, 0.016, [0x2f6fb0, 0xc8903d, 0x8b9197, 0x2f6fb0, 0x23262a][i], { shape: 'round' })
    kit.box(6.02, 1.1, -2.0, 0.14, 0.14, 0.62, 0xb4472f, { surface: 'satin' })
    slidingDoor(scene, 3.6, 0.8, 1.2, rackOpen, (open) => doorRead?.(open))
    reader = badgeReader(scene, 3.548, 1.25, 1.52, -Math.PI / 2)
    reader.set(rackOpen())
    kit.box(3.35, 2.9, 1.7, 0.03, 0.2, 0.03, steel, { surface: 'metal' })
    securityCamera(scene, 3.35, 2.75, 1.7, -Math.PI / 2 - 0.5).set(true)
    card(scene, bay ? 'sw-bay' : 'fw-edge-01', 0.45, 6.035, 1.62, -2.0, -Math.PI / 2)
    card(scene, bay ? 'STOCK' : 'STO-RDS01', 0.45, 6.035, 1.62, -0.6, -Math.PI / 2)
    card(scene, 'STO-DC01', 0.45, 6.035, 1.62, -3.4, -Math.PI / 2)
    // The bench with the laptop on the firewall's console cable, and a cart with the server's.
    desk(kit, 4.6, -3.85, 0, 1.2, [scene, 'bench'])
    own('bench laptop', () => {
      const bench = laptop(kit.at(4.6, 0.77, -3.85))!
      panel(scene, bench.w, bench.h, screenMaterial(screenPicture(() => ({ system: 'linux', name: 'Firewall', tiles: SERVER, panes: [{ ...MESSAGES, at: [67.5, 0, 32.5, 100] }, { title: 'Firewall', at: [0, 0, 66, 100], terminal: true, size: 44, lines: [['firewall> _', 'said'], '', ['Press E', 'dim']] }] })).texture, 1), bench.at, 0, -0.2)
    })
    kit.box(4.75, 0, -0.8, 0.5, 0.04, 0.6, dark, { surface: 'metal' })
    kit.box(4.75, 0.04, -0.8, 0.06, 0.82, 0.06, steel, { surface: 'metal' })
    kit.box(4.75, 0.86, -0.8, 0.5, 0.03, 0.6, steel, { surface: 'metal' })
    own('cart laptop', () => {
      const cart = laptop(kit.at(4.75, 0.89, -0.8, -Math.PI / 2))!
      panel(scene, cart.w, cart.h, screenMaterial(bay ? screenPicture(() => ({ system: 'windows', name: 'Stock server', tiles: SERVER, panes: [{ title: 'Live log', at: [64, 6, 34, 72], doc: 6 }, { title: 'Stock server', at: [2, 14, 76, 82], terminal: true, size: 44, lines: [['PS STOCK> _', 'said'], '', ['Press E', 'dim']] }] })).texture : serverScreen.texture, 1), cart.at, -Math.PI / 2, -0.2)
    })
    networkSwitch(kit.at(6.0, 1.82, -2.0, -Math.PI / 2))
    // Two patch leads from the switch, each led down a post of the rack: to the firewall, and to the server beside it.
    const faces: [number, number, number] = [-1, 0, 0]
    lead(scene, { at: [5.876, 1.8315, -1.955], out: faces }, { at: [5.95, 1.17, -1.82], out: faces }, 0x2f6fb0, [[5.82, 1.76, -1.72], [5.81, 1.62, -1.68], [5.84, 1.34, -1.66]])
    lead(scene, { at: [5.876, 1.8315, -2.027], out: faces }, { at: [6.045, 0.99, -0.86], out: faces }, 0xc8903d, [[5.82, 1.75, -1.87], [5.84, 1.73, -1.69], [5.93, 1.55, -1.64], [5.97, 1.15, -1.6], [5.96, 0.94, -1.25]])
    filingCabinet(kit.at(6.6, 0, 0.9, -Math.PI / 2))
    wallClock(kit.at(-3.9, 2.35, -4.42), 8, 40)
    coatStand(kit.at(1.0, 0, 7.55, Math.PI))
    // Spare boxes against the south glass, clear of the doorway.
    for (let i = 0; i < 2; i++) loose.carton(stage, i ? 'tall cardboard box' : 'cardboard box', [0.42, 0.3 + i * 0.12, 0.42], { floor: [5.3 + i * 0.5, 1.22] })
    // The trolley for the disks, along the west glass: in the room itself, so that it stops the walker too.
    kit.box(3.95, 0.88, -2.1, 0.45, 0.04, 1.15, 0x9aa1a8, { surface: 'metal' })
    for (const x of [3.77, 4.13]) for (const z of [-2.6, -1.6]) kit.box(x, 0, z, 0.04, 0.88, 0.04, 0x7d858d, { surface: 'metal' })
    kit.box(4.165, 0.76, -2.1, 0.02, 0.12, 0.9, 0x7d858d, { surface: 'metal' })
    panel(scene, 0.8, 0.11, screenMaterial(sign('DISKS AND BACKUPS', '#f4f1e8', '#23302e', 768, 120, 56), 0.85), at(4.177, 0.82, -2.1), Math.PI / 2)

    // Manager's desk in the south-west, the whiteboard beside it.
    desk(kit, -4.8, 6.0, 0, 1.7, [scene, 'manager desk'])
    chair(kit, post.chair[0], post.chair[1], 0)
    ;(scene.userData.keyboards ??= []).push({ at: post.keyboard, yaw: 0 })
    floor.push(monitor(kit, scene, -5.2, 5.75, 0, bay ? deskPicture('Badges and doors', ['> Kestrel Freight', '4 badges, 3 doors', '', 'Press E to manage']).texture : deskPicture('Calendar', ['Mon  09:00  incident review', 'Mon  11:00  IT: suspend?', 'Tue  10:00  auditors'], [{ title: 'Mail', at: [58, 4, 40, 74], mail: [['Partners', ''], ['Auditors', ''], ['Reception', ''], ['Travel', '']] }], 'Elena Vance').texture, post.keyboard[2] - 5.75))
    // Elena's own screen says so when her account is locked.
    if (!bay) elenas = { screen: floor[floor.length - 1], own: floor[floor.length - 1].material as THREE.Material, taken: screenMaterial(deskPicture('Sign-in', ['elena.vance', '', 'Your account is locked.', 'Too many wrong passwords.'], [], 'Sign-in').texture, 1) }
    wire(leads, kit.at(-4.8, 0, 6.0), { screens: [[-0.4, -0.25]], top: 0.77, back: -0.43, tower: [0.55, -0.1] })
    bundle(leads)
    loose.mug(stage, 'mug on the manager’s desk', 0x8e3b30, { on: 'manager desk', at: [0.6, -0.08] })
    kit.box(-5.9, 1.1, 7.91, 1.6, 1.0, 0.03, 0xd9dde0, { surface: 'satin' })
    for (const [i, c] of [0x2f6fb0, 0xc0453a, 0x23282e].entries()) kit.box(-5.5 - i * 0.22, 1.105, 7.862, 0.14, 0.025, 0.03, c)
    // The tray they lie on, along the bottom of the board.
    kit.box(-5.72, 1.08, 7.87, 0.66, 0.025, 0.07, 0xb9bec4, { surface: 'metal' })

    // Front desk, and the door with its badge reader.
    kit.box(3.0, 0, 5.0, 1.8, 1.05, 0.55, 0x2c4a57, { surface: 'satin' })
    kit.box(3.0, 1.05, 5.0, 1.95, 0.05, 0.7, wood, { surface: 'satin' })
    chair(kit, 3.2, 5.75, 0)
    stage.support('front desk', kit, 3.0, 1.1, 5.0, 1.95, 0.7)
    loose.telephone(stage, { on: 'front desk', at: [0.6, 0.05] })
    loose.mug(stage, 'mug on the front desk', 0xd9a52e, { on: 'front desk', at: [-0.9, 0.1] })
    for (const u of [-0.62, 0.62]) kit.box(u, 0, 7.9, 0.1, 2.4, 0.08, frame, { surface: 'metal' })
    kit.box(0, 0, 7.92, 1.14, 2.34, 0.05, 0x4a5a68, { surface: 'satin' })
    kit.box(0.4, 1.05, 7.87, 0.14, 0.04, 0.05, steel, { surface: 'metal' })
    kit.box(0.86, 1.25, 7.9, 0.12, 0.2, 0.06, dark, { surface: 'metal' })
    kit.box(0.86, 1.4, 7.86, 0.03, 0.02, 0.01, 0xff5a4f, { surface: 'glow', power: 2 })
    card(scene, 'Security · staff only', 1.1, 0, 2.6, 7.925, Math.PI)
    kit.box(1.9, 1.08, 7.92, 0.66, 0.7, 0.02, 0x6b5033, { surface: 'satin' })

    // Break corner: counter, coffee machine, a water bottle and a fridge.
    kit.box(6.6, 0, 3.0, 0.7, 0.9, 1.8, 0x46505a, { surface: 'satin' })
    kit.box(6.6, 0.9, 3.0, 0.74, 0.04, 1.84, steel, { surface: 'metal' })
    kit.box(6.62, 0.94, 2.8, 0.4, 0.46, 0.34, dark, { surface: 'metal' })
    kit.box(6.4, 1.22, 2.8, 0.02, 0.03, 0.03, 0x49d987, { surface: 'glow', power: 2 })
    stage.support('counter', kit, 6.6, 0.94, 3.0, 0.74, 1.84)
    for (const [i, c] of [0xc0704a, 0x3f7a72, 0xf4f1e8, 0x2f6fb0].entries()) loose.mug(stage, `mug ${i + 1} on the counter`, c, { on: 'counter', at: [-0.1, 0.2 + i * 0.16] })
    kit.box(6.55, 0, 6.4, 0.72, 1.75, 0.68, 0xc9ced3, { surface: 'metal' })
    kit.box(6.17, 0.8, 6.15, 0.03, 0.7, 0.04, dark, { surface: 'metal' })

    // Plants and a coat rack.
    for (const [x, z] of [[-6.5, 7.5], [2.9, 7.5]]) {
      kit.box(x, 0, z, 0.4, 0.42, 0.4, 0x7a4a34, { surface: 'satin' })
      for (let i = 0; i < 24; i++) kit.box(x + Math.cos(i * 2.4) * 0.17, 0.45 + i * 0.03, z + Math.sin(i * 2.4) * 0.17, 0.24, 0.015, 0.09, 0x3f7a4a, { turn: -i * 2.4, roll: 0.3, jitter: 0.25 })
    }

    office(kit, scene)
    lived(kit, scene)
    furnish(scene)
    // The night shift: the manager catching up, and somebody on the front desk.
    const seated = (spec: Spec, x: number, z: number, pose: Pose) => {
      const one = createPerson(spec, { pose })
      one.group.position.set(x, 0, z)
      one.group.rotation.y = Math.PI
      scene.add(one.group)
      return one
    }
    const people = [seated(cast.manager, post.person[0], post.person[1], 'type'), seated(cast.morgan, 3.2, 5.75, 'note')]
    people[0].typeOn(post.hands, [post.keyboard[0] + 0.32, post.keyboard[1] + 0.03, post.keyboard[2]])
    manager = people[0]
    morgan = people[1]

    // Pools of light under the hung lamps, cool by the screens and warm where people sit, with dusk between them.
    for (const [x, z] of [[-4.6, -0.2], [2.6, 0.2], [-2.4, 4.6], [1.6, 7]]) kit.box(x, 3.06, z, 1.1, 0.04, 0.16, 0xdfeaff, { surface: 'glow', power: 0.8 })
    for (const [x, y, z, color, power, reach] of [[0, 2.55, -1.8, 0x86b4ff, 9, 6], [5, 2.65, -1.6, 0xbfd8ff, 12, 9], [-5.6, 2.2, -2.4, 0xffb266, 16, 5], [0, 2.26, 1.95, 0xffc48a, 16, 5.5], [-4.8, 2.26, 5.9, 0xffb266, 5, 5.5], [3, 2.26, 5.1, 0xffc48a, 18, 5]]) {
      // Over a desk the lamp's shade throws the light down, which is what makes a pool of it.
      const pool = y < 2.3 || z > 1
      const light = pool ? new THREE.SpotLight(color, power * 3, reach, 0.85, 0.85, 1.6) : new THREE.PointLight(color, power, reach, 1.6)
      light.position.set(x, y, z)
      if (light instanceof THREE.SpotLight) {
        light.target.position.set(x, 0, z)
        scene.add(light.target)
      }
      // Shadows are worked out once, and again only when something is moved.
      light.castShadow = true
      light.shadow.mapSize.set(1024, 1024)
      light.shadow.bias = -0.002
      light.shadow.normalBias = 0.02
      light.shadow.radius = 4
      scene.add(light)
    }
    // A soft light along the faces of the racks, so what is on them can be read.
    for (const z of [-3.1, -0.9]) {
      const light = new THREE.PointLight(0xffe3c2, 2.2, 3.2, 1.6)
      light.position.set(4.9, 1.9, z)
      scene.add(light)
    }
    // Small lights where people are, without shadows, so no corner is left black.
    for (const [x, y, z, color, power] of [[-6.25, 1.35, -1.35, 0xffc98a, 2], [-1.4, 2.5, 6.9, 0xffe2bd, 5], [5.2, 2.3, 4.4, 0xffd9a8, 6], [-5.3, 2.4, -3.6, 0xbfd2ff, 3], [0, 1.9, -3.5, 0x5f9dff, 9], [-6.2, 2.2, 5.6, 0x7f9cd8, 4],
      // The screens on the desks light whoever sits at them, and the keys under them.
      [-1.45, 1.12, -2.55, 0x4f9fff, 2.6], [1.45, 1.12, -2.55, 0x4f9fff, 2.6], [-6.2, 1.15, -2.4, 0x58c8b0, 1.2], [3.2, 1.2, 5.45, 0x6fb0ff, 1.4]]) {
      const light = new THREE.PointLight(color, power, 6, 1.6)
      light.position.set(x, y, z)
      scene.add(light)
    }
    // The duty phone on the round table, with a lamp that blinks while it rings.
    bell = loose.dutyPhone(stage, { on: 'round table', at: [-0.3, -0.08] })
    // The city through the big window, broken by its bars and the rain on the glass, across the floor.
    sunThrough(scene, [-6.9, 2.07, 5.65], [-0.62, 0.62, 0.2], { facing: 'x', w: 3.9, h: 1.62, power: 6, color: 0x7fa6ff })
    alarm = new THREE.PointLight(0xff3b2f, 0, 12, 1.4)
    alarm.position.set(0, 2.7, -3.2)
    scene.add(alarm)
    // So a picture can be taken of a state that takes a while to play into.
    if (import.meta.env.DEV || import.meta.env.VITE_HOOKS) Object.assign(window, { __room: room })
    return { tick: life(people) }
  }

  const room = {
    /** The doors of the locker or the key cabinet swing open when they are looked at. */
    openUp: (id: string) => {
      if (id === 'locker') { locker.setOpen('door1', 1); locker.setOpen('door3', 1) }
      if (id === 'keys') keys.setOpen('door', 1)
    },
    place: { start: { x: 0, z: 6.6, yaw: 0 },
      scape: {
        floor: (x: number, z: number) => (x > 3.6 && z < 1.5 ? 'metal' as const : z > 6.8 ? 'wood' as const : 'tile' as const),
        beds: [
          { at: [6.3, 1.2, -3.4] as const, kind: 'fan' as const, level: 0.45 }, { at: [6.3, 1.2, -0.8] as const, kind: 'fan' as const, level: 0.4 },
          { at: [-7.5, 2, 5.65] as const, kind: 'street' as const, level: 0.3 },
        ],
        // The city through the big window is in the rain.
        rain: { amount: 0.7, windows: [[-6.9, 2.07, 5.65] as const] },
        events: [
          { at: [-6.4, 0.9, -2.4] as const, sound: 'typing' as const, every: [8, 20] as [number, number] },
          { at: [6.5, 1.1, 2.8] as const, sound: 'cooler' as const, every: [40, 90] as [number, number] },
          { at: [-3.9, 2.35, -4.4] as const, sound: 'tick' as const, every: [1, 1] as [number, number] },
        ],
      },
      mood: { bloom: { strength: 0.32, radius: 0.4, threshold: 1.0 }, shade: 1.2, vignette: 0.26, exposure: 1.1 } as Mood,
      look: { background: 0x0d121b, exposure: 1.1, sky: 0x8fa8d4, ground: 0x3d342c, fill: 0.85, reflect: 0.12, floor: { area: [-7, -4.5, 7, 8] as [number, number, number, number], y: 0.004, dark: 0.5 } }, build },
    /** Moves the manager from the desk to the rack room door, and back. */
    setManager: (atDoor: boolean) => {
      if (!manager) return
      atDoorNow = atDoor
      // Beside the door, not in it.
      manager.group.position.set(atDoor ? 2.95 : post.person[0], 0, atDoor ? 1.85 : post.person[1])
      manager.group.rotation.y = atDoor ? Math.PI / 2 : Math.PI
      manager.setPose(atDoor ? 'armsCrossed' : 'type')
    },
    /**
     * Somebody in the room is being talked to: they stop, turn and look. Gives where their face is and where to
     * look at it from, with no screen in between. Call with nobody to let them get back to work.
     */
    converse: (who?: string) => {
      if (talking) {
        talking.person.address(undefined)
        talking.person.setPose(talking.pose)
        talking.person.group.rotation.y = talking.turned
        talking = undefined
      }
      const person = who === 'elena' ? manager : who === 'morgan' ? morgan : undefined
      if (!person) return
      const { x, z } = person.group.position, standing = who === 'elena' && atDoorNow
      // Beside them and a little ahead, on the side towards the middle of the room.
      const side = x < 0 ? 1 : -1
      const eye = standing ? new THREE.Vector3(x - 0.95, 1.55, z + 0.7) : new THREE.Vector3(x + side * 0.95, 1.45, z - 0.7)
      talking = { person, pose: standing ? 'armsCrossed' : who === 'elena' ? 'type' : 'note', turned: person.group.rotation.y }
      if (standing) person.group.rotation.y = Math.atan2(eye.x - x, eye.z - z)
      person.setPose(standing ? 'stand' : who === 'elena' ? 'sit' : 'note')
      person.address(eye)
      person.group.updateMatrixWorld(true)
      const face = person.face(new THREE.Vector3())
      return { face: face.toArray(), eye: eye.toArray(), person }
    },
    /** The lamp on the duty phone. */
    setRinging: (lit: boolean) => { bell?.material.color.set(lit ? 0x66ff9a : 0x3a2a20) },
    /** 0 is quiet; more is brighter. */
    setAlarm: (level: number) => { if (alarm) alarm.intensity = level },
    setPins: (next: Pinned[]) => { pinned = next; cork.paint(); video.paint() },
    /** When the job began: what happened before is for the player to find, not for the wall to tell. */
    setQuiet: (before: number) => { quiet = before; video.paint(); desks.log.paint(); desks.queue.paint() },
    setLive: (next: Live) => { live = next; monitorNow.paint() },
    /** How bad things are: the wall, the server's screen, the desk screens and the manager all show it. */
    setTrouble: (next: Trouble) => {
      trouble = next
      floor.forEach((screen, i) => { screen.visible = !(next.lost || next.dark && i % 2 === 0) })
      video.paint()
      serverScreen.paint()
      for (const [had, taken] of [[watched, !!next.inside], [elenas, next.thrown]] as const) if (had) had.screen.material = taken ? had.taken : had.own
      // Somebody thrown out gets up from the desk; so does everybody when it is lost.
      manager?.setPose(next.lost || next.thrown && next.inside === undefined ? 'armsCrossed' : 'type')
    },
    setSite: (next: Site) => {
      site = next
      if (next.events.length !== recorded) { recorded = next.events.length; desks.log.paint(); desks.queue.paint() }
      reader?.set(rackOpen()); video.paint()
      rules.paint()
    },
    onDoor: (heard: (open: boolean) => void) => { doorRead = heard },
  }
  return room
}
