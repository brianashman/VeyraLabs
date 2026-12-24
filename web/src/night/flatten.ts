/** Draws things that never move in as few calls as their materials allow. */
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

const looks = (m: THREE.Material) => {
  const s = m as THREE.MeshStandardMaterial
  return [m.type, s.color?.getHex(), s.roughness, s.metalness, s.emissive?.getHex(), s.emissiveIntensity, s.map?.uuid, m.transparent, m.opacity, m.side, s.flatShading, s.vertexColors, m.depthWrite].join()
}

/** Plain colour, with nothing painted on it: the colour can go on the corners, so unlike colours share a call. */
function plain(m: THREE.Material): m is THREE.MeshStandardMaterial | THREE.MeshBasicMaterial {
  const s = m as THREE.MeshStandardMaterial
  return (m.type === 'MeshStandardMaterial' || m.type === 'MeshBasicMaterial') && !s.map && !s.vertexColors && !m.transparent && !s.emissive?.getHex()
}
function paint(geometry: THREE.BufferGeometry, color: THREE.Color) {
  const n = geometry.attributes.position.count, data = new Float32Array(n * 3)
  for (let i = 0; i < n; i++) color.toArray(data, i * 3)
  geometry.setAttribute('color', new THREE.BufferAttribute(data, 3))
  geometry.deleteAttribute('uv')
}

/**
 * Replaces the meshes under these objects with one mesh per look. Only for objects nothing will move, repaint or
 * aim at afterwards. Meshes with several materials, instances and sprites are left as they are.
 */
export function flatten(scene: THREE.Scene, things: THREE.Object3D[]) {
  const shared = new Map<string, THREE.Material>()
  const by = new Map<string, { material: THREE.Material; parts: THREE.BufferGeometry[]; from: THREE.Mesh[] }>()
  for (const thing of things) {
    thing.updateMatrixWorld(true)
    thing.traverseVisible((o) => {
      const mesh = o as THREE.Mesh
      if (!mesh.isMesh || (o as THREE.InstancedMesh).isInstancedMesh || Array.isArray(mesh.material)) return
      const flat = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry.clone()
      flat.applyMatrix4(mesh.matrixWorld)
      let material = mesh.material
      if (plain(material)) {
        paint(flat, material.color)
        const s = material as THREE.MeshStandardMaterial
        // Close finishes are drawn as one.
        const rough = Math.round((s.roughness ?? 0) * 3) / 3, metal = Math.round((s.metalness ?? 0) * 2) / 2
        const kind = [material.type, rough, metal, material.side, s.flatShading].join()
        let made = shared.get(kind)
        if (!made) {
          made = material.clone()
          Object.assign(made, material.type === 'MeshStandardMaterial' ? { roughness: rough, metalness: metal, vertexColors: true } : { vertexColors: true })
          ;(made as THREE.MeshStandardMaterial).color.set(0xffffff)
          shared.set(kind, made)
        }
        material = made
      }
      const key = `${looks(material)}|${Object.keys(flat.attributes).sort()}|${mesh.userData.seeThrough ?? ''}`
      const set = by.get(key) ?? { material, parts: [], from: [] }
      set.parts.push(flat)
      set.from.push(mesh)
      by.set(key, set)
    })
  }
  for (const { material, parts, from } of by.values()) {
    const all = mergeGeometries(parts)
    parts.forEach((p) => p.dispose())
    if (!all) continue
    all.computeBoundingSphere()
    const mesh = new THREE.Mesh(all, material)
    mesh.userData.seeThrough = from[0].userData.seeThrough
    scene.add(mesh)
    from.forEach((m) => m.removeFromParent())
  }
}
