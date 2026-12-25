/** What the machine's windows share: asking before a command, saying how it went, and showing which command it was. */
import { useState, type ReactNode } from 'react'
import { Dialog } from '../../../screens/os/kit'
import { run, useMachine, type Machine } from './machine'
import './apps.css'

type Question = { title: string; text: string; button: string; command: string }

/**
 * The buttons of a window run real commands. `act` runs one at once, `ask` asks first. The last command is shown, so
 * the learner sees what a button does, and what the machine said when it failed.
 */
export function useCommands(attempt: string) {
  const [question, setQuestion] = useState<Question>()
  const [last, setLast] = useState<{ command: string; error?: string }>()
  const [busy, setBusy] = useState(false)
  const act = async (command: string) => {
    setBusy(true)
    const ran = await run(attempt, command)
    setBusy(false)
    setLast({ command, error: ran.code ? ran.error.trim() || ran.output.trim() || 'That did not work.' : undefined })
  }
  const footer: ReactNode = (
    <>
      {last?.error && <p role="alert" className="os-warn">{last.error}</p>}
      <p className="os-status" role="status">{busy ? 'Working…' : last ? <>Ran: <code>{last.command}</code></> : 'Buttons here run the same commands as the terminal.'}</p>
      {question && (
        <Dialog title={question.title} cancel={() => setQuestion(undefined)}>
          <p>{question.text}</p>
          <p><code>{question.command}</code></p>
          <footer>
            <button type="button" onClick={() => setQuestion(undefined)}>Cancel</button>
            <button type="submit" className="os-primary" onClick={() => { const { command } = question; setQuestion(undefined); void act(command) }}>{question.button}</button>
          </footer>
        </Dialog>
      )}
    </>
  )
  return { act, ask: setQuestion, busy, footer, last }
}

/** A window's contents once the machine has been read. */
export function OnMachine({ attempt, children }: { attempt: string; children: (machine: Machine) => ReactNode }) {
  const { machine, problem } = useMachine(attempt)
  if (!machine) return <p role={problem ? 'alert' : undefined}>{problem ?? 'Reading the machine…'}</p>
  return (
    <div className="lx-app">
      {problem && <p role="alert" className="os-warn">{problem}</p>}
      {children(machine)}
    </div>
  )
}

export function Tabs<T extends string>({ tabs, at, go }: { tabs: readonly T[]; at: T; go: (tab: T) => void }) {
  return (
    <div className="os-toolbar lx-tabs" role="group" aria-label="Views">
      {tabs.map((tab) => <button key={tab} type="button" aria-pressed={tab === at} onClick={() => go(tab)}>{tab}</button>)}
    </div>
  )
}

export function Meter({ label, part, text }: { label: string; part: number; text: string }) {
  return (
    <div className="lx-meter">
      <span>{label}</span><span>{text}</span>
      <progress value={Math.min(1, part)} aria-label={`${label}: ${text}`} />
    </div>
  )
}
