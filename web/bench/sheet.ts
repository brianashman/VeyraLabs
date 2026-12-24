// One person or object on its own, with no server and no place, drawn the way a place draws it. Served by `npx vite`
// at /bench/sheet.html (never part of a build) and used by `.\vl asset`. To turn and watch a person by hand there is
// the page beside it, asset.html.
//   ?show=elena;mug            assets, separated by ";". Arguments as JSON after "~": liddedBox~[11113570,["A4"]]
//   &cam=front,side,back,close,far      &light=studio|clinic|secops      &pose=sit      &mood=...      &say=words
import * as THREE from 'three'
import { Kit } from '../src/night/kit'
import { dress, type Look } from '../src/places/look'
import { createFinish, type Mood } from '../src/places/finish'
import { cast, createPerson, type Person, type Pose, type Spec } from '../src/places/people'
import { clinic } from '../src/cases/clinic'
import { makeRoom } from '../src/secops/room'
import { arms } from './clips'

type Factory = (...args: unknown[]) => unknown
const modules = import.meta.glob<Record<string, unknown>>(
  ['../src/cases/{props,smallprops,dataprops,equipment,fittings}.ts', '../src/cases/datacenter/hardware.ts', '../src/cases/warehouse/yard.ts'], { eager: true })
const things = new Map<string, Factory>()
for (const module of Object.values(modules)) for (const [name, value] of Object.entries(module)) if (typeof value === 'function') things.set(name.toLowerCase(), value as Factory)

const people = new Map<string, Spec>(Object.entries(cast as Record<string, Spec>).map(([key, spec]) => [key.toLowerCase(), spec]))
for (const spec of Object.values(cast as Record<string, Spec>)) people.set(spec.name.split(' ')[0].toLowerCase(), spec)
people.set('elena', people.get('manager')!)

const room = makeRoom(false)
const lights: Record<string, { look: Look; mood: Mood }> = {
  studio: { look: { background: 0x232b3a, exposure: 1.05, sky: 0xcfdcf4, ground: 0x6a5a4a, fill: 0.9, reflect: 0.2, floor: clinic.look.floor }, mood: clinic.mood! },
  clinic: { look: clinic.look, mood: clinic.mood! },
  secops: { look: room.place.look, mood: room.place.mood },
}

const query = new URLSearchParams(location.search)
const shown = (query.get('show') ?? '').split(';').map((s) => s.trim()).filter(Boolean)
const cams = (query.get('cam') ?? 'front,side,close').split(',')
const light = lights[query.get('light') ?? 'studio'] ?? lights.studio

type Asset = { name: string; object: THREE.Object3D; person?: Person; spec?: Spec; built: number }

