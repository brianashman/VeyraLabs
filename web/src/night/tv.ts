import * as THREE from 'three'
import { FLOOR } from './floor'
import { panel } from './kit'

/**
 * The screen on the reception wall, playing a short silent clip of the app. The clip is fetched the first time
 * somebody comes near and plays only while they can see it.
 */
export function buildTv(wall: THREE.Object3D) {
  const x = -0.35, y = 2.12, z = FLOOR.front - 0.04
  const frame = new THREE.Mesh(new THREE.BoxGeometry(1.66, 0.96, 0.05), new THREE.MeshStandardMaterial({ color: 0x101214, roughness: 0.4 }))
  frame.position.set(x, y, z)
  wall.add(frame)
  const material = new THREE.MeshBasicMaterial({ color: 0xb8bcbc, map: new THREE.TextureLoader().load('/night/lobby.webp') })
  material.map!.colorSpace = THREE.SRGBColorSpace
  panel(wall, 1.6, 0.9, material, new THREE.Vector3(x, y, z - 0.028), Math.PI)

  let video: HTMLVideoElement | undefined, film: THREE.VideoTexture | undefined, playing = false
  const still = material.map!
  return {
    /** Call every frame: `seen` is whether someone is near enough, and `moving` whether motion is wanted. */
    watch: (seen: boolean, moving: boolean) => {
      const want = seen && moving
      if (want === playing) return
      playing = want
      if (!want) return video?.pause()
      if (!video) {
        video = Object.assign(document.createElement('video'), { src: '/night/lobby.mp4', muted: true, loop: true, playsInline: true })
        film = new THREE.VideoTexture(video)
        film.colorSpace = THREE.SRGBColorSpace
        video.addEventListener('playing', () => { material.map = film!; material.needsUpdate = true }, { once: true })
      }
      void video.play().catch(() => { playing = false })
    },
    dispose: () => {
      video?.pause()
      video?.removeAttribute('src')
      video?.load()
      film?.dispose()
      still.dispose()
    },
  }
}
