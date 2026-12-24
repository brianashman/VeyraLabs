import { Check, TriangleAlert } from 'lucide-react'
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { useNavigate, useSearchParams } from 'react-router'
import { Alert, Button, Page, cn } from '../components/ui'
import { usePrefs } from '../lib/prefs'
import type { Open } from '../night/devices'
import { useFill } from '../lib/useFill'
import FlatView from '../office2d/FlatView'
import Hud, { type HudHandle } from '../night/Hud'
import HudKeyList from '../night/HudKeyList'
import HudMusic from '../night/HudMusic'
import { rooms, type Room, type Through } from '../night/floor'
import { eggNames } from '../night/eggNames'
import type { Quality } from '../night/quality'
import { machines, realMachines } from '../night/rackList'
import type { NightScene, ViewName } from '../night/scene'
import Screen, { State } from '../night/Screen'
import { inputOf } from '../night/input'
import { marksChoice, marksKey, type Marks } from '../night/marks'
import { createOfficeSound, type OfficeSound, type SoundChoice } from '../night/sound'
import { things } from '../night/things'
import { useServer, type Server } from '../night/useServer'

/** Whether this computer draws 3D with its graphics card. In software the scene would crawl. */
function hardware() {
  const gl = document.createElement('canvas').getContext('webgl2', { failIfMajorPerformanceCaveat: true })
  gl?.getExtension('WEBGL_lose_context')?.loseContext()
  return !!gl
}

