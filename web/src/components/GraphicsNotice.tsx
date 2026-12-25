import { useEffect, useState } from 'react'
import { Link, useLocation } from 'react-router'
import { usePrefs } from '../lib/prefs'
import { inUse } from '../places/inUse'
import { Button } from './ui'
import Without3d from './Without3d'

/** What has been read: the general words, or those about a computer with no real graphics card. */
const KEY = 'veyralabs.places.demanding'
type Words = 'general' | 'software'
const nothing = { drawn: false, software: false, lost: false }

/**
 * Says once that the 3D places are demanding, in the places list or when a first place opens, with stronger words
 * where there is no real graphics card. Says each time a place loses its graphics.
 */
export default function GraphicsNotice() {
  const { pathname } = useLocation()
  const { prefs } = usePrefs()
  const [now, setNow] = useState(nothing)
  const [shown, setShown] = useState<Words>()
  useEffect(() => {
    // What the last page said does not hold for this one.
    Object.assign(inUse, nothing)
    setNow(nothing)
    setShown(undefined)
    const look = window.setInterval(() => setNow((was) =>
      was.drawn === inUse.drawn && was.software === inUse.software && was.lost === inUse.lost ? was
        : { drawn: inUse.drawn, software: inUse.software, lost: inUse.lost }), 1000)
    return () => window.clearInterval(look)
  }, [pathname])

  // Only where 3D is: the list of places, or a place that has drawn. A plain list draws nothing.
  const due = pathname === '/places' || now.drawn
  useEffect(() => {
    if (!due) return
    const read = localStorage.getItem(KEY) as Words | null
    const words: Words | undefined = now.software ? (read === 'software' ? undefined : 'software') : read ? undefined : 'general'
    if (!words) return
    localStorage.setItem(KEY, words)
    setShown(words)
  }, [due, now.software])

  // The night office has its own words and buttons for graphics that were lost.
  const lost = now.lost && pathname !== '/night'
  if (!lost && !shown) return null
  return (
    <div role={lost ? 'alert' : 'status'} className="fixed bottom-20 left-4 z-40 flex max-w-xs flex-col items-start gap-2 border border-line bg-surface p-3 text-sm shadow-lg">
      <p>{lost
        ? 'The 3D view stopped because the graphics were lost, often when memory runs short. Your saved work is safe.'
        : shown === 'software'
          ? `This computer draws 3D without a real graphics card, so the places will be slow${prefs.nightQuality === 'auto' ? ' and are set to low quality' : ''}. The rest of Veyra Labs does not need a graphics card.`
          : 'The 3D places are demanding, and powerful hardware is recommended. The rest of Veyra Labs, terminals included, does not need a graphics card.'}</p>
      {pathname !== '/places' && <Without3d onClick={() => setShown(undefined)} />}
      {!lost && prefs.tabPlaces && <Link to="/settings/appearance#tabs" className="link" onClick={() => setShown(undefined)}>Hide the Places tab</Link>}
      {lost
        ? <Button size="sm" onClick={() => location.reload()}>Reload</Button>
        : <Button size="sm" variant="secondary" onClick={() => setShown(undefined)}>OK</Button>}
    </div>
  )
}
