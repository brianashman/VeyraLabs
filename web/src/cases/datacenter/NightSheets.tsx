/** The long shift's screens: the control desk, the manual, the phones, the notes and the end report. */
import { Help } from '../../places/Help'
import { useState } from 'react'
import { Button } from '../../components/ui'
import Computer from '../../places/Computer'
import { Desktop, type Program } from '../../screens/Desktop'
import { LogView } from '../../screens/LogView'
import { ROUND } from '../../site/round'
import { FAILED } from '../../site/hall'
import { backup, CALM, chatter, claim, CLAIMS, clock, dark, ERRANDS, EXPORT, handOver, LIMIT, pause, report, send as errand, update, wake, type Errand, type Kind, type State } from '../../site/night'
import { CALLS, MANUAL } from '../../site/night-texts'
import type { Paper } from '../../site/night-notes'

const NOTES: Record<Kind, string> = {
  supply: 'Bay 3 of files-02 is dead, spare on the shelf. Bay 4 is fine, we replaced it last month. Don’t worry about B4, it’s always been touchy.',
  overload: 'B4 went because shop-02’s supply is dying, so swap it. Bay 3 of files-02 is dead too, and bay 4 is on its last legs, be quick.',
  label: 'shop-02’s supply is cooked. I stickered a spare for the shop and left it on the store table. Bay 4 of files-02 is fine.',
}

/** Where to look, what to look for, then what to do. */
const HINTS = [
  "Where to look: the day shift’s note, then the desk console. Type: status   It shows which breaker is off and which drive failed.",
  "Type: smart 4   and: smart 3   Look for bad sectors on the drive that is still working. It may be weak, whatever the note says.",
  "Copy the folders that matter before anything that works the weak drive hard. Type: backup important",
  "Before switching breaker B4 back on, find why it tripped. Look in cage 2 for a power supply with an amber lamp, or anything extra plugged into feed B. Remove it, then switch B4 on once.",
  "When the shop calls, say what is broken and give a time you can keep.",
  "Then replace the failed drive in files-02, fill in the round sheet by reading each meter yourself, and hand over.",
]
const HELP = 'status · smart 3 · smart 4 · log · jobs · backup important · backup all · man <command>'

/** What the console answers, and what a command changes. */
function run(s: State, line: string): { out: string[]; next?: State } {
  const { night, drive } = s
  const words = line.trim().toLowerCase().split(/\s+/)
  if (words[0] === 'status') return { out: [
    `A4 ${s.feed.breakers.A4}, ${night.load.toFixed(1)} A of 16   B4 ${s.feed.breakers.B4}`,
    `files-02 ${drive.lost ? 'mirror LOST' : drive.rebuilding !== null ? 'rebuilt or rebuilding' : 'degraded: bay 3 failed'}`,
    night.copying ? `backup (${night.copying.what}) ${Math.floor(night.copying.done * 100)}%` : `backups done: ${night.copied.join(', ') || 'none tonight'}`,
  ] }
  if (words[0] === 'smart' && words[1] === '3') return { out: ['bay 3: FAILED, does not answer.'] }
  if (words[0] === 'smart' && words[1] === '4') {
    const moved = Math.round((100 - night.health) * 3)
    return { out: [`bay 4  serial f2-4  in service since 2021`, `reallocated sectors: ${moved}   pending: ${Math.round(moved / 8)}`, night.health === 0 ? 'DOES NOT ANSWER' : moved > 0 ? 'PASSED, but the counts are rising' : 'PASSED'] }
  }
  if (words[0] === 'jobs') return { out: ['bkp-nas-01 job log for files-02', 'Wed 04:00  nightly backup   completed', 'Thu 00:05  nightly backup   ABORTED at 18%: stale lock file', ...night.copied.map((c) => `tonight    ${c === 'all' ? 'full copy' : 'important folders'}   completed`)] }
  if (words[0] === 'log') return { out: night.log.filter((l) => !l.you).slice(-6).map((l) => `${clock(l.t)}  ${l.text}`) }
  if (words[0] === 'backup' && (words[1] === 'important' || words[1] === 'all')) {
    const next = backup(s, words[1])
    return next === s ? { out: [dark(s.feed) ? 'files-02 does not answer.' : night.copying ? 'A backup is already running.' : 'Nothing left to read.'] }
      : { out: [`Copying ${words[1] === 'all' ? 'everything (about two and a half minutes of reading)' : 'the important folders (half a minute)'} off files-02.`], next }
  }
  return { out: [words[0] === 'help' ? HELP : `Unknown command. ${HELP}`] }
}

