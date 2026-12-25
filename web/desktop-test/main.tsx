/**
 * The two desktops on their own, with no 3D rooms, for trying them.
 *
 *   desktop.html?os=linux    a simulated Linux server, through the running app (?problem=<id>, ?new for a fresh one)
 *   desktop.html?os=windows  the clinic's file server, which lives in the page
 *
 * It is left out of a release build: set DESKTOP_PAGE=1 to build it in.
 */
import '@fontsource-variable/source-sans-3'
import '@fontsource-variable/source-serif-4'
import '@fontsource-variable/jetbrains-mono'
import '../src/index.css'
import { useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import LinuxDesktop from '../src/cases/desktop/linux/LinuxDesktop'
import { useDeskPeople } from '../src/cases/desktop/people'
import { accountAsks, jobs, verdict } from '../src/cases/clinicSite'
import { cases } from '../src/cases/problems'
import { ServerDesktop } from '../src/cases/ServerDesktop'
import { reports } from '../src/cases/talk/others'
import { post, request, type Attempt } from '../src/lib/api'
import { PrefsProvider } from '../src/lib/prefs'
import type { Terminal } from '../src/pages/CaseMachine'
import type { Message } from '../src/places/Inbox'
import type { PeopleState } from '../src/places/talk'
import type { SpotName } from '../src/cases/types'

declare const __COPY__: string

const asked = new URLSearchParams(location.search)
const system = asked.get('os') === 'windows' ? 'Windows' : 'Linux'
const problem = asked.get('problem') ?? 'inventory-wrong-port'
// The label says which copy this tab is, so two running side by side can be told apart.
document.title = `${system} desktop · ${__COPY__}`

/** The attempt the page works on. It is kept, so a reload finds the machine as it was left. */
async function attemptFor(exercise: string) {
  const key = `veyralabs.desktop-test.${exercise}`
  const kept = asked.has('new') ? null : localStorage.getItem(key)
  if (kept) {
    const attempt = await request<Attempt>(`/api/attempts/${kept}`).catch(() => undefined)
    if (attempt?.environmentAvailable) return attempt.id
  }
  const made = await post<Attempt>('/api/attempts', { exerciseId: exercise })
  localStorage.setItem(key, made.id)
  return made.id
}

let starting: Promise<string> | undefined

function Linux() {
  const [attempt, setAttempt] = useState<string>()
  const [failed, setFailed] = useState('')
  // Stepping back has nowhere to go here, so the desktop is shown again.
  const [visit, setVisit] = useState(0)
  useEffect(() => { void (starting ??= attemptFor(problem)).then(setAttempt, (e: Error) => setFailed(e.message)) }, [])
  if (failed) return <p role="alert">{failed}</p>
  return attempt ? <LinuxDesktop key={visit} attempt={attempt} close={() => setVisit((n) => n + 1)} /> : <p>Starting the simulated server…</p>
}

const found: SpotName[] = []
const story = Object.values(cases).find((c) => c.machine === 'account')!

/** The clinic's job with the same ticket and messages as in its room. */
function Windows() {
  const [site, setSite] = useState(() => jobs.account.site())
  const [terminal, setTerminal] = useState<Terminal>({ lines: [] })
  const [messages, setMessages] = useState<Message[]>([])
  const [people, setPeople] = useState<PeopleState>({})
  const [visit, setVisit] = useState(0)
  const reported = useRef('')
  const now = useRef(site)
  useEffect(() => { now.current = site }, [site])
  useEffect(() => {
    const due = (story.messages ?? []).map((m) => window.setTimeout(() => {
      if (verdict('account', now.current) === 'broken') setMessages((had) => [...had, m])
    }, m.after * 1000))
    return () => { for (const t of due) window.clearTimeout(t) }
  }, [])
  useDeskPeople({ on: true, site, found, report: reports[story.exercise?.id ?? story.id ?? ''], reported, people, setPeople, setMessages })
  return (
    <div style={{ position: 'fixed', inset: 0 }}>
      <ServerDesktop key={visit} job="account" brief={story.brief} asks={accountAsks} tried={false} messages={messages} covered={() => {}}
        site={site} change={setSite} typed={setSite} terminal={terminal} show={setTerminal}
        restart={() => { setSite(jobs.account.site()); setTerminal({ lines: [] }); setMessages([]); setPeople({}); reported.current = '' }}
        close={() => setVisit((n) => n + 1)} />
    </div>
  )
}

createRoot(document.getElementById('root')!).render(
  <PrefsProvider>{system === 'Windows' ? <Windows /> : <Linux />}</PrefsProvider>,
)
