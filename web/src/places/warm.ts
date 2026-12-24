/**
 * Builds a room's shaders before its first picture. Left to the first picture, the graphics driver builds them one
 * after another while the page stands still, for ten seconds in the largest room. Asked for ahead, it builds them
 * side by side and the page goes on answering.
 */
import * as THREE from 'three'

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
