import { Check, MoreHorizontal } from 'lucide-react'
import { useState, useSyncExternalStore } from 'react'
import { difficultyName, skillName, useApi, type Dashboard, type Exercise } from '../lib/api'
import DeleteProblem from './DeleteProblem'
import { Menu } from './NavMenu'
import { Button, Difficulty, cn } from './ui'

const wide = '(min-width: 1024px)'
const useWide = () => useSyncExternalStore((changed) => {
  const query = window.matchMedia(wide)
  query.addEventListener('change', changed)
  return () => query.removeEventListener('change', changed)
}, () => window.matchMedia(wide).matches)

/** One or two unsolved tickets to take next, each with why. */
function suggestions(all: Exercise[], dashboard?: Dashboard) {
  const step = dashboard?.path?.step
  const instead = dashboard?.path?.instead
  const next = dashboard?.next
  const picks = [
    ...step?.kind === 'problem' ? [{ id: step.id, why: step.why }] : [],
    ...instead?.kind === 'problem' ? [{ id: instead.id, why: 'It uses what the lesson suggested on Today teaches.' }] : [],
    ...next ? [{ id: next.exerciseId, why: next.reason }] : [],
    ...all.filter((e) => !e.solved).map((e) => ({ id: e.id, why: e.attempts ? 'You tried it and have not solved it yet.' : 'The easiest one you have not tried.' })),
  ]
  const found = new Map<string, { exercise: Exercise; why: string }>()
  for (const { id, why } of picks) {
    const exercise = all.find((e) => e.id === id && !e.solved)
    if (exercise && !found.has(id) && found.size < 2) found.set(id, { exercise, why })
  }
  return [...found.values()]
}

/**
 * The tickets as short rows, with one of them open beside the list (under its row on a narrow screen), so that
 * hundreds can be looked through and the request itself is read before it is taken.
 */
export default function TicketList({ all, groups, number, suggest, take, remove }: {
  all: Exercise[]; groups: { title: string; entries: Exercise[] }[]
  /** A problem keeps its number however the list is filtered. */
  number: (exercise: Exercise) => number
  suggest: boolean
  take: (exercise: Exercise) => void; remove: (id: string) => Promise<void>
}) {
  const beside = useWide()
  const { data: dashboard } = useApi<Dashboard>('/api/dashboard')
  const [picked, setPicked] = useState<string>()
  const next = suggest ? suggestions(all, dashboard) : []
  const shown = groups.flatMap((g) => g.entries)
  // Beside the list something is always open; under a row only what was asked for.
  const selected = shown.find((e) => e.id === picked) ?? (beside ? shown.find((e) => e.id === next[0]?.exercise.id) ?? shown[0] : undefined)

  const choose = (id: string) => {
    setPicked(id === selected?.id && !beside ? undefined : id)
    requestAnimationFrame(() => document.getElementById(beside ? 'ticket' : `row-${id}`)?.scrollIntoView({ block: 'nearest' }))
  }

  return (
    <>
      {next.length > 0 && (
        <section aria-label="Suggested next" className="note mb-7 [--note:var(--accent)]">
          <h2 className="label text-accent">Suggested next</h2>
          <ul className="mt-1 space-y-1">
            {next.map(({ exercise, why }) => (
              <li key={exercise.id}>
                <button type="button" className="link cursor-pointer text-left font-serif text-lg font-semibold" onClick={() => { setPicked(exercise.id); requestAnimationFrame(() => document.getElementById('ticket')?.scrollIntoView({ block: 'nearest' })) }}>{exercise.title}</button>
                <span className="block text-sm text-muted">{why} About {exercise.estimatedMinutes} minutes.</span>
              </li>
            ))}
          </ul>
        </section>
      )}
      <div className="grid gap-x-8 lg:grid-cols-[minmax(0,22rem)_minmax(0,1fr)]">
        <div className="min-w-0 space-y-6">
          {groups.map(({ title, entries }) => (
            <section key={title} aria-label={title}>
              <div className="flex items-baseline justify-between gap-3 border-b border-ink pb-1">
                <h2 className="font-serif text-lg font-semibold">{title}</h2>
                <span className="text-sm text-muted">{entries.filter((e) => e.solved).length} of {entries.length} solved</span>
              </div>
              <ol>
                {entries.map((exercise) => {
                  const open = exercise.id === selected?.id
                  return (
                    <li key={exercise.id} id={`row-${exercise.id}`} className="border-b border-line">
                      <button type="button" aria-expanded={beside ? undefined : open} aria-current={open || undefined} onClick={() => choose(exercise.id)}
                        className={cn('grid w-full cursor-pointer grid-cols-[2rem_minmax(0,1fr)_auto] items-baseline gap-x-2 border-l-3 py-2 pr-2 pl-2 text-left [content-visibility:auto] [contain-intrinsic-size:auto_3.5rem]',
                          open ? 'border-l-accent bg-surface' : 'border-l-transparent hover:bg-sunk')}>
                        <span className="text-sm text-muted tabular-nums" aria-hidden>{number(exercise)}</span>
                        <span>
                          <span className="block font-serif leading-snug font-semibold">{exercise.title}</span>
                          <span className="block text-sm text-muted">{exercise.category} · {exercise.estimatedMinutes} min{exercise.custom ? ' · made by you' : ''}</span>
                        </span>
                        {exercise.solved ? <span className="inline-flex items-center gap-1 text-sm font-semibold text-good"><Check size={14} strokeWidth={3} aria-hidden /> Solved</span>
                          : <span className="text-sm text-muted">{exercise.attempts ? 'Tried' : ''}</span>}
                      </button>
                      {!beside && open && <Ticket exercise={exercise} take={take} remove={remove} />}
                    </li>
                  )
                })}
              </ol>
            </section>
          ))}
        </div>
        {beside && selected && (
          <div className="min-w-0">
            <div className="sticky top-4 max-h-[calc(100vh-2rem)] overflow-y-auto" data-lenis-prevent>
              <Ticket key={selected.id} exercise={selected} take={take} remove={remove} heading />
            </div>
          </div>
        )}
      </div>
    </>
  )
}

