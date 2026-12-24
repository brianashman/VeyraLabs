import * as THREE from 'three'
import type { Cell } from './portals'

/**
 * Lamps that never change are worked out once into a grid over the building, instead of on every pixel of every frame.
 * A baked lamp costs nothing to draw, so a room can ask for as many as it likes. It casts no shadow and leaves no
 * shine; a lamp that switches, changes colour or casts a shadow stays a real light.
 *
 * To bake a light, set `light.userData.bake = true` before `bakeLights`, or pass it in `more`.
 */
export type Lamp = { at: THREE.Vector3; color: THREE.Color | number; power: number; reach: number }

/** A lamp with what a spot or a screen adds: which way it faces, and how wide. */
type Source = { at: THREE.Vector3; color: THREE.Color; reach: number; decay: number; facing?: THREE.Vector3; outer?: number; inner?: number }

/** How far a lamp's light carries past the walls of its room. */
const SPILL = 0.3

/** Metres between samples. The light it holds changes slowly, so this is enough. */
const CELL = 0.25

function sourceOf(light: THREE.Light): Source | undefined {
  const at = light.getWorldPosition(new THREE.Vector3())
  const color = light.color.clone().multiplyScalar(light.intensity)
  if (light instanceof THREE.PointLight) return { at, color, reach: light.distance, decay: light.decay }
  if (light instanceof THREE.SpotLight) {
    const facing = light.target.getWorldPosition(new THREE.Vector3()).sub(at).normalize()
    return { at, color, reach: light.distance, decay: light.decay, facing, outer: Math.cos(light.angle), inner: Math.cos(light.angle * (1 - light.penumbra)) }
  }
  // A screen: its brightness over its area, thrown forwards.
  if (light instanceof THREE.RectAreaLight) {
    const facing = light.getWorldDirection(new THREE.Vector3()).negate()
    return { at, color: color.multiplyScalar(light.width * light.height), reach: 5, decay: 2, facing }
  }
}

/** Takes the marked lights out of the scene and returns their light as two grids. */
function fill(sources: Source[], box: THREE.Box3, rooms: Cell[]) {
  const size = box.getSize(new THREE.Vector3())
  const nx = Math.ceil(size.x / CELL) + 1, ny = Math.ceil(size.y / CELL) + 1, nz = Math.ceil(size.z / CELL) + 1
  const count = nx * ny * nz
  // Light arriving, and the direction most of it comes from: its length says how much it agrees.
  const light = new Float32Array(count * 3), from = new Float32Array(count * 3), weight = new Float32Array(count)

  for (const s of sources) {
    const reach = s.reach || 8
    // Light does not pass through walls: a lamp in a room lights that room, and a little past its doorways.
    const room = rooms.find((r) => s.at.x >= r.minX && s.at.x <= r.maxX && s.at.z >= r.minZ && s.at.z <= r.maxZ)
    const [x0, x1, z0, z1] = room ? [room.minX - SPILL, room.maxX + SPILL, room.minZ - SPILL, room.maxZ + SPILL] : [-Infinity, Infinity, -Infinity, Infinity]
    // Only the cells the lamp can reach, so a large building does not multiply every lamp by every cell.
    const first = (v: number, min: number) => Math.max(0, Math.floor((v - reach - min) / CELL))
    const last = (v: number, min: number, n: number) => Math.min(n - 1, Math.ceil((v + reach - min) / CELL))
    const lum = 0.2126 * s.color.r + 0.7152 * s.color.g + 0.0722 * s.color.b
    for (let k = first(s.at.z, box.min.z), k1 = last(s.at.z, box.min.z, nz); k <= k1; k++) {
      const z = box.min.z + k * CELL, dz = s.at.z - z
      if (z < z0 || z > z1) continue
      for (let j = first(s.at.y, box.min.y), j1 = last(s.at.y, box.min.y, ny); j <= j1; j++) {
        const dy = s.at.y - (box.min.y + j * CELL)
        for (let i = first(s.at.x, box.min.x), i1 = last(s.at.x, box.min.x, nx); i <= i1; i++) {
          const x = box.min.x + i * CELL, dx = s.at.x - x
          if (x < x0 || x > x1) continue
          const d = Math.sqrt(dx * dx + dy * dy + dz * dz)
          if (d >= reach) continue
          // The same falloff three uses for a real light.
          const edge = 1 - (d / reach) ** 4
          let gain = (edge * edge) / Math.max(d ** s.decay, 0.01)
          const inv = 1 / Math.max(d, 1e-4)
          if (s.facing) {
            const along = -(dx * s.facing.x + dy * s.facing.y + dz * s.facing.z) * inv
            gain *= s.outer === undefined ? Math.max(0, along) : THREE.MathUtils.smoothstep(along, s.outer, s.inner!)
          }
          if (gain <= 0) continue
          const n = i + nx * (j + ny * k), m = n * 3, w = gain * lum
          light[m] += s.color.r * gain
          light[m + 1] += s.color.g * gain
          light[m + 2] += s.color.b * gain
          from[m] += dx * inv * w
          from[m + 1] += dy * inv * w
          from[m + 2] += dz * inv * w
          weight[n] += w
        }
      }
    }
  }

  const colors = new Uint16Array(count * 4), directions = new Uint8Array(count * 4)
  const half = THREE.DataUtils.toHalfFloat
  for (let n = 0; n < count; n++) {
    for (let c = 0; c < 3; c++) {
      colors[n * 4 + c] = half(Math.min(light[n * 3 + c], 60000))
      directions[n * 4 + c] = Math.round((weight[n] ? from[n * 3 + c] / weight[n] : 0) * 127 + 128)
    }
  }
  const grid = <T extends THREE.Data3DTexture>(texture: T) => {
    texture.minFilter = texture.magFilter = THREE.LinearFilter
    texture.needsUpdate = true
    return texture
  }
  const color = grid(new THREE.Data3DTexture(colors, nx, ny, nz))
  color.type = THREE.HalfFloatType
  const direction = grid(new THREE.Data3DTexture(directions, nx, ny, nz))
  const cells = new THREE.Vector3(nx, ny, nz)
  return { color, direction, cells }
}

