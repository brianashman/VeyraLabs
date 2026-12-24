import * as THREE from 'three'
import { FLOOR } from './floor'
import type { Night } from './nights'
import { Kit, random } from './kit'

/** What is beyond the walls: the floors below, the city, the sky, rain, and water on the window panes. */
export const SKY = 0x0a0f19
const GROUND = -15

/** A window pane with rain on it: still drops, and a few that run down leaving a wet trail. */
export function glass(time: { value: number }, width: number, height: number) {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: { time, size: { value: new THREE.Vector2(width, height) } },
    vertexShader: `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `
      uniform float time; uniform vec2 size; varying vec2 vUv;
      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float drops(vec2 p, float cell, float chance) {
        vec2 id = floor(p / cell); vec2 at = fract(p / cell) - 0.5;
        vec2 shift = vec2(hash(id), hash(id + 3.1)) - 0.5;
        float r = 0.04 + 0.15 * hash(id + 7.7) * hash(id + 5.3);
        float d = length((at - shift * 0.55) * vec2(1.0, 0.85));
        float body = smoothstep(r, r * 0.55, d);
        float glint = smoothstep(r * 0.55, 0.0, length(at - shift * 0.55 - vec2(-r * 0.3, r * 0.35)));
        return step(1.0 - chance, hash(id + 11.3)) * (body * 0.35 + glint);
      }
      void main() {
        vec2 p = vUv * size;
        float water = drops(p, 0.085, 0.3) * 0.8 + drops(p + 1.7, 0.036, 0.22) * 0.45;
        // Drops that run: one in some of the narrow columns.
        float column = floor(p.x / 0.11);
        float seed = hash(vec2(column, 1.0));
        float x = (fract(p.x / 0.11) - 0.5) * 0.11 + 0.012 * sin(p.y * 17.0 + seed * 20.0);
        float speed = 0.1 + 0.35 * hash(vec2(column, 2.0));
        float head = size.y - mod(time * speed + seed * 7.0, size.y * 2.4);
        float above = p.y - head;
        float run = smoothstep(0.016, 0.006, length(vec2(x, above * 0.7)));
        float trail = smoothstep(0.006, 0.0, abs(x)) * smoothstep(0.55, 0.0, above) * step(0.0, above);
        water += step(0.4, seed) * (run + trail * 0.55);
        vec3 color = mix(vec3(0.28, 0.4, 0.55), vec3(0.85, 0.93, 1.0), clamp(water, 0.0, 1.0));
        gl_FragColor = vec4(color, 0.03 + clamp(water, 0.0, 1.0) * 0.3);
        #include <colorspace_fragment>
      }`,
  })
}

/** Falling rain, moved entirely on the graphics card. None falls inside the office. */
function rain(time: { value: number }, fall: Night['fall']) {
  const rng = random(5)
  const count = Math.round(7400 * fall.amount)
  const positions = new Float32Array(count * 6)
  const ends = new Float32Array(count * 2)
  for (let i = 0; i < count; i++) {
    let x = 0, z = 0
    do {
      x = (rng() - 0.5) * 48
      z = (rng() - 0.62) * 44
    } while (x > -FLOOR.x - 0.45 && x < FLOOR.east + 0.45 && z > FLOOR.back - 0.45 && z < FLOOR.front + 0.45)
    const y = rng() * 22
    positions.set([x, y, z, x, y, z], i * 6)
    ends.set([0, 1], i * 2)
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3))
  geometry.setAttribute('end', new THREE.BufferAttribute(ends, 1))
  const material = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { time, speed: { value: fall.speed }, streak: { value: fall.length }, colour: { value: new THREE.Vector3(...fall.colour) } },
    vertexShader: `
      uniform float time, speed, streak; attribute float end; varying float vAlpha;
      void main() {
        vec3 p = position;
        p.y = mod(p.y - time * speed, 22.0) - 9.0 + end * streak;
        p.x += (p.y * -0.09) + end * -0.02;
        vec4 view = modelViewMatrix * vec4(p, 1.0);
        vAlpha = (0.1 + end * 0.2) * mix(1.0, 0.25, smoothstep(-6.0, 6.0, position.z + position.x * 0.5)) * smoothstep(70.0, 16.0, -view.z) * smoothstep(3.0, 7.0, -view.z) * smoothstep(-9.0, -4.0, p.y);
        gl_Position = projectionMatrix * view;
      }`,
    fragmentShader: `uniform vec3 colour; varying float vAlpha; void main() { gl_FragColor = vec4(colour, vAlpha);
      #include <colorspace_fragment>
    }`,
  })
  const lines = new THREE.LineSegments(geometry, material)
  lines.frustumCulled = false
  return lines
}

function sky(flash: { value: number }) {
  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: { flash },
    vertexShader: `varying vec3 vDir; void main() { vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `
      uniform float flash; varying vec3 vDir;
      float hash(vec3 p) { return fract(sin(dot(p, vec3(12.9, 78.2, 37.7))) * 43758.5); }
      float noise(vec3 p) {
        vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x), mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
                   mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x), mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y), f.z);
      }
      void main() {
        vec3 d = normalize(vDir);
        vec3 low = vec3(0.020, 0.022, 0.030), glow = vec3(0.052, 0.034, 0.030), high = vec3(0.0022, 0.0042, 0.0095);
        vec3 color = mix(low, high, smoothstep(-0.08, 0.45, d.y));
        color += glow * exp(-abs(d.y - 0.02) * 11.0) * 0.55;
        color = mix(color, vec3(0.0018, 0.0028, 0.006), smoothstep(-0.05, -0.6, d.y));
        float cloud = noise(d * vec3(3.0, 9.0, 3.0)) * 0.65 + noise(d * vec3(9.0, 22.0, 9.0)) * 0.35;
        color += vec3(0.008, 0.011, 0.019) * smoothstep(0.42, 0.85, cloud) * smoothstep(0.0, 0.2, d.y);
        color += vec3(0.20, 0.26, 0.40) * flash * smoothstep(0.35, 0.8, cloud) * smoothstep(-0.02, 0.2, d.y);
        gl_FragColor = vec4(color, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  })
  const dome = new THREE.Mesh(new THREE.SphereGeometry(180, 32, 16), material)
  dome.renderOrder = -1
  return dome
}

/** The floors under the office: it sits on top of an ordinary building. */
function building(into: Kit) {
  const rng = random(17)
  const w = FLOOR.x * 2 + 0.3, d = FLOOR.front - FLOOR.back + 0.3
  const kit = into.at(0, 0, (FLOOR.back + FLOOR.front) / 2)
  kit.box(0, GROUND, 0, w - 0.5, -GROUND - 0.45, d - 0.5, 0x14181d)
  // A ledge round the top.
  kit.box(0, -0.62, 0, w + 0.55, 0.17, d + 0.55, 0x55574f, { jitter: 0.04 })
  for (let floor = 1; floor <= 4; floor++) {
    const base = -0.5 - floor * 3.1
    const fade = 1 - floor * 0.17
    const tone = new THREE.Color(0x3a3c39).multiplyScalar(fade).getHex()
    kit.box(0, base, 0, w, 0.5, d, tone)
    const faces: { turn: number; half: number; out: number }[] = [
      { turn: 0, half: w / 2, out: d / 2 }, { turn: Math.PI, half: w / 2, out: d / 2 },
      { turn: Math.PI / 2, half: d / 2, out: w / 2 }, { turn: -Math.PI / 2, half: d / 2, out: w / 2 },
    ]
    for (const face of faces) {
      const side = kit.at(0, base + 0.5, 0, face.turn)
      const bays = Math.round((face.half * 2) / 1.75)
      const step = (face.half * 2) / bays
      for (let i = 0; i <= bays; i++) side.box(-face.half + i * step, 0, face.out - 0.14, 0.34, 2.6, 0.28, tone, { jitter: 0.06 })
      for (let i = 0; i < bays; i++) {
        const u = -face.half + (i + 0.5) * step
        const lit = rng() < 0.16
        const warm = rng() < 0.7
        side.box(u, 0.5, face.out - 0.24, step - 0.34, 1.7, 0.04, lit ? (warm ? 0xc98b46 : 0x7d9fc4) : 0x0c1219,
          lit ? { surface: 'glow', power: 0.32 * fade, jitter: 0.5 } : { surface: 'satin' })
        side.box(u, 0.5, face.out - 0.2, 0.06, 1.7, 0.05, 0x20242a)
        side.box(u, 1.55, face.out - 0.2, step - 0.34, 0.06, 0.05, 0x20242a)
        side.box(u, 0.38, face.out - 0.08, step - 0.3, 0.12, 0.22, 0x50524c, { jitter: 0.05 })
      }
    }
  }
}

function city(kit: Kit) {
  const rng = random(91)
  const tones = [0x232e42, 0x2c3649, 0x1d2737, 0x302f3a, 0x262d3b]
  for (let gx = -8; gx <= 8; gx++) {
    for (let gz = -9; gz <= 6; gz++) {
      const x = gx * 7.4 + (rng() - 0.5) * 2, z = gz * 7.4 + (rng() - 0.5) * 2
      const distance = Math.hypot(x, z)
      if (distance < 14 || distance > 66) continue
      const w = 3.2 + rng() * 2.6, d = 3.2 + rng() * 2.6
      // Behind the office the skyline may rise above it; in front everything stays low and out of the way.
      const tall = z < -20 && rng() < 0.3
      const top = tall ? -3 + rng() * 9 : GROUND + 2.5 + rng() * (z > 4 || distance < 24 ? 5 : 8)
      const tone = tones[Math.floor(rng() * tones.length)]
      kit.box(x, GROUND, z, w, top - GROUND, d, tone, { jitter: 0.15 })
      kit.box(x, top, z, w * 0.9, 0.18, d * 0.9, 0x343f54)
      // A lit edge picks each roof out of the dark.
      for (const side of [-1, 1]) {
        kit.box(x, top + 0.18, z + side * d * 0.45, w * 0.9, 0.05, 0.05, 0x46618f, { surface: 'glow', power: 0.17 })
        kit.box(x + side * w * 0.45, top + 0.18, z, 0.05, 0.05, d * 0.9, 0x46618f, { surface: 'glow', power: 0.17 })
      }
      // Lit windows on the two faces that can be seen from the office.
      const lit = tall ? 0.2 : 0.13
      const faceZ = z > 0 ? -1 : 1, faceX = x > 0 ? -1 : 1
      for (let y = GROUND + 1; y < top - 0.6; y += 0.95) {
        // Most floors are dark; a few still have someone working along most of their length.
        const busy = rng() < 0.12 ? 0.75 : lit * 0.35
        const warm = rng() < 0.72 ? 0xffb765 : 0x9fc3ee
        for (let u = -w / 2 + 0.45; u < w / 2 - 0.3; u += 0.56)
          if (rng() < busy) kit.box(x + u, y, z + faceZ * (d / 2 + 0.01), 0.36, 0.34, 0.02, warm, { surface: 'glow', power: 0.14 + rng() * 0.34 })
        for (let u = -d / 2 + 0.45; u < d / 2 - 0.3; u += 0.56)
          if (rng() < busy) kit.box(x + faceX * (w / 2 + 0.01), y, z + u, 0.02, 0.34, 0.36, warm, { surface: 'glow', power: 0.14 + rng() * 0.34 })
      }
      // Things on roofs.
      // Ducts, skylights and plant, so no roof is a bare slab.
      for (let i = 0; i < 5; i++) kit.box(x + (rng() - 0.5) * w * 0.66, top + 0.18, z + (rng() - 0.5) * d * 0.66, 0.25 + rng() * 0.9, 0.1 + rng() * 0.3, 0.25 + rng() * 0.6, 0x222a39, { jitter: 0.4 })
      if (rng() < 0.3) kit.box(x + (rng() - 0.5) * w * 0.4, top + 0.19, z + (rng() - 0.5) * d * 0.4, 0.9, 0.04, 0.6, 0xffbd74, { surface: 'glow', power: 0.3 })
      if (rng() < 0.6) kit.box(x + (rng() - 0.5) * w * 0.5, top + 0.18, z + (rng() - 0.5) * d * 0.5, 0.8, 0.5, 0.9, 0x2a3038)
      if (tall) {
        kit.box(x, top + 0.18, z, 0.08, 2.2, 0.08, 0x2c333d)
        kit.box(x, top + 2.38, z, 0.14, 0.14, 0.14, 0xff3b30, { surface: 'glow', power: 2.4 })
      }
    }
  }
  // Wet streets and their lamps.
  kit.box(0, GROUND - 0.3, -10, 150, 0.3, 140, 0x090c11)
  for (let line = -7; line <= 7; line += 2) {
    for (let t = -60; t <= 48; t += 4.6) {
      kit.box(line * 7.4 + 3.6, GROUND + 0.7, t, 0.22, 0.14, 0.22, 0xffa347, { surface: 'glow', power: 1.6 })
      kit.box(line * 7.4 + 3.6, GROUND + 0.02, t, 1.5, 0.02, 1.5, 0x6b451f, { surface: 'glow', power: 0.16 })
    }
  }
}

/** Flakes that drift down, for a night with snow. */
function snow(time: { value: number }, fall: Night['fall']) {
  const rng = random(8)
  const count = Math.round(9000 * fall.amount)
  const positions = new Float32Array(count * 3)
  for (let i = 0; i < count; i++) {
    let x = 0, z = 0
    do {
      x = (rng() - 0.5) * 52
      z = (rng() - 0.62) * 44
    } while (x > -FLOOR.x - 0.45 && x < FLOOR.east + 0.45 && z > FLOOR.back - 0.45 && z < FLOOR.front + 0.45)
    positions.set([x, rng() * 22, z], i * 3)
  }
  const geometry = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(positions, 3))
  const material = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { time, speed: { value: fall.speed }, colour: { value: new THREE.Vector3(...fall.colour) } },
    vertexShader: `
      uniform float time, speed; varying float vAlpha;
      void main() {
        vec3 p = position;
        p.y = mod(p.y - time * speed, 22.0) - 9.0;
        p.x += sin(time * 0.7 + position.y * 1.7) * 0.35;
        p.z += cos(time * 0.5 + position.x * 1.3) * 0.25;
        vec4 view = modelViewMatrix * vec4(p, 1.0);
        vAlpha = 0.7 * smoothstep(70.0, 16.0, -view.z) * smoothstep(3.0, 7.0, -view.z) * smoothstep(-9.0, -4.0, p.y);
        gl_PointSize = clamp(60.0 / -view.z, 1.0, 6.0);
        gl_Position = projectionMatrix * view;
      }`,
    fragmentShader: `uniform vec3 colour; varying float vAlpha;
      void main() { gl_FragColor = vec4(colour, vAlpha * smoothstep(0.5, 0.15, length(gl_PointCoord - 0.5)));
      #include <colorspace_fragment>
    }`,
  })
  const points = new THREE.Points(geometry, material)
  points.frustumCulled = false
  return points
}

export function buildOutside(scene: THREE.Scene, time: { value: number }, night: Night) {
  const flash = { value: 0 }
  scene.add(sky(flash))
  const kit = new Kit()
  building(kit)
  city(kit)
  kit.build(scene, false)
  if (night.fall.amount) scene.add(night.fall.length ? rain(time, night.fall) : snow(time, night.fall))

  // A few cars pass in the streets below.
  const rng = random(3)
  const cars = Array.from({ length: 14 }, () => ({ x: (Math.floor(rng() * 8) * 2 - 7) * 7.4 + 3.6, z: rng() * 108 - 60, speed: (rng() < 0.5 ? -1 : 1) * (3 + rng() * 4) }))
  const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(0.3, 0.12, 0.7), new THREE.MeshBasicMaterial({ fog: false }), cars.length)
  cars.forEach((car, i) => mesh.setColorAt(i, new THREE.Color(car.speed > 0 ? 0xffe2b0 : 0xd8382c).multiplyScalar(1.8)))
  mesh.frustumCulled = false
  scene.add(mesh)
  const matrix = new THREE.Matrix4()
  const drive = (delta: number) => {
    cars.forEach((car, i) => {
      car.z += car.speed * delta
      if (car.z > 48) car.z = -60
      if (car.z < -60) car.z = 48
      mesh.setMatrixAt(i, matrix.makeTranslation(car.x + (car.speed > 0 ? 0.5 : -0.5), GROUND + 0.12, car.z))
    })
    mesh.instanceMatrix.needsUpdate = true
  }
  drive(0)
  return { flash, drive }
}
