import { createPortal } from 'react-dom'
import { ShiftReport } from '../places/Ending'
import { useReports } from '../places/reports'
import { Told } from '../places/Told'
import { when } from '../lib/api'
import { useEffect, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router'
import { Button, Page } from '../components/ui'
import { usePrefs } from '../lib/prefs'
import { suggested, type PlaceEntry } from '../places/list'
import { progressOf } from '../places/progress'

/** The night office keeps its own saved state, so having any of it counts as begun. */
const stateOf = (id: string) => id === 'night' ? (Object.keys(localStorage).some((k) => k.startsWith('veyralabs.night.')) ? 'started' : null) : progressOf(id)

function Place({ place }: { place: PlaceEntry }) {
  const { prefs } = usePrefs()
  const navigate = useNavigate()
  const [chosen, setChosen] = useState(() => place.jobs.find((j) => stateOf(j.id) === 'started') ?? place.jobs.find((j) => !stateOf(j.id)) ?? place.jobs[0])
  return (
    <section id={place.id} aria-label={place.name} className="grid scroll-mt-20 gap-x-6 gap-y-2 border-b border-line py-5 md:grid-cols-[18rem_1fr]">
      <img src={`/places/${place.id}.jpg`} alt="" width={480} height={270} loading="lazy" className="block h-auto w-full self-start border border-line" />
      <div>
        <h2 className="font-serif text-xl font-semibold">{place.name}{place.system === prefs.system && <span className="ml-3 text-sm font-normal text-muted">suggested for your system</span>}</h2>
        <p className="text-sm text-muted">{place.size} place. {place.note}</p>
        <fieldset className="mt-2 divide-y divide-line">
          <legend className="sr-only">Jobs in {place.name.toLowerCase()}</legend>
          {place.jobs.map((job) => {
            const progress = stateOf(job.id)
            return (
              <label key={job.id} className="flex cursor-pointer items-baseline gap-3 py-2">
                <input type="radio" name={place.id} checked={chosen.id === job.id} onChange={() => setChosen(job)} />
                <span className="grow"><b>{job.title}</b> <span className="text-sm text-muted">{job.brief}</span>
                  <span className="block text-sm text-muted">About {job.minutes} min{job.vm === 'needed' && <strong className="text-warn"> · needs your Rocky VM</strong>}{job.vm === 'optional' && ' · no VM needed'}</span></span>
                <span className={progress === 'done' ? 'shrink-0 text-sm font-semibold text-good' : 'shrink-0 text-sm text-muted'}>{progress === 'done' ? 'Done' : progress ? 'In progress' : 'Not started'}</span>
              </label>
            )
          })}
        </fieldset>
        <Button size="sm" onClick={() => navigate(chosen.to)}>Start: {chosen.title}</Button>
      </div>
    </section>
  )
}

/** The reports of jobs that have ended, newest first. */
function Past() {
  const reports = useReports()
  const [open, setOpen] = useState<string>()
  const report = reports.find((r) => r.id === open)
  if (!reports.length) return null
  return (
    <section aria-label="Your reports" className="border-t border-line pt-4">
      <h2 className="font-serif text-xl font-semibold">Your reports</h2>
      <ul className="mt-2 flex flex-col gap-1">
        {reports.map((r) => <li key={r.id}><button type="button" className="link cursor-pointer" onClick={() => setOpen(r.id)}>{r.title}</button> <span className="text-sm text-muted">{r.job} · {when(r.when)}</span></li>)}
      </ul>
      {report && createPortal(
        <div className="fixed inset-0 z-50">
          <ShiftReport {...report} ai={<Told id={report.id} />} close={() => setOpen(undefined)} actions={<Button size="sm" variant="secondary" onClick={() => setOpen(undefined)}>Close</Button>} />
        </div>, document.body)}
    </section>
  )
}

export default function PlacesPage() {
  const { prefs } = usePrefs()
  const { hash } = useLocation()
  // A link to one place brings its jobs into view.
  useEffect(() => { if (hash) document.getElementById(hash.slice(1))?.scrollIntoView() }, [hash])
  const list = suggested(prefs.system)
  const open = list.flatMap((place) => place.jobs.filter((j) => stateOf(j.id) === 'started').map((job) => ({ place, job })))
  return (
    <Page title="Places" subtitle="Choose a place and a job, then press Start. Your progress is kept for each job. Times are rough guesses."
      actions={<Link to="/building" className="link text-sm">The building, floor by floor</Link>}>
      {open.length > 0 && (
        <nav aria-label="Continue" className="flex flex-wrap items-baseline gap-x-4 gap-y-1 border-b border-line pb-4 text-sm">
          <b>Continue:</b>
          {open.map(({ place, job }) => <Link key={job.id} to={job.to} className="link">{job.title} <span className="text-muted">({place.name.toLowerCase()})</span></Link>)}
        </nav>
      )}
      {list.map((place) => <Place key={place.id} place={place} />)}
      <Past />
    </Page>
  )
}
