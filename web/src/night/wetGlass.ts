/**
 * Rain on the office windows. A window shader has to see what is behind the glass, so this is a pass of its own: after
 * the room is drawn it keeps a half-size copy of the picture, then draws the panes over it, reading from the copy.
 * The mist on the glass blurs what is behind, and each drop is a small lens that shows it sharp and upside down.
 */
import * as THREE from 'three'
import { FullScreenQuad, Pass } from 'three/examples/jsm/postprocessing/Pass.js'

const vertex = `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`

const rain = `
  uniform sampler2D behind;   // the picture behind the glass
  uniform vec2 screen, size;  // the picture in pixels, the pane in metres
  uniform float time;
  varying vec2 vUv;

  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }

  // Still drops, at most one to a cell. xy: where this pixel is on its drop, from -1 to 1. z: 1 on a drop.
  vec3 beads(vec2 p, float cell, float chance) {
    vec2 id = floor(p / cell);
    vec2 shift = (vec2(hash(id), hash(id + 3.1)) - 0.5) * 0.55;
    float radius = 0.07 + 0.17 * hash(id + 7.7) * hash(id + 5.3);
    vec2 d = (fract(p / cell) - 0.5 - shift) * vec2(1.0, 0.85) / radius;
    return vec3(d, smoothstep(1.0, 0.7, length(d)) * step(1.0 - chance, hash(id + 11.3)));
  }

  // Drops that run, one to a column. "wiped" is the clear path each leaves in the mist.
  vec3 runner(vec2 p, float width, out float wiped) {
    float column = floor(p.x / width), seed = hash(vec2(column, 1.0));
    float t = time * (0.1 + 0.25 * hash(vec2(column, 2.0))) + seed * 7.0;
    t += 0.09 * sin(t * 9.0);                                   // it slides, nearly stops, slides again
    float head = size.y - mod(t, size.y * 2.2);
    float x = (fract(p.x / width) - 0.5) * width + 0.012 * sin(p.y * 17.0 + seed * 20.0);
    float above = p.y - head, on = step(0.45, seed);
    float tail = smoothstep(0.75, 0.0, above) * step(0.0, above);
    wiped = on * smoothstep(0.014, 0.004, abs(x)) * tail;
    vec2 d = vec2(x, above * 0.75) / 0.023;
    // Small beads stay behind where it has been.
    vec2 bead = vec2(x, (fract(p.y / 0.045) - 0.5) * 0.045) / (0.009 * (0.4 + 0.6 * tail));
    if (length(bead) < 1.0 && above > 0.03 && hash(vec2(column, floor(p.y / 0.045))) > 0.4) d = bead;
    return vec3(d, on * smoothstep(1.0, 0.7, length(d)) * step(0.0, above + 0.03));
  }

  void main() {
    vec2 p = vUv * size, uv = gl_FragCoord.xy / screen;

    // Mist: eight readings in a small ring, from a smaller level of the copy.
    vec2 reach = vec2(screen.y / screen.x, 1.0) * 0.0052;
    vec3 mist = vec3(0.0);
    for (int i = 0; i < 8; i++) {
      float a = float(i) * 2.39996, r = sqrt((float(i) + 0.5) / 8.0);
      mist += textureLod(behind, uv + vec2(cos(a), sin(a)) * r * reach, 1.25).rgb;
    }
    vec3 color = mist / 8.0 * 0.9 + vec3(0.004, 0.006, 0.01);

    float wiped;
    vec3 drop = runner(p, 0.13, wiped);
    color = mix(color, textureLod(behind, uv, 0.0).rgb * 1.1 + vec3(0.006, 0.009, 0.015), wiped * 0.8);
    vec3 still = beads(p, 0.075, 0.32), fine = beads(p + 1.7, 0.028, 0.3);
    fine.z *= 0.6 * (1.0 - wiped);                              // a runner takes the small ones with it
    still.z *= 1.0 - wiped;
    if (still.z > drop.z) drop = still;
    if (fine.z > drop.z) drop = fine;

    // A drop as a lens: read from the far side of it, dark at the rim, with one small catch of light.
    vec3 lens = textureLod(behind, uv - drop.xy * 0.022, 0.0).rgb * 1.15 + vec3(0.008, 0.012, 0.02);
    lens *= 1.0 - 0.55 * smoothstep(0.55, 1.0, length(drop.xy));
    lens += vec3(0.16, 0.2, 0.26) * smoothstep(0.35, 0.0, length(drop.xy - vec2(-0.3, 0.45)));
    gl_FragColor = vec4(mix(color, lens, drop.z), 1.0);
  }`

