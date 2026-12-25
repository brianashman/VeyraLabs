import { useApi } from '../lib/api'
import { stamp, type LogEvent } from '../lib/investigation'
import Techniques from './Techniques'
import { Fold } from './disclosure'
import { Alert, cn } from './ui'

type Step = { stage: string; title: string; explanation: string; technique: string; from: string; to: string; records: number; examples: LogEvent[] }
type Path = { organization: string; attack: boolean; steps: Step[]; settled: LogEvent[] }

const Records = ({ events }: { events: LogEvent[] }) => (
  <>{events.map((e) => <p key={e.id} className="font-mono text-xs break-all text-muted">{stamp(e.time)} {e.host}: {e.summary}</p>)}</>
)

/** The finished incident as a path, one joined step after another. Only asked for once the work has been submitted. */
export default function AttackPath({ attemptId, fresh, found }: {
  attemptId: string; fresh: boolean
  /** The stages the learner's evidence board got right. */
  found?: string[]
}) {
  const { data, error } = useApi<Path[]>(`/api/attempts/${attemptId}/attack-path`)
  if (!data) return error ? <div className="mt-6"><Alert>{error}</Alert></div> : null
  const several = data.length > 1

  return (
    <section aria-label="Attack path" className="mt-7">
      <h3 className="font-serif text-lg font-semibold">{data.some((p) => p.attack) ? 'The attack path' : 'No attack path'}</h3>
      {data.map((path, at) => (
        <div key={`${path.organization}.${at}`} className="mt-3">
          {several && <p className="label border-b border-line pb-1">{path.organization}</p>}
          {!path.attack && (
            <>
              <p className="reading mt-1">
                A false alarm: the record holds no intruder here, so there is nothing to connect. What looked suspicious was ordinary activity.
              </p>
              {path.settled.length > 0 && (
                <Fold id={`path.${attemptId}.${at}`} title="The records that settle it" titleClassName="text-sm">
                  <Records events={path.settled} />
                </Fold>
              )}
            </>
          )}
          <ol className="mt-2">
            {path.steps.map((step, i) => (
              <li key={step.title} className={cn('grid grid-cols-[2rem_minmax(0,1fr)] gap-x-3', fresh && 'fade-in')}
                style={fresh ? { animationDelay: `${300 + i * 350}ms` } : undefined}>
                <div aria-hidden className="flex flex-col items-center">
                  <span className="grid h-8 w-8 shrink-0 place-items-center border border-ink font-serif font-semibold">{i + 1}</span>
                  {i < path.steps.length - 1 && <span className="w-0.5 flex-1 bg-accent" />}
                </div>
                <div className="min-w-0 pb-5">
                  <p className="font-serif leading-8 font-semibold">
                    {step.title}
                    {found?.includes(step.stage) && <span className="ml-2 font-sans text-sm font-normal text-good">On your board</span>}
                  </p>
                  {step.records > 0 && (
                    <p className="text-sm text-muted">
                      {stamp(step.from)}{step.to !== step.from && ` to ${stamp(step.to)}`} UTC · {step.records.toLocaleString()} {step.records === 1 ? 'record' : 'records'}
                    </p>
                  )}
                  {step.technique && <p className="text-sm text-muted">MITRE ATT&amp;CK: <Techniques ids={step.technique.split(' ')} /></p>}
                  <p className="reading mt-1">{step.explanation}</p>
                  {step.examples.length > 0 && (
                    <Fold id={`path.${attemptId}.${at}.${i}`} title="From the logs" titleClassName="text-sm">
                      <Records events={step.examples} />
                    </Fold>
                  )}
                </div>
              </li>
            ))}
          </ol>
        </div>
      ))}
    </section>
  )
}
