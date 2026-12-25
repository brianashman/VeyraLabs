/**
 * A whole desktop on a computer in a 3D place: a wallpaper, icons, windows that overlap, snap and minimise, a taskbar
 * with a start menu and search, a tray, and menus. A window's contents know nothing of where the window is.
 */
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type MouseEvent, type PointerEvent, type ReactNode, type RefObject } from 'react'
import { flushSync } from 'react-dom'
import { cn } from '../../components/ui'
import { sizes, START, TextScale } from '../scale'
import { keepTab } from '../../lib/keepTab'
import { DeskContext, Icon, type IconName, type MenuItem } from './kit'
import { fade, glide, motionVars, still, timing, WINDOWS_MOTION, type Motion } from './motion'
import { place } from './place'
import { Wallpaper } from './Wallpaper'
import { spread, tile, type Manage, type Wm } from './manage'
import '../desktop.css'
import './shell.css'
import './manage.css'

export type App = {
  id: string
  title: string
  icon: IconName
  body: ReactNode
  /** The room it asks for when it opens, in pixels. */
  size?: [number, number]
  /** Dark inside, for a terminal. */
  dark?: boolean
  /** A terminal measures itself and must not be zoomed. */
  wide?: boolean
  /** Has no icon on the desktop. */
  offDesktop?: boolean
}
export type Found = { id: string; label: string; icon: IconName; run: () => void }

/** What another look needs to draw its own tray. */
export type Tray = {
  panel?: string; setPanel: (p?: string) => void; open: (id: string) => void
  network?: { fault?: string; open: string }; sound?: ReactNode; leave: () => void
  /** The text size steps, missing at the ends. */
  smaller?: () => void; larger?: () => void
  /** Shown in place of the real time and date. */
  clock?: string
  /** Workspaces, overview and tiling, where the look asked for them. */
  wm?: Wm
}

type Snap = 'left' | 'right' | 'full'
/** `float` marks a window taken out of the tiles by hand. */
type Win = { x: number; y: number; w: number; h: number; snap?: Snap; min?: boolean; space?: number; float?: boolean }
type Left = { wins: Record<string, Win>; order: string[]; space: number; tiled: boolean }
const kept = new Map<string, Left>()
const SIZE = 'veyralabs.screen.size'

