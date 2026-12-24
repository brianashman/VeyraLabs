import {
  Activity, Camera, Check, ClipboardCheck, Cpu, Download, FolderOpen, MessageSquare, PencilLine, RotateCcw, Save, Search, Server, Square, Trash2,
  Wrench, X, type LucideIcon,
} from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { request, when } from '../lib/api'
import CopyButton from './CopyButton'
import { Fold } from './disclosure'
import { Button, Modal, cn } from './ui'
import { usePrefs } from '../lib/prefs'
import Working from './Working'

type Job = { id: string; title: string; detail: string; step: string; startedAt: string; endedAt: string | null; error: string }

// The server names each piece of work in words; the first pattern that matches picks its icon.
const kinds: [RegExp, LucideIcon][] = [
  [/download/i, Download],
  [/model$/i, Cpu],
  [/answering/i, MessageSquare],
  [/drafting|reviewing/i, PencilLine],
  [/snapshot$/i, Camera],
  [/^saving/i, Save],
  [/^loading a saved/i, FolderOpen],
  [/^deleting/i, Trash2],
  [/^stopping/i, Square],
  [/restoring|starting a problem over/i, RotateCcw],
  [/grading|checking your work/i, ClipboardCheck],
  [/investigation/i, Search],
  [/problem/i, Wrench],
  [/\bVM\b/, Server],
]
const iconFor = (title: string) => kinds.find(([pattern]) => pattern.test(title))?.[1] ?? Activity

const NOTIFY_KEY = 'veyralabs.notify'
const WORTH_TELLING_MS = 5000

