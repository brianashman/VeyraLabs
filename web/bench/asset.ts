/** A page to look at one person from the places: turn, zoom, moods, talking, sitting and walking, in two lights. */
import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { mover, type Stop } from '../src/places/actors'
import type { Mood } from '../src/places/face'
import { createFinish } from '../src/places/finish'
import { dress } from '../src/places/look'
import { cast, createPerson, type Pose } from '../src/places/people'
import { clips } from './clips'

const host = document.getElementById('host')!, panel = document.getElementById('panel')!, said = document.getElementById('line')!
const renderer = new THREE.WebGLRenderer({ antialias: true })
renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
host.append(renderer.domElement)
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(36, 1, 0.05, 40)

// The light of the security room at night: a warm lamp overhead, the blue city behind, and a dim sky.
dress(renderer, scene, { background: 0x0d121b, exposure: 1.1, sky: 0x8fa8d4, ground: 0x3d342c, fill: 0.85, reflect: 0.12, floor: { area: [-4, -4, 4, 4], y: 0.004, dark: 0.5 } })
const night: THREE.Light[] = scene.children.filter((o) => o instanceof THREE.Light)
const put = <T extends THREE.Light>(light: T, x: number, y: number, z: number, into: THREE.Light[]) => {
  light.position.set(x, y, z)
  scene.add(light)
  into.push(light)
}
put(new THREE.PointLight(0xffb266, 9, 7, 1.6), 0.7, 2.35, 1.1, night)
put(new THREE.PointLight(0xffe2bd, 4, 7, 1.6), -1.9, 2.4, 1.6, night)
put(new THREE.DirectionalLight(0x7fa6ff, 1.5), -3, 2.6, -2, night)
const plain: THREE.Light[] = []
put(new THREE.HemisphereLight(0xffffff, 0x9a948c, 1.7), 0, 3, 0, plain)
put(new THREE.DirectionalLight(0xffffff, 1.7), 1.6, 3, 2.6, plain)
const finish = createFinish(renderer, scene, camera, { bloom: { strength: 0.32, radius: 0.4, threshold: 1 }, shade: 1.2, vignette: 0.26, exposure: 1.1 })

const solids: { name: string; mesh: THREE.Mesh }[] = []
const box = (into: THREE.Object3D, color: number, w: number, h: number, d: number, x: number, y: number, z: number, round = 0.015, name = '') => {
  const m = new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 2, Math.min(round, w / 3, h / 3, d / 3)), new THREE.MeshStandardMaterial({ color, roughness: 0.7 }))
  m.position.set(x, y, z)
  into.add(m)
  if (name) solids.push({ name, mesh: m })
}
const floor = new THREE.Mesh(new THREE.CircleGeometry(5, 64).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x4a5464, roughness: 0.9 }))
scene.add(floor)
const desk = new THREE.Group(), chair = new THREE.Group()
scene.add(desk)
desk.add(chair)
box(desk, 0x9a6a42, 1.5, 0.045, 0.7, 0, 0.745, 0.6, 0.015, 'desk')
for (const x of [-0.7, 0.7]) box(desk, 0x2a313c, 0.05, 0.72, 0.62, x, 0.36, 0.6)
box(desk, 0x39424f, 0.42, 0.022, 0.15, 0, 0.779, 0.43, 0.006)
// The space bar takes the middle of the nearest row.
box(desk, 0x8b96a6, 0.158, 0.01, 0.026, 0, 0.793, 0.378, 0.003)
for (let row = 0; row < 4; row++) for (let key = 0; key < 12; key++) if (row || Math.abs(key - 5.5) > 2.6) box(desk, 0x8b96a6, 0.026, 0.01, 0.026, (key - 5.5) * 0.033, 0.793, 0.378 + row * 0.033, 0.003)
box(desk, 0xe6e4dd, 0.21, 0.003, 0.29, -0.52, 0.77, 0.58, 0.001)
box(desk, 0x2b3137, 0.06, 0.028, 0.1, -0.31, 0.781, 0.41, 0.012)
// The screen Elena works at.
box(desk, 0x1d232c, 0.5, 0.3, 0.025, 0, 1.06, 0.86, 0.01)
box(desk, 0x1d232c, 0.05, 0.16, 0.03, 0, 0.85, 0.87, 0.01)
box(desk, 0x1d232c, 0.22, 0.012, 0.13, 0, 0.774, 0.87, 0.005)
const glow = new THREE.Mesh(new THREE.PlaneGeometry(0.47, 0.27).rotateY(Math.PI), new THREE.MeshBasicMaterial({ color: 0x5c86a8 }))
glow.position.set(0, 1.06, 0.846)
desk.add(glow)
box(chair, 0x44608f, 0.48, 0.07, 0.46, 0, 0.455, 0, 0.03, 'seat')
box(chair, 0x44608f, 0.4, 0.44, 0.05, 0, 0.83, -0.27, 0.024, 'chair back')
box(desk, 0x2a313c, 0.05, 0.4, 0.05, 0, 0.23, 0)
for (let i = 0; i < 5; i++) {
  const leg = new THREE.Group()
  leg.rotation.y = (i / 5) * Math.PI * 2
  desk.add(leg)
  box(leg, 0x2a313c, 0.05, 0.03, 0.28, 0, 0.04, 0.14)
}

