import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { cases, evidenceOf, fromTicket, place } from '../cases/problems'
import { createCaseScene } from '../cases/scene'
import type { Case, Evidence } from '../cases/types'
import { Button, Loading, Page } from '../components/ui'
import { useApi, type Exercise } from '../lib/api'
import { usePrefs } from '../lib/prefs'
import { useFill } from '../lib/useFill'
import { reached } from '../places/progress'
import { Hud, Sheet, useRoomKeys } from '../places/ui'

export default function CasePage() {
  const { id = 'win-share-cannot-save' } = useParams()
  const { data, error } = useApi<Exercise[]>('/api/exercises')
  if (cases[id]) return <Room key={id} story={cases[id]} />
  if (!data) return <Loading error={error} />
  // Only Windows Server problems belong in this building.
  const exercise = data.find((e) => e.id === id && (e.id.startsWith('win-')))
  return exercise ? <Room key={id} story={fromTicket(exercise)} /> : <Page title="No such case">There is no case by that name.</Page>
}

const stored = (key: string): Evidence['id'][] => { try { return JSON.parse(localStorage.getItem(key) ?? '[]') as Evidence['id'][] } catch { return [] } }

function Room({ story }: { story: Case }) {
  const host = useRef<HTMLDivElement>(null)
  const main = useFill()
  const [items] = useState(() => evidenceOf(story))
  const scene = useRef<ReturnType<typeof createCaseScene>>(undefined)
  const [aim, setAim] = useState<Evidence>()
  const [locked, setLocked] = useState(false)
  const [open, setOpen] = useState<Evidence | 'notebook' | 'brief' | undefined>('brief')
  const key = `veyralabs.case.${story.exercise.id}`
  const [found, setFound] = useState(() => stored(key))
  // Which choice was made for each question.
  const [picked, setPicked] = useState<number[]>(() => { try { return JSON.parse(localStorage.getItem(`${key}.picked`) ?? '[]') as number[] } catch { return [] } })
  const [failed, setFailed] = useState(false)
  const { set } = usePrefs()
  const navigate = useNavigate()

  useEffect(() => {
    try {
      scene.current = createCaseScene(host.current!, place, items, { aim: setAim, use: setOpen, locked: setLocked })
    } catch { setFailed(true) }
    return () => { scene.current?.dispose(); scene.current = undefined }
  }, [items])
  useEffect(() => {
    scene.current?.pause(!!open)
    if (open && typeof open !== 'string') setFound((had) => had.includes(open.id) ? had : [...had, open.id])
  }, [open])
  useEffect(() => {
    localStorage.setItem(key, JSON.stringify(found))
    for (const f of found) scene.current?.read(f)
  }, [found, key])
  useRoomKeys(!!open, !!open && open !== 'notebook', () => setOpen(undefined), () => setOpen('notebook'))

  const solved = story.questions.every((q, i) => q.choices[picked[i]]?.right)
  useEffect(() => {
    localStorage.setItem(`${key}.picked`, JSON.stringify(picked))
    // A ticket with no questions is finished on the real machine, which keeps its own record.
    if (found.length) reached(story.exercise.id, solved && story.questions.length > 0 ? 'done' : 'started')
  }, [picked, found, solved, key, story])
  return (
    <main ref={main} id="main" data-lenis-prevent className="relative overflow-hidden bg-[#0d121b]">
      <div ref={host} className="absolute inset-0" />
      {failed && <p className="absolute inset-x-5 top-5 border border-warn bg-surface p-4">This computer could not draw the 3D room.</p>}
      <Hud title={story.title} sub={<>{found.length} of {items.length} clues read</>} prompt={aim && `Read: ${aim.name}`} locked={locked} open={!!open} notebook={() => setOpen('notebook')} />
      {open === 'brief' && (
        <Sheet label="The call" title={story.title}>
          <p>{story.brief}</p>
          <p className="text-sm">{Object.values(cases).filter((c) => c !== story).map((c) => <Link key={c.exercise.id} to={`/case/${c.exercise.id}`} className="link">Another call at {place.name.toLowerCase()}: {c.title}</Link>)}</p>
          <p className="text-sm text-muted">Things with an amber dot can be read. Read at least {story.enough}, then give your theory in the notebook.</p>
          <Button onClick={() => setOpen(undefined)}>Go in</Button>
        </Sheet>
      )}
      {open && typeof open !== 'string' && (
        <Sheet label={open.title} title={open.title}>
          {open.text.map((line) => <p key={line} className={line.includes('\\') && line.length < 60 ? 'font-mono text-sm' : ''}>{line}</p>)}
          <p className="text-sm text-muted">Added to your notebook.</p>
          <Button onClick={() => setOpen(undefined)}>Put it back <kbd>E</kbd></Button>
        </Sheet>
      )}
      {open === 'notebook' && (
        <Sheet label="Notebook" title="Notebook">
          {found.length === 0 && <p className="text-muted">Nothing yet. Look for amber dots.</p>}
          <ul className="list-disc pl-5 text-sm">{items.filter((e) => found.includes(e.id)).map((e) => <li key={e.id}>{e.clue}</li>)}</ul>
          {found.length < story.enough ? <p className="text-sm text-muted">Read {story.enough - found.length} more before offering a theory.</p> : story.questions.map((q, i) => {
            if (i > 0 && !story.questions[i - 1].choices[picked[i - 1]]?.right) return null
            const choice = q.choices[picked[i]]
            return (
              <fieldset key={q.ask} className="flex flex-col gap-1.5">
                <legend className="mb-1 font-semibold">{q.ask}</legend>
                {q.choices.map((c, j) => (
                  <label key={c.text} className="flex cursor-pointer items-center gap-2 text-sm">
                    <input type="radio" name={q.ask} checked={picked[i] === j} onChange={() => setPicked([...picked.slice(0, i), j])} /> {c.text}
                  </label>
                ))}
                {choice && <p role="status" className={choice.right ? 'text-sm font-semibold text-good' : 'text-sm font-semibold text-warn'}>{choice.right ? 'Yes. ' : 'No. '}{choice.why}</p>}
              </fieldset>
            )
          })}
          {solved && (
            <div className="flex flex-col gap-2 border-t border-line pt-3">
              <p className="text-sm">Now prove it on a real machine. “{story.exercise.name}” breaks a server the same way; it needs your own lab VM.</p>
              <Button onClick={() => { set({ system: story.exercise.system }); navigate(`/problems?open=${story.exercise.id}`) }}>Fix it on a server</Button>
            </div>
          )}
          <Button variant="secondary" onClick={() => setOpen(undefined)}>Close</Button>
        </Sheet>
      )}
    </main>
  )
}
