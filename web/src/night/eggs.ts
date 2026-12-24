import * as THREE from 'three'
import { eggNames } from './eggNames'
import { FLOOR } from './floor'
import { panel, type Kit } from './kit'
import { painted, screenMaterial } from './textures'
import { loose } from './wings'

/**
 * Things left to be found. Nothing points to them: the prompt names one only when you stand by it. A click never
 * starts a movement over: what is already showing carries on.
 */
const SANS = '"Source Sans 3 Variable", system-ui, sans-serif'
const MONO = '"JetBrains Mono Variable", ui-monospace, monospace'

/** The duck asks; it never answers. */
const questions = [
  'What changed since it last worked?',
  'What did you expect to happen, and what happened instead?',
  'What have you ruled out, and how did you check?',
  'Can you make it happen again?',
  'What does the log say, word for word?',
  'What is the smallest thing you could test next?',
]

/** A card of lines on the page's paper, `title` first. */
function card(width: number, height: number, lines: () => string[], size = 56, font = SANS) {
  return painted(width, height, (g, w, h) => {
    g.fillStyle = '#e8e6da'
    g.fillRect(0, 0, w, h)
    g.fillStyle = '#1b1e1b'
    g.textBaseline = 'top'
    const wrapped: string[] = []
    g.font = `600 ${size}px ${font}`
    for (const line of lines()) {
      let held = ''
      for (const word of line.split(' ')) {
        if (held && g.measureText(`${held} ${word}`).width > w - 72) {
          wrapped.push(held)
          held = word
        } else held = held ? `${held} ${word}` : word
      }
      wrapped.push(held)
    }
    g.textAlign = 'center'
    wrapped.forEach((line, i) => g.fillText(line, w / 2, (h - wrapped.length * size * 1.3) / 2 + i * size * 1.3))
  })
}

/** A card in the room that is there for a while after it is asked for. */
function shown(scene: THREE.Object3D, at: [number, number, number], w: number, h: number, picture: ReturnType<typeof card>, seconds: number, turn = 0) {
  const mesh = panel(scene, w, h, screenMaterial(picture.texture, 0.85), new THREE.Vector3(...at), turn)
  mesh.visible = false
  let left = 0
  return {
    get up() { return left > 0 },
    show() {
      picture.paint()
      mesh.visible = true
      left = seconds
    },
    tick(delta: number) {
      if (left > 0 && (left -= delta) <= 0) mesh.visible = false
    },
  }
}

function duck(scene: THREE.Scene, kit: Kit) {
  // On the on-call desk, between the papers and the keyboard.
  const at: [number, number, number] = [-5.12, 0.77, -3.5]
  const body = loose(scene, at, (k) => {
    k.box(0, 0, 0, 0.1, 0.065, 0.12, 0xf2c230, { surface: 'satin' })
    k.box(0, 0.03, -0.07, 0.06, 0.045, 0.04, 0xf2c230, { surface: 'satin', tilt: -0.4 })
    k.box(0, 0.065, 0.035, 0.07, 0.065, 0.065, 0xf6cd45, { surface: 'satin' })
    k.box(0, 0.08, 0.078, 0.045, 0.018, 0.03, 0xe0702a, { surface: 'satin' })
    for (const x of [-0.036, 0.036]) k.box(x, 0.105, 0.052, 0.004, 0.012, 0.012, 0x14130f)
  })
  let asked = -1, nod = 0
  const ask = shown(scene, [at[0], 1.14, at[2]], 0.56, 0.22, card(1024, 400, () => [questions[asked % questions.length] ?? ''], 72), 9)
  const use = kit.uses!.add(kit, eggNames[0], 'Explain it to the duck', [at[0], at[1] + 0.07, at[2], 0.16, 0.16, 0.18], { sound: 'duck' })
  use.run = () => {
    asked++
    ask.show()
    if (nod <= 0) nod = 0.6
  }
  use.tick = (delta) => {
    ask.tick(delta)
    if (nod <= 0) return
    nod = Math.max(0, nod - delta)
    body.rotation.x = Math.sin((nod / 0.6) * Math.PI) * 0.25
  }
}

