/**
 * The light and surfaces shared by the 3D places. A place picks a Look; the rest is worked out once when the room is
 * built. No live global illumination and no depth of field: soft shadows from its lamps, daylight from its windows,
 * something to reflect, contact shadows baked into one picture of the floor, and a faint glow on small lights.
 */
import * as THREE from 'three'
import { painted } from '../night/textures'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { RectAreaLightUniformsLib } from 'three/examples/jsm/lights/RectAreaLightUniformsLib.js'

export type Look = {
  background: number
  exposure: number
  /** The light from everywhere: from above, from below, and how much. */
  sky: number; ground: number; fill: number
  /** How much the surfaces pick up of a room around them. */
  reflect: number
  /** The floor that contact shadows are drawn on: west, north, east, south, and how dark. */
  floor: { area: [number, number, number, number]; y: number; dark: number }
}

/** Sets the camera's exposure, the light from everywhere and what surfaces reflect. */
export function dress(renderer: THREE.WebGLRenderer, scene: THREE.Scene, look: Look) {
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.toneMappingExposure = look.exposure
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = THREE.PCFShadowMap
  // Nothing that casts a shadow moves, so shadows are worked out once.
  renderer.shadowMap.autoUpdate = false
  renderer.shadowMap.needsUpdate = true
  scene.background = new THREE.Color(look.background)
  scene.add(new THREE.HemisphereLight(look.sky, look.ground, look.fill))
  const maker = new THREE.PMREMGenerator(renderer), room = new RoomEnvironment()
  scene.environment = maker.fromScene(room, 0.04).texture
  scene.environmentIntensity = look.reflect
  room.dispose()
  maker.dispose()
}

/** A ceiling or table lamp with a soft-edged shadow. */
export function lamp(scene: THREE.Scene, x: number, y: number, z: number, color: number, power: number, shadow = true) {
  const light = new THREE.PointLight(color, power, 9, 1.6)
  light.position.set(x, y, z)
  if (shadow) {
    light.castShadow = true
    light.shadow.mapSize.set(1024, 1024)
    light.shadow.bias = -0.002
    light.shadow.normalBias = 0.02
    light.shadow.radius = 5
  }
  scene.add(light)
  return light
}

/** Daylight coming in through a window: a lit rectangle, facing the way the window faces. */
export function daylight(scene: THREE.Scene, x: number, y: number, z: number, turn: number, w: number, h: number, color = 0xdcebff, power = 4) {
  RectAreaLightUniformsLib.init()
  const light = new THREE.RectAreaLight(color, power, w, h)
  light.position.set(x, y, z)
  // It shines down its own -z, so it is turned away from the wall and tipped towards the floor.
  light.rotation.set(-0.35, turn + Math.PI, 0, 'YXZ')
  scene.add(light)
}

function boxesOf(solid: THREE.Object3D[], each: (box: THREE.Box3, color: THREE.Color, glowing: boolean) => void) {
  const matrix = new THREE.Matrix4(), box = new THREE.Box3(), color = new THREE.Color()
  const unit = new THREE.Box3(new THREE.Vector3(-0.5, -0.5, -0.5), new THREE.Vector3(0.5, 0.5, 0.5))
  for (const mesh of solid) {
    if (!(mesh instanceof THREE.InstancedMesh)) continue
    const glowing = mesh.material instanceof THREE.MeshBasicMaterial
    for (let i = 0; i < mesh.count; i++) {
      mesh.getMatrixAt(i, matrix)
      mesh.getColorAt(i, color)
      each(box.copy(unit).applyMatrix4(matrix), color, glowing)
    }
  }
}

/** The darkening where things stand on the floor and walls meet it, drawn once into a single picture. */
export function contactShadows(scene: THREE.Scene, solid: THREE.Object3D[], { area: [west, north, east, south], y, dark }: Look['floor'], scale = 64) {
  const width = Math.ceil((east - west) * scale), height = Math.ceil((south - north) * scale)
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const g = canvas.getContext('2d')!
  // Each footprint is drawn off the picture and only its blurred shadow lands on it.
  g.shadowColor = '#000'
  g.shadowOffsetX = width * 2
  g.shadowBlur = scale * 0.3
  boxesOf(solid, (box, _, glowing) => {
    const rise = Math.max(0, box.min.y)
    // The floor itself and what hangs high on a wall cast none.
    if (glowing || box.max.y < 0.05 || rise > 0.9) return
    const w = box.max.x - box.min.x, d = box.max.z - box.min.z
    if (rise > 0.12 && w * d < 0.05) return
    g.globalAlpha = dark * (1 - rise / 0.95)
    g.fillRect((box.min.x - west) * scale - width * 2, (box.min.z - north) * scale, w * scale, d * scale)
  })
  const texture = new THREE.CanvasTexture(canvas)
  const plane = new THREE.Mesh(new THREE.PlaneGeometry(east - west, south - north), new THREE.MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false }))
  plane.rotation.x = -Math.PI / 2
  plane.position.set((west + east) / 2, y, (north + south) / 2)
  scene.add(plane)
}