/** Everybody, by the name shown, with what they do where they work. */
const everyone: [name: string, who: keyof typeof cast, job: Pose, words: string][] = [
  ['Elena', 'manager', 'type', 'Typing'], ['Priya', 'priyaNair', 'type', 'Typing'], ['Efua', 'efuaOsei', 'drive', 'Driving'], ['Vic', 'vicDoyle', 'write', 'Writing'], ['Dana', 'danaCole', 'scan', 'Scanning'],
  ['Driver', 'driver', 'note', 'Writing'], ['Dr. Okafor', 'okafor', 'write', 'Writing'], ['Ana', 'ana', 'type', 'Typing'], ['Sam', 'sam', 'phone', 'On the phone'], ['Tomas', 'tomas', 'lift', 'Lifting'],
  ['Morgan', 'morgan', 'note', 'Writing'], ['IT admin', 'itAdmin', 'type', 'Typing'], ['Ibrahim', 'ibrahim', 'type', 'Typing'],
]
let one = everyone[0]
type Show = 'stand' | 'sit' | 'work' | 'walk'
/** What somebody's body is doing for what is chosen. */
const poseOf = (to: Show): Pose => (to === 'work' ? one[2] : to === 'walk' ? 'stand' : to)
const seated = (to: Show) => ['sit', 'type', 'note', 'drive'].includes(poseOf(to))
const lines = ['Good evening. It has been slow all day, and there is still a lot to do before Friday.', 'Can you look at it before the morning shift? I would like to know what happened.', 'Thank you. That is good news.']
let shownPose: Pose = 'stand', drawn: typeof one | undefined
let person: ReturnType<typeof createPerson>, walk: ReturnType<typeof mover> | undefined, show: Show = 'stand', mood: Mood = 'calm', lit = true, next = 0, until = 0, talking = false, script: { at: number; act: () => void }[] = []
const orbit = new OrbitControls(camera, renderer.domElement)
orbit.enableDamping = true
orbit.enablePan = false
orbit.minDistance = 0.55
orbit.maxDistance = 6
orbit.maxPolarAngle = 1.62

function frame(close = false) {
  const wide = show === 'walk', low = seated(show)
  // The panel covers the left, so the person is framed a little to the right of the middle.
  orbit.target.set(0, close ? (low ? 1.2 : 1.5) : low ? 0.95 : wide ? 0.85 : 0.88, 0)
  const far = close ? 1.05 : low ? 2.6 : wide ? 5.2 : 3.5
  camera.position.set(Math.sin(0.45) * far, orbit.target.y + far * 0.1, Math.cos(0.45) * far)
}
function pose(to: Show) {
  const before = shownPose
  show = to
  shownPose = poseOf(to)
  desk.visible = seated(to)
  // Only somebody who types needs the desk itself.
  for (const part of desk.children) if (part !== chair) part.visible = shownPose === 'type' || shownPose === 'sit'
  walk = undefined
  const halfway = talking || chair.rotation.y !== 0
  chair.rotation.y = 0
  chair.position.set(0, 0, 0)
  said.textContent = ''
  script = []
  talking = false
  if (!person || halfway || drawn !== one || before !== shownPose) {
    if (person) scene.remove(person.group)
    person = createPerson(cast[one[1]], { pose: poseOf(to), seat: 0.49 })
    drawn = one
    person.typeOn([[-0.1, 0.798, 0.42], [0.1, 0.798, 0.42]], [-0.31, 0.796, 0.43])
    person.sitIn(chair)
    scene.add(person.group)
  }
  person.group.position.set(0, 0, 0)
  person.group.rotation.y = 0
  person.setPose(poseOf(to))
  person.setMood(mood)
  if (to === 'walk') {
    const route: Stop[] = [[-1.5, 0.3, 0.6, 'stand', 1], [1.5, 0.3, -0.3, 'stand', 2.5], [0.4, -1.3, 0, 'stand', 2]]
    walk = mover({ id: one[1], name: one[0], person, route })
  }
}
function light(on: boolean) {
  lit = on
  for (const l of night) l.visible = on
  for (const l of plain) l.visible = !on
  scene.background = new THREE.Color(on ? 0x0d121b : 0x8d97a5)
  scene.environmentIntensity = on ? 0.12 : 0.2
}