const lasted = (job: Job, now: number) => {
  const seconds = Math.max(0, Math.round(((job.endedAt ? Date.parse(job.endedAt) : now) - Date.parse(job.startedAt)) / 1000))
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`
}
const supported = typeof Notification !== 'undefined'

/** The header's view of background work: what is running, what finished, and a notice when something slow ends. */
export default function ActivityCenter() {
  const [jobs, setJobs] = useState<Job[]>([])
  const [open, setOpen] = useState(false)
  const [now, setNow] = useState(Date.now)
  const [notice, setNotice] = useState<Job>()
  const [notify, setNotify] = useState(() => supported && Notification.permission === 'granted' && localStorage.getItem(NOTIFY_KEY) === 'on')
  const seen = useRef<Set<string>>(undefined)
  const { notices } = usePrefs().prefs

  useEffect(() => {
    const poll = () => {
      setNow(Date.now())
      request<Job[]>('/api/activity').then(setJobs, () => {})
    }
    poll()
    const timer = setInterval(poll, 2000)
    return () => clearInterval(timer)
  }, [])

  useEffect(() => {
    const finished = jobs.filter((j) => j.endedAt)
    // What had already finished when the page opened is not news.
    const fresh = seen.current ? finished.filter((j) => !seen.current!.has(j.id)) : []
    if (jobs.length || seen.current) seen.current = new Set(finished.map((j) => j.id))
    for (const job of fresh) {
      if (!job.error && Date.parse(job.endedAt!) - Date.parse(job.startedAt) < WORTH_TELLING_MS) continue
      if (notices === 'all' || (notices === 'failures' && job.error)) setNotice(job)
      if (notify && document.hidden) new Notification(job.error ? `Failed: ${job.title}` : `Done: ${job.title}`, { body: job.error || job.detail, tag: job.id })
    }
  }, [jobs, notify, notices])

  const toggle = async (on: boolean) => {
    const allowed = on && (await Notification.requestPermission()) === 'granted'
    localStorage.setItem(NOTIFY_KEY, allowed ? 'on' : 'off')
    setNotify(allowed)
  }

  const running = jobs.filter((j) => !j.endedAt)
  const finished = jobs.filter((j) => j.endedAt)

  const row = (job: Job) => {
    const Icon = iconFor(job.title)
    return (
    <li key={job.id} className="flex gap-3 py-3">
      <span className={cn('grid h-9 w-9 shrink-0 place-items-center border', job.endedAt ? 'border-line text-muted' : 'border-accent text-accent')}>
        <Icon size={18} aria-hidden />
      </span>
      <div className="min-w-0 flex-1">
        <p className="flex justify-between gap-3">
          <span className="font-semibold">{job.title}</span>
          <span className="flex shrink-0 items-center gap-1.5 text-sm text-muted tabular-nums">
            {!job.endedAt ? <span className="text-accent"><Working size={16} label="Running" /></span>
              : job.error ? <X size={15} aria-label="Failed" className="text-bad" />
                : <Check size={15} aria-label="Done" className="text-good" />}
            {lasted(job, now)}
          </span>
        </p>
        {job.step && !job.endedAt && <p>{job.step}</p>}
        {job.detail && (!job.endedAt
          ? <p className="text-sm break-words text-muted">{job.detail}</p>
          : <Fold id={`activity.${job.id}`} title="Details" titleClassName="text-sm">
              <div className="flex items-start gap-1"><p className="min-w-0 flex-1 text-sm break-words text-muted">{job.detail}</p><CopyButton text={job.detail} what="details" /></div>
            </Fold>)}
        {job.error && <p className="text-sm text-bad">{job.error}</p>}
        {job.endedAt && <p className="text-sm text-muted">{when(job.endedAt)}</p>}
      </div>
    </li>
    )
  }

  return (
    <>
      <button type="button" onClick={() => setOpen(true)}
        className={cn('ml-auto flex h-11 cursor-pointer items-center gap-2 text-[0.9rem] font-semibold whitespace-nowrap sm:h-(--masthead) sm:text-base', running.length ? 'text-accent' : 'text-muted hover:text-ink')}>
        {running.length > 0 ? <Working size={18} /> : <Activity size={16} aria-hidden />}
        Activity{running.length > 0 && ` · ${running.length} running`}
      </button>

      <Modal open={open} onClose={() => setOpen(false)} title="Activity" description="What Veyra Labs is doing in the background, and what it has done.">
        <div className="max-h-[min(55vh,calc(90vh-20rem))] overflow-y-auto">
          <h3 className="label">Running now</h3>
          {running.length ? <ul className="divide-y divide-line">{running.map(row)}</ul> : <p className="py-2 text-muted">Nothing is running.</p>}
          <h3 className="label mt-4">Finished</h3>
          {finished.length ? <ul className="divide-y divide-line">{finished.map(row)}</ul> : <p className="py-2 text-muted">Nothing yet.</p>}
        </div>
        <div className="mt-3 border-t border-line pt-3">
          {supported ? (
            <label className="flex cursor-pointer items-start gap-3">
              <input type="checkbox" className="mt-1" checked={notify} onChange={(e) => void toggle(e.target.checked)} />
              <span>
                <span className="block font-semibold">Notify me when slow work ends</span>
                <span className="block text-sm text-muted">
                  A desktop notification while this tab is in the background. It needs Veyra Labs to stay open in the browser.
                  {Notification.permission === 'denied' && ' Your browser is blocking notifications for this page.'}
                </span>
              </span>
            </label>
          ) : <p className="text-sm text-muted">This browser has no desktop notifications. Finished work is announced in the app.</p>}
          <div className="mt-3 flex justify-end"><Button variant="ghost" onClick={() => setOpen(false)}>Close</Button></div>
        </div>
      </Modal>

      {notice && !open && (
        <div key={notice.id} role="status" className={cn('appear fixed right-[calc(var(--partner-space,0px)+1rem)] bottom-[calc(var(--partner-lift,0px)+1rem)] z-50 w-[min(24rem,calc(100vw-2rem))] border border-rule border-l-4 bg-surface p-4', notice.error ? 'border-l-bad' : 'border-l-good')}>
          <p className="font-semibold">{notice.error ? 'Failed' : 'Done'}: {notice.title}</p>
          <p className="text-sm break-words text-muted">{notice.error || notice.detail}</p>
          <div className="mt-2 flex justify-end gap-2">
            <Button size="sm" variant="ghost" onClick={() => setNotice(undefined)}>Dismiss</Button>
            <Button size="sm" variant="secondary" onClick={() => { setNotice(undefined); setOpen(true) }}>Open activity</Button>
          </div>
        </div>
      )}
    </>
  )
}
