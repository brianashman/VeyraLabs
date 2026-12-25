/**
 * Builds a room's shaders before its first picture. Left to the first picture, the graphics driver builds them one
 * after another while the page stands still, for ten seconds in the largest room. Asked for ahead, it builds them
 * side by side and the page goes on answering.
 */
import * as THREE from 'three'
import './lean'

/**
 * Resolves when everything now in the scene can be drawn without waiting. `finished` says that the picture goes
 * through the finishing passes: a shader for drawing into a picture differs from one for drawing to the screen.
 */
export function warmShaders(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera, finished: boolean) {
  const target = finished ? new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType }) : null
  renderer.setRenderTarget(target)
  // All the asking happens before this returns; only the waiting is left for later.
  const built = renderer.compileAsync(scene, camera)
  renderer.setRenderTarget(null)
  return built.catch((e) => console.error(e)).then(() => target?.dispose())
}

/**
 * Draws the room once, out of sight, with nothing left out: whatever is behind the player or not there yet. Shapes and
 * pictures are sent to the card, and shaders that only a pass needs (shadows, contact shadows) are built, the first
 * time they are drawn. Left to that moment, the first look round a room stutters. The picture stays covered until the
 * next frame draws it properly.
 */
export function drawAll(renderer: THREE.WebGLRenderer, scene: THREE.Scene, draw: () => void) {
  const culled: THREE.Object3D[] = [], hidden: THREE.Object3D[] = []
  // A hidden lamp stays hidden: showing one changes every shader, which is the stutter this is meant to spare.
  const lit = (o: THREE.Object3D): boolean => o instanceof THREE.Light || o.children.some(lit)
  scene.traverse((o) => {
    if (o.frustumCulled) { o.frustumCulled = false; culled.push(o) }
    if (!o.visible && !lit(o)) { o.visible = true; hidden.push(o) }
  })
  renderer.shadowMap.needsUpdate = true
  draw()
  for (const o of culled) o.frustumCulled = true
  for (const o of hidden) o.visible = false
  // The shadows again, without what is not really there.
  renderer.shadowMap.needsUpdate = true
  draw()
  const gl = renderer.getContext()
  // Asking for a pixel waits until the card has done it all.
  gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4))
}

type Quality = { unmeasured: () => boolean; measured: (ms: number) => void; frame: (gap: number) => void; finish: () => 'full' | 'light' | 'none' }

/**
 * Everything to do before a room is shown: its shaders, and on a first visit a short timing of the graphics chip, so
 * that a modest machine starts at a quality it can manage instead of stepping down to it over many slow seconds.
 * `composed` says that the room has finishing passes at all.
 */
export async function prepareRoom(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera, quality: Quality, draw: () => void, composed: boolean) {
  const warm = () => warmShaders(renderer, scene, camera, composed && quality.finish() !== 'none')
  // How many of the shaders are done, said on the loading picture.
  const host = renderer.domElement.parentElement
  const tell = window.setInterval(() => {
    const programs = (renderer.info.programs ?? []) as unknown as { isReady: () => boolean }[]
    if (host && programs.length) host.dataset.stage = `Preparing the picture… ${Math.round((100 * programs.filter((p) => p.isReady()).length) / programs.length)}%`
  }, 100)
  await warm().finally(() => window.clearInterval(tell))
  // The window has its size only after the page has been laid out.
  await new Promise(requestAnimationFrame)
  // Left meanwhile.
  if (!renderer.domElement.isConnected) return
  if (host) host.dataset.stage = 'Sending the room to the graphics card…'
  await new Promise(requestAnimationFrame)
  if (!quality.unmeasured()) return drawAll(renderer, scene, draw)
  const gl = renderer.getContext(), pixel = new Uint8Array(4)
  // Asking for a pixel waits for the drawing to be done.
  const wait = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel)
  // The first also makes the shadows and sends everything over, which no later frame does.
  draw()
  wait()
  const from = performance.now()
  for (let i = 0; i < 3; i++) draw()
  wait()
  quality.measured((performance.now() - from) / 3)
  quality.frame(0)
  await warm()
  drawAll(renderer, scene, draw)
}
