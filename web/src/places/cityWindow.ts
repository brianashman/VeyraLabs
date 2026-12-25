/**
 * A window onto a city, at night in the rain or on a sunny morning, seen with depth, for any place that wants one. One flat pane, whose shader follows each
 * line of sight out to three rows of buildings at different distances, so they slide past each other as you move.
 */
import * as THREE from 'three'
import { random } from '../night/kit'
import { painted } from '../night/textures'
import { windowFlash } from './rain'

type Row = { wide: number; low: number; high: number; roofs: [number, number]; block: [number, number]; wall: string[]; lit: number; step: number }

/** One row of buildings with nothing between the roofs and the sky. Sizes are in metres. */
function row(seed: number, r: Row, day: boolean) {
  return painted(1024, 512, (g, w, h) => {
    const next = random(seed), px = w / r.wide, py = h / (r.high - r.low), up = (y: number) => h - (y - r.low) * py
    g.clearRect(0, 0, w, h)
    for (let x = 0; x < r.wide; ) {
      const width = Math.min(r.wide - x, r.block[0] + next() * (r.block[1] - r.block[0])), roof = r.roofs[0] + next() * (r.roofs[1] - r.roofs[0])
      const left = x * px, top = up(roof), across = width * px - 6
      g.fillStyle = r.wall[Math.floor(next() * r.wall.length)]
      g.fillRect(left, top, across, h - top)
      g.fillRect(left + across * 0.15, top - 7, across * 0.22, 7)
      for (let u = left + 8; u < left + across - r.step * px * 0.6; u += r.step * px) for (let v = top + 10; v < h; v += r.step * py * 1.15) {
        const lit = next()
        g.fillStyle = day ? (lit > 1 - r.lit ? '#cfe4f4' : '#4a5d70') : lit > 1 - r.lit ? (lit > 1 - r.lit / 4 ? '#8fd4f0' : '#ffd08a') : '#0d1320'
        g.fillRect(u, v, r.step * px * 0.55, r.step * py * 0.7)
      }
      x += width + (next() < 0.25 ? 0.6 : 0)
    }
    // Aircraft warning lamps and a shop sign or two, for something to tell one roof from another.
    for (let i = 0; i < 3; i++) { g.fillStyle = ['#ff5a4f', '#62e0c0', '#ff9ad0'][i]; g.fillRect(next() * w, up(r.roofs[0] - 0.8 - next()), i ? 46 : 8, 8) }
  }).texture
}

const vertex = /* glsl */ `
  varying vec2 pane;
  varying vec3 eye;
  void main() {
    pane = position.xy;
    eye = (inverse(modelMatrix) * vec4(cameraPosition, 1.0)).xyz;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`