panel.innerHTML = '<h1>The people</h1><p>Drag to turn. Scroll to zoom.</p>'
const repaint: (() => void)[] = [], refresh = () => repaint.forEach((paint) => paint())
/** A group of buttons of which one is on. */
function choice<T>(title: string, options: [string, T][], now: () => T, choose: (to: T) => void) {
  const set = document.createElement('fieldset')
  set.innerHTML = `<legend>${title}</legend>`
  const buttons = options.map(([name, value]) => {
    const b = document.createElement('button')
    b.textContent = name
    b.onclick = () => { choose(value); paint() }
    set.append(b)
    return { b, value }
  })
  const paint = () => buttons.forEach(({ b, value }) => b.setAttribute('aria-pressed', String(now() === value)))
  paint()
  repaint.push(paint)
  panel.append(set)
}
function action(title: string, options: [string, () => void][]) {
  const set = document.createElement('fieldset')
  set.innerHTML = `<legend>${title}</legend>`
  for (const [name, act] of options) {
    const b = document.createElement('button')
    b.textContent = name
    b.onclick = act
    set.append(b)
  }
  panel.append(set)
}
pose('stand')
light(true)
frame()
const who = document.createElement('fieldset')
who.innerHTML = '<legend>Who</legend><select aria-label="Who"></select>'
const list = who.querySelector('select')!
for (const [i, [name]] of everyone.entries()) list.add(new Option(name, String(i)))
panel.append(who)
choice<Show>('Doing', [['Standing', 'stand'], ['Sitting', 'sit'], ['At work', 'work'], ['Walking', 'walk']], () => show, (to) => { pose(to); frame() })
const workButton = [...panel.querySelectorAll('button')].find((b) => b.textContent === 'At work')!
const nameWork = () => { workButton.textContent = one[3] }
nameWork()
list.onchange = () => { one = everyone[+list.value]; nameWork(); pose(show); frame() }
choice<Mood>('Mood', [['Calm', 'calm'], ['Busy', 'busy'], ['Worried', 'worried'], ['Angry', 'angry']], () => mood, (to) => { mood = to; person.setMood(to) })
choice('Light', [['Night office', true], ['Plain', false]], () => lit, light)
const speak = (text: string) => {
  person.say(text)
  if (mood !== 'calm') person.setMood(mood)
  said.textContent = text
  until = performance.now() + 900 + text.length * 72
}
/** What happens when you walk up in a place: they stop, turn, talk, and go back to what they were doing. */
const talk = (words: string[]) => {
  if (talking || show === 'walk') { if (show !== 'walk') return; pose('stand'); refresh() }
  const from = show
  talking = true
  if (shownPose === 'type') person.setPose('sit')
  let at = performance.now() + 1900
  script = words.map((text) => {
    const step = { at, act: () => speak(text) }
    at += 2100 + text.length * 72
    return step
  })
  script.push({ at, act: () => { talking = false; person.address(undefined); person.setPose(poseOf(from)) } })
}
action('Try', [['Walk up and talk', () => talk(['Good evening. It has been slow all day, and there is still a lot to do before Friday.', 'Can you look at it before the morning shift? I would like to know what happened.', 'Thank you. That is good news.'])], ['Say one line', () => talk([lines[next++ % lines.length]])]])
action('View', [['Whole body', () => frame()], ['Face', () => { if (show === 'walk') { pose('stand'); refresh() } frame(true) }]])
const more = document.createElement('details')
more.innerHTML = '<summary>Numbers</summary><span></span>'
panel.append(more)

