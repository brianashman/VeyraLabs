import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { cases, evidenceOf, fromTicket, place } from '../cases/problems'
import { jobs, load, titles, verdict } from '../cases/clinicSite'
import { createCaseScene } from '../cases/scene'
import type { Case, Evidence } from '../cases/types'
import type { Site } from '../site/model'
import { Button, Loading, Page } from '../components/ui'
import { useApi, type Exercise } from '../lib/api'
import { usePrefs } from '../lib/prefs'
import { useFill } from '../lib/useFill'
import { reached } from '../places/progress'
import { Hud, Sheet, useRoomKeys } from '../places/ui'
import { Desktop, type Program } from '../screens/Desktop'
import { Graded, ServerScreen, TryIt } from './CaseMachine'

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
  const key = `veyralabs.case.${story.exercise?.id ?? story.id}`
  const [found, setFound] = useState(() => stored(key))
  // Which choice was made for each question.
  const [picked, setPicked] = useState<number[]>(() => { try { return JSON.parse(localStorage.getItem(`${key}.picked`) ?? '[]') as number[] } catch { return [] } })
  const [failed, setFailed] = useState(false)
  const job = story.machine
  const [site, setSite] = useState<Site | undefined>(() => job && load(job, localStorage.getItem(`${key}.site`)))
  const [tried, setTried] = useState(false)
  useEffect(() => { if (site) localStorage.setItem(`${key}.site`, JSON.stringify(site)) }, [site, key])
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
    if (open && typeof open !== 'string' && open.id !== 'console') setFound((had) => had.includes(open.id) ? had : [...had, open.id])
  }, [open])
  useEffect(() => {
    localStorage.setItem(key, JSON.stringify(found))
    for (const f of found) scene.current?.read(f)
  }, [found, key])
  // The server and the user's computer are used full size; everything else is a sheet to read.
  const computer = !!job && typeof open === 'object' && (open.id === 'console' || open.id === 'screen')
  useRoomKeys(!!open, !!open && open !== 'notebook' && !computer, () => setOpen(undefined), () => setOpen('notebook'))

  const clues = items.filter((i) => i.id !== 'console').length
  const solved = story.questions.every((q, i) => q.choices[picked[i]]?.right)
  // A job fixed by hand is done when its checks pass; one that only asks for a theory, when the theory is right.
  const done = job && site ? verdict(job, site) === 'fixed' : story.questions.length > 0 && solved
  useEffect(() => {
    localStorage.setItem(`${key}.picked`, JSON.stringify(picked))
    if (found.length || tried) reached(story.exercise?.id ?? story.id!, done ? 'done' : 'started')
  }, [picked, found, tried, done, key, story])
  return (
    <main ref={main} id="main" data-lenis-prevent className="relative overflow-hidden bg-[#0d121b]">
      <div ref={host} className="absolute inset-0" />
      {failed && <p className="absolute inset-x-5 top-5 border border-warn bg-surface p-4">This computer could not draw the 3D room.</p>}
      <Hud title={story.title} sub={<>{found.length} of {clues} clues read</>} prompt={aim && `${aim.id === 'console' ? 'Use' : 'Read'}: ${aim.name}`} locked={locked} open={!!open} notebook={() => setOpen('notebook')} sound={(next) => scene.current?.sound(next)} />
      {open === 'brief' && (
        <Sheet label="The call" title={story.title}>
          <p>{story.brief}</p>
          <p className="text-sm">{Object.values(cases).filter((c) => c !== story).map((c) => <Link key={c.title} to={`/case/${c.exercise?.id ?? c.id}`} className="link block">Also at {place.name.toLowerCase()}: {c.title}</Link>)}</p>
          <p className="text-sm text-muted">Things with an amber dot can be read. {story.questions.length ? `Read at least ${story.enough}, then give your theory in the notebook.` : 'The work is done at the server and on the laptop.'}</p>
          <Button onClick={() => setOpen(undefined)}>Go in</Button>
        </Sheet>
      )}
      {computer && job && site && (() => {
        const serving = open.id === 'console'
        const programs: Program[] = [
          serving
            ? { id: 'work', title: titles[job].server, body: <ServerScreen job={job} site={site} change={setSite} /> }
            : { id: 'work', title: titles[job].user, body: <div className="contents" onClick={() => setTried(true)}><TryIt job={job} site={site} change={setSite} /></div> },
          { id: 'about', title: open.title, dark: true, body: (
            <>
              {open.text.map((line) => <p key={line} className="text-sm">{line}</p>)}
              {serving && <p className="text-sm text-muted">Then try it from the computer in the consulting room. <button type="button" className="link cursor-pointer" onClick={() => setSite(jobs[job].site())}>Start the job again</button></p>}
              {tried && <Graded job={job} site={site} />}
            </>
          ) },
        ]
        return <Desktop name={serving ? 'File server' : open.title} note="Simulated computer" programs={programs} close={() => setOpen(undefined)} />
      })()}
      {open && typeof open !== 'string' && !computer && (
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
          {job && site && tried && <Graded job={job} site={site} />}
          {story.exercise && (solved || (job && site && verdict(job, site) === 'fixed')) && (
            <div className="flex flex-col gap-2 border-t border-line pt-3">
              <p className="text-sm">Now prove it on a real machine. “{story.exercise!.name}” breaks a server the same way; it needs your own lab VM.</p>
              <Button onClick={() => { set({ system: story.exercise!.system }); navigate(`/problems?open=${story.exercise!.id}`) }}>Fix it on a server</Button>
            </div>
          )}
          <Button variant="secondary" onClick={() => setOpen(undefined)}>Close</Button>
        </Sheet>
      )}
    </main>
  )
}
