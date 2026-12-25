/** Workspaces, an overview and tiling. A look asks for them; without that the desktop has none of them. */
export type Manage = { spaces: number; /** Room between tiled windows, in pixels. */ gap: number }

/** What a look's tray is given to show and work them. */
export type Wm = {
  spaces: number
  space: number
  /** The workspaces that have a window. */
  used: number[]
  go: (space: number) => void
  over: boolean
  overview: () => void
  tiled: boolean
  setTiled: (on: boolean) => void
}

/** Where a tiled window lies: the first takes the left half, the others share the right one. */
export function tile(n: number, count: number, gap: number) {
  if (count === 1) return { left: gap, top: gap, width: `calc(100% - ${2 * gap}px)`, height: `calc(100% - ${2 * gap}px)` }
  const width = `calc(50% - ${1.5 * gap}px)`
  if (n === 0) return { left: gap, top: gap, width, height: `calc(100% - ${2 * gap}px)` }
  const share = `((100% - ${gap}px) / ${count - 1})`
  return { left: `calc(50% + ${gap / 2}px)`, top: `calc(${gap}px + ${share} * ${n - 1})`, width, height: `calc(${share} - ${gap}px)` }
}

/** Shrinks windows where they are drawn into a grid, so that all can be seen. Their layout is left alone. */
export function spread(room: HTMLElement, windows: HTMLElement[]) {
  if (!windows.length) return
  const columns = Math.ceil(Math.sqrt(windows.length)), rows = Math.ceil(windows.length / columns)
  const top = 64, edge = 24
  const wide = (room.clientWidth - edge * 2) / columns, high = (room.clientHeight - top - edge) / rows
  windows.forEach((el, n) => {
    const scale = Math.min(.9, (wide - edge) / el.offsetWidth, (high - edge) / el.offsetHeight)
    el.style.setProperty('--ov-x', `${edge + (n % columns + .5) * wide - el.offsetLeft - el.offsetWidth / 2}px`)
    el.style.setProperty('--ov-y', `${top + (Math.floor(n / columns) + .5) * high - el.offsetTop - el.offsetHeight / 2}px`)
    el.style.setProperty('--ov-s', `${scale}`)
  })
}
