import { useState, type ReactNode } from 'react'
import { useSearchParams } from 'react-router'
import { usePrefs } from '../lib/prefs'
import { acceleration, drawing, type Drawing } from '../places/card'
import { Button } from './ui'
import Without3d from './Without3d'

/** "Try anyway" was chosen on this computer. */
const KEY = 'veyralabs.places.anyway'
/** A card that was once found is not looked for again while the page is open. */
let found = false
const look = (): Drawing => {
  if (found || localStorage.getItem(KEY)) return 'card'
  const now = drawing()
  found = now === 'card'
  return now
}

/** Stands in front of every 3D place: without a graphics card it says how to turn one on, and draws nothing. */
export default function NeedsCard({ children }: { children: ReactNode }) {
  const [state, setState] = useState(look)
  const [again, setAgain] = useState(false)
  const [copied, setCopied] = useState(false)
  if (state === 'card') return children
  const { browser, address, steps } = acceleration(navigator.userAgent)
  return (
    <main id="main" className="mx-auto max-w-2xl p-8">
      <h1 className="font-serif text-2xl font-semibold">Turn on hardware acceleration in your browser</h1>
      <p className="mt-2 text-muted">The 3D places need a graphics card, and {browser} is {state === 'none' ? 'not offering 3D graphics' : 'drawing without one'}.</p>
      <ol className="mt-4 list-decimal pl-5">{steps.map((step) => <li key={step} className="mb-1">{step}</li>)}</ol>
      {address && (
        <p className="mt-3 flex flex-wrap items-center gap-3">
          <code className="border border-line bg-surface px-3 py-1.5 select-all">{address}</code>
          <Button size="sm" variant="secondary" onClick={() => void navigator.clipboard?.writeText(address).then(() => setCopied(true), () => {})}>{copied ? 'Copied' : 'Copy'}</Button>
        </p>
      )}
      <p className="mt-4 text-sm text-muted">If it is already on and you still see this, this computer or virtual machine has no working graphics driver.</p>
      <p className="mt-5 flex flex-wrap items-center gap-4">
        <Button size="sm" onClick={() => { setState(look()); setAgain(true) }}>Check again</Button>
        <Without3d />
      </p>
      {again && <p role="status" className="mt-2 text-sm">Still no graphics card. Restart {browser} after changing the setting.</p>}
      {state === 'software' && (
        <button type="button" className="link mt-6 cursor-pointer text-sm text-muted" onClick={() => { localStorage.setItem(KEY, '1'); setState('card') }}>Try anyway</button>
      )}
    </main>
  )
}

/** The night office has a plain list and a way to Places, which draw nothing and so need no card. */
export function OfficeNeedsCard({ children }: { children: ReactNode }) {
  const [query] = useSearchParams()
  const { prefs } = usePrefs()
  const view = query.get('view')
  const flat = view === 'list' || view === '2d' || (view !== '3d' && prefs.nightView !== 'scene')
  return flat ? children : <NeedsCard>{children}</NeedsCard>
}