export default function NightPage() {
  const { prefs, set } = usePrefs()
  const [able] = useState(hardware)
  const [query, setQuery] = useSearchParams()
  const asked = query.get('view')
  useEffect(() => {
    if (asked !== '2d' && asked !== '3d') return
    set({ nightView: asked === '2d' ? 'flat' : 'scene' })
    if (asked === '3d') setAnyway(true)
    setQuery({}, { replace: true })
  }, [asked, set, setQuery])
  const [anyway, setAnyway] = useState(false)
  const plain = prefs.nightView === 'plain'
  // A computer that would draw the building slowly gets the drawn one, which needs no graphics card.
  const flat = !plain && (prefs.nightView === 'flat' || (!able && !anyway))
  const still = prefs.reduceMotion || matchMedia('(prefers-reduced-motion: reduce)').matches
  const toScene = () => { set({ nightView: 'scene' }); setAnyway(true) }
  const [open, setOpen] = useState<Open>()
  const [large, setLarge] = useState(false)
  const [restarts, setRestarts] = useState(0)
  // The list of real servers never changes, so these hooks run in the same order every time.
  // oxlint-disable-next-line react-hooks/rules-of-hooks
  const servers = realMachines.map((machine) => useServer(machine, open?.server === machine.name))

  // A rack's problem is set up when its terminal is first opened, and no other rack's with it.
  const wanted = open?.app === 'terminal' ? servers.find((s) => s.name === open.server) : undefined
  const missing = wanted?.loaded && !wanted.attempt && !wanted.failure ? wanted.name : ''
  useEffect(() => {
    void servers.find((s) => s.name === missing)?.start()
    // Only when which server is missing changes; the list itself is new every time.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wanted])

  // Going on to another server is walking away from the last one.
  const visited = useRef<string>(undefined)
  useEffect(() => {
    const now = open?.server
    if (!now || now === visited.current) return
    servers.find((s) => s.name === visited.current)?.leave()
    visited.current = now
    // Only when the server looked at changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open?.server])

  const firstDown = () => (servers.find((s) => !s.healthy) ?? servers[0]).name
  const openRack = (name: string) => setOpen({ device: 'console', app: 'terminal', server: name })
  const openThing = (id: string) => {
    const device = things.find((t) => t.id === id)?.opens
    if (device) setOpen({ device, app: device === 'console' ? 'terminal' : device === 'switch' ? 'ports' : 'alerts', server: firstDown() })
  }
  // The open screen is drawn once, into an element each view takes in, so switching view keeps its terminal session.
  const [panel] = useState(() => Object.assign(document.createElement('div'), { className: 'flex h-full min-h-0 flex-col' }))
  const slot = useCallback((place: HTMLDivElement | null) => { place?.appendChild(panel) }, [panel])
  const screen = open && <div ref={slot} className="h-full" />
  const close = () => { setOpen(undefined); setLarge(false) }
  // A closed terminal stays as it was, out of sight, with its session and what was typed.
  const [last, setLast] = useState<Open>()
  if (open && open !== last) setLast(open)
  const kept = open ?? (last?.app === 'terminal' ? last : undefined)
  const contents = kept && createPortal(<Screen open={kept} servers={servers} onShow={setOpen} onClose={close} large={large} onLarge={() => setLarge(!large)} />, panel)
  useEffect(() => {
    if (!open) return
    const frame = requestAnimationFrame(() => panel.querySelector<HTMLElement>('.xterm-helper-textarea')?.focus())
    return () => cancelAnimationFrame(frame)
  }, [open, panel])


  let view: ReactNode
  if (plain) {
    view = (
      <Page title="The office at night" subtitle="The same servers as a list."
        actions={<span className="flex gap-2"><Button variant="secondary" size="sm" onClick={() => set({ nightView: 'flat' })}>2D office</Button><Button variant="secondary" size="sm" onClick={toScene}>3D office</Button></span>}>
        <table className="w-full border-collapse">
          <thead><tr className="label border-b border-ink text-left"><th className="py-1">Server</th><th>What it does</th><th>State</th><th><span className="sr-only">Actions</span></th></tr></thead>
          <tbody>
            {machines.map(({ name, job }) => {
              const server = servers.find((s) => s.name === name)
              return (
                <tr key={name} className={cn('border-b border-line', !server && 'text-muted')}>
                  <th scope="row" className={cn('py-2 text-left font-mono', !server && 'font-normal')}>{name}</th>
                  <td>{job}</td>
                  <td>{server ? <State server={server} /> : 'Quiet'}</td>
                  <td className="text-right whitespace-nowrap">{server && <PowerButton server={server} />} {server && <Button size="sm" aria-label={`Open the terminal of ${name}`} onClick={() => openRack(name)}>Open terminal</Button>}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
        <p className="mt-3"><ConsequencesChoice /></p>
        <p className="mt-3 flex flex-wrap gap-2">
          <Button size="sm" variant="secondary" onClick={() => openThing('laptop')}>Open the on-call laptop</Button>
          <Button size="sm" variant="secondary" onClick={() => openThing('switch')}>Open the network switch</Button>
        </p>
        {screen && <div className="mt-6 h-[38rem] border border-line">{screen}</div>}
      </Page>
    )
  } else if (flat) {
    view = <Flat servers={servers} open={!!open} large={large} still={still} drawer={screen} onRack={openRack} onThing={openThing}
      slow={!able} onScene={toScene} onPlain={() => set({ nightView: 'plain' })} />
  } else {
    view = <Office key={restarts} onClose={close} onRestart={() => setRestarts((n) => n + 1)} servers={servers} open={!!open} focus={open?.server} large={large} onRack={openRack} onThing={openThing}
    onFlat={() => set({ nightView: 'flat' })} onPlain={() => set({ nightView: 'plain' })} still={still} drawer={screen}
    quality={prefs.nightQuality} fps={prefs.nightFps} onQuality={(nightQuality) => set({ nightQuality })} onFps={(nightFps) => set({ nightFps })} />
  }
  return <>{view}{contents}</>
}

function ConsequencesChoice() {
  const { prefs, set } = usePrefs()
  return (
    <label className="flex items-center gap-2 text-muted">
      <input type="checkbox" checked={prefs.consequences !== 'off'} onChange={(e) => set({ consequences: e.target.checked ? 'on' : 'off' })} /> Consequences
    </label>
  )
}

/** The rack's power button, for the list. Switching a working server off asks first. */
function PowerButton({ server }: { server: Server }) {
  const { prefs } = usePrefs()
  const [asked, setAsked] = useState(false)
  const [failure, setFailure] = useState('')
  if (prefs.consequences === 'off' || !(server.off || server.healthy)) return null
  const press = async () => {
    if (!server.off && !asked) return setAsked(true)
    setAsked(false)
    setFailure(await server.power(server.off))
  }
  return (
    <>
      {failure && <span role="alert" className="mr-2 text-sm">{failure}</span>}
      <Button size="sm" variant="secondary" aria-label={`${server.off ? 'Turn on' : asked ? 'Really switch off' : 'Switch off'} ${server.name}`} onClick={() => void press()} onBlur={() => setAsked(false)}>
        {server.off ? 'Turn on' : asked ? 'Really switch off?' : 'Switch off'}
      </Button>
    </>
  )
}

function Flat({ servers, open, large, still, drawer, slow, onRack, onThing, onScene, onPlain }: {
  servers: Server[]; open: boolean; large: boolean; still: boolean; drawer: React.ReactNode; slow: boolean
  onRack: (name: string) => void; onThing: (id: string) => void; onScene: () => void; onPlain: () => void
}) {
  const main = useFill()
  const allWell = servers.every((s) => s.healthy)
  const drawn = machines.map(({ name }) => {
    const server = servers.find((s) => s.name === name)
    return { name, state: !server ? 'quiet' as const : server.healthy ? 'well' as const : 'trouble' as const }
  })
  const describe = (name: string) => {
    const server = servers.find((s) => s.name === name)
    return server ? `${name} is ${server.healthy ? server.real.well : server.real.trouble}` : `${name}, quiet`
  }
  return (
    <main ref={main} id="main" data-lenis-prevent className="relative overflow-hidden bg-[#0d121b]">
      <div className={cn('absolute inset-y-0 right-0 left-0', open && !large && 'md:right-[min(44rem,52%)]')}>
        <FlatView servers={drawn} describe={describe} things={things} still={still} onRack={onRack} onThing={onThing} />
      </div>
      <header className={cn('pointer-events-none absolute top-4 left-4 border-l-3 bg-surface/85 py-2 pr-4 pl-3 sm:left-6', allWell ? 'border-good' : 'border-warn')}>
        <h1 className="font-serif text-xl leading-tight font-semibold">The office at night</h1>
        <p role="status" className="text-sm text-muted">{headline(servers, '')}</p>
        {hint(servers) && <p className="mt-1 max-w-xs text-sm">{hint(servers)}</p>}
      </header>
      <nav aria-label="Other views" className="absolute bottom-4 left-4 flex max-w-[calc(100%-13rem)] flex-wrap items-center gap-x-1 border border-line bg-surface/85 px-1 sm:left-6">
        <button type="button" onClick={onScene} className="cursor-pointer px-2.5 py-1.5 text-sm font-semibold text-muted hover:text-ink">3D office</button>
        <button type="button" onClick={onPlain} className="cursor-pointer px-2.5 py-1.5 text-sm font-semibold text-muted hover:text-ink">Plain view</button>
        {slow && <span className="px-2.5 text-sm text-muted">This browser has no graphics card for 3D.</span>}
      </nav>
      <div className={cn('absolute inset-y-0 right-0 z-20 w-full border-l border-line bg-surface', !large && 'md:w-[min(44rem,52%)]', !open && 'invisible translate-x-full', 'transition-[translate] duration-200')}>
        {drawer}
      </div>
    </main>
  )
}

/** What to do next, until a first server is working again. */
function hint(servers: Server[]) {
  if (!servers.every((s) => s.loaded) || servers.some((s) => s.healthy)) return ''
  return servers.some((s) => s.attempt)
    ? 'Fix it in its terminal. The lights come back once the server is healthy.'
    : 'Amber racks in the server room need you. Pick one under Go to, or walk up and press E.'
}

function headline(servers: Server[], weather: string) {
  const down = servers.filter((s) => !s.healthy)
  if (down.length === 0) return `Everything is answering. ${weather}`
  if (down.length === 1) return `One alert: ${down[0].real.thing} on ${down[0].name}.`
  return `${down.length} alerts: ${new Intl.ListFormat('en', { type: 'conjunction' }).format(down.map((s) => s.name))}.`
}

function Office({ servers, open, focus, large, still, drawer, quality, fps, onQuality, onFps, onRack, onThing, onFlat, onPlain, onRestart, onClose }: {
  servers: Server[]; open: boolean; focus: string | undefined; large: boolean; still: boolean; drawer: React.ReactNode
  onRack: (name: string) => void; onThing: (id: string) => void; onFlat: () => void; onPlain: () => void
  quality: Quality; fps: boolean; onQuality: (quality: Quality) => void; onFps: (show: boolean) => void; onRestart: () => void; onClose: () => void
}) {
  const [look, setLook] = useState<'free' | 'locked' | 'refused'>('free')
  const [lost, setLost] = useState(false)
  const mouse = useState(() => matchMedia('(pointer: fine)').matches)[0]
  const [stats, setStats] = useState<{ fps: number; level: string }>()
  const [struggling, setStruggling] = useState(false)
  const host = useRef<HTMLDivElement>(null)
  const labels = useRef<Record<string, HTMLButtonElement | null>>({})
  const side = useRef<HTMLDivElement>(null)
  const scene = useRef<NightScene>(undefined)
  const sound = useRef<OfficeSound>(undefined)
  // Kept with the other settings; the sound is told whenever they change.
  const { prefs, set } = usePrefs()
  const volume: SoundChoice = { volume: prefs.nightVolume / 100, muted: !prefs.nightSound, music: prefs.nightMusic, musicVolume: prefs.nightMusicVolume / 100 }
  const choose = (next: SoundChoice) => set({ nightVolume: Math.round(next.volume * 100), nightSound: !next.muted, nightMusic: next.music, nightMusicVolume: Math.round(next.musicVolume * 100) })
  const { nightSound, nightVolume, nightMusic, nightMusicVolume, nightLook, nightWalk, nightStart } = prefs
  // The scene reads these as it goes, so a change needs no new scene.
  const [feel] = useState(() => ({ look: nightLook, walk: nightWalk, start: nightStart }))
  useEffect(() => { Object.assign(feel, { look: nightLook, walk: nightWalk }) }, [feel, nightLook, nightWalk])
  const [track, setTrack] = useState(0)
  const hud = useRef<HudHandle>(null)
  // With the mouse captured the office has the whole window; freeing it brings the app and the controls back.
  const [locked, setLocked] = useState(false)
  useEffect(() => {
    const changed = () => setLocked(!!document.pointerLockElement && !!host.current?.contains(document.pointerLockElement))
    document.addEventListener('pointerlockchange', changed)
    return () => document.removeEventListener('pointerlockchange', changed)
  }, [])
  const [keys, setKeys] = useState(false)
  const [marks, setMarks] = useState(marksChoice)
  const [about, setAbout] = useState('')
  const chooseMarks = (next: Marks) => { setMarks(next); localStorage.setItem(marksKey, next) }
  const [phone, setPhone] = useState(false)
  /** Whether putting the phone away should take the mouse back, and whether that has been asked and not yet given. */
  const held = useRef(false), returning = useRef(false)
  useEffect(() => { if (locked) returning.current = false }, [locked])
  const [doors, setDoors] = useState<Through[]>([])
  const [map, setMap] = useState(() => localStorage.getItem('veyralabs.night.map') !== 'off')
  const chooseMap = (next: boolean) => { setMap(next); localStorage.setItem('veyralabs.night.map', next ? 'on' : 'off') }
  const [ready, setReady] = useState(false)
  const [failure, setFailure] = useState('')
  const [over, setOver] = useState<{ id: string; x: number; y: number; label?: { name: string; tip: string } }>()
  const [printed, setPrinted] = useState(false)
  const [wing, setWing] = useState<Room[]>([])
  const [weather, setWeather] = useState('')
  const [at, setAt] = useState<ViewName>(prefs.nightStart)
  const healthy = Object.fromEntries(servers.map((s) => [s.name, s.healthy]))
  // The scene is built once and calls whatever these are now.
  const navigate = useNavigate()
  /** Puts away whatever has the input. */
  const dismiss = () => { setPrinted(false); setPhone(false); onClose() }
  const input = inputOf({ screen: open || printed || lost, phone, locked })
  /** Raising the phone frees the mouse (the scene does that); putting it away takes it back, without moving the view. */
  const lift = (up: boolean) => {
    if (up === phone) return
    setPhone(up)
    if (up) {
      held.current = locked || returning.current
      return
    }
    host.current?.focus({ preventScroll: true })
    if (held.current) {
      returning.current = true
      void scene.current?.lock()
    }
  }
  // A screen takes the phone's place. A mouse that arrives late, asked for before the phone came up again, is let go.
  useEffect(() => { if (open) setPhone(false) }, [open])
  useEffect(() => { if (locked && phone) document.exitPointerLock?.() }, [locked, phone])
  const latest = useRef({ healthy, still, quality, onRack, onThing, navigate, dismiss, volume })
  latest.current = { healthy, still, quality, onRack, onThing, navigate, dismiss, volume }
  useEffect(() => scene.current?.input(input), [input, ready])
  useEffect(() => scene.current?.marks(marks, about || undefined), [marks, about, ready])
  // Escape puts a screen away wherever the focus has got to; inside the screen it has its own say.
  useEffect(() => {
    if (input !== 'screen') return
    const esc = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !e.defaultPrevented && !side.current?.contains(e.target as Node)) latest.current.dismiss()
    }
    window.addEventListener('keydown', esc)
    return () => window.removeEventListener('keydown', esc)
  }, [input])
  const go = (name: ViewName) => { setAt(name); scene.current?.view(name) }
  const down = servers.filter((s) => !s.healthy)
  // The desk phone rings when a second ticket arrives.
  const heardOf = useRef(new Set<string>())
  const tickets = servers.map((s) => s.ticket).filter(Boolean).join('\n')
  useEffect(() => {
    const now = tickets ? tickets.split('\n') : []
    if (now.some((t) => !heardOf.current.has(t))) sound.current?.did('phone')
    heardOf.current = new Set(now)
  }, [tickets])
  const views: [ViewName, string][] = [['overview', 'Whole building'], ...[...rooms, ...wing].map((r): [ViewName, string] => [r.id, r.name]),
    ...realMachines.map((m): [ViewName, string] => [m.name, m.name]), ['desk', 'On-call desk'], ['window', 'Window']]
  const aimed = servers.find((s) => s.name === over?.id)
  const thing = over?.label
  const aim = aimed ? { name: aimed.name, tip: 'Open its terminal' } : thing
  const walking = at !== 'overview'
  /** Back into the view with the mouse captured, from wherever you were standing. */
  const resume = () => {
    dismiss()
    if (!walking) go('start')
    host.current?.focus()
    // Refused for a moment just after Escape; a click in the view still captures it.
    void scene.current?.lock()
  }
  const tagless = locked || phone
  useEffect(() => {
    if (!printed) return
    const away = setTimeout(() => setPrinted(false), 12000)
    return () => clearTimeout(away)
  }, [printed])

  useEffect(() => {
    let gone = false
    const office = createOfficeSound(setTrack)
    sound.current = office
    sound.current.choose(latest.current.volume)
    void import('../night/scene').then(({ createNightScene }) => {
      if (gone) return
      scene.current = createNightScene(host.current!, {
        healthy: latest.current.healthy,
        still: latest.current.still,
        // The map is told where you are as the sound is, every frame.
        sound: { ...office, listen: (at, facing, walking = false) => { office.listen(at, facing, walking); hud.current?.where(at, facing, walking) } },
        quality: latest.current.quality,
        feel,
        onStats: (fps, level) => setStats({ fps, level }),
        onStruggle: () => setStruggling(true),
        onLook: setLook,
        onDismiss: () => latest.current.dismiss(),
        onLost: () => setLost(true),
        onSelect: (name) => latest.current.onRack(name),
        onOpen: (id) => (id === 'printout' ? setPrinted(true) : id === 'building' ? void latest.current.navigate('/building') : latest.current.onThing(id)),
        // Told every frame while something is aimed at; only a change is worth drawing again.
        onHover: (id, x, y, label) => setOver((was) => (!id ? undefined : was?.id === id && was.x === x && was.y === y ? was : { id, x, y, label })),
        onLabel: (name, x, y, visible) => {
          const tag = labels.current[name]
          if (!tag) return
          tag.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px) translate(-50%, -100%)`
          tag.style.visibility = visible ? 'visible' : 'hidden'
        },
      })
      // For ".vl shots": stand anywhere without walking there.
      if (import.meta.env.DEV) (window as unknown as { __night?: object }).__night = scene.current
      setWing(scene.current.wing)
      setDoors(scene.current.doors)
      setWeather(scene.current.weather)
      setReady(true)
    }).catch((e: Error) => { if (!gone) setFailure(e.message) })
    return () => {
      gone = true
      scene.current?.dispose()
      scene.current = undefined
      sound.current?.dispose()
      sound.current = undefined
    }
  }, [])

  useEffect(() => { sound.current?.choose(latest.current.volume) }, [nightSound, nightVolume, nightMusic, nightMusicVolume])

  const health = JSON.stringify(healthy)
  useEffect(() => {
    for (const [name, well] of Object.entries(latest.current.healthy)) scene.current?.health(name, well)
  }, [health, ready])
  // A server not yet asked about is not news.
  const known = JSON.stringify(servers.filter((s) => s.loaded).map((s) => [s.name, s.healthy]))
  useEffect(() => {
    for (const [name, well] of JSON.parse(known) as [string, boolean][]) sound.current?.health(name, well)
  }, [known])
  useEffect(() => scene.current?.still(still), [still, ready])
  const chosen = useRef(quality)
  useEffect(() => {
    if (chosen.current === quality) return
    chosen.current = quality
    setStruggling(false)
    scene.current?.quality(quality)
  }, [quality, ready])
  useEffect(() => {
    const wide = window.innerWidth >= 768
    scene.current?.cover(open && wide && !large ? side.current?.offsetWidth ?? 0 : 0)
  }, [open, large, ready])

  // Closing a terminal or a screen hands the keys back to the walker.
  const wasOpen = useRef(open)
  useEffect(() => {
    if (wasOpen.current && !open) host.current?.focus({ preventScroll: true })
    wasOpen.current = open
  }, [open])

  const main = useFill()

  // The same settings in the bar below and on the phone, which is the only one of the two while the mouse is captured.
  const options = (
    <>
        <label className="flex items-center gap-2 text-muted">
          Quality
          <select value={quality} onChange={(e) => onQuality(e.target.value as Quality)} className="rounded border-0 bg-sunk px-2 py-1 text-ink">
            <option value="auto">Automatic</option><option value="high">High</option><option value="medium">Medium</option><option value="low">Low</option>
          </select>
        </label>
        <label className="flex items-center gap-2 text-muted">
          Usable things
          <select value={marks} onChange={(e) => chooseMarks(e.target.value as Marks)} className="rounded border-0 bg-sunk px-2 py-1 text-ink">
            <option value="dots">Dots and outline</option><option value="outline">Outline only</option><option value="off">No marks</option>
          </select>
        </label>
        <label className="flex items-center gap-2 text-muted"><input type="checkbox" checked={map} onChange={(e) => chooseMap(e.target.checked)} /> Map while walking</label>
        <label className="flex items-center gap-2 text-muted"><input type="checkbox" checked={fps} onChange={(e) => onFps(e.target.checked)} /> Frame rate</label>
        <ConsequencesChoice />
        <label className="flex items-center gap-2 text-muted"><input type="checkbox" checked={!volume.muted} onChange={(e) => choose({ ...volume, muted: !e.target.checked })} /> Sound effects</label>
        <span className="w-full"><input type="range" aria-label="Sound effects volume" min={0} max={100} value={Math.round(volume.volume * 100)} onChange={(e) => choose({ ...volume, volume: Number(e.target.value) / 100, muted: false })} /></span>
    </>
  )
  const onPhone = (
    <>
      {options}
      <button type="button" onClick={() => go('overview')} className="phone-button">Map view</button>
      <button type="button" onClick={onFlat} className="phone-button">2D office</button>
      <button type="button" onClick={onPlain} className="phone-button">Plain view</button>
    </>
  )

  return (
    <main ref={main} id="main" data-lenis-prevent className={cn('relative overflow-hidden bg-[#0a0f19]', (locked || (phone && held.current)) && 'fixed inset-0 z-50 h-dvh!')}>
      <div ref={host} tabIndex={0} aria-label="The office at night, on foot. W, A, S and D walk, the arrow keys walk and turn, Page Up and Page Down look up and down, E or Enter uses what is in front of you. A click captures the mouse to look around, and Escape releases it."
        className="absolute inset-0 outline-offset-[-3px]" />
      {!ready && !failure && <p className="delayed absolute inset-0 grid place-items-center font-serif text-[#aab3bf] italic">Switching the lights on…</p>}
      {lost && (
        <div className="absolute inset-0 z-10 grid place-items-center bg-[#0a0f19]/90 p-5">
          <div role="alert" className="max-w-md border border-warn bg-surface p-4">
            <p className="font-semibold">The 3D office stopped.</p>
            <p className="mt-1 text-sm text-muted">Your work on the servers is kept, and so is where you were standing.</p>
            <p className="mt-3 flex gap-2"><Button size="sm" onClick={onRestart}>Restart the 3D office</Button><Button size="sm" variant="secondary" onClick={onFlat}>Open the 2D office</Button></p>
          </div>
        </div>
      )}
      {ready && mouse && input === 'paused' && walking && (
        <p role="status" className="pointer-events-none absolute top-[58%] left-1/2 -translate-x-1/2 border border-line bg-surface/90 px-3 py-1.5 text-center text-sm font-semibold whitespace-nowrap">
          {look === 'refused' ? 'The browser did not give up the mouse. Click again, or drag to look.' : 'Click to look around'}
        </p>
      )}
      {failure && <div className="absolute inset-x-5 top-5"><Alert>{failure}</Alert><Button size="sm" variant="secondary" className="mt-2" onClick={onPlain}>Use the plain view</Button></div>}

      {servers.map((s) => (
        <button key={s.name} ref={(tag) => { labels.current[s.name] = tag }} type="button" onClick={() => { onRack(s.name); if (at === 'overview') go(s.name) }}
          className={cn('invisible absolute top-0 left-0 cursor-pointer border bg-surface/90 px-2.5 py-1 text-left text-sm whitespace-nowrap', s.healthy ? 'border-good/70' : 'border-warn', open && 'md:hidden', tagless && 'hidden')}>
          <span className="flex items-center gap-1.5 font-semibold">
            {s.healthy ? <Check size={14} strokeWidth={3} aria-hidden className="text-good" /> : <TriangleAlert size={14} aria-hidden className="text-warn" />}
            {s.name} is {s.off ? 'switched off' : s.healthy ? s.real.well : s.real.trouble}
          </span>
          {!walking && over?.id === s.name && <span className="block text-muted">Open its terminal</span>}
        </button>
      ))}

      {down.length > 0 && (
        <button ref={(tag) => { labels.current[''] = tag }} type="button" onClick={() => go('servers')}
          className={cn('invisible absolute top-0 left-0 flex cursor-pointer items-center gap-1.5 border border-warn bg-surface/90 px-2.5 py-1 text-sm font-semibold whitespace-nowrap', open && 'md:hidden', tagless && 'hidden')}>
          <TriangleAlert size={14} aria-hidden className="text-warn" />
          {down.length === 1 ? '1 server needs you' : `${down.length} servers need you`}
        </button>
      )}

      {printed && !open && (
        <section aria-label="Printout" className="absolute top-16 right-4 w-72 border border-[#b9b7ac] bg-[#e8e6da] p-4 text-sm text-[#1b1e1b]">
          <h2 className="font-serif text-base font-semibold">Open tickets</h2>
          <ul className="mt-2 flex flex-col gap-2">
            {down.map((s) => <li key={s.name} className="border-t border-[#b9b7ac] pt-2"><strong>{s.name}</strong> is {s.real.trouble}: {s.real.thing}.</li>)}
            {down.length === 0 && <li>Nothing open. Every server is answering.</li>}
          </ul>
          <button type="button" onClick={() => setPrinted(false)} className="mt-3 cursor-pointer font-semibold underline">Put it down</button>
        </section>
      )}

      {/* From across the building, what is hidden stays unnamed. */}
      {!walking && thing && over && !eggNames.includes(thing.name) && (
        <p className="night-hud pointer-events-none absolute border border-line bg-surface/95 px-2.5 py-1 text-sm whitespace-nowrap" style={{ left: over.x + 14, top: over.y + 16 }}>
          <span className="block font-semibold">{thing.name}</span>
          <span className="block text-muted">{thing.tip}</span>
        </p>
      )}

      <h1 className="sr-only">The office at night</h1>
      <p role="status" className="sr-only">{headline(servers, weather)}</p>
      <Hud ref={hud} servers={servers} focus={aimed?.name ?? focus} wing={wing} doors={doors} walking={walking} locked={locked} covered={input === 'screen'}
        map={map} settings={onPhone} phone={input === 'phone'} setPhone={lift} still={still} sounds={{ choice: volume, choose, track, skip: () => sound.current?.skip(), progress: () => sound.current?.progress() ?? 0 }} aim={aim} allWell={headline(servers, weather)} onTicket={setAbout} />
      <HudKeyList ready={ready} shown={keys} setShown={setKeys} />
      {locked && !phone && !keys && (
        <p aria-hidden className="night-hud hud-veil hud-small pointer-events-none absolute bottom-3 left-1/2 flex -translate-x-1/2 gap-4 whitespace-nowrap text-muted max-md:hidden">
          <span><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> walk</span><span><kbd>E</kbd> use</span><span><kbd>Tab</kbd> phone and settings</span><span><kbd>?</kbd> all keys</span><span><kbd>Esc</kbd> mouse</span>
        </p>
      )}

      {!locked && !phone && (
        <nav aria-label="Places to look" className="night-hud absolute bottom-4 left-32 flex flex-wrap items-center gap-x-5 gap-y-2 rounded bg-surface/94 px-4 py-2.5 shadow-[0_8px_40px_rgb(0_0_0/0.55)]" style={{ maxWidth: open && !large ? 'calc(100% - min(44rem, 52%) - 9rem)' : 'calc(100% - 19rem)' }}>
          <Button size="sm" onClick={resume}>{walking ? 'Resume' : 'Walk'}</Button>
          <label className="flex items-center gap-2 whitespace-nowrap text-muted">
            Go to
            <select value={at === 'overview' || at === 'start' ? '' : at} onChange={(e) => { go(e.target.value as ViewName); host.current?.focus() }} className="max-w-40 rounded border-0 bg-sunk px-2 py-1 text-ink">
              <option value="" disabled>a room or server</option>
              {views.slice(1).map(([name, text]) => <option key={name} value={name}>{text}</option>)}
            </select>
          </label>
          {walking && <button type="button" onClick={() => go('overview')} className="cursor-pointer whitespace-nowrap text-muted hover:text-ink">Map view</button>}
          <button type="button" onClick={onFlat} className="cursor-pointer whitespace-nowrap text-muted hover:text-ink">2D office</button>
          <button type="button" onClick={onPlain} className="cursor-pointer whitespace-nowrap text-muted hover:text-ink">Plain view</button>
          <button type="button" aria-pressed={keys} onClick={() => setKeys(!keys)} className="flex items-center gap-1.5 cursor-pointer whitespace-nowrap text-muted hover:text-ink">Keys <kbd>?</kbd></button>
          <details className="relative">
            <summary className="cursor-pointer whitespace-nowrap text-muted hover:text-ink">Settings</summary>
            <div className="absolute bottom-full left-0 mb-4 flex w-64 flex-col items-start gap-3 rounded bg-surface px-4 py-3 shadow-[0_8px_40px_rgb(0_0_0/0.55)]">
              {options}
            </div>
          </details>
          <HudMusic choice={volume} choose={choose} track={track} skip={() => sound.current?.skip()} small={false} />
          {fps && stats && <span className="hud-small font-mono">{stats.fps} fps · {stats.level}</span>}
        </nav>
      )}
      {struggling && (
        <div role="alert" className="absolute bottom-28 left-4 max-w-sm border border-warn bg-surface px-4 py-3 text-sm sm:left-6">
          <p>This computer is struggling to draw the office, even at its lowest quality. The 2D office does the same things and is far lighter.</p>
          <p className="mt-2 flex gap-2">
            <Button size="sm" onClick={onFlat}>Use the 2D office</Button>
            <Button size="sm" variant="ghost" onClick={() => setStruggling(false)}>Stay here</Button>
          </p>
        </div>
      )}

      <div ref={side} className={cn('absolute inset-y-0 right-0 z-10 w-full border-l border-line bg-surface', !large && 'md:w-[min(44rem,52%)]', !open && 'invisible translate-x-full', 'transition-[translate] duration-200')}>
        {drawer}
      </div>
    </main>
  )
}