const size = () => {
  const w = innerWidth, h = innerHeight
  renderer.setSize(w, h)
  camera.aspect = w / h
  camera.setViewOffset(w + 250, h, 0, 0, w, h)
  camera.updateProjectionMatrix()
  finish.setSize(w, h)
}
addEventListener('resize', size)
size()

const turnTo = (to: number, seconds: number) => {
  const left = Math.atan2(Math.sin(to - person.group.rotation.y), Math.cos(to - person.group.rotation.y))
  if (Math.abs(left) > 0.5) turning = true
  if (Math.abs(left) < 0.05) turning = false
  if (turning) person.group.rotation.y += Math.max(-2.4 * seconds, Math.min(2.4 * seconds, left * (1 - Math.exp(-seconds * 5))))
}
let turning = false
let last = performance.now(), frames = 0, since = last
/** One frame. The clock is the page's own, so that a film strip can be taken a step at a time. */
const step = (seconds: number, time: number) => {
  walk?.(seconds, undefined)
  // As in the places: whoever stands near may be noticed, and is looked at while talking.
  if (talking) person.address(camera.position)
  // Standing, they step round to whoever talks to them, as mover() has them do in the places.
  if (talking && !desk.visible) turnTo(Math.atan2(camera.position.x, camera.position.z), seconds)
  person.lookAt(camera.position.distanceTo(person.group.position) < 3 ? camera.position : undefined)
  while (script.length && time > script[0].at) script.shift()!.act()
  person.update(seconds)
  if (said.textContent && performance.now() > until) said.textContent = ''
  orbit.update()
  finish.render(lit ? 'full' : 'none')
  frames++
  if (time - since > 1000) {
    if (more.open) more.querySelector('span')!.textContent = `${Math.round((frames * 1000) / (time - since))} pictures a second`
    frames = 0
    since = time
  }
}
renderer.setAnimationLoop((time) => {
  step(Math.min(0.05, Math.max(0, (time - last) / 1000)), time)
  last = time
})
/** Every pose and mood with the player all the way round, a step at a time, looking for arms where they cannot be. */
const check = () => {
  const bad: Record<string, string[]> = {}
  let looked = 0
  renderer.setAnimationLoop(null)
  for (const doing of ['stand', 'armsCrossed', 'phone', 'lean', 'sit', 'type'] as const) for (const feeling of ['calm', 'busy', 'worried', 'angry'] as Mood[]) for (let i = 0; i < 12; i++) {
    const angle = (i / 12) * Math.PI * 2, down = doing === 'sit' || doing === 'type'
    pose(doing === 'type' ? 'work' : down ? 'sit' : 'stand')
    person.setPose(doing)
    const eye = new THREE.Vector3(Math.sin(angle) * 1.3, 1.5, Math.cos(angle) * 1.3)
    for (let k = 0; k < 330; k++) {
      // Talked to for a while, then left alone.
      if (k === 40) { if (doing === 'type') person.setPose('sit'); person.address(eye); person.say('I need to know how before the morning shift.'); person.setMood(feeling) }
      if (k === 230) { person.address(undefined); person.setPose(doing) }
      if (k >= 40 && k < 230 && !down) turnTo(angle, 1 / 30)
      person.update(1 / 30)
      if (k % 6 || k < 20) continue
      looked++
      for (const [what, deep] of Object.entries(clips(person.group, down ? solids : []))) (bad[`${doing} in ${what}`] ??= []).push(`${Math.round((angle * 180) / Math.PI)}° ${feeling} ${(k / 30).toFixed(1)}s ${deep}`)
    }
  }
  return { looked, bad: Object.fromEntries(Object.entries(bad).map(([k, v]) => [k, [`${v.length} times`, v.reduce((a, b) => (+a.split(' ')[3] > +b.split(' ')[3] ? a : b))]])) }
}
Object.assign(window, { __elena: { person: () => person, camera, orbit, check, step, hold: () => renderer.setAnimationLoop(null) } })
