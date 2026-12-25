// node --test tests-games/sectors.test.ts
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { blank, flag, LEVELS, neighbours, scan, unmarked, type Disk, type Level } from '../src/games/sectors/rules.ts'

/** The same "random" disk every run. */
const seeded = (seed: number) => () => (seed = (seed * 16807) % 2147483647) / 2147483647

test('the first scan and the sectors around it are good, on every size', () => {
  for (const level of Object.keys(LEVELS) as Level[]) {
    for (let seed = 1; seed <= 50; seed++) {
      const { width, height, bad } = LEVELS[level], first = (seed * 37) % (width * height)
      const disk = scan(blank(level), first, seeded(seed))
      assert.equal(disk.sectors.filter((s) => s.bad).length, bad)
      assert.ok([first, ...neighbours(level, first)].every((i) => !disk.sectors[i].bad))
      assert.ok(disk.sectors[first].open)
      assert.notEqual(disk.state, 'lost')
    }
  }
})

test('scanning every good sector wins and flags the bad ones', () => {
  let disk = scan(blank('small'), 0, seeded(3))
  disk.sectors.forEach((s, i) => { if (!s.bad) disk = scan(disk, i) })
  assert.equal(disk.state, 'won')
  assert.equal(unmarked(disk), 0)
})

test('a bad sector ends the game, and a flag protects it', () => {
  const disk = scan(blank('small'), 0, seeded(5)), bad = disk.sectors.findIndex((s) => s.bad)
  assert.equal(scan(flag(disk, bad), bad).sectors[bad].open, false)
  assert.equal(scan(flag(disk, bad), bad).state, 'playing')
  const lost = scan(disk, bad)
  assert.equal(lost.state, 'lost')
  assert.equal(lost.hit, bad)
  assert.equal(flag(lost, bad), lost)
})

test('scanning a number whose flags match opens the rest around it', () => {
  let disk: Disk = scan(blank('small'), 0, seeded(9))
  const at = disk.sectors.findIndex((s, i) => s.open && s.near && neighbours('small', i).some((n) => !disk.sectors[n].open && !disk.sectors[n].bad))
  assert.ok(at >= 0)
  assert.equal(scan(disk, at), disk)
  for (const n of neighbours('small', at)) if (disk.sectors[n].bad) disk = flag(disk, n)
  const after = scan(disk, at)
  assert.ok(neighbours('small', at).every((n) => after.sectors[n].open || after.sectors[n].flag))
})
