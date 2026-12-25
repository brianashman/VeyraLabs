import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Link } from 'react-router'
import { Button } from '../components/ui'
import { arriving, keyName, takeMouse, walkNames } from './feel'
import { places } from './list'
import { thrifty } from './thrifty'

/** Places already entered in this visit to the app. They come back quickly, and are not asked about twice. */
const been = new Set<string>()
/** A tool or a test walks straight in, unless it is there to look at this screen. */
const straightIn = () => thrifty() || (navigator.webdriver && localStorage.getItem('veyralabs.arrival') !== 'always')

/** What the room says it is doing, as a share of the way there. Unknown while the room is still being built. */
const share = (stage: string | undefined) => {
  const percent = /(\d+)%/.exec(stage ?? '')
  return percent ? 0.1 + 0.8 * Number(percent[1]) / 100 : stage ? 0.95 : undefined
}

/**
 * What is shown while a place is made: where you are going, how to move and how far along it is. The room behind it
 * says so itself, on the element that holds its picture (`data-room`, then `data-drawn` once it can be seen).
 */
export default function Arrival({ id }: { id: string }) {
  const [skipped] = useState(straightIn)
  const [state, setState] = useState<{ drawn: boolean; stage?: string }>({ drawn: false })
  const [entered, setEntered] = useState(false)
  const dialog = useRef<HTMLDialogElement>(null)
  const actions = useRef<HTMLParagraphElement>(null)
  const gone = skipped || entered

  useEffect(() => {
    if (gone) return
    arriving.now = true
    dialog.current?.showModal()
    const from = performance.now()
    const look = window.setInterval(() => {
      const room = document.querySelector<HTMLElement>('[data-room]')
      // A room that cannot be drawn says why itself, so this gets out of its way.
      if (!room || room.nextElementSibling?.classList.contains('border-warn')) return setEntered(true)
      const drawn = room.dataset.drawn === 'true'
      if (drawn && been.has(id) && performance.now() - from < 2500) return setEntered(true)
      setState((was) => (was.drawn === drawn && was.stage === room.dataset.stage ? was : { drawn, stage: room.dataset.stage }))
    }, 100)
    return () => {
      window.clearInterval(look)
      arriving.now = false
    }
  }, [gone, id])
  useEffect(() => { if (state.drawn) actions.current?.querySelector('button')?.focus() }, [state.drawn])

  if (gone) return null
  const place = places.find((p) => p.id === id)
  const go = () => {
    been.add(id)
    dialog.current?.close()
    // The mouse is taken only if the room itself is what is in front now, not a briefing.
    const front = document.elementFromPoint(window.innerWidth / 2, window.innerHeight / 2)
    if (front instanceof HTMLCanvasElement) void takeMouse(front).catch(() => {})
    front?.closest<HTMLElement>('[data-room]')?.focus({ preventScroll: true })
    setEntered(true)
  }
  const done = state.drawn ? 1 : share(state.stage)
  return createPortal(
    <dialog ref={dialog} aria-labelledby="arrival-name" onCancel={(e) => e.preventDefault()} onKeyDown={(e) => e.stopPropagation()} onKeyUp={(e) => e.stopPropagation()}
      className="m-auto max-h-[96dvh] w-[min(34rem,94vw)] overflow-auto border border-line bg-surface p-0 text-ink shadow-2xl backdrop:bg-[#0a0f19]">
      <img src={`/places/${id}.jpg`} alt="" width={480} height={270} className="block h-auto w-full border-b border-line" />
      <div className="flex flex-col gap-3 p-5">
        <h1 id="arrival-name" className="font-serif text-2xl font-semibold">{place?.name}</h1>
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
          <dt className="text-muted">Look</dt><dd>Mouse. Click the room to take it, Esc to let go</dd>
          <dt className="text-muted">Walk</dt><dd><kbd>{walkNames()}</kbd></dd>
          <dt className="text-muted">Run</dt><dd>Hold <kbd>{keyName('shift')}</kbd></dd>
          <dt className="text-muted">Read or use</dt><dd><kbd>{keyName('e')}</kbd></dd>
        </dl>
        <label className="flex flex-col gap-1 text-sm text-muted">
          <span role="status">{state.drawn ? 'Ready' : state.stage ?? 'Setting up the room…'}</span>
          <progress className="h-2 w-full accent-[#efb85f]" max={1} value={done} />
        </label>
        <p ref={actions} className="flex items-center justify-between gap-4">
          <Link to="/places" className="link text-sm">Back to places</Link>
          <Button onClick={go} disabled={!state.drawn}>Enter</Button>
        </p>
      </div>
    </dialog>,
    document.body,
  )
}
