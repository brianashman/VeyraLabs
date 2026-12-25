import { Check, X } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'
import { useApi, type Lab } from '../lib/api'
import { usePrefs } from '../lib/prefs'
import { cn } from './ui'

export const WELCOME_KEY = 'veyralabs.welcome-dismissed'

/** First-run checklist. Each tick reflects the real state, not a button press. */
export default function GettingStarted({ solved }: { solved: boolean }) {
  const [dismissed, setDismissed] = useState(() => localStorage.getItem(WELCOME_KEY) === 'yes')
  const ai = useApi<{ connected: boolean; message: string }>('/api/ai/status')
  const labs = useApi<Lab[]>('/api/labs')
  const { system, tabPlaces } = usePrefs().prefs

  const steps = [
    // The office and the simulated server are Ubuntu machines, so only Linux is offered them.
    ...system === 'linux' ? [
      ...tabPlaces ? [{ done: Object.keys(localStorage).some((k) => k.startsWith('veyralabs.night.')), title: 'Look round Wren House at night', detail: 'A small company where the broken servers are yours to fix.', to: '/night' }] : [],
      { done: solved, title: 'Solve your first problem', detail: 'Start on the simulated server. No VM needed.', to: '/problems' },
    ] : [],
    {
      done: ai.data?.connected ?? false, title: 'Connect your local AI (optional)',
      detail: ai.data ? (ai.data.connected ? ai.data.message : 'Start the server in LM Studio, then check Settings.') : 'Checking…', to: '/settings',
    },
    { done: !!labs.data?.length, title: 'Add a real lab VM (optional)', detail: 'Your own server in VMware, guided step by step.', to: '/settings' },
  ]
  if (dismissed || !labs.data || steps.every((s) => s.done)) return null

  return (
    <section aria-labelledby="start-title">
      <div className="flex items-center justify-between border-b border-ink pb-1">
        <h2 id="start-title" className="font-serif text-lg font-semibold">
          Getting started <span className="ml-1 font-sans text-sm font-normal text-muted">{steps.filter((s) => s.done).length} of {steps.length}</span>
        </h2>
        <button aria-label="Hide getting started" className="cursor-pointer p-1 text-muted hover:text-ink"
          onClick={() => { localStorage.setItem(WELCOME_KEY, 'yes'); setDismissed(true) }}><X size={16} /></button>
      </div>
      <ol>
        {steps.map((step, i) => (
          <li key={step.title} className="border-b border-line">
            <Link to={step.to} className="group grid grid-cols-[1.75rem_minmax(0,1fr)] items-baseline gap-2 py-2.5 hover:bg-sunk">
              <span className={cn('font-serif text-lg', step.done ? 'text-good' : 'text-muted')}>
                {step.done ? <><Check size={17} strokeWidth={3} aria-hidden className="inline" /><span className="sr-only">Done: </span></> : `${i + 1}.`}
              </span>
              <span>
                <span className={cn('block font-semibold group-hover:underline', step.done && 'text-muted line-through')}>{step.title}</span>
                <span className="block text-sm text-muted">{step.detail}</span>
              </span>
            </Link>
          </li>
        ))}
      </ol>
    </section>
  )
}
