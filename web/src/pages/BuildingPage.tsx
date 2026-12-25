import { ArrowLeft } from 'lucide-react'
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import { Button, Loading, NoRoom, Page, cn } from '../components/ui'
import { difficultyName, request, skillName, useApi } from '../lib/api'
import { usePrefs } from '../lib/prefs'
import { stateName, tally, type Floor, type Item, type Wall } from '../building/layout'
import { BuildingScene, type Anchors, type Hit, type Placed } from '../building/scene'

const listKey = 'veyralabs.building.list'

/** Whether this computer draws 3D with its graphics card. Without one the list is used. */
function hardware() {
  const gl = document.createElement('canvas').getContext('webgl2', { failIfMajorPerformanceCaveat: true })
  gl?.getExtension('WEBGL_lose_context')?.loseContext()
  return !!gl
}

const heading = (group: string) => {
  const [system, skill] = group.split(': ')
  return skill ? `${system}: ${skillName(skill)}` : /^[a-z0-9-]+$/.test(group) ? skillName(group) : group
}
const count = (items: Item[]) => {
  const { done, begun, total } = tally(items)
  return `${done} of ${total} done${begun ? `, ${begun} in progress` : ''}`
}
const about = (item: Item) => [heading(item.group), item.difficulty ? difficultyName(item.difficulty) : '', stateName[item.state]].filter(Boolean).join(' · ')

/** Opens an item the normal way, first switching the app to the system it belongs to. */
function useOpen() {
  const { prefs, set } = usePrefs()
  const navigate = useNavigate()
  return async (item: Item) => {
    if (!item.os || item.os === prefs.system) return navigate(item.to)
    set({ system: item.os })
    // Saved first, then loaded afresh, as the system switcher does, so every page asks for that system's content.
    await request('/api/preferences', 'PATCH', { system: item.os })
    window.location.assign(item.to)
  }
}

export default function BuildingPage() {
  const { data, error } = useApi<{ floors: Floor[] }>('/api/building')
  const [able] = useState(hardware)
  const [list, setList] = useState(() => localStorage.getItem(listKey) === '1' || !able)
  const show = (asList: boolean) => {
    localStorage.setItem(listKey, asList ? '1' : '0')
    setList(asList)
  }
  if (!data) return <Loading error={error} />
  return list ? <ListView floors={data.floors} scene={able ? () => show(false) : undefined} /> : <SceneView floors={data.floors} list={() => show(true)} />
}