/** The log and load screens of the desk computer. */
function Load({ trace }: { trace: [number, number][] }) {
  const line = (i: 0 | 1) => trace.map((p, x) => `${(x / Math.max(1, trace.length - 1)) * 300},${130 - p[i] * 8}`).join(' ')
  return (
    <>
      <svg viewBox="0 0 300 134" role="img" aria-label="Load on A4 and B4" className="w-full bg-black">
        <line x1="0" x2="300" y1={130 - LIMIT * 8} y2={130 - LIMIT * 8} stroke="#ff6b5f" strokeDasharray="4 3" />
        <text x="4" y={126 - LIMIT * 8} fill="#ff6b5f" fontSize="9">{LIMIT} A: held above this, a warm breaker trips</text>
        <polyline points={line(0)} fill="none" stroke="#6fb8ff" strokeWidth="2" />
        <polyline points={line(1)} fill="none" stroke="#efb85f" strokeWidth="2" />
      </svg>
      <p className="text-sm"><b className="text-[#6fb8ff]">A4</b> {trace.at(-1)![0].toFixed(1)} A · <b className="text-[#efb85f]">B4</b> {trace.at(-1)![1].toFixed(1)} A · rated 16 A</p>
    </>
  )
}

/** Who can be rung or radioed, and for what. The same list at the desk and on the work phone. */
export function Dial({ state, change }: { state: State; change: (next: State) => void }) {
  const { night } = state
  return (
    <>
      <p className="text-sm font-semibold">Maren, at the shop</p>
      <Button variant="secondary" onClick={() => change(update(state))}>Ring with an update</Button>
      <Button variant="secondary" disabled={night.paused || night.t >= EXPORT} onClick={() => change(pause(state))}>
        {night.paused ? 'Export held' : night.t >= EXPORT ? 'The export has started' : `Ask them to hold the ${clock(EXPORT)} export`}
      </Button>
      <p className="text-sm font-semibold">Tove, on call · one wake-up call</p>
      <Button variant="secondary" disabled={night.woken} onClick={() => change(wake(state))}>{night.woken ? 'You have used it' : 'Wake Tove'}</Button>
      <p className="text-sm font-semibold">Oskar, on the radio · the door is unwatched while he looks</p>
      {(Object.keys(ERRANDS) as Errand[]).map((e) => (
        <Button key={e} variant="secondary" disabled={!!night.guard || night.errands.includes(e)} onClick={() => change(errand(state, e))}>{ERRANDS[e]}</Button>
      ))}
      <p className="text-xs text-muted" role="status">{night.guard ? 'Oskar is on his way.' : night.log.filter((l) => /^(Oskar, on the radio|Tove, woken|Maren:)/.test(l.text)).at(-1)?.text}</p>
    </>
  )
}

/** The computer on the control desk. The player walks there and sits down at it; the room goes on around them. */
export function Desk({ state, change, manual, close, lines, setLines }: { state: State; change: (next: State) => void; manual: () => void; close: () => void; lines: string[]; setLines: (next: string[]) => void }) {
  const { night } = state
  const send = (line: string) => {
    if (!line.trim()) return
    const made = run(state, line)
    setLines([...lines, `desk> ${line}`, ...made.out].slice(-200))
    if (made.next) change(made.next)
  }
  const programs: Program[] = [
    { id: 'work', title: 'Console', dark: true, wide: true, body: <Computer book="nightdesk" prompt="desk>" lines={lines} send={send} /> },
    { id: 'log', title: 'Live log', dark: true, body: <LogView columns={[{ name: 'Time' }, { name: 'From', filter: true }, { name: 'Message' }]} rows={[...night.log.map((l) => ({ t: l.t, from: l.you ? 'you' : 'desk', text: l.text })), ...chatter(state).map((l) => ({ t: l.t, from: l.source, text: l.text }))].sort((a, b) => a.t - b.t).map((l) => [clock(l.t), l.from, l.text])} /> },
    { id: 'load', title: 'Cage 2 load', dark: true, body: <Load trace={night.trace} /> },
    { id: 'round', title: 'Round sheet', dark: true, body: (
      <>
        <p className="text-sm">Read each one where it is, with your own eyes, and write it here.</p>
        {ROUND.map((r) => (
          <label key={r.id} className="flex flex-col gap-1 text-sm">{r.ask} <span className="text-muted">({r.where})</span>
            <input value={night.round[r.id] ?? ''} onChange={(e) => change({ ...state, night: { ...night, round: { ...night.round, [r.id]: e.target.value } } })} className="border border-line bg-surface px-2 py-1" />
          </label>
        ))}
      </>
    ) },
    { id: 'calls', title: 'Phone and radio', dark: true, body: <Dial state={state} change={change} /> },
    { id: 'notes', title: 'Handover', dark: true, body: (
      <>
        <p className="border-l-3 border-warn pl-3 text-sm italic">Day shift’s note: “{NOTES[night.kind]}”</p>
        <Help hints={HINTS} text={HINTS.join(' ')} />
        <p className="text-sm">What the next shift should know. Tick only what you are sure of.</p>
        {CLAIMS.map((c) => (
          <label key={c.id} className="flex items-start gap-2 text-sm"><input type="checkbox" checked={night.handover.includes(c.id)} onChange={() => change(claim(state, c.id))} />{c.text}</label>
        ))}
        <Button variant="secondary" onClick={manual}>Read the manual</Button>
        <Button variant="secondary" onClick={() => change(handOver(state))}>Hand over and end the shift</Button>
      </>
    ) },
  ]
  // Four windows side by side on a laptop screen; each can be moved, resized or filled.
  return (
    <div className="contents [&_.desk-wide]:w-[min(40rem,100%)]! [&_.desk-window]:w-[min(30rem,100%)] [&_.logview-rows]:max-h-36! [&_.term]:h-72!">
      <Desktop name={`Control desk · ${clock(night.t)}`} note={night.t < CALM ? 'A quiet minute to look round' : night.ringing ? 'The desk phone is ringing: step back and pick it up' : 'Night desk'} system="ubuntu" programs={programs} close={close} />
    </div>
  )
}