const fragment = /* glsl */ `
  uniform sampler2D far, middle, near;
  uniform float time, day, flash;
  uniform vec2 size;
  varying vec2 pane;
  varying vec3 eye;

  float hash(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }

  vec3 through(vec3 behind, sampler2D map, vec3 ray, float depth, float wide, float low, float high, float haze, vec3 air) {
    vec2 at = pane + ray.xy * (depth / -ray.z);
    vec4 c = texture2D(map, vec2(at.x / wide + 0.5, clamp((at.y - low) / (high - low), 0.0, 0.999)));
    return mix(behind, mix(c.rgb, air, haze), c.a * step(at.y, high));
  }

  float rain(vec3 ray, float depth, float speed) {
    vec2 at = pane + ray.xy * (depth / -ray.z);
    at.x += at.y * 0.16;
    vec2 cell = vec2(at.x * 22.0, at.y * 1.7 + time * speed);
    cell.y += hash(vec2(floor(cell.x), 3.0)) * 7.0;
    float drop = hash(floor(cell));
    return step(0.86, drop) * smoothstep(0.5, 0.0, abs(fract(cell.x) - 0.5) * 3.0) * smoothstep(0.0, 0.5, fract(cell.y)) * smoothstep(1.0, 0.8, fract(cell.y));
  }

  void main() {
    vec3 ray = normalize(vec3(pane, 0.0) - eye);
    ray.z = min(ray.z, -0.05);
    float up = (ray.y / -ray.z);
    vec3 air = mix(vec3(0.045, 0.072, 0.135), vec3(0.62, 0.66, 0.72), day);
    vec3 colour = mix(air * 1.5, vec3(0.006, 0.012, 0.032), smoothstep(0.0, 0.55, up));
    colour = mix(colour, mix(vec3(0.95, 0.72, 0.52), vec3(0.24, 0.45, 0.78), smoothstep(0.0, 0.4, up)), day);
    colour += mix(vec3(0.02, 0.026, 0.045), vec3(0.14, 0.12, 0.11), day) * smoothstep(0.55, 1.0, sin(up * 17.0 + pane.x * 0.8 + ray.x * 4.0) * sin(ray.x * 6.0 - up * 5.0) + 0.6);
    colour += vec3(0.2, 0.26, 0.4) * flash * (0.4 + 0.6 * smoothstep(0.0, 0.3, up));
    colour = through(colour, far, ray, 40.0, 60.0, -9.0, 15.0, 0.55, air);
    colour = through(colour, middle, ray, 17.0, 30.0, -9.0, 6.0, 0.25, air);
    colour += vec3(0.16, 0.2, 0.3) * rain(ray, 9.0, 9.0) * 0.5 * (1.0 - day);
    colour = through(colour, near, ray, 7.0, 17.0, -8.0, 2.0, 0.04, air);
    colour += vec3(0.3, 0.36, 0.5) * rain(ray, 2.5, 6.0) * 0.45 * (1.0 - day);

    if (day > 0.5) {
      gl_FragColor = vec4(colour, 1.0);
      #include <colorspace_fragment>
      return;
    }

    // On the glass: still drops that bend the light a little, and here and there one running down.
    vec2 cell = pane * 26.0, id = floor(cell);
    vec2 off = fract(cell) - 0.5 - (vec2(hash(id), hash(id + 7.0)) - 0.5) * 0.6;
    float bead = step(0.82, hash(id + 3.0)) * smoothstep(0.16, 0.09, length(off * vec2(1.0, 0.8)));
    colour = mix(colour, colour * 0.6 + vec3(0.1, 0.13, 0.2) * smoothstep(0.1, -0.12, off.y), bead);
    float lane = floor(pane.x * 7.0);
    float head = size.y * 0.5 - mod(time * (0.12 + hash(vec2(lane, 1.0)) * 0.25) + hash(vec2(lane, 2.0)) * 5.0, size.y + 1.2);
    float x = (fract(pane.x * 7.0) - 0.5) / 7.0 + sin(pane.y * 23.0 + lane) * 0.004;
    float run = smoothstep(0.014, 0.006, length(vec2(x, (pane.y - head) * 0.7))) + smoothstep(0.004, 0.001, abs(x)) * step(head, pane.y) * smoothstep(0.45, 0.0, pane.y - head);
    colour += vec3(0.11, 0.14, 0.2) * run * step(0.45, hash(vec2(lane, 9.0)));

    gl_FragColor = vec4(colour, 1.0);
    #include <colorspace_fragment>
  }
`

/** The pane alone, `w` by `h`, facing +z until it is turned. Frame it with the room's own builder. */
export function cityWindow(w: number, h: number, day = false) {
  const walls = (night: string[], sunny: string[]) => day ? sunny : night
  const material = new THREE.ShaderMaterial({
    vertexShader: vertex, fragmentShader: fragment,
    uniforms: {
      far: { value: row(5, { wide: 60, low: -9, high: 15, roofs: [0, 11], block: [2.5, 6], wall: walls(['#1a2338', '#202a42'], ['#8c97ab', '#a39c9c']), lit: 0.12, step: 0.8 }, day) },
      middle: { value: row(9, { wide: 30, low: -9, high: 6, roofs: [-1, 4.5], block: [2.5, 5.5], wall: walls(['#121a2a', '#182134', '#1c1f30'], ['#b0745a', '#c9a27e', '#8f6e66']), lit: 0.2, step: 0.55 }, day) },
      near: { value: row(14, { wide: 17, low: -8, high: 2, roofs: [-2.4, 0.9], block: [3, 5.5], wall: walls(['#0c1119', '#131722', '#171419'], ['#7c4534', '#a8673f', '#5d5a52']), lit: 0.24, step: 0.6 }, day) },
      day: { value: day ? 1 : 0 }, time: { value: 0 }, flash: { value: 0 }, size: { value: new THREE.Vector2(w, h) },
    },
  })
  for (const name of ['far', 'middle', 'near'] as const) material.uniforms[name].value.wrapS = THREE.RepeatWrapping
  const pane = new THREE.Mesh(new THREE.PlaneGeometry(w, h), material)
  pane.onBeforeRender = () => {
    material.uniforms.time.value = (performance.now() / 1000) % 1000
    material.uniforms.flash.value = day ? 0 : windowFlash()
  }
  return pane
}