/** The same building as headings and links: each floor closed until asked for, so thousands of items cost nothing. */
function ListView({ floors, scene }: { floors: Floor[]; scene?: () => void }) {
  const open = useOpen()
  const navigate = useNavigate()
  const [shown, setShown] = useState<Set<string>>(new Set())
  return (
    <Page title="The building" subtitle="Everything in Veyra Labs, floor by floor."
      actions={<span className="flex gap-2">
        <Button size="sm" variant="secondary" onClick={() => navigate('/night')}>On-call office</Button>
        <Button size="sm" onClick={() => navigate('/places')}>Places and jobs</Button>
        {scene && <Button size="sm" variant="secondary" onClick={scene}>Show the building</Button>}
      </span>}>
      {[...floors].reverse().map((floor) => (
        <details key={floor.id} className="border-b border-line py-3"
          onToggle={(e) => { const is = e.currentTarget.open; setShown((s) => { const next = new Set(s); if (is) next.add(floor.id); else next.delete(floor.id); return next }) }}>
          <summary className="cursor-pointer">
            <h2 className="inline font-serif text-xl font-semibold">{floor.name}</h2>
            <span className="ml-3 text-sm text-muted">{count(floor.items)}</span>
          </summary>
          {shown.has(floor.id) && [...new Set(floor.items.map((i) => i.group))].map((group) => (
            <section key={group} className="mt-3">
              <h3 className="label">{heading(group)}</h3>
              <ul className="divide-y divide-line">
                {floor.items.filter((i) => i.group === group).map((item, n) => (
                  <li key={n} className="flex items-baseline justify-between gap-4 py-1">
                    <button type="button" className="link cursor-pointer text-left" onClick={() => void open(item)}>{item.title}</button>
                    <span className="shrink-0 text-sm text-muted">{item.difficulty ? `${difficultyName(item.difficulty)} · ` : ''}{stateName[item.state]}</span>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </details>
      ))}
    </Page>
  )
}

type Tip = { x: number; y: number; title: string; note: string }

function SceneView({ floors, list }: { floors: Floor[]; list: () => void }) {
  const { prefs } = usePrefs()
  const open = useOpen()
  const navigate = useNavigate()
  const [search, setSearch] = useSearchParams()
  const index = floors.findIndex((f) => f.id === search.get('floor'))
  const opened = index < 0 ? undefined : floors[index]
  const still = prefs.reduceMotion || matchMedia('(prefers-reduced-motion: reduce)').matches

  const stage = useRef<HTMLDivElement>(null)
  const root = useRef<HTMLElement>(null)
  // The view takes exactly what is left of the window, whatever stands above it: the masthead and any notice.
  useLayoutEffect(() => {
    const fit = () => { const el = root.current!; el.style.height = `${Math.max(420, window.innerHeight - (el.getBoundingClientRect().top + window.scrollY))}px` }
    const watch = new ResizeObserver(fit)
    watch.observe(document.body)
    window.addEventListener('resize', fit)
    fit()
    return () => { watch.disconnect(); window.removeEventListener('resize', fit) }
  }, [])
  const canvas = useRef<HTMLCanvasElement>(null)
  const scene = useRef<BuildingScene>(null)
  const names = useRef<(HTMLButtonElement | null)[]>([])
  const sheet = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState({ w: 0, h: 0 })
  const [laid, setLaid] = useState<{ wall: Wall; placed: Placed }>()
  const scroll = useRef(0)
  const drag = useRef<{ y: number; from: number; far: boolean }>(null)
  const [tip, setTip] = useState<Tip>()
  const [failed, setFailed] = useState(false)

  /** The floor names follow the camera without drawing the page again. */
  const moved = useCallback((anchors: Anchors) => {
    const all = [anchors.lobby, ...anchors.floors]
    all.forEach((at, i) => {
      const name = names.current[i]
      if (!name) return
      // Where there is no room beside the building, the name lies on its own floor.
      const left = window.innerWidth < 700 ? at.x + 6 : at.x - name.offsetWidth
      name.style.transform = `translate(${Math.max(8, left)}px, ${at.y - name.offsetHeight / 2}px)`
      name.style.opacity = '1'
    })
  }, [])

  useEffect(() => {
    let built: BuildingScene
    try { built = new BuildingScene(canvas.current!, floors, moved) } catch { return setFailed(true) }
    scene.current = built
    const watch = new ResizeObserver(([entry]) => {
      const { width: w, height: h } = entry.contentRect
      built.resize(w, h)
      setSize({ w, h })
    })
    watch.observe(stage.current!)
    return () => {
      watch.disconnect()
      built.dispose()
      scene.current = null
    }
  }, [floors, moved])

  const move = useCallback((to: number) => {
    const placed = scene.current?.scrollTo(to)
    if (!placed) return
    scroll.current = Math.min(placed.max, Math.max(0, to))
    setLaid((l) => l && { wall: l.wall, placed })
    setTip(undefined)
  }, [])

  const cols = size.w < 700 ? 8 : size.w < 1200 ? 14 : 18
  const was = useRef(-1)
  useLayoutEffect(() => {
    const s = scene.current
    if (!s || !size.w) return
    s.still = still
    setTip(undefined)
    if (index < 0) {
      if (was.current >= 0) {
        s.open(null)
        names.current[was.current + 1]?.focus({ preventScroll: true })
      }
      was.current = -1
      setLaid(undefined)
      return
    }
    if (was.current !== index) scroll.current = 0
    was.current = index
    const wall = s.open(index, cols)!
    const placed = s.scrollTo(scroll.current)!
    setLaid({ wall, placed })
  }, [index, cols, size, still, floors])

  const enter = (i: number) => setSearch({ floor: floors[i].id })
  const leave = () => setSearch({})

  // The wheel moves down an opened floor; the page itself has nothing to scroll.
  useEffect(() => {
    const at = stage.current!
    const wheel = (e: WheelEvent) => {
      if (!opened || e.ctrlKey) return
      e.preventDefault()
      move(scroll.current + e.deltaY * (e.deltaMode === 1 ? 32 : 1))
    }
    at.addEventListener('wheel', wheel, { passive: false })
    return () => at.removeEventListener('wheel', wheel)
  }, [opened, move])

  const point = (e: PointerEvent | React.MouseEvent) => {
    const box = stage.current!.getBoundingClientRect()
    return { x: e.clientX - box.left, y: e.clientY - box.top }
  }
  const describe = (hit: Hit | undefined, at: { x: number; y: number }): Tip | undefined => {
    if (!hit) return
    if (hit.kind === 'lobby') return { ...at, title: 'On-call office', note: 'Walk in and fix what is broken' }
    if (hit.kind === 'floor') return { ...at, title: floors[hit.floor].name, note: `${count(floors[hit.floor].items)}. Click to open the floor.` }
    const [first] = hit.pane.items
    return hit.pane.items.length === 1 ? { ...at, title: first.title, note: about(first) }
      : { ...at, title: `${hit.pane.items.length} in ${heading(first.group)}`, note: `${count(hit.pane.items)}. Click to open the floor.` }
  }
  const hover = (e: PointerEvent) => {
    if (drag.current) {
      const far = drag.current.far || Math.abs(e.clientY - drag.current.y) > 6
      drag.current.far = far
      if (far) move(drag.current.from + drag.current.y - e.clientY)
      return
    }
    if (opened || !scene.current) return
    const hit = (e.target as Element).tagName === 'CANVAS' ? scene.current.hit(point(e).x, point(e).y) : undefined
    scene.current.mark(hit)
    stage.current!.style.cursor = hit ? 'pointer' : ''
    setTip(describe(hit, point(e)))
  }
  const click = (e: React.MouseEvent) => {
    if (opened || (e.target as Element).tagName !== 'CANVAS') return
    const hit = scene.current?.hit(point(e).x, point(e).y)
    if (!hit) return
    if (hit.kind === 'lobby') return navigate('/night')
    if (hit.kind === 'pane' && hit.pane.items.length === 1) return void open(hit.pane.items[0])
    enter(hit.floor)
  }

  /** Arrows move to the nearest window that way. */
  const keys = (e: KeyboardEvent) => {
    if (!opened) return
    if (e.key === 'Escape') return leave()
    const way = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]
    if (!way) return
    e.preventDefault()
    const buttons = [...sheet.current!.querySelectorAll('button')]
    const from = buttons.indexOf(document.activeElement as HTMLButtonElement)
    if (from < 0) return buttons[0]?.focus({ preventScroll: true })
    const a = laid!.wall.panes[from]
    let best = -1, least = Infinity
    laid!.wall.panes.forEach((b, i) => {
      const along = (b.x - a.x) * way[0] + (b.y - a.y) * way[1]
      if (along < 0.1) return
      const off = Math.abs((b.x - a.x) * way[1]) + Math.abs((b.y - a.y) * way[0])
      const far = along + off * 3
      if (far < least) { least = far; best = i }
    })
    buttons[best]?.focus({ preventScroll: true })
  }

  /** A window reached by keyboard is brought into view and described. */
  const focused = (i: number) => {
    const { wall, placed } = laid!
    const pane = wall.panes[i]
    let y = placed.top + pane.y * placed.scale
    if (y < 80 || y > size.h - 80) {
      move(scroll.current + y - size.h / 2)
      y = scene.current!.scrollTo(scroll.current)!.top + pane.y * placed.scale
    }
    setTip({ x: placed.left + pane.x * placed.scale, y, title: pane.items[0].title, note: about(pane.items[0]) })
  }

  return (
    <main ref={root} id="main" className="flex flex-col" onKeyDown={keys}>
      <div className="flex flex-wrap items-center gap-x-5 gap-y-1 border-b border-line bg-surface px-5 py-2 sm:px-8">
        <h1 className="font-serif text-xl font-semibold">{opened ? opened.name : 'The building'}</h1>
        <p className="text-sm text-muted">{opened ? '' : 'All systems · '}{count(opened ? opened.items : floors.flatMap((f) => f.items))}</p>
        <ul aria-label="Key" className="ml-auto hidden gap-4 text-sm text-muted md:flex">
          {([['#f2cd8a', 'Lit: done'], ['#c9781f', 'Amber, blind down: in progress'], ['#17223a', 'Dark: not started']] as const).map(([colour, text]) => (
            <li key={text} className="flex items-center gap-1.5"><span aria-hidden className="h-3.5 w-2.5 border border-rule" style={{ background: colour }} />{text}</li>
          ))}
        </ul>
        <span className="flex gap-2 max-md:ml-auto">
          {opened && <Button size="sm" variant="secondary" onClick={leave}><ArrowLeft size={14} aria-hidden /> Whole building</Button>}
          <Button size="sm" onClick={() => navigate('/case/win-share-cannot-save')}>Visit the clinic</Button>
          <Button size="sm" onClick={() => navigate('/secops')}>Security room</Button>
          <Button size="sm" variant="secondary" onClick={list}>List view</Button>
        </span>
      </div>
      <div ref={stage} className={cn('relative min-h-0 flex-1 overflow-clip bg-[#0b1224] select-none', opened && 'touch-none')}
        onPointerMove={hover} onClick={click}
        onPointerLeave={() => { scene.current?.mark(undefined); setTip(undefined) }}
        onPointerDown={(e) => { drag.current = opened ? { y: e.clientY, from: scroll.current, far: false } : null }}
        onPointerUp={() => { const d = drag.current; drag.current = null; if (d?.far) stage.current!.addEventListener('click', (e) => e.stopPropagation(), { capture: true, once: true }) }}>
        <canvas ref={canvas} aria-hidden className="absolute inset-0 h-full w-full" />
        {failed && <NoRoom what="3D building" />}
        {!opened && (
          <nav aria-label="Floors">
            {[undefined, ...floors].map((floor, i) => ({ floor, i })).reverse().map(({ floor, i }) => (
              <button key={floor?.id ?? 'lobby'} ref={(el) => { names.current[i] = el }} type="button"
                onClick={(e) => { e.stopPropagation(); if (floor) enter(i - 1); else navigate('/night') }}
                onFocus={() => scene.current?.mark(floor ? { kind: 'floor', floor: i - 1 } : { kind: 'lobby' })}
                onBlur={() => scene.current?.mark(undefined)}
                className={cn('absolute opacity-0 top-0 left-0 cursor-pointer border border-line bg-surface/90 px-2.5 py-0.5 text-right leading-tight hover:border-ink max-[700px]:px-1.5 max-[700px]:py-0 max-[700px]:text-left',
                  floor?.id === `problems-${prefs.system}` && 'border-r-3 border-r-accent')}>
                <span className="block text-sm font-semibold whitespace-nowrap max-[700px]:text-[0.7rem]">{floor?.name ?? 'On-call office'}</span>
                <span className="block text-xs whitespace-nowrap text-muted max-[700px]:sr-only">
                  {floor ? <>{tally(floor.items).done} of {floor.items.length}<span className="sr-only"> done. Open the floor</span></> : 'Walk in'}
                </span>
              </button>
            ))}
          </nav>
        )}
        {opened && laid && (
          <div ref={sheet} className="absolute top-0 left-0" style={{ transform: `translate(${laid.placed.left}px, ${laid.placed.top}px)` }}>
            {laid.wall.bays.map((bay) => (
              <p key={bay.text} title={heading(bay.text)} className="absolute flex items-center justify-center gap-2 overflow-hidden px-2 whitespace-nowrap text-[#e4e9f4]"
                style={{ left: (bay.x + 0.3) * laid.placed.scale, top: (bay.y + 0.22) * laid.placed.scale, width: (bay.w - 0.6) * laid.placed.scale, height: 0.6 * laid.placed.scale }}>
                <span className="truncate text-sm font-semibold">{heading(bay.text)}</span>
                <span className="text-xs text-[#9aa6c0]">{bay.done}/{bay.total}</span>
              </p>
            ))}
            {laid.wall.panes.map((p, i) => (
              <button key={i} type="button" aria-label={`${p.items[0].title}. ${about(p.items[0])}`}
                className="absolute cursor-pointer outline-offset-2 hover:outline-2 hover:outline-white focus-visible:outline-3 focus-visible:outline-white"
                style={{ left: (p.x - p.w / 2) * laid.placed.scale, top: (p.y - p.h / 2) * laid.placed.scale, width: p.w * laid.placed.scale, height: p.h * laid.placed.scale }}
                onClick={() => void open(p.items[0])}
                onFocus={(e) => { if (e.currentTarget.matches(':focus-visible')) focused(i) }}
                onPointerEnter={() => setTip({ x: laid.placed.left + p.x * laid.placed.scale, y: laid.placed.top + p.y * laid.placed.scale, title: p.items[0].title, note: about(p.items[0]) })}
                onPointerLeave={() => setTip(undefined)} />
            ))}
          </div>
        )}
        {tip && (
          <div role="status" className="pointer-events-none absolute z-10 w-72 border border-rule border-l-3 border-l-accent bg-surface px-3 py-2"
            style={{ left: Math.max(8, Math.min(tip.x + 18, size.w - 296)), top: tip.y > size.h - 140 ? tip.y - 110 : tip.y + 22 }}>
            <p className="font-serif leading-snug font-semibold">{tip.title}</p>
            <p className="mt-0.5 text-sm text-muted">{tip.note}</p>
          </div>
        )}
        {opened && laid && laid.placed.max > 0 && <p className="pointer-events-none absolute bottom-2 left-3 text-xs text-[#9aa6c0]">Scroll or drag to see more</p>}
      </div>
    </main>
  )
}
