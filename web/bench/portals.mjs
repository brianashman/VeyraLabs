// node bench/portals.mjs   Checks what can be seen through doorways, on a row of three rooms and one off to the side.
import assert from 'node:assert/strict'
import { visibleCells } from '../src/night/portals.ts'
const room = (id, minX, minZ) => ({ id, minX, maxX: minX + 4, minZ, maxZ: minZ + 4 })
const cells = [room('a', 0, 0), room('b', 4, 0), room('c', 8, 0), room('side', 4, 4)]
const doors = [
  { a: 'a', b: 'b', from: [4, 1.5], to: [4, 2.5] },
  { a: 'b', b: 'c', from: [8, 1.5], to: [8, 2.5] },
  { a: 'b', b: 'side', from: [4.5, 4], to: [5.5, 4] },
]
const look = (eye, yaw, half = 0.6) => [...visibleCells(cells, doors, eye,
  { right: [Math.cos(yaw - half), Math.sin(yaw - half)], left: [Math.cos(yaw + half), Math.sin(yaw + half)] })].sort().join()
assert.equal(look([1, 2], 0), 'a,b,c', 'straight through both doors')
assert.equal(look([1, 2], Math.PI), 'a', 'back turned')
assert.equal(look([1, 0.3], 0.1), 'a,b', 'the far door is hidden by the wall from here')
assert.equal(look([6, 2], Math.PI / 2 + 0.6), 'b,side', 'the side room')
assert.equal(look([4, 2], 0), 'a,b,c', 'standing in a doorway')
assert.equal(visibleCells(cells, doors, [-5, -5], null).size, 4, 'outside, everything')
console.log('doorways: all checks pass')