export default function Shell({ desk, name, note, apps, first, close, search, network, sound, covered, look, wallpaper, tray, motion = WINDOWS_MOTION, over, ask, manage, extra, clock }: {
  desk: string; name: string; note: string; apps: App[]; close: () => void
  /** Another system's look: a class its style sheet hangs everything on, and its own wallpaper. */
  look?: string
  wallpaper?: ReactNode
  /** How it moves. */
  motion?: Motion
  /** Gives it workspaces, an overview and tiling. */
  manage?: Manage
  /** One button of the app's own, such as the lab partner, at the end of the row of programs. */
  extra?: ReactNode
  /** What the bar says in place of the real time and date, for a computer whose story has its own hour. */
  clock?: string
  /** Lies over the windows, such as notifications. It may open windows with useDesk(). */
  over?: ReactNode
  /** Draws the tray, and whatever pops up from it, in place of this one's. */
  tray?: (p: Tray) => ReactNode
  /** The window that is open the first time, or several, which open side by side. */
  first: string | string[]
  /** A window to bring up now, such as one a link outside the desktop asked for. A new object asks again. */
  ask?: { id: string }
  /** What else the start menu can find, such as files by name. */
  search?: (words: string, open: (id: string) => void) => Found[]
  /** How the machine's network stands, and the window that says more. A computer without one shows no icon. */
  network?: { fault?: string; open: string }
  /** The sound controls of the room the computer is in. */
  sound?: ReactNode
  /** Told when the desktop hides the room entirely, and when it no longer does, so the room need not be drawn. */
  covered?: (yes: boolean) => void
}) {
  const root = useRef<HTMLElement>(null)
  const area = useRef<HTMLDivElement>(null)
  const ghost = useRef<HTMLDivElement>(null)
  const [wins, setWins] = useState<Record<string, Win>>(() => kept.get(desk)?.wins ?? {})
  const [order, setOrder] = useState<string[]>(() => kept.get(desk)?.order ?? [])
  const [space, setSpace] = useState(() => kept.get(desk)?.space ?? 0)
  const [tiled, setTiling] = useState(() => kept.get(desk)?.tiled ?? false)
  const [spreading, setSpreading] = useState(false)
  const [menu, setMenu] = useState<{ x: number; y: number; items: MenuItem[] }>()
  const [panel, setPanel] = useState<string>()
  const [selected, setSelected] = useState('')
  const [size, setSize] = useState(() => sizes.includes(Number(localStorage.getItem(SIZE))) ? Number(localStorage.getItem(SIZE)) : START)
  const [leaving, setLeaving] = useState(false)
  useEffect(() => { kept.set(desk, { wins, order, space, tiled }) }, [desk, wins, order, space, tiled])
  useEffect(() => { localStorage.setItem(SIZE, String(size)) }, [size])

  const spaceOf = (id: string) => wins[id]?.space ?? 0
  const here = Object.keys(wins).filter((id) => spaceOf(id) === space)
  const front = order.filter((id) => here.includes(id) && !wins[id].min).at(-1)
  /** The windows sharing a workspace's tiles. Each workspace keeps its own, so one sliding away keeps its shape. */
  const tilesOf = (on: number) => tiled && manage ? Object.keys(wins).filter((id) => spaceOf(id) === on && !wins[id].min && !wins[id].snap && !wins[id].float) : []
  const tiles = Array.from({ length: manage?.spaces ?? 1 }, (_, n) => tilesOf(n)).flat()
  /** Where a window is laid out now, which for a tile is not what is kept for it. */
  const laid = (id: string) => { const el = element(id)!; return tiles.includes(id) ? { x: el.offsetLeft, y: el.offsetTop, w: el.offsetWidth, h: el.offsetHeight } : wins[id] }
  const leave = () => { if (still()) return close(); covered?.(false); setLeaving(true) }
  const cover = useRef(covered)
  useEffect(() => { cover.current = covered })
  // Without the opening movement the room is hidden from the start. However the desktop goes, the room comes back.
  useEffect(() => { if (still()) cover.current?.(true); return () => cover.current?.(false) }, [])
  const element = (id: string) => root.current?.querySelector<HTMLElement>(`[data-window="${id}"]`)
  const task = (id: string) => root.current?.querySelector<HTMLElement>(`[data-task="${id}"]`)
  const raise = (id: string) => {
    // A window that was behind another comes forward with a small movement.
    const win = front !== id && wins[id] && !wins[id].min && !still() ? element(id) : undefined
    win?.animate([{ scale: .98 }, { scale: 1 }], timing(win))
    setOrder((all) => all.at(-1) === id ? all : [...all.filter((o) => o !== id), id])
  }
  const change = (id: string, to: Partial<Win>) => setWins((all) => all[id] ? { ...all, [id]: { ...all[id], ...to } } : all)
  const focusWindow = (id: string) => requestAnimationFrame(() => {
    const win = root.current?.querySelector<HTMLElement>(`[data-window="${id}"]`)
    if (win && !win.contains(document.activeElement)) win.focus()
  })

  const open = (id: string) => {
    const app = apps.find((a) => a.id === id)
    if (!app) return
    setPanel(undefined)
    setMenu(undefined)
    setSpreading(false)
    if (wins[id]) setSpace(spaceOf(id))
    setWins((all) => {
      if (all[id]) return { ...all, [id]: { ...all[id], min: false } }
      const room = area.current!, [wide, high] = app.size ?? [620, 440]
      const w = Math.min(wide, room.clientWidth - 24), h = Math.min(high, room.clientHeight - 16)
      // Only the windows on this workspace are in the way.
      return { ...all, [id]: { space, w, h, ...place(room.clientWidth, room.clientHeight, w, h, Object.values(all).filter((o) => !o.min && !o.snap && (o.space ?? 0) === space)) } }
    })
    raise(id)
    focusWindow(id)
  }
  const shut = (id: string) => {
    // The keyboard goes on to the window now in front, or to the desktop.
    const held = element(id)?.contains(document.activeElement)
    const next = order.filter((o) => o !== id && here.includes(o) && !wins[o].min).at(-1)
    fade(element(id))
    setWins((all) => Object.fromEntries(Object.entries(all).filter(([key]) => key !== id)))
    if (!held) return
    if (next) focusWindow(next)
    else root.current?.focus()
  }
  /** Where a window goes when it is minimised: into its own button on the taskbar. */
  const aim = (id: string) => {
    const win = element(id), button = task(id)
    if (!win || !button) return
    const a = win.getBoundingClientRect(), b = button.getBoundingClientRect()
    win.style.setProperty('--to-x', `${b.x + b.width / 2 - a.x - a.width / 2}px`)
    win.style.setProperty('--to-y', `${b.y + b.height / 2 - a.y - a.height / 2}px`)
  }
  const minimise = (id: string) => { aim(id); change(id, { min: true }); task(id)?.focus() }
  const snap = (id: string, to?: Snap) => {
    const win = element(id), from = win?.getBoundingClientRect()
    flushSync(() => change(id, { snap: to }))
    if (win && from) glide(win, from)
  }

  const go = (to: number) => {
    setSpace(to)
    setPanel(undefined)
    setMenu(undefined)
    root.current?.focus()
  }
  const setTiled = (on: boolean) => {
    setTiling(on)
    // Turned on, every window takes its place again.
    if (on) setWins((all) => Object.fromEntries(Object.entries(all).map(([id, w]) => [id, (w.space ?? 0) === space ? { ...w, snap: undefined, float: false } : w])))
  }
  const overview = () => { setPanel(undefined); setMenu(undefined); setSpreading(!spreading) }
  const pick = (id: string) => { setSpreading(false); change(id, { min: false }); raise(id); focusWindow(id) }
  // Every time the windows change while all are shown, they are shared out again.
  useLayoutEffect(() => {
    if (spreading) spread(area.current!, here.map((id) => element(id)!))
  })
  useEffect(() => { if (spreading) root.current?.querySelector<HTMLElement>('.os-pick, .os-overview button')?.focus() }, [spreading, space])

  // Tiles make room for each other: each glides from where it was laid out to where it is now.
  const places = useRef(new Map<string, DOMRect>())
  const tiledBefore = useRef('')
  useLayoutEffect(() => {
    if (!manage) return
    const room = area.current!.getBoundingClientRect(), now = tiles.join()
    for (const id of Object.keys(wins)) {
      const el = element(id)
      if (!el) continue
      const at = new DOMRect(room.x + el.offsetLeft, room.y + el.offsetTop, el.offsetWidth, el.offsetHeight), was = places.current.get(id)
      if (was && now !== tiledBefore.current && !spreading && (was.x !== at.x || was.y !== at.y || was.width !== at.width || was.height !== at.height)) glide(el, was)
      places.current.set(id, at)
    }
    tiledBefore.current = now
  })

  // The first window is opened once the desktop has been measured.
  const started = useRef(false)
  useEffect(() => {
    if (started.current) return
    started.current = true
    if (kept.get(desk)?.order.length) return root.current?.focus()
    const all = [first].flat()
    all.forEach(open)
    if (all.length < 2) return
    // The Linux look shows a pair as halves, with its own margins. Otherwise they stand side by side in the middle, at
    // the sizes they ask for, or narrower where the screen is, with the wallpaper round them.
    setWins((now) => {
      const room = area.current!, gap = 16
      const asked = all.map((id) => apps.find((a) => a.id === id)?.size?.[0] ?? 620)
      const fit = Math.min(1, (room.clientWidth - gap * (all.length + 1)) / asked.reduce((sum, w) => sum + w, 0))
      let x = (room.clientWidth - asked.reduce((sum, w) => sum + w * fit, 0) - gap * (all.length - 1)) / 2
      const placed = { ...now }
      all.forEach((id, n) => {
        if (!placed[id]) return
        const w = asked[n] * fit
        placed[id] = look?.includes('os-linux') && all.length === 2 ? { ...placed[id], snap: n ? 'right' : 'left' } : { ...placed[id], x, y: Math.max(8, (room.clientHeight - placed[id].h) / 2), w }
        x += w + gap
      })
      return placed
    })
  })
  const bring = useRef(open)
  useEffect(() => { bring.current = open })
  useEffect(() => { if (ask) bring.current(ask.id) }, [ask])

  /** Where a menu goes: at the pointer, or by the thing when the keyboard asked. */
  const at = (e: MouseEvent, items: MenuItem[]) => {
    e.preventDefault()
    e.stopPropagation()
    const whole = root.current!.getBoundingClientRect(), thing = (e.target as HTMLElement).getBoundingClientRect()
    const keyboard = !e.clientX && !e.clientY
    setPanel(undefined)
    setMenu({ x: (keyboard ? thing.left + 8 : e.clientX) - whole.left, y: (keyboard ? thing.bottom : e.clientY) - whole.top, items })
  }

  /** The window follows the pointer by moving what is painted, and is only laid out again when it is let go. */
  const drag = (id: string) => (e: PointerEvent<HTMLElement>) => {
    if (e.button !== 0 || (e.target as HTMLElement).closest('button')) return
    const bar = e.currentTarget, win = bar.parentElement!, room = area.current!.getBoundingClientRect()
    const was = laid(id) as Win, from = { x: e.clientX, y: e.clientY }
    // A snapped window comes away at its own size, under the pointer.
    const x = was.snap ? Math.max(0, e.clientX - room.left - was.w / 2) : was.x, y = was.snap ? Math.max(0, e.clientY - room.top - 16) : was.y
    let to: Snap | undefined, moved = false, dx = 0, dy = 0
    bar.setPointerCapture(e.pointerId)
    const move = (m: globalThis.PointerEvent) => {
      if (!moved && Math.hypot(m.clientX - from.x, m.clientY - from.y) < 4) return
      if (!moved && was.snap) Object.assign(win.style, { left: `${x}px`, top: `${y}px`, width: `${was.w}px`, height: `${was.h}px` })
      moved = true
      dx = Math.max(60 - x - was.w, Math.min(room.width - 60 - x, m.clientX - from.x))
      dy = Math.max(-y, Math.min(room.height - 34 - y, m.clientY - from.y))
      win.style.transform = `translate(${dx}px, ${dy}px)`
      to = m.clientY - room.top < 6 ? 'full' : m.clientX - room.left < 12 ? 'left' : room.right - m.clientX < 12 ? 'right' : undefined
      ghost.current!.className = cn('os-ghost', to && `os-snap-${to}`)
    }
    bar.addEventListener('pointermove', move)
    bar.addEventListener('lostpointercapture', () => {
      bar.removeEventListener('pointermove', move)
      ghost.current!.className = 'os-ghost'
      const dropped = win.getBoundingClientRect()
      win.style.transform = ''
      if (!moved) return
      flushSync(() => change(id, { x: x + dx, y: y + dy, w: was.w, h: was.h, snap: to, float: true }))
      if (to) glide(win, dropped)
    }, { once: true })
  }
  const stretch = (id: string) => (e: PointerEvent<HTMLElement>) => {
    const grip = e.currentTarget, win = grip.parentElement!, from = { x: e.clientX, y: e.clientY }
    let w = win.offsetWidth, h = win.offsetHeight
    const start = { w, h }
    e.preventDefault()
    grip.setPointerCapture(e.pointerId)
    const move = (m: globalThis.PointerEvent) => {
      w = Math.max(300, start.w + m.clientX - from.x); h = Math.max(200, start.h + m.clientY - from.y)
      Object.assign(win.style, { width: `${w}px`, height: `${h}px` })
    }
    grip.addEventListener('pointermove', move)
    grip.addEventListener('lostpointercapture', () => { grip.removeEventListener('pointermove', move); change(id, { w, h }) }, { once: true })
  }

  const barKeys = (id: string) => (e: KeyboardEvent<HTMLElement>) => {
    if (e.target !== e.currentTarget) return
    const by = { ArrowLeft: [-24, 0], ArrowRight: [24, 0], ArrowUp: [0, -24], ArrowDown: [0, 24] }[e.key]
    if (e.key === 'Enter') { e.preventDefault(); snap(id, wins[id].snap === 'full' ? undefined : 'full') }
    if (!by) return
    e.preventDefault()
    e.stopPropagation()
    const now = laid(id)
    if (e.ctrlKey) snap(id, ({ ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'full', ArrowDown: undefined } as const)[e.key as 'ArrowLeft'])
    else if (e.shiftKey) change(id, { x: now.x, y: now.y, w: Math.max(300, now.w + by[0]), h: Math.max(200, now.h + by[1]), snap: undefined, float: true })
    else change(id, { x: now.x + by[0], y: Math.max(0, now.y + by[1]), w: now.w, h: now.h, snap: undefined, float: true })
  }
  /** Alt and the key above Tab goes round the open windows; Alt and Tab belongs to the real computer. */
  const keys = (e: KeyboardEvent) => {
    if (spreading && e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); setSpreading(false); root.current?.focus(); return }
    if (!e.altKey) return
    const digit = manage ? Number(/^Digit([1-9])$/.exec(e.code)?.[1] ?? 0) : 0
    if (digit && digit <= manage!.spaces) { e.preventDefault(); return go(digit - 1) }
    // Alt and the arrows left and right are the browser's own, back and forward.
    if (manage && e.key === 'ArrowUp') { e.preventDefault(); return overview() }
    if (e.code !== 'Backquote') return
    e.preventDefault()
    const open = apps.map((a) => a.id).filter((id) => here.includes(id))
    if (!open.length) return
    const next = open[(open.indexOf(front ?? '') + (e.shiftKey ? open.length - 1 : 1)) % open.length]
    change(next, { min: false })
    raise(next)
    focusWindow(next)
  }

  const windowMenu = (id: string): MenuItem[] => [
    wins[id]?.min ? { label: 'Restore', run: () => open(id) } : { label: 'Minimize', run: () => minimise(id), off: !wins[id] },
    { label: wins[id]?.snap === 'full' ? 'Restore size' : 'Maximize', run: () => snap(id, wins[id].snap === 'full' ? undefined : 'full'), off: !wins[id] },
    { label: 'Snap left', hint: 'Ctrl+←', run: () => snap(id, 'left'), off: !wins[id] },
    { label: 'Snap right', hint: 'Ctrl+→', run: () => snap(id, 'right'), off: !wins[id] },
    'line',
    ...(manage && wins[id] ? Array.from({ length: manage.spaces }, (_, n) => n).filter((n) => n !== spaceOf(id)).map((n) => ({ label: `Move to workspace ${n + 1}`, run: () => change(id, { space: n, float: false }) })) : []),
    { label: 'Close', run: () => shut(id), off: !wins[id] },
  ]
  const desktopMenu = (): MenuItem[] => [
    ...apps.filter((a) => a.id === 'files' || a.id === 'shell').map((a) => ({ label: `Open ${a.title}`, run: () => open(a.id) })),
    'line',
    ...(manage ? [{ label: 'Show all windows', hint: 'Alt+↑', run: overview }, { label: tiled ? 'Stop tiling' : 'Tile windows', run: () => setTiled(!tiled) }] : []),
    { label: 'Show desktop', run: () => { Object.keys(wins).forEach(aim); setWins((all) => Object.fromEntries(Object.entries(all).map(([id, w]) => [id, { ...w, min: true }]))) } },
    { label: 'Larger text', run: () => setSize(sizes[Math.min(sizes.length - 1, sizes.indexOf(size) + 1)]), off: size === sizes.at(-1) },
    { label: 'Smaller text', run: () => setSize(sizes[Math.max(0, sizes.indexOf(size) - 1)]), off: size === sizes[0] },
  ]
  const wm: Wm | undefined = manage && { spaces: manage.spaces, space, used: [...new Set(Object.keys(wins).map(spaceOf))], go, over: spreading, overview, tiled, setTiled }
  const step = (by: number) => { const to = sizes[sizes.indexOf(size) + by]; return to === undefined ? undefined : () => setSize(to) }
  const onTaskbar = apps.filter((a) => !a.offDesktop || wins[a.id])

  return (
    <TextScale value={size / START}>
      <DeskContext value={{ open, menu: at }}>
        <section ref={root} tabIndex={-1} aria-label={name} style={motionVars(motion) as CSSProperties} className={cn('desk os', look, manage && 'os-managed', leaving && 'desk-leaving')} onKeyDown={keys}
          onContextMenu={(e) => { if (!(e.target as HTMLElement).closest('input, textarea, .term-log')) e.preventDefault() }}
          onPointerDown={(e) => { const on = e.target as HTMLElement; if (!on.closest('.os-menu')) setMenu(undefined); if (!on.closest('.os-panel, [data-panel]')) setPanel(undefined) }}
          onAnimationEnd={(e) => {
            if (e.target !== e.currentTarget) return
            if (leaving) { setLeaving(false); close() } else covered?.(true)
          }}>
          <div ref={area} className="os-space" data-own-keys={spreading || undefined} data-lenis-prevent onPointerDown={(e) => { if (e.target === e.currentTarget) setSelected('') }}
            onContextMenu={(e) => { if (e.target === e.currentTarget) at(e, desktopMenu()) }}>
            {wallpaper ?? <Wallpaper />}
            <ul className="os-desktop" aria-label="Desktop">
              {apps.filter((a) => !a.offDesktop).map((a) => (
                <li key={a.id}>
                  <button type="button" aria-pressed={selected === a.id} title="Double-click to open" onClick={(e) => { setSelected(a.id); if (e.detail === 0) open(a.id) }} onDoubleClick={() => open(a.id)}
                    onContextMenu={(e) => { setSelected(a.id); at(e, [{ label: 'Open', run: () => open(a.id) }]) }}>
                    <span className={`os-tile os-tile-${a.icon}`}><Icon name={a.icon} /></span><span>{a.title}</span>
                  </button>
                </li>
              ))}
            </ul>
            <div ref={ghost} className="os-ghost" aria-hidden />
            {spreading && manage && (
              <div className="os-overview" onClick={(e) => { if (e.target === e.currentTarget) setSpreading(false) }}>
                <div role="group" aria-label="Workspaces">
                  {Array.from({ length: manage.spaces }, (_, n) => <button key={n} type="button" aria-pressed={n === space} onClick={() => go(n)}>Workspace {n + 1}</button>)}
                </div>
              </div>
            )}
            {apps.filter((a) => wins[a.id]).map((a) => {
              const win = wins[a.id], mine = tilesOf(spaceOf(a.id)), n = mine.indexOf(a.id), away = spaceOf(a.id) - space
              return (
                <article key={a.id} data-window={a.id} aria-label={a.title} tabIndex={-1} inert={!!away || (win.min && !spreading)}
                  className={cn('os-window', a.dark && 'os-window-dark', front === a.id && 'os-front', win.min && !spreading && 'os-min', win.snap && `os-snap-${win.snap}`, n >= 0 && 'os-tiled', away && 'os-away', spreading && !away && 'os-picking')}
                  style={{ zIndex: order.indexOf(a.id) + 1, ...({ '--away': away } as CSSProperties), ...(win.snap ? {} : n >= 0 ? tile(n, mine.length, manage!.gap) : { left: win.x, top: win.y, width: win.w, height: win.h }) } as CSSProperties}
                  onPointerDown={() => raise(a.id)} onFocus={() => raise(a.id)}>
                  <h2 className="os-bar" tabIndex={0} aria-description="Arrows move, Shift and arrows resize, Control and arrows snap, Enter maximizes"
                    onKeyDown={barKeys(a.id)} onPointerDown={drag(a.id)} onDoubleClick={() => snap(a.id, win.snap ? undefined : 'full')} onContextMenu={(e) => at(e, windowMenu(a.id))}>
                    <Icon name={a.icon} /><span>{a.title}</span>
                    <button type="button" aria-label={`Minimize ${a.title}`} onClick={() => minimise(a.id)}><Icon name="minimise" /></button>
                    <button type="button" aria-label={win.snap ? `Restore ${a.title}` : `Maximize ${a.title}`} onClick={() => snap(a.id, win.snap ? undefined : 'full')}><Icon name={win.snap ? 'restore' : 'maximise'} /></button>
                    <button type="button" aria-label={`Close ${a.title}`} className="os-close" onClick={() => shut(a.id)}><Icon name="close" /></button>
                  </h2>
                  <div className="os-body" style={a.wide ? undefined : { zoom: size }}>{a.body}</div>
                  {!win.snap && n < 0 && <span className="os-grip" aria-hidden onPointerDown={stretch(a.id)} />}
                  {spreading && !away && <button type="button" className="os-pick" aria-label={`Show ${a.title}`} onClick={() => pick(a.id)} />}
                </article>
              )
            })}
          </div>
          <nav aria-label="Taskbar" className="os-taskbar">
            <span className="os-machine"><b>{name}</b><small>{note}</small></span>
            <div className="os-tasks">
              <button type="button" data-panel className="os-start" aria-label="Start" aria-expanded={panel === 'start'} onClick={() => setPanel(panel === 'start' ? undefined : 'start')}><Icon name="start" /></button>
              <button type="button" data-panel className="os-search" onClick={() => setPanel('start')}><Icon name="search" /><span>Search</span></button>
              {onTaskbar.map((a) => (
                <button key={a.id} type="button" data-task={a.id} aria-label={a.title} title={a.title} aria-pressed={front === a.id}
                  aria-description={!wins[a.id] ? undefined : wins[a.id].min ? 'Minimized' : spaceOf(a.id) === space ? 'Open' : `Open on workspace ${spaceOf(a.id) + 1}`} className={cn('os-task', wins[a.id] && 'os-running')}
                  onClick={() => front === a.id ? minimise(a.id) : open(a.id)} onContextMenu={(e) => at(e, windowMenu(a.id))}><Icon name={a.icon} /></button>
              ))}
              {extra}
            </div>
            <div className="os-tray">
              {tray ? tray({ panel, setPanel, open, network, sound, leave, smaller: step(-1), larger: step(1), wm, clock }) : (<>
              {network && <button type="button" aria-label={network.fault ? `Network: ${network.fault}` : 'Network: connected'} title={network.fault ? `Not connected: ${network.fault}` : 'Connected'} onClick={() => open(network.open)}><Icon name={network.fault ? 'offline' : 'network'} /></button>}
              {sound && <button type="button" data-panel aria-label="Sound" aria-expanded={panel === 'sound'} onClick={() => setPanel(panel === 'sound' ? undefined : 'sound')}><Icon name="sound" /></button>}
              {clock ? <span className="os-clock">{clock}</span> : <Clock />}
              <button type="button" className="os-leave" onClick={leave}>Step back <kbd>Esc</kbd></button>
              </>)}
            </div>
          </nav>
          {panel === 'start' && <Start apps={apps} open={open} search={search} leave={leave} close={() => { setPanel(undefined); root.current?.querySelector<HTMLElement>('.os-start')?.focus() }} />}
          {!tray && panel === 'sound' && <SoundPanel close={() => setPanel(undefined)}>{sound}</SoundPanel>}
          {over}
          {menu && <Context key={`${menu.x},${menu.y}`} {...menu} close={() => setMenu(undefined)} />}
        </section>
      </DeskContext>
    </TextScale>
  )
}

