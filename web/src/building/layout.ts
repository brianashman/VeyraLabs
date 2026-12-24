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

/** A topic's room on the opened floor, with its sign along the top. */
export type Bay = { text: string; done: number; total: number; x: number; y: number; w: number; h: number }
/** `floors` are the slabs between storeys, measured down from the top like everything else here. */
export type Wall = { panes: Pane[]; bays: Bay[]; floors: number[]; width: number; height: number }

const cellW = 1.5, cellH = 1.8, sign = 0.95, foot = 0.35, narrowest = 3

/**
 * One floor opened out, every item its own window, in a room for its topic. Rooms stand side by side on a storey and
 * stretch to fill it, so a topic with one item leaves no hole. The top left is 0, 0 and y runs downwards.
 */
export function wall(floor: Floor, cols: number): Wall {
  const groups = new Map<string, Item[]>()
  for (const item of floor.items) {
    const list = groups.get(item.group)
    if (list) list.push(item)
    else groups.set(item.group, [item])
  }
  const storeys: { text: string; items: Item[]; cells: number }[][] = []
  let used = cols + 1
  for (const [text, items] of groups) {
    const cells = Math.min(cols, Math.max(narrowest, items.length))
    if (used + cells > cols) {
      storeys.push([])
      used = 0
    }
    storeys[storeys.length - 1].push({ text, items, cells })
    used += cells
  }
  const panes: Pane[] = [], bays: Bay[] = [], floors = [0]
  const full = cols * cellW
  let y = 0
  for (const storey of storeys) {
    const cells = storey.reduce((sum, b) => sum + b.cells, 0)
    const rows = Math.max(...storey.map((b) => Math.ceil(b.items.length / b.cells)))
    const h = sign + rows * cellH + foot
    let x = 0
    for (const { text, items, cells: own } of storey) {
      const w = (full * own) / cells
      bays.push({ text, total: items.length, done: items.filter((i) => i.state === 'done').length, x, y, w, h })
      const across = Math.min(own, items.length)
      // Windows keep their size and spread evenly over a room wider than they need.
      const step = Math.min(w / across, cellW * 2)
      const inset = x + (w - step * across) / 2
      items.forEach((item, i) => panes.push({ x: inset + step * ((i % across) + 0.5), y: y + sign + cellH * (Math.floor(i / across) + 0.5), w: cellW * 0.74, h: cellH * 0.76, items: [item] }))
      x += w
    }
    y += h
    floors.push(y)
  }
  return { panes, bays, floors, width: full, height: y }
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