export function Manual({ close }: { close: () => void }) {
  const [page, setPage] = useState(0)
  return (
    <>
      <h2 className="font-serif text-xl font-semibold">Night manual · the clocks wait while you read</h2>
      <div className="flex flex-wrap gap-1">
        {MANUAL.map((m, i) => <Button key={m.title} size="sm" variant={i === page ? 'primary' : 'secondary'} onClick={() => setPage(i)}>{m.title}</Button>)}
      </div>
      <p className="text-sm">{MANUAL[page].body}</p>
      <p className="text-sm text-muted">Tonight: files-02 is {FAILED.server}; the file servers hang on the same breakers as cage 2.</p>
      <Button onClick={close}>Close the manual</Button>
    </>
  )
}

export function Note({ paper, close }: { paper: Paper; close: () => void }) {
  return (
    <>
      <h2 className="font-serif text-xl font-semibold">{paper.name[0].toUpperCase() + paper.name.slice(1)}</h2>
      {paper.pages.map((p) => <p key={p} className="border-l-3 border-line pl-3 text-sm">{p}</p>)}
      <Button onClick={close}>Put it back</Button>
    </>
  )
}

export function Phone({ call, say }: { call: string; say: (which: number) => void }) {
  const c = CALLS[call]
  return (
    <>
      <h2 className="font-serif text-xl font-semibold">{c.from}</h2>
      <p className="text-sm">“{c.says}”</p>
      {c.replies.map((r, i) => <Button key={r.say} variant="secondary" onClick={() => say(i)}>{r.say}</Button>)}
    </>
  )
}

export function Report({ state, again, resume, close }: { state: State; again: () => void; resume?: () => void; close: () => void }) {
  const { ending, lines, next, people, hints, log } = report(state)
  return (
    <>
      <h2 className="font-serif text-xl font-semibold">{ending.title}</h2>
      <p className="text-sm">{ending.text}</p>
      {lines.map((l) => <p key={l.name} className="text-sm"><b className={l.ok ? 'text-ok' : 'text-warn'}>{l.ok ? 'Good' : 'Not good'}</b> · {l.name}: {l.detail}</p>)}
      <h3 className="font-serif font-semibold">What people make of it</h3>
      {people.map((p) => <p key={p.name} className="text-sm"><b>{p.name}</b> {p.says}</p>)}
      <h3 className="font-serif font-semibold">What the next shift will know</h3>
      {next.length ? next.map((n) => <p key={n.text} className="text-sm"><b className={n.ok ? 'text-ok' : 'text-warn'}>{n.text}</b> {n.after}</p>) : <p className="text-sm text-warn">Nothing. You left no handover.</p>}
      {hints.map((a) => <p key={a} className="border-l-3 border-warn pl-3 text-sm">{a}</p>)}
      <ol className="max-h-40 shrink-0 overflow-y-auto border border-line p-3 text-xs">
        {log.map((l, i) => <li key={i} className={l.you ? 'font-semibold' : 'text-muted'}>{clock(l.t)} · {l.text}</li>)}
      </ol>
      <div className="flex flex-wrap gap-2">
        {resume && <Button onClick={resume}>Go back to the last calm moment</Button>}
        <Button variant="secondary" onClick={again}>Start the shift again</Button>
        <Button variant="secondary" onClick={close}>Leave the shift</Button>
      </div>
    </>
  )
}