/** The room's sound controls. It takes the keyboard while open and puts it back when it closes. */
function SoundPanel({ close, children }: { close: () => void; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const el = box.current!, before = document.activeElement as HTMLElement | null
    el.querySelector<HTMLElement>('input, button')?.focus()
    return () => { if (el.contains(document.activeElement)) before?.focus() }
  }, [])
  return <div ref={box} className="os-panel os-sound" role="dialog" aria-label="Sound" data-own-keys onKeyDown={(e) => { keepTab(e); if (e.key === 'Escape') { e.stopPropagation(); close() } }}>{children}</div>
}

/** Fades what the ref is on when it is taken away. */
function useFarewell(ref: RefObject<HTMLDivElement | null>) {
  useLayoutEffect(() => { const el = ref.current; return () => fade(el) }, [ref])
}

function Start({ apps, open, search, leave, close }: { apps: App[]; open: (id: string) => void; search?: (words: string, open: (id: string) => void) => Found[]; leave: () => void; close: () => void }) {
  const [words, setWords] = useState('')
  const box = useRef<HTMLDivElement>(null)
  useFarewell(box)
  const asked = words.trim().toLowerCase()
  const found: Found[] = [
    ...apps.filter((a) => a.title.toLowerCase().includes(asked)).map((a) => ({ id: a.id, label: a.title, icon: a.icon, run: () => open(a.id) })),
    ...(asked ? search?.(asked, open) ?? [] : []),
  ]
  const run = (one: Found) => { close(); one.run() }
  return (
    <div ref={box} className="os-panel os-startmenu" role="dialog" aria-label="Start" data-own-keys
      onKeyDown={(e) => {
        keepTab(e)
        if (e.key === 'Escape') { e.stopPropagation(); close() }
        const all = [...e.currentTarget.querySelectorAll<HTMLElement>('input, li button')], at = all.indexOf(e.target as HTMLElement)
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); all[(at + (e.key === 'ArrowDown' ? 1 : all.length - 1)) % all.length]?.focus() }
      }}>
      <input autoFocus aria-label="Search apps and files" placeholder="Search apps and files" value={words} autoComplete="off" onChange={(e) => setWords(e.target.value)}
        onKeyDown={(e) => { if (e.key === 'Enter' && found[0]) { e.preventDefault(); run(found[0]) } }} />
      <ul>{found.slice(0, 12).map((one) => <li key={one.id}><button type="button" data-app={one.id} onClick={() => run(one)}><Icon name={one.icon} />{one.label}</button></li>)}</ul>
      {!found.length && <p>No apps or files match.</p>}
      <button type="button" className="os-off" onClick={leave}><Icon name="leave" />Step back from the computer</button>
    </div>
  )
}

