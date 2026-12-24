import { useEffect, useState } from 'react'
import { request } from '../lib/api'
import { inUse } from '../places/quality'
import { Button } from './ui'

/** A loaded AI model and a 3D place share the graphics card. Says so, once, when a place is drawing slowly. */
export default function SlowNotice() {
  const [show, setShow] = useState(false)
  const [put, setPut] = useState(false)
  useEffect(() => {
    if (put) return
    let gone = false
    const look = window.setInterval(async () => {
      if (performance.now() - inUse.slowAt > 10_000) return setShow(false)
      const held = await request<{ local: boolean; models: { instances: string[] }[] }>('/api/ai/models')
        .then((a) => a.local && a.models.some((m) => m.instances.length > 0), () => false)
      if (!gone) setShow(held)
    }, 5000)
    return () => {
      gone = true
      window.clearInterval(look)
    }
  }, [put])
  if (!show || put) return null
  return (
    <div role="status" className="fixed bottom-20 left-4 z-40 flex max-w-xs flex-col items-start gap-2 border border-line bg-surface p-3 text-sm shadow-lg">
      <p>The 3D view is running slowly. An AI model is loaded and may be using the graphics card. Unloading it, from the AI model button at the top, can speed this up.</p>
      <Button size="sm" variant="secondary" onClick={() => setPut(true)}>Dismiss</Button>
    </div>
  )
}