export class WetGlass extends Pass {
  /** Holds only the panes, each a stand-in for one in the room. */
  readonly scene = new THREE.Scene()
  private readonly panes: { source: THREE.Mesh; drawn: THREE.Mesh }[]
  private readonly camera: THREE.Camera
  private readonly copy = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter })
  private readonly quad = new FullScreenQuad(new THREE.ShaderMaterial({
    uniforms: { from: { value: null } },
    vertexShader: vertex,
    fragmentShader: `uniform sampler2D from; varying vec2 vUv; void main() { gl_FragColor = texture2D(from, vUv); }`,
  }))
  private readonly screen = new THREE.Vector2(1, 1)
  private readonly frustum = new THREE.Frustum()
  private readonly matrix = new THREE.Matrix4()

  constructor(windows: THREE.Mesh[], camera: THREE.Camera, time: { value: number }) {
    super()
    this.needsSwap = false
    this.camera = camera
    this.panes = windows.map((source) => {
      const { width, height } = (source.geometry as THREE.PlaneGeometry).parameters
      const drawn = new THREE.Mesh(source.geometry, new THREE.ShaderMaterial({
        side: THREE.DoubleSide,
        depthWrite: false,
        uniforms: { behind: { value: this.copy.texture }, screen: { value: this.screen }, size: { value: new THREE.Vector2(width, height) }, time },
        vertexShader: vertex,
        fragmentShader: rain,
      }))
      drawn.matrixAutoUpdate = false
      this.scene.add(drawn)
      return { source, drawn }
    })
  }

  /** While the pass draws the panes, the room leaves them out: the camera only sees layer 0. */
  use(on: boolean) {
    this.enabled = on
    for (const { source } of this.panes) source.layers.set(on ? 1 : 0)
  }

  setSize(width: number, height: number) {
    this.screen.set(width, height)
    this.copy.setSize(Math.ceil(width / 2), Math.ceil(height / 2))
  }

  render(renderer: THREE.WebGLRenderer, _write: THREE.WebGLRenderTarget, read: THREE.WebGLRenderTarget) {
    this.frustum.setFromProjectionMatrix(this.matrix.multiplyMatrices(this.camera.projectionMatrix, this.camera.matrixWorldInverse))
    let seen = false
    for (const { source, drawn } of this.panes) {
      // A wall that has stepped out of the camera's way takes its windows with it.
      let shown = true
      for (let o: THREE.Object3D | null = source; o; o = o.parent) shown &&= o.visible
      drawn.visible = shown && this.frustum.intersectsObject(source)
      if (drawn.visible) {
        drawn.matrix.copy(source.matrixWorld)
        drawn.matrixWorldNeedsUpdate = true
        seen = true
      }
    }
    // With no window in sight this costs nothing.
    if (!seen) return
    ;(this.quad.material as THREE.ShaderMaterial).uniforms.from.value = read.texture
    renderer.setRenderTarget(this.copy)
    this.quad.render(renderer)
    // Drawn into the room's own picture, so whatever stands in front of a window still hides it.
    const clear = renderer.autoClear
    renderer.autoClear = false
    renderer.setRenderTarget(read)
    renderer.render(this.scene, this.camera)
    renderer.autoClear = clear
  }

  dispose() {
    for (const { drawn } of this.panes) (drawn.material as THREE.Material).dispose()
    this.copy.dispose()
    this.quad.material.dispose()
    this.quad.dispose()
  }
}
