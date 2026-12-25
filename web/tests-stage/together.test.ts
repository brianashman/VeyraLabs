// Repeated things drawn together: node --test tests-stage/together.test.ts
import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import { together } from '../src/night/together.ts'

const box = new THREE.BoxGeometry(), solid = new THREE.MeshBasicMaterial(), glass = new THREE.MeshBasicMaterial({ transparent: true })

test('only solid repeated things are moved after the rest, and an order already given stays', () => {
  const scene = new THREE.Scene(), group = new THREE.Group()
  const single = new THREE.Mesh(box, solid), repeated = new THREE.InstancedMesh(box, solid, 2)
  const panes = new THREE.InstancedMesh(box, glass, 2), mixed = new THREE.InstancedMesh(box, [solid, glass], 2)
  const ordered = new THREE.InstancedMesh(box, solid, 2)
  ordered.renderOrder = 5
  group.add(repeated)
  scene.add(single, group, panes, mixed, ordered)
  together(scene)
  assert.deepEqual([single, repeated, panes, mixed, ordered].map((m) => m.renderOrder), [0, 1, 0, 0, 5])
})
