import { Link } from 'react-router'
import { Page } from '../components/ui'
import { usePrefs } from '../lib/prefs'
import { suggested } from '../places/list'
import { progressOf } from '../places/progress'

export default function PlacesPage() {
  const { prefs } = usePrefs()
  return (
    <Page title="Places" subtitle="Walk into a place and take a job. Your progress is kept for each job. Times are rough guesses.">
      {suggested(prefs.system).map((place) => (
        <section key={place.id} aria-label={place.name} className="grid gap-x-6 gap-y-2 border-b border-line py-5 md:grid-cols-[18rem_1fr]">
          <Link to={place.jobs[0].to} tabIndex={-1} aria-hidden className="block self-start border border-line">
            <img src={`/places/${place.id}.jpg`} alt="" width={480} height={270} loading="lazy" className="block h-auto w-full" />
          </Link>
          <div>
            <h2 className="font-serif text-xl font-semibold">{place.name}{place.system === prefs.system && <span className="ml-3 text-sm font-normal text-muted">suggested for your system</span>}</h2>
            <p className="text-sm text-muted">{place.size} place. {place.note}</p>
            <ul className="mt-2 divide-y divide-line">
              {place.jobs.map((job) => {
                const progress = progressOf(job.id)
                return (
                  <li key={job.id} className="flex items-baseline justify-between gap-4 py-2">
                    <span><Link to={job.to} className="link font-semibold">{job.title}</Link> <span className="text-sm text-muted">{job.brief}</span>
                      <span className="block text-sm text-muted">About {job.minutes} min{job.vm === 'needed' && <strong className="text-warn"> · needs your Rocky VM</strong>}{job.vm === 'optional' && ' · no VM needed'}</span></span>
                    <span className={progress === 'done' ? 'shrink-0 text-sm font-semibold text-good' : 'shrink-0 text-sm text-muted'}>{progress === 'done' ? 'Done' : progress ? 'In progress' : 'Not started'}</span>
                  </li>
                )
              })}
            </ul>
          </div>
        </section>
      ))}
    </Page>
  )
}