/**
 * Bakes the marked lights of `scene` and teaches its materials to read the result. Call once everything is built;
 * returns a function that frees the grids. Give `rooms` to keep each lamp's light inside its own walls.
 */
export function bakeLights(scene: THREE.Scene, box: THREE.Box3, more: Lamp[] = [], rooms: Cell[] = []) {
  scene.updateMatrixWorld(true)
  const marked: THREE.Light[] = []
  scene.traverse((o) => { if (o instanceof THREE.Light && o.userData.bake) marked.push(o) })
  const sources = marked.flatMap((light) => sourceOf(light) ?? [])
  for (const lamp of more) sources.push({ at: lamp.at, color: new THREE.Color(lamp.color).multiplyScalar(lamp.power), reach: lamp.reach, decay: 1.7 })
  for (const light of marked) {
    light.removeFromParent()
    light.dispose()
  }
  const { color, direction, cells } = fill(sources, box, rooms)
  const uniforms = {
    bakedColor: { value: color },
    bakedDirection: { value: direction },
    // World position to texture coordinate, with each sample at the middle of its texel.
    bakedScale: { value: new THREE.Vector3(1 / (CELL * cells.x), 1 / (CELL * cells.y), 1 / (CELL * cells.z)) },
    bakedOffset: { value: new THREE.Vector3((0.5 - box.min.x / CELL) / cells.x, (0.5 - box.min.y / CELL) / cells.y, (0.5 - box.min.z / CELL) / cells.z) },
  }

  const teach = (material: THREE.Material) => {
    material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, uniforms)
      shader.vertexShader = 'varying vec3 vBakedAt;\n' + shader.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
        {
          vec4 at = vec4(transformed, 1.0);
          #ifdef USE_INSTANCING
            at = instanceMatrix * at;
          #endif
          vBakedAt = (modelMatrix * at).xyz;
        }`)
      shader.fragmentShader = `precision highp sampler3D;
        uniform sampler3D bakedColor, bakedDirection; uniform vec3 bakedScale, bakedOffset; varying vec3 vBakedAt;
        ` + shader.fragmentShader.replace('#include <lights_fragment_maps>', `#include <lights_fragment_maps>
        {
          vec3 uv = vBakedAt * bakedScale + bakedOffset;
          vec3 toward = texture(bakedDirection, uv).xyz * 2.0 - 1.0;
          vec3 facing = inverseTransformDirection(geometryNormal, viewMatrix);
          irradiance += texture(bakedColor, uv).rgb * clamp(dot(facing, toward) + (1.0 - length(toward)) * 0.4, 0.0, 1.0);
        }`)
    }
    material.customProgramCacheKey = () => 'baked'
  }
  scene.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return
    for (const material of [o.material].flat()) if (material instanceof THREE.MeshStandardMaterial) teach(material)
  })
  return () => {
    color.dispose()
    direction.dispose()
  }
}
