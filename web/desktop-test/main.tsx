/**
 * The two desktops on their own, with no 3D rooms, for trying them and testing them.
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
import { useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import LinuxDesktop from '../src/cases/desktop/linux/LinuxDesktop'
import { jobs } from '../src/cases/clinicSite'
import { ServerDesktop } from '../src/cases/ServerDesktop'
import { post, request, type Attempt } from '../src/lib/api'
import { PrefsProvider } from '../src/lib/prefs'
import type { Terminal } from '../src/pages/CaseMachine'

const asked = new URLSearchParams(location.search)
const problem = asked.get('problem') ?? 'inventory-wrong-port'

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
  useEffect(() => { void (starting ??= attemptFor(problem)).then(setAttempt, (e: Error) => setFailed(e.message)) }, [])
  if (failed) return <p role="alert">{failed}</p>
  // Stepping back has nowhere to go here, so it starts the page over.
  return attempt ? <LinuxDesktop attempt={attempt} close={() => location.reload()} /> : <p>Starting the simulated server…</p>
}

function Windows() {
  const [site, setSite] = useState(() => jobs.account.site())
  const [terminal, setTerminal] = useState<Terminal>({ lines: [] })
  return (
    <div style={{ position: 'fixed', inset: 0 }}>
      <ServerDesktop job="account" brief="J. Morgan cannot sign in." asks={['J. Morgan can sign in.']} tried={false} messages={[]} covered={() => {}}
        site={site} change={setSite} typed={setSite} terminal={terminal} show={setTerminal}
        restart={() => { setSite(jobs.account.site()); setTerminal({ lines: [] }) }} close={() => location.reload()} />
    </div>
  )
}

createRoot(document.getElementById('root')!).render(
  <PrefsProvider>{asked.get('os') === 'windows' ? <Windows /> : <Linux />}</PrefsProvider>,
)
