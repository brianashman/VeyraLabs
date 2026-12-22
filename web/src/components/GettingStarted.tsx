import { ArrowRight, CheckCircle2, Circle, X } from 'lucide-react'
import { motion } from 'motion/react'
import { useState } from 'react'
import { Link } from 'react-router'
import { useApi, type Lab } from '../lib/api'
import { Card, cn } from './ui'

const KEY = 'veyralabs.welcome-dismissed'

/** First-run checklist. Each tick reflects the real state, not a button press. */
export default function GettingStarted({ solved }: { solved: boolean }) {
  const [dismissed, setDismissed] = useState(() => localStorage.getItem(KEY) === 'yes')
  const ai = useApi<{ connected: boolean; message: string }>('/api/ai/status')
  const labs = useApi<Lab[]>('/api/labs')

  const steps = [
    { done: solved, title: 'Solve your first problem', detail: 'Start on the simulated server. No VM needed.', to: '/problems' },
    {
      done: ai.data?.connected ?? false, title: 'Connect your local AI (optional)',
      detail: ai.data ? (ai.data.connected ? ai.data.message : 'Start the server in LM Studio, then check Settings.') : 'Checking…', to: '/settings',
    },
    { done: !!labs.data?.length, title: 'Add a real lab VM (optional)', detail: 'Ubuntu Server in VMware, guided step by step.', to: '/settings' },
  ]
  if (dismissed || !labs.data || steps.every((s) => s.done)) return null

  return (
    <motion.div initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} className="mb-4">
      <Card className="border-accent/40">
        <div className="flex items-start justify-between">
          <h2 className="font-bold">Getting started <span className="ml-1 text-sm font-normal text-muted">{steps.filter((s) => s.done).length} of {steps.length}</span></h2>
          <button aria-label="Hide getting started" className="cursor-pointer text-muted hover:text-ink"
            onClick={() => { localStorage.setItem(KEY, 'yes'); setDismissed(true) }}><X size={16} /></button>
        </div>
        <ol className="mt-3 grid gap-3 md:grid-cols-3">
          {steps.map((step) => (
            <li key={step.title}>
              <Link to={step.to} className="group flex h-full gap-3 rounded-xl bg-raised p-3 transition-colors hover:bg-accent/15">
                {step.done ? <CheckCircle2 size={20} className="shrink-0 text-good" /> : <Circle size={20} className="shrink-0 text-muted" />}
                <span className="min-w-0 flex-1">
                  <span className={cn('block text-sm font-semibold', step.done && 'text-muted line-through')}>{step.title}</span>
                  <span className="block text-xs text-muted">{step.detail}</span>
                </span>
                <ArrowRight size={16} className="shrink-0 self-center text-muted group-hover:text-accent" />
              </Link>
            </li>
          ))}
        </ol>
      </Card>
    </motion.div>
  )
}
