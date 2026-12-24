import { WritingChoice } from '../components/Written'
import { Check, Loader2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router'
import AddProblem from '../components/AddProblem'
import DeleteProblem from '../components/DeleteProblem'
import { Fold, Hint } from '../components/disclosure'
import { realMachines, suits } from '../night/rackList'
import ProblemSearch from '../components/ProblemSearch'
import Networking from '../components/Networking'
import Questions from '../components/Questions'
import SectionTabs from '../components/SectionTabs'
import { Alert, Button, Difficulty, Loading, Modal, Page, Section } from '../components/ui'
import { difficultyName, post, request, skillName, useApi, type Attempt, type Exercise, type Lab } from '../lib/api'
import { usePrefs } from '../lib/prefs'
import { simulationOf, systemName } from '../lib/systems'

export default function ProblemsPage() {
  const { prefs, set } = usePrefs()
  const { system, problemLevel, hideSolved } = prefs
  const [where, setWhere] = useState(() => localStorage.getItem('veyralabs.problem.where') ?? 'page')
  const { data, error, reload } = useApi<Exercise[]>('/api/exercises')
  const { data: allLabs } = useApi<Lab[]>('/api/labs')
  const labs = allLabs?.filter((l) => l.os === system)
  const removed = useApi<{ id: string; title: string }[]>('/api/exercises/removed')
  const [wantedLevel, setLevel] = useState(problemLevel)
  const [minutes, setMinutes] = useState(0)
  const [tool, setTool] = useState('')
  // Ids from a search, best first. Undefined while nothing has been searched for.
  const [found, setFound] = useState<string[]>()
  const [chosen, setChosen] = useState<Exercise>()
  // A few problems of the other systems have a simulation of their own.
  const simulation = simulationOf(system) ?? (chosen?.simulated ? systemName(system) : undefined)
  const [picked, setLabId] = useState('')
  const [approved, setApproved] = useState(false)
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState('')
  const navigate = useNavigate()
  useEffect(() => {
    if (localStorage.getItem('veyralabs.problem.where') !== '2d') return
    localStorage.setItem('veyralabs.problem.where', 'page')
    setWhere('page')
    // A link that asks for one problem keeps its place.
    if (!new URLSearchParams(window.location.search).has('start')) navigate('/places', { replace: true })
  }, [navigate])
  // Create links here with ?start=id to open the new exercise straight away.
  const [search, setSearch] = useSearchParams()
  const wanted = search.get('start')
  const asking = search.get('view') === 'questions'
  const drilling = search.get('view') === 'networking' && system === 'linux'
  // Investigations moved to SOC, so an old link to them follows.
  const moved = useLocation().hash === '#investigations'
  useEffect(() => {
    if (moved) navigate('/soc?view=investigations', { replace: true })
  }, [moved, navigate])
  useEffect(() => {
    const exercise = data?.find((e) => e.id === wanted)
    if (!exercise) return
    setChosen(exercise)
    setApproved(false)
    setFailure('')
    setSearch({}, { replace: true })
  }, [data, wanted, setSearch])
  // Without a simulator there is always a VM to work on, so the first one is chosen.
  const labId = picked || (simulation ? '' : labs?.[0]?.id ?? '')
  // Whether the chosen VM gives each problem its own container. Unknown (undefined) while it is being asked.
  const [boxes, setBoxes] = useState<{ labId: string; on: boolean }>()
  useEffect(() => {
    if (!labId) return
    let current = true
    // A VM that cannot be asked is treated as having none, so starting still reports the real problem.
    request<boolean>(`/api/labs/${labId}/boxes`).then((on) => current && setBoxes({ labId, on }), () => current && setBoxes({ labId, on: false }))
    return () => { current = false }
  }, [labId])
  const boxed = boxes?.labId === labId ? boxes.on : undefined
  // A link can ask for one problem to be opened, as a case in the office does.
  const [query, setQuery] = useSearchParams()
  const asked = query.get('open')
  useEffect(() => {
    const exercise = data?.find((e) => e.id === asked)
    if (!exercise) return
    setChosen(exercise)
    setQuery({}, { replace: true })
  }, [data, asked, setQuery])
  if (!data) return <Loading error={error} />

  const lab = labs?.find((l) => l.id === labId)
  // The office has a server for the built-in Linux simulation's problems; anything else is worked on its own page.
  const machine = !labId && chosen ? realMachines.find((m) => suits(m, chosen.id)) : undefined
  const open = (exercise: Exercise) => {
    setChosen(exercise)
    setApproved(false)
    setFailure('')
  }
  const start = async (walk = false) => {
    setBusy(true)
    setFailure('')
    try {
      const attempt = await post<Attempt>('/api/attempts', { exerciseId: chosen!.id, labId: labId || null, confirmed: approved || !!boxed })
      if (walk) {
        await post(`/api/attempts/${attempt.id}/walk`)
        localStorage.setItem(`veyralabs.took.${attempt.id}`, '')
      }
      if (!walk && machine && where !== 'page') {
        localStorage.setItem(`veyralabs.night.${machine.name}`, attempt.id)
        set({ nightView: 'scene' })
        navigate('/night')
      } else navigate(`/attempts/${attempt.id}`)
    } catch (e) {
      setFailure((e as Error).message)
      setBusy(false)
    }
  }
  const refresh = () => { reload(); removed.reload() }
  const remove = async (id: string) => {
    await request(`/api/exercises/${id}`, 'DELETE')
    // A filter would otherwise point at a choice with nothing left in it.
    const left = data.filter((e) => e.id !== id)
    if (!left.some((e) => e.difficulty === level)) setLevel(0)
    if (tool && !left.some((e) => e.tools.includes(tool))) setTool('')
    refresh()
  }
  const restore = async (ids: string[]) => {
    setFailure('')
    try {
      for (const id of ids) await post(`/api/exercises/${id}/restore`)
    } catch (e) {
      setFailure((e as Error).message)
    }
    refresh()
  }
  const levels = [...new Set(data.map((e) => e.difficulty))].sort()
  const tools = [...new Set(data.flatMap((e) => e.tools))].sort()
  // A difficulty this system has no problem of filters nothing.
  const level = levels.includes(wantedLevel) ? wantedLevel : 0
  const match = (e: Exercise) => (!level || e.difficulty === level) && (!minutes || e.estimatedMinutes <= minutes) &&
    (!tool || e.tools.includes(tool)) && (!found || found.includes(e.id)) && (!hideSolved || !e.solved || !!found)
  const filtering = !!(level || minutes || tool || found)
  // Numbers follow the full list, so a problem keeps its number when the list is filtered.
  const ordered = [...data].sort((a, b) => a.difficulty - b.difficulty)
  const matching = ordered.filter(match)
  // A search lists its results in one run, best first; otherwise problems are grouped by difficulty.
  const groups = found
    ? [{ title: 'Search results', entries: [...matching].sort((a, b) => found.indexOf(a.id) - found.indexOf(b.id)) }].filter((g) => g.entries.length)
    : levels.map((l) => ({ title: difficultyName(l), entries: matching.filter((e) => e.difficulty === l) })).filter((g) => g.entries.length)
  // Deleted investigations are restored from the SOC page, where they are listed.
  const deleted = removed.data?.filter((r) => !r.id.startsWith('veyra.')) ?? []

  return (
    <Page title="Problems" subtitle={drilling ? 'Read Linux network output and work with IPv4.' : asking ? 'Short questions on what you have practiced.' : 'Realistic tickets. Find the cause, fix it, explain it.'}
      actions={
        !asking && !drilling && <AddProblem added={refresh} />
      }>
      <SectionTabs set="Problems" />
      {drilling ? <Networking /> : asking ? <Questions /> : <>
      <div className="mb-7 space-y-3">
        <ProblemSearch found={setFound} />
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm font-semibold text-muted">
          <label className="flex items-center gap-2">
            Difficulty
            <select className="w-36" value={level} onChange={(e) => setLevel(Number(e.target.value))}>
              <option value={0}>Any</option>
              {levels.map((l) => <option key={l} value={l}>{difficultyName(l)}</option>)}
            </select>
          </label>
          <label className="flex items-center gap-2">
            Time
            <select className="w-36" value={minutes} onChange={(e) => setMinutes(Number(e.target.value))}>
              <option value={0}>Any</option>
              {[10, 15, 20, 30].map((m) => <option key={m} value={m}>{m} min or less</option>)}
            </select>
          </label>
          <label className="flex items-center gap-2">
            Command
            <select className="w-36" value={tool} onChange={(e) => setTool(e.target.value)}>
              <option value="">Any</option>
              {tools.map((t) => <option key={t} value={t}>{t}</option>)}
            </select>
          </label>
          {!!(level || minutes || tool) && <Button variant="ghost" size="sm" onClick={() => { setLevel(0); setMinutes(0); setTool('') }}>Clear filters</Button>}
        </div>
      </div>
      <div key={`${level} ${minutes} ${tool} ${found?.join()}`} className="appear">
      {hideSolved && !found && data.some((e) => e.solved) && <p className="pb-5 text-sm text-muted">Solved problems are hidden. <Link to="/settings/all?q=hideSolved" className="link">Change</Link></p>}
      {data.length === 0 && <p className="reading pb-7">No problems left. Add one, draft one in <Link to="/create" className="link">Create</Link>, or restore a deleted one below.</p>}
      {filtering && data.length > 0 && matching.length === 0 && <p className="pb-7 text-muted" role="status">No problem matches. Try other words in the search, or set the filters to Any. Investigations are under <Link to="/soc?view=investigations" className="link">SOC</Link>.</p>}
      {groups.map(({ title, entries }) => {
        return (
          <Section key={title} title={title} aside={`${entries.filter((e) => e.solved).length} of ${entries.length} solved`}>
            <ol className="divide-y divide-line">
              {entries.map((exercise) => (
                <li key={exercise.id} className="grid grid-cols-[2.25rem_minmax(0,1fr)] py-6 first:pt-0 last:pb-0">
                  <span className="font-serif text-xl text-muted tabular-nums" aria-hidden>{ordered.indexOf(exercise) + 1}</span>
                  <article>
                    <h3 className="font-serif text-xl leading-snug font-semibold">{exercise.title}</h3>
                    <p className="mt-1 flex flex-wrap items-center gap-x-4 text-sm text-muted">
                      <span>{exercise.category}</span>
                      <Difficulty level={exercise.difficulty} />
                      <span>About {exercise.estimatedMinutes} minutes</span>
                      {exercise.custom && <span className="font-semibold">Made by you</span>}
                      {exercise.solved && <span className="inline-flex items-center gap-1 font-semibold text-good"><Check size={14} strokeWidth={3} aria-hidden /> Solved · best {exercise.bestScore}</span>}
                    </p>
                    <Fold id={`problem.${exercise.id}`} title="Description" titleClassName="text-sm" className="mt-2">
                      <p className="reading">{exercise.ticket}</p>
                    </Fold>
                    <p className="mt-2 text-sm text-muted"><span className="font-semibold">Skills:</span> {exercise.skills.map(skillName).join(', ')}</p>
                    <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                      <p className="text-sm text-muted"><span className="font-semibold">You should know:</span> {exercise.prerequisites.join(', ')}</p>
                      <div className="flex flex-wrap gap-2">
                        <DeleteProblem title={exercise.title} action={() => remove(exercise.id)} />
                        <Button variant={exercise.solved ? 'secondary' : 'primary'} onClick={() => open(exercise)}>
                          {exercise.attempts ? 'Try again' : 'Take this ticket'}
                        </Button>
                      </div>
                    </div>
                  </article>
                </li>
              ))}
            </ol>
          </Section>
        )
      })}
      {!filtering && !!deleted.length && (
        <Section title="Deleted" aside="Past results and skills are kept." fold={{ id: 'deleted-problems', summary: `${deleted.length} deleted` }}>
          <ul className="divide-y divide-line">
            {deleted.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <span className="font-serif">{r.title}</span>
                <Button variant="secondary" size="sm" onClick={() => restore([r.id])}>Restore</Button>
              </li>
            ))}
          </ul>
          {deleted.length > 1 && <Button variant="ghost" size="sm" className="mt-2" onClick={() => restore(deleted.map((r) => r.id))}>Restore all</Button>}
          <Alert>{failure}</Alert>
        </Section>
      )}
      </div>
      </>}

      <Modal open={!!chosen} onClose={() => !busy && setChosen(undefined)} title={chosen?.title ?? ''} description="Choose where to work.">
        <div className="space-y-4">
          {chosen && <p className="text-sm"><span className="font-semibold">Skills you will practise:</span> {chosen.skills.map(skillName).join(', ')}</p>}
          <label className="block font-semibold">
            Environment
            <select className="mt-1 font-normal" value={labId} onChange={(e) => { setLabId(e.target.value); setApproved(false) }} disabled={busy}>
              {simulation ? <option value="">Simulated server (no VM needed)</option> : !labs?.length && <option value="">No {systemName(system)} VM registered yet</option>}
              {labs?.map((l) => <option key={l.id} value={l.id}>Real VM: {l.name} ({l.host})</option>)}
            </select>
          </label>
          {!lab && !simulation && (
            <p className="note text-sm [--note:var(--warn)]">
              {systemName(system)} problems need your own {systemName(system)} VM: the built-in simulator only imitates Linux.{' '}
              <Link to="/settings" className="link">Set one up in Settings</Link>.
            </p>
          )}
          {!lab && simulation && (
            <p className="text-sm text-muted">
              A built-in simulation of {simulation} with a limited command set. To practice on a real machine,{' '}
              <Link to="/settings" className="link">register a lab VM</Link>.
            </p>
          )}
          {lab && boxed === undefined && <p className="delayed text-sm text-muted">Checking {lab.name}…</p>}
          {lab && boxed && (
            <p className="note appear text-sm [--note:var(--accent)]">
              This problem gets its own container<Hint about="a container">A walled-off space inside the VM with its own files and services. Deleting it leaves the VM untouched.</Hint> on <b>{lab.name}</b>, with its own files and services. Other problems can stay
              open, it saves itself, and the VM and its snapshots are not changed.
            </p>
          )}
          {lab && boxed === false && (
            <label className="note appear flex gap-3 text-sm [--note:var(--warn)]">
              <input type="checkbox" checked={approved} onChange={(e) => setApproved(e.target.checked)} disabled={busy} />
              <span>
                I approve changing <b>{lab.name}</b>. Veyra Labs will install a practice service and deliberately break it.
                Restoring later reverts the whole VM to its baseline snapshot.<Hint about="a baseline snapshot">A saved copy of the VM in its clean state, made from Settings. Restoring returns to it.</Hint>
              </span>
            </label>
          )}
          {machine && (
            <fieldset className="text-sm">
              <legend className="mb-1.5 font-semibold">Where to work on it</legend>
              <div className="flex flex-wrap gap-x-5 gap-y-1">
                {[['page', 'This app’s terminal page'], ['3d', `3D office, at ${machine.name}`]].map(([value, text]) => (
                  <label key={value} className="flex cursor-pointer items-center gap-2">
                    <input type="radio" name="where" checked={where === value} onChange={() => { setWhere(value); localStorage.setItem('veyralabs.problem.where', value) }} /> {text}
                  </label>
                ))}
              </div>
            </fieldset>
          )}
          {chosen?.id.startsWith('win-') && <Link to={`/case/${chosen.id}`} className="link text-sm">Investigate it in the clinic first</Link>}
          <WritingChoice />
          <Alert>{failure}</Alert>
          {lab && boxed === false && !approved && <p className="text-sm text-muted">Tick the approval box above to start.</p>}
          <Button size="lg" className="w-full" onClick={() => start()} disabled={busy || (!lab && !simulation) || (!!lab && !boxed && !approved)}>
            {busy ? <><Loader2 size={18} className="animate-spin" /> Preparing the environment…</> : 'Start exercise'}
          </Button>
          {!lab && simulation && (
            <p className="text-center text-sm">
              <button type="button" className="link cursor-pointer" disabled={busy} onClick={() => start(true)}>Walk me through it</button>
              <span className="text-muted"> · the app plays the solution and explains it. Counts as practice.</span>
            </p>
          )}
        </div>
      </Modal>
    </Page>
  )
}