/** A menu opened with the right button or the menu key. Arrows go through it and Escape puts the keyboard back. */
function Context({ x, y, items, close }: { x: number; y: number; items: MenuItem[]; close: () => void }) {
  const box = useRef<HTMLDivElement>(null)
  useFarewell(box)
  const before = useRef(document.activeElement as HTMLElement | null)
  useEffect(() => {
    const el = box.current!, whole = el.parentElement!
    // Kept on the screen.
    el.style.left = `${Math.min(x, whole.clientWidth - el.offsetWidth - 4)}px`
    el.style.top = `${Math.min(y, whole.clientHeight - el.offsetHeight - 4)}px`
    el.querySelector<HTMLElement>('button:not(:disabled)')?.focus()
  }, [x, y])
  const done = () => { close(); before.current?.focus() }
  return (
    <div ref={box} role="menu" className="os-menu" data-own-keys style={{ left: x, top: y }}
      onKeyDown={(e) => {
        const all = [...e.currentTarget.querySelectorAll<HTMLElement>('button:not(:disabled)')], at = all.indexOf(e.target as HTMLElement)
        if (e.key === 'Escape' || e.key === 'Tab') { e.preventDefault(); e.stopPropagation(); done() }
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); e.stopPropagation(); all[(at + (e.key === 'ArrowDown' ? 1 : all.length - 1)) % all.length]?.focus() }
      }}>
      {items.map((item, i) => item === 'line' ? <hr key={i} /> : (
        // The keyboard goes back first, so what is chosen can take it somewhere else.
        <button key={item.label} type="button" role="menuitem" disabled={item.off} onClick={() => { done(); item.run() }}><span>{item.label}</span>{item.hint && <kbd>{item.hint}</kbd>}</button>
      ))}
    </div>
  )
}

function Clock() {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => { const tick = setInterval(() => setNow(new Date()), 15_000); return () => clearInterval(tick) }, [])
  return (
    <time className="os-clock">
      <span>{now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
      <span>{now.toLocaleDateString([], { day: 'numeric', month: 'short', year: 'numeric' })}</span>
    </time>
  )
}
