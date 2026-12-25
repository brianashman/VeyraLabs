import { useEffect, useState } from 'react'
import { request } from '../lib/api'
import { inUse } from '../places/inUse'
import { Button } from './ui'

/** Set once a lower quality has been suggested, which happens one time only. */
const suggested = 'veyralabs.places.suggested'

/**
 * Says, quietly, that a 3D place is drawing slowly: that a loaded AI model shares the graphics card, or else, once ever,
 * that a lower quality would help. Nothing is changed for the player.
 */
export default function SlowNotice() {
  const [show, setShow] = useState<'model' | 'quality'>()
  const [put, setPut] = useState(false)
  useEffect(() => {
    if (put) return
    let gone = false
    const look = window.setInterval(async () => {
      if (performance.now() - inUse.slowAt > 10_000) return setShow(undefined)
      const held = await request<{ local: boolean; models: { instances: string[] }[] }>('/api/ai/models')
        .then((a) => a.local && a.models.some((m) => m.instances.length > 0), () => false)
      if (gone) return
      if (held) return setShow('model')
      if (!inUse.slow || localStorage.getItem(suggested)) return setShow((now) => now === 'model' ? undefined : now)
      localStorage.setItem(suggested, 'yes')
      setShow('quality')
    }, 5000)
    return () => {
      gone = true
      window.clearInterval(look)
    }
  }, [put])
  if (!show || put) return null
  return (
    <div role="status" className="fixed bottom-20 left-4 z-40 flex max-w-xs flex-col items-start gap-2 border border-line bg-surface p-3 text-sm shadow-lg">
      <p>{show === 'model'
        ? 'The 3D view is running slowly. An AI model is loaded and may be using the graphics card. Unloading it, from the AI model button at the top, can speed this up.'
        : 'This place is running slowly. A lower 3D quality, under Settings in the menu, would help.'}</p>
      <Button size="sm" variant="secondary" onClick={() => setPut(true)}>Dismiss</Button>
    </div>
  )
}
