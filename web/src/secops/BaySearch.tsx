/**
 * The walk next door in the loading bay incident: the warehouse, with the box hidden in it. It keeps nothing of its
 * own. Pulling the lead moves the box off its switch port in the shared model, which the security room then shows.
 */
import { useEffect, useRef, useState } from 'react'
import { createWarehouse } from '../cases/warehouse/scene'
import { Button } from '../components/ui'
import { keyName, walkNames } from '../places/feel'
import { useFill } from '../lib/useFill'
import { dev } from '../lib/dev'
import { warehouse } from '../site/warehouse'
import type { Site } from '../site/model'

export default function BaySearch({ site, pull, back }: { site: Site; pull: () => void; back: () => void }) {
  const host = useRef<HTMLDivElement>(null)
  const main = useFill()
  const scene = useRef<ReturnType<typeof createWarehouse>>(undefined)
  const [aimed, setAimed] = useState(false)
  const [locked, setLocked] = useState(false)
  const [failed, setFailed] = useState(false)
  const plugged = !!site.cables.box
  // The scene is made once, and calls whatever this is at the time.
  const use = useRef(() => {})
  useEffect(() => { use.current = () => { if (plugged) pull() } })

  useEffect(() => {
    try {
      scene.current = createWarehouse(host.current!, { aim: (spot) => setAimed(!!spot), use: () => use.current(), locked: setLocked }, true)
      // The building as it stands on any morning; only the box comes from the incident.
      scene.current.refresh(warehouse(), [])
    } catch { setFailed(true) }
    dev('search', { get: () => scene.current!, set: () => {} })
    return () => { scene.current?.dispose(); scene.current = undefined }
  }, [])
  useEffect(() => { scene.current?.box(plugged) }, [plugged])
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape' && !document.pointerLockElement) back() }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [back])

  return (
    <main ref={main} id="main" data-lenis-prevent className="relative overflow-hidden bg-[#0d121b]">
      <div ref={host} className="room-host absolute inset-0" />
      {failed && <p className="absolute inset-x-5 top-5 border border-warn bg-surface p-4">This computer could not draw the 3D room.</p>}
      <div className="pointer-events-none absolute top-4 left-4 max-w-sm border border-line bg-surface/92 px-4 py-3" role="status">
        <h1 className="font-serif text-lg font-semibold">Loading bay, next door</h1>
        <p className="text-sm">{plugged
          ? 'The cleaner saw a blinking light behind the cartons by the east wall. Move them and have a look.'
          : 'The lead is out. The security room’s switch port is now empty. Shut it there.'}</p>
      </div>
      <div className="absolute top-4 right-4"><Button size="sm" variant="secondary" onClick={back}>Back to the security room</Button></div>
      <span aria-hidden className="crosshair pointer-events-none absolute top-1/2 left-1/2 h-1.5 w-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white/80" />
      {aimed && <p className="pointer-events-none absolute bottom-12 left-1/2 -translate-x-1/2 border border-line bg-surface/92 px-3 py-1.5 text-sm font-semibold whitespace-nowrap">{plugged ? <><kbd>{keyName('e')}</kbd> Pull the box’s lead</> : 'The box, with its lead out'}</p>}
      <p className="pointer-events-none absolute bottom-3 left-1/2 -translate-x-1/2 bg-surface/80 px-3 py-1 text-sm whitespace-nowrap text-muted">
        {locked ? `${walkNames()} walk · ${keyName('shift')} run · ${keyName('f')} pick up or put down · ${keyName('e')} use · Esc free the mouse` : 'Click to look around'}
      </p>
    </main>
  )
}
