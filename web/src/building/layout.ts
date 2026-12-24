/** Where every window goes. Plain numbers in metres, with no drawing library. */
export type Item = { title: string; group: string; difficulty: number; state: 'new' | 'begun' | 'done'; to: string; os: string | null }
export type Floor = { id: string; name: string; items: Item[] }

/** A window: its middle, size and the items it stands for. */
export type Pane = { x: number; y: number; w: number; h: number; items: Item[] }

export const width = 30, depth = 11, lobby = 4.2, storey = 3.3
/** The most windows across and down one floor. Past that, a window stands for several items side by side. */
const across = 40, down = 3

export const floorBase = (index: number) => lobby + index * storey

/** The windows of one floor on the front of the building. */
export function facade(floor: Floor, index: number): Pane[] {
  const n = floor.items.length
  const rows = Math.max(1, Math.min(down, Math.ceil(n / 32)))
  const cols = Math.min(across, Math.ceil(n / rows))
  const count = Math.min(n, cols * rows)
  const inner = width - 1.2, cell = inner / cols, tall = 2.5 / rows
  return Array.from({ length: count }, (_, i) => {
    // Down each column first, so that a topic stays together as a block.
    const col = Math.floor(i / rows), row = i % rows
    return {
      x: -inner / 2 + cell * (col + 0.5),
      y: floorBase(index) + 0.45 + tall * (rows - row - 0.5),
      w: cell * 0.74, h: tall * (rows > 1 ? 0.78 : 0.82),
      items: floor.items.slice(Math.round((i * n) / count), Math.round(((i + 1) * n) / count)),
    }
  })
}

export type Heading = { text: string; done: number; total: number; x: number; y: number; w: number }
export type Wall = { panes: Pane[]; headings: Heading[]; width: number; height: number }

const cellW = 1.5, cellH = 1.8, heading = 1.1, gap = 0.9

/**
 * One floor opened out, every item its own window, under its topic. Topics sit side by side and wrap like words,
 * so that many small ones do not each take a row. The top left is 0, 0 and y runs downwards.
 */
export function wall(floor: Floor, cols: number): Wall {
  const groups = new Map<string, Item[]>()
  for (const item of floor.items) {
    const list = groups.get(item.group)
    if (list) list.push(item)
    else groups.set(item.group, [item])
  }
  const panes: Pane[] = [], headings: Heading[] = []
  const full = cols * cellW
  let x = 0, y = 0, tallest = 0
  for (const [text, items] of groups) {
    // A block is at least wide enough to read its name over it.
    const wide = Math.min(cols, Math.max(4, items.length <= cols ? Math.min(items.length, 8) : cols))
    const w = wide * cellW
    if (x > 0 && x + w > full + 0.01) {
      x = 0
      y += tallest + gap
      tallest = 0
    }
    headings.push({ text, total: items.length, done: items.filter((i) => i.state === 'done').length, x, y, w })
    items.forEach((item, i) => panes.push({ x: x + cellW * ((i % wide) + 0.5), y: y + heading + cellH * (Math.floor(i / wide) + 0.5), w: cellW * 0.74, h: cellH * 0.76, items: [item] }))
    tallest = Math.max(tallest, heading + Math.ceil(items.length / wide) * cellH)
    x += w + gap
  }
  return { panes, headings, width: full, height: y + tallest }
}

export const stateName = { new: 'Not started', begun: 'In progress', done: 'Done' }

export function tally(items: Item[]) {
  let done = 0, begun = 0
  for (const i of items) {
    if (i.state === 'done') done++
    else if (i.state === 'begun') begun++
  }
  return { done, begun, total: items.length }
}