function make(entry: string): Asset {
  const [name, json] = entry.split('~'), from = performance.now()
  const spec = people.get(name.toLowerCase())
  if (spec) {
    const person = createPerson(spec, { pose: (query.get('pose') as Pose) ?? 'stand' })
    return { name: spec.name, object: person.group, person, spec, built: performance.now() - from }
  }
  const factory = things.get(name.toLowerCase())
  if (!factory) throw new Error(`No asset "${name}". People: ${[...people.keys()].join(', ')}. Objects: ${[...things.keys()].join(', ')}`)
  const args: unknown[] = json ? JSON.parse(json) : []
  const holder = new THREE.Group(), kit = new Kit()
  // Some draw into a builder that is handed to them first, the rest make their own group.
  const drawsIntoKit = /^[^(]*\(\s*k\b/.test(factory.toString())
  const made = drawsIntoKit ? factory(kit, ...args) : factory(...args)
  kit.build(holder)
  const own = made instanceof THREE.Object3D ? made : (made as { group?: THREE.Object3D } | undefined)?.group
  if (own) holder.add(own)
  if (!holder.children.length) throw new Error(`"${name}" drew nothing: it may want arguments (${name}~[...]) or a scene.`)
  return { name, object: holder, built: performance.now() - from }
}

/** A box round every separate piece: each instance on its own, each mesh otherwise. */
function pieces(object: THREE.Object3D) {
  const boxes: { box: THREE.Box3; mesh: THREE.Mesh; triangles: number }[] = []
  object.updateMatrixWorld(true)
  object.traverseVisible((o) => {
    const mesh = o as THREE.Mesh
    if (!mesh.isMesh) return
    const shape = mesh.geometry
    shape.computeBoundingBox()
    const triangles = (shape.index?.count ?? shape.attributes.position.count) / 3
    const instanced = mesh as THREE.InstancedMesh
    if (!instanced.isInstancedMesh) { boxes.push({ box: new THREE.Box3().setFromObject(mesh, false), mesh, triangles }); return }
    const at = new THREE.Matrix4()
    for (let i = 0; i < instanced.count; i++) {
      instanced.getMatrixAt(i, at)
      boxes.push({ box: shape.boundingBox!.clone().applyMatrix4(at.premultiply(mesh.matrixWorld)), mesh, triangles })
    }
  })
  return boxes
}

const cm = (m: number) => `${Math.round(m * 100)} cm`

function check(asset: Asset) {
  const all = pieces(asset.object), bounds = new THREE.Box3()
  all.forEach((p) => bounds.union(p.box))
  const size = bounds.getSize(new THREE.Vector3()), faults: string[] = []
  // Pieces that touch, within a centimetre, belong together; anything outside the largest group hangs in the air.
  const group = all.map((_, i) => i), root = (i: number): number => (group[i] === i ? i : (group[i] = root(group[i])))
  const near = all.map((p) => p.box.clone().expandByScalar(0.005))
  for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) if (near[i].intersectsBox(near[j])) group[root(i)] = root(j)
  const groups = new Map<number, THREE.Box3>()
  all.forEach((p, i) => (groups.get(root(i)) ?? groups.set(root(i), new THREE.Box3()).get(root(i))!).union(p.box))
  const apart = [...groups.values()].filter((b) => b.min.y > bounds.min.y + 0.02).sort((a, b) => b.min.y - a.min.y)
  if (groups.size > 1 && apart.length) faults.push(`${apart.length} floating part(s), highest ${cm(apart[0].min.y)} up, ${cm(apart[0].getSize(new THREE.Vector3()).length())} across`)
  if (bounds.min.y < -0.01) faults.push(`goes ${cm(-bounds.min.y)} into the floor`)
  if (asset.spec) {
    if (bounds.min.y > 0.01) faults.push(`feet ${cm(bounds.min.y)} off the floor`)
    const standing = !query.get('pose') || query.get('pose') === 'stand'
    // The height is to the crown: hair adds a little, and a hat somewhat more.
    const over = bounds.max.y - asset.spec.height
    if (standing && (over < -0.04 || over > (asset.spec.hardHat || asset.spec.cap ? 0.15 : 0.1))) faults.push(`stands ${cm(bounds.max.y)}, meant to be ${cm(asset.spec.height)}`)
  } else if (Math.max(size.x, size.y, size.z) > 4 || Math.max(size.x, size.y, size.z) < 0.02) faults.push('size looks wrong')
  const glowing = new Set<string>()
  all.forEach(({ mesh }) => {
    for (const material of [mesh.material].flat() as THREE.MeshStandardMaterial[]) {
      if (material.emissive && material.emissiveIntensity * Math.max(material.emissive.r, material.emissive.g, material.emissive.b) > 0.01) glowing.add(material.name || material.uuid.slice(0, 4))
    }
  })
  if (asset.spec && glowing.size) faults.push('a person has a material that glows')
  if (asset.spec) faults.push(...arms(asset.spec))
  const triangles = all.reduce((sum, p) => sum + p.triangles, 0), draws = new Set(all.map((p) => p.mesh)).size
  return { name: asset.name, width: cm(size.x), height: cm(size.y), depth: cm(size.z), triangles, draws, glowing: glowing.size, ms: Math.round(asset.built), faults }
}

const W = 420, H = 560

function run() {
  if (!shown.length) throw new Error(`Say what to show: ?show=elena. People: ${[...people.keys()].join(', ')}. Objects: ${[...things.keys()].join(', ')}`)
  const sheet = document.createElement('canvas')
  sheet.width = W * cams.length
  sheet.height = H * shown.length
  const pen = sheet.getContext('2d')!
  document.body.append(sheet)
  const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true })
  renderer.setSize(W, H)
  const scene = new THREE.Scene()
  dress(renderer, scene, light.look)
  const key = new THREE.DirectionalLight(0xffe2c0, 1.4)
  key.position.set(1.5, 2.8, 2)
  key.castShadow = true
  key.shadow.radius = 5
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(12, 12).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x586070, roughness: 0.9 }))
  floor.receiveShadow = true
  floor.position.y = -0.001
  scene.add(key, floor)
  // A height ruler: a tick every 10 cm, a number every half metre.
  const ruler = new THREE.Group()
  const tick = new THREE.MeshBasicMaterial({ color: 0x8fa0b8 })
  for (let i = 0; i <= 20; i++) {
    const long = i % 5 === 0, mark = new THREE.Mesh(new THREE.BoxGeometry(long ? 0.14 : 0.07, 0.004, 0.004), tick)
    mark.position.set(long ? 0.07 : 0.035, i / 10, 0)
    ruler.add(mark)
  }
  scene.add(ruler)
  const camera = new THREE.PerspectiveCamera(30, W / H, 0.02, 40)
  const finish = createFinish(renderer, scene, camera, light.mood)
  finish.setSize(W, H)

  const checks = shown.map((entry, row) => {
    const asset = make(entry)
    scene.add(asset.object)
    const bounds = new THREE.Box3()
    pieces(asset.object).forEach((p) => bounds.union(p.box))
    const middle = bounds.getCenter(new THREE.Vector3()), size = bounds.getSize(new THREE.Vector3())
    const tall = Math.max(size.y, size.x * (H / W), size.z * (H / W), 0.1)
    const away = (tall * 0.62) / Math.tan(THREE.MathUtils.degToRad(15))
    const mood = query.get('mood')
    if (mood) asset.person?.setMood?.(mood as never)
    const words = query.get('say')
    cams.forEach((cam, column) => {
      const look = middle.clone(), eye = middle.clone()
      if (cam === 'side') eye.x += away
      else if (cam === 'back') eye.z -= away
      else if (cam === 'far') eye.z += Math.max(away, 4.5)
      else if (cam === 'close') {
        if (asset.person) asset.person.face(look)
        eye.copy(look).add(new THREE.Vector3(0.25, 0.05, asset.person ? 1 : away * 0.55))
      } else eye.z += away
      // The ruler stands to the left of what is shown, as this camera sees it.
      const right = new THREE.Vector3(-(eye.z - look.z), 0, eye.x - look.x).normalize().negate()
      ruler.position.copy(middle).addScaledVector(right, -(Math.max(size.x, size.z) / 2 + 0.18)).setY(0)
      ruler.rotation.y = Math.atan2(eye.x - look.x, eye.z - look.z)
      ruler.visible = cam !== 'close'
      camera.position.copy(eye)
      camera.lookAt(look)
      camera.updateMatrixWorld()
      if (asset.person) {
        if (cam === 'front' || cam === 'close') asset.person.address?.(eye)
        if (words) asset.person.say?.(words)
        for (let i = 0; i < 40; i++) asset.person.update(0.033)
      }
      renderer.shadowMap.needsUpdate = true
      finish.render('full')
      pen.drawImage(renderer.domElement, column * W, row * H, W, H)
      pen.font = '600 15px sans-serif'
      pen.fillStyle = '#fff'
      pen.fillText(`${asset.name} · ${cam}`, column * W + 10, row * H + 22)
      if (ruler.visible) for (const at of [0.5, 1, 1.5, 2]) {
        const spot = ruler.localToWorld(new THREE.Vector3(0.16, at, 0)).project(camera)
        if (Math.abs(spot.x) < 0.9 && Math.abs(spot.y) < 0.9) pen.fillText(`${at} m`, column * W + ((spot.x + 1) / 2) * W, row * H + ((1 - spot.y) / 2) * H + 5)
      }
    })
    const result = check(asset)
    scene.remove(asset.object)
    return result
  })

  return checks
}

declare global { interface Window { done?: { checks?: unknown; error?: string; width: number; height: number } } }
try {
  const checks = run()
  window.done = { checks, width: W * cams.length, height: H * shown.length }
} catch (e) {
  document.body.textContent = String(e)
  window.done = { error: (e as Error).stack, width: 800, height: 600 }
}
