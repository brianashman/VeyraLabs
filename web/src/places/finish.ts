/**
 * How a 3D place is drawn after the room itself: soft contact shadows in corners and under things, a glow round
 * bright lamps and lights, and the finish of a photograph of a model. The same passes as the night office, in one
 * piece that any place can use. On High everything is drawn; on Medium the glow and cheaper contact shadows; on Low
 * the room goes straight to the screen.
 */
import * as THREE from 'three'
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js'
import { GTAOPass } from 'three/examples/jsm/postprocessing/GTAOPass.js'
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js'
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js'
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js'

export type Amount = 'full' | 'light' | 'none'

/** A place's own mood: how strong its glow is and how bright a thing must be to have one, and how dark its corners. */
export type Mood = {
  bloom: { strength: number; radius: number; threshold: number }
  /** How strong the contact shadows are. */
  shade: number
  /** How dark the corners of the picture are, 0 to 1. */
  vignette: number
  /** Times the camera's own exposure, for a place that is opened up at night. */
  exposure?: number
}

/** The night office's surroundings for surfaces to mirror: a dark room with a few dim coloured windows and lamps. */
export function nightStudio(renderer: THREE.WebGLRenderer) {
  const maker = new THREE.PMREMGenerator(renderer), studio = new THREE.Scene()
  studio.background = new THREE.Color(0x0a0e14)
  for (const [color, w, h, x, y, z] of [[0x6c86b8, 6, 3, -4, 3, -5], [0xc08a52, 2, 2, -5, 1, 3], [0x9fb8d8, 4, 1, 3, 5, 1]]) {
    const card = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide }))
    card.position.set(x, y, z)
    card.lookAt(0, 0, 0)
    studio.add(card)
  }
  const texture = maker.fromScene(studio, 0.04).texture
  maker.dispose()
  return texture
}

export function createFinish(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera, mood: Mood) {
  const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 }))
  composer.addPass(new RenderPass(scene, camera))
  const occlusion = new GTAOPass(scene, camera, 1, 1)
  occlusion.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 8, rings: 2, samples: 16 })
  // Worked out at half size, or a quarter for the cheaper kind: they are soft either way.
  let share = 0.5
  const sizeOcclusion = occlusion.setSize.bind(occlusion)
  occlusion.setSize = (w, h) => sizeOcclusion(Math.ceil(w * share), Math.ceil(h * share))
  // Glass, halos and anything see-through would read as solid walls to it.
  const unseen: THREE.Object3D[] = []
  const see = () => {
    unseen.length = 0
    scene.traverseVisible((o) => {
      const material = (o as THREE.Mesh).material as THREE.Material | undefined
      if (o instanceof THREE.Points || o instanceof THREE.Sprite || (material && !Array.isArray(material) && material.transparent)) unseen.push(o)
    })
  }
  const occlude = occlusion.render.bind(occlusion)
  occlusion.render = (...args) => {
    see()
    unseen.forEach((o) => (o.visible = false))
    occlude(...args)
    unseen.forEach((o) => (o.visible = true))
  }
  composer.addPass(occlusion)
  const bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), mood.bloom.strength, mood.bloom.radius, mood.bloom.threshold)
  composer.addPass(bloom)
  // The last pass also turns the light into screen colours, which saves a pass over every pixel.
  const grade = new ShaderPass({
    uniforms: { tDiffuse: { value: null }, time: { value: 0 }, dark: { value: mood.vignette } },
    vertexShader: `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `
      uniform sampler2D tDiffuse; uniform float time, dark; varying vec2 vUv;
      void main() {
        gl_FragColor = vec4(texture2D(tDiffuse, vUv).rgb, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        vec3 color = gl_FragColor.rgb;
        color *= 1.0 - dark * smoothstep(0.32, 0.82, length((vUv - 0.5) * vec2(1.0, 0.9)));
        color += (fract(sin(dot(vUv + fract(time), vec2(12.9898, 78.233))) * 43758.5453) - 0.5) * 0.006;
        gl_FragColor = vec4(color, 1.0);
      }`,
  })
  composer.addPass(grade)

  let amount: Amount = 'full', width = 1, height = 1
  const size = () => {
    composer.setPixelRatio(renderer.getPixelRatio())
    composer.setSize(width, height)
  }
  const choose = (next: Amount) => {
    amount = next
    share = next === 'full' ? 0.5 : 0.25
    const samples = next === 'full' ? 16 : 6
    occlusion.updateGtaoMaterial({ radius: 0.42, distanceExponent: 1.4, thickness: 0.6, scale: mood.shade, samples })
    size()
  }
  choose('full')
  let ratio = renderer.getPixelRatio()
  return {
    setSize(w: number, h: number) {
      width = w
      height = h
      size()
    },
    render(next: Amount) {
      if (next !== amount && next !== 'none') choose(next)
      if (ratio !== renderer.getPixelRatio()) {
        ratio = renderer.getPixelRatio()
        size()
      }
      const exposure = renderer.toneMappingExposure
      renderer.toneMappingExposure = exposure * (mood.exposure ?? 1)
      if (next === 'none') {
        renderer.render(scene, camera)
        renderer.toneMappingExposure = exposure
        return
      }
      // A place may change its mood as it goes, such as for the night.
      bloom.strength = mood.bloom.strength
      bloom.threshold = mood.bloom.threshold
      grade.uniforms.time.value = performance.now() / 1000
      composer.render()
      renderer.toneMappingExposure = exposure
    },
    dispose() {
      for (const pass of composer.passes) pass.dispose()
      composer.dispose()
    },
  }
}