/** A faint halo round each small light, such as the ones on a switch or a server: one draw for all of them. */
export function glints(scene: THREE.Scene, solid: THREE.Object3D[]) {
  const at: number[] = [], colors: number[] = [], size = new THREE.Vector3(), middle = new THREE.Vector3()
  boxesOf(solid, (box, color, glowing) => {
    box.getSize(size)
    if (!glowing || Math.max(size.x, size.y, size.z) > 0.07) return
    box.getCenter(middle)
    at.push(middle.x, middle.y, middle.z)
    colors.push(color.r, color.g, color.b)
  })
  if (!at.length) return
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 64
  const g = canvas.getContext('2d')!, fade = g.createRadialGradient(32, 32, 0, 32, 32, 32)
  fade.addColorStop(0, '#ffffff')
  fade.addColorStop(0.35, '#ffffff55')
  fade.addColorStop(1, '#ffffff00')
  g.fillStyle = fade
  g.fillRect(0, 0, 64, 64)
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(at, 3))
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
  const points = new THREE.Points(geometry, new THREE.PointsMaterial({ map: new THREE.CanvasTexture(canvas), size: 0.085, vertexColors: true, transparent: true, opacity: 0.45, depthWrite: false, blending: THREE.AdditiveBlending }))
  scene.add(points)
}

/**
 * For a computer that draws the room slowly: give up the window light and the sharper picture, and make up the
 * brightness from everywhere. Takes what one frame cost the graphics card, in milliseconds.
 */
export function spare(renderer: THREE.WebGLRenderer, scene: THREE.Scene, frame: number) {
  if (frame < 12) return
  renderer.setPixelRatio(1)
  for (const light of scene.children.filter((o) => o instanceof THREE.RectAreaLight)) scene.remove(light)
  for (const o of scene.children) if (o instanceof THREE.HemisphereLight) o.intensity *= 1.5
}

/**
 * The sun through one window. A light far outside, shaped by a picture of the window's panes and slats, whose
 * shadows start just inside the wall, so the wall itself does not stop it. `away` points from the window to the sun;
 * `facing` is the axis the wall faces along.
 */
export function sunThrough(scene: THREE.Scene, at: [number, number, number], towards: [number, number, number], options: { facing: 'x' | 'z'; w?: number; h?: number; blind?: number; power?: number; color?: number }) {
  const { facing, w: wide = 1.6, h: tall = 1.15, blind = 0, power = 8, color = 0xffc178 } = options
  const away = new THREE.Vector3(...towards).normalize(), middle = new THREE.Vector3(...at), far = 9
  // The window as the sun sees it: narrower than it is, because it is seen from the side and from above.
  const across = wide * Math.abs(away[facing]) / Math.hypot(away.x, away.z), up = tall * Math.hypot(away.x, away.z)
  const angle = Math.atan((Math.max(across, up) * 1.04) / (2 * far)), whole = 2 * far * Math.tan(angle)
  const shape = painted(256, 256, (g) => {
    g.fillStyle = '#000'
    g.fillRect(0, 0, 256, 256)
    const w = (across / whole) * 256, h = (up / whole) * 256
    g.fillStyle = '#fff'
    g.fillRect(128 - w / 2, 128 - h / 2, w, h)
    g.fillStyle = '#000'
    for (let u = 0.8; u < wide - 0.4; u += 0.8) g.fillRect(128 - w / 2 + (u / wide) * w - 2, 128 - h / 2, 4, h)
    for (let y = 0; y < h * blind; y += (h * 0.055) / tall) g.fillRect(128 - w / 2, 128 - h / 2 + y, w, (h * 0.035) / tall)
  }).texture
  const sun = new THREE.SpotLight(color, power, 0, angle, 0, 0)
  sun.position.copy(middle).addScaledVector(away, far)
  sun.target.position.copy(middle)
  sun.map = shape
  sun.castShadow = true
  sun.shadow.mapSize.set(1024, 1024)
  sun.shadow.camera.near = far + wide * 0.44
  sun.shadow.camera.far = far + 14
  sun.shadow.bias = -0.0004
  sun.shadow.normalBias = 0.02
  sun.shadow.radius = 2
  scene.add(sun, sun.target)
}