function Ticket({ exercise, take, remove, heading }: { exercise: Exercise; take: (e: Exercise) => void; remove: (id: string) => Promise<void>; heading?: boolean }) {
  return (
    <article id="ticket" aria-label={exercise.title} className="appear border border-line border-t-3 border-t-accent bg-surface px-5 py-4">
      {heading && <h2 className="font-serif text-xl leading-snug font-semibold">{exercise.title}</h2>}
      <p className="mt-1 flex flex-wrap items-center gap-x-4 text-sm text-muted">
        <span>{exercise.category}</span>
        <Difficulty level={exercise.difficulty} />
        <span className="sr-only">{difficultyName(exercise.difficulty)}</span>
        <span>About {exercise.estimatedMinutes} minutes</span>
        {exercise.solved && <span className="font-semibold text-good">Solved · best {exercise.bestScore}</span>}
      </p>
      <p className="label mt-4 mb-1">The ticket</p>
      <p className="reading">{exercise.ticket}</p>
      <dl className="mt-4 border-t border-line pt-3 text-sm text-muted">
        <div><dt className="inline font-semibold">You will practise: </dt><dd className="inline">{exercise.skills.map(skillName).join(', ')}</dd></div>
        <div><dt className="inline font-semibold">You should know: </dt><dd className="inline">{exercise.prerequisites.join(', ')}</dd></div>
      </dl>
      <div className="mt-4 flex items-center justify-between gap-3">
        <Button onClick={() => take(exercise)}>{exercise.attempts ? 'Try again' : 'Take this ticket'}</Button>
        <Menu name={`More for ${exercise.title}`} label={<MoreHorizontal size={18} aria-label="More" />} arrow={false}
          className="p-2 text-muted hover:text-ink">
          {(close) => <div className="p-1" onClick={close}><DeleteProblem title={exercise.title} action={() => remove(exercise.id)} /></div>}
        </Menu>
      </div>
    </article>
  )
}