function oldServer(scene: THREE.Scene, kit: Kit) {
  // In the back corner of the server room, behind everything newer.
  const x = 2.05, z = -5.12
  const at = kit.at(x, 0, z)
  for (const u of [-0.26, 0.26]) for (const v of [-0.2, 0.2]) at.box(u, 0, v, 0.04, 0.42, 0.04, 0x3a3f42, { surface: 'metal' })
  at.box(0, 0.42, 0, 0.62, 0.04, 0.5, 0x5d452f)
  at.box(0, 0.46, 0, 0.5, 0.26, 0.44, 0xb3a88c, { jitter: 0.08 })
  for (let i = 0; i < 5; i++) at.box(-0.12, 0.5 + i * 0.028, 0.222, 0.16, 0.01, 0.004, 0x4a4435)
  at.box(0.19, 0.67, 0.222, 0.016, 0.016, 0.006, 0x5dd68a, { surface: 'glow', power: 2.2 })
  // Dust.
  for (let i = 0; i < 26; i++) at.box(((i * 37) % 46) / 100 - 0.22, 0.72, ((i * 53) % 40) / 100 - 0.2, 0.03, 0.002, 0.022, 0x9d957f, { jitter: 0.1, turn: i })
  const label = painted(512, 192, (g, w, h) => {
    g.fillStyle = '#d9d3b8'
    g.fillRect(0, 0, w, h)
    g.fillStyle = '#7a2b1c'
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.font = `700 52px ${SANS}`
    g.fillText('DO NOT TURN OFF', w / 2, 62)
    g.fillStyle = '#2b2a24'
    g.font = `600 40px ${SANS}`
    g.fillText('nobody knows why', w / 2, 132)
  })
  panel(scene, 0.29, 0.11, screenMaterial(label.texture, 0.8), new THREE.Vector3(x + 0.08, 0.57, z + 0.232))
  // The drive flap, which drops while you read.
  const flap = loose(scene, [x - 0.17, 0.49, z + 0.228], (k) => k.box(0, 0, 0, 0.12, 0.16, 0.008, 0xa89d80))
  let open = 0
  const read = shown(scene, [x + 0.08, 1.12, z + 0.3], 0.8, 0.39, card(1024, 500, () => [
    'Up 4,127 days. It has one job, at 03:00 every night:', '0 3 * * * echo still here >> /var/log/still-here.log', 'Nobody reads the log. Best leave it on.',
  ], 52), 12)
  const use = kit.uses!.add(kit, eggNames[1], 'Look into it', [x, 0.6, z, 0.56, 0.34, 0.5], { sound: 'bin' })
  use.run = () => { if (!read.up) read.show() }
  use.tick = (delta) => {
    read.tick(delta)
    const goal = read.up ? 1 : 0
    if (open === goal) return
    open = goal > open ? Math.min(1, open + delta * 3) : Math.max(0, open - delta * 3)
    flap.rotation.x = open * 1.4
  }
}

function framed(scene: THREE.Scene, kit: Kit) {
  // In the network closet, on the wall it shares with the east wing.
  const y = 1.55, turn = -Math.PI / 2
  const wall = kit.at(FLOOR.x - 0.01, 0, 6.95, turn)
  const frame = (u: number, w: number, h: number, picture: ReturnType<typeof card>) => {
    wall.box(u, y - h / 2 - 0.035, 0, w + 0.07, h + 0.07, 0.03, 0x6b4c33, { surface: 'satin' })
    panel(scene, w, h, screenMaterial(picture.texture, 0.8), wall.point(u, y, 0.018), turn)
  }
  // Brian's seq as written, from Veyra commit 9e7c07a.
  frame(-0.45, 0.66, 0.5, card(720, 545, () => ['First by hand', 'Brian’s seq command for Veyra', 'commit 9e7c07a', 'Simulator: add the seq command', '23 December 2026'], 46))
  const code = painted(1024, 640, (g, w, h) => {
    g.fillStyle = '#10160f'
    g.fillRect(0, 0, w, h)
    g.fillStyle = '#cfe0d3'
    g.font = `500 30px ${MONO}`
    ;['private Result Seq(int start, int last) {', '    if ((long)last - start + 1 > 10000)', '        return Fail("seq: too many numbers" +', '            "\\nTry \'seq --help\' for more information.");',
      '    var result = new StringBuilder();', '    while (start <= last)', '    {', '        result.Append(start).Append("\\n");', '        start += 1;', '    }', '    return new Result(result.ToString());', '}']
      .forEach((line, i) => g.fillText(line, 40, 70 + i * 47))
  })
  frame(0.45, 0.9, 0.56, code)
  const run = shown(scene, wall.point(0, 1.06, 0.05).toArray(), 0.5, 0.18, card(720, 260, () => ['$ seq 3', '1  2  3'], 72, MONO), 8, turn)
  const use = kit.uses!.add(wall, eggNames[2], 'Try the command', [0, y, 0, 1.7, 0.66, 0.08], { sound: 'whiteboard' })
  use.run = () => { if (!run.up) run.show() }
  use.tick = (delta) => run.tick(delta)
}

export function eggs(scene: THREE.Scene, kit: Kit) {
  if (!kit.uses) return
  duck(scene, kit)
  oldServer(scene, kit)
  framed(scene, kit)
}
