/** The long shift's screens: the control desk with its console, the manual, a call and the end report. */
import { Button } from '../../components/ui'
import Computer from '../../places/Computer'
import { Desktop, type Program } from '../../screens/Desktop'
import { LogView } from '../../screens/LogView'
import { ROUND } from '../../site/round'
import { FAILED } from '../../site/hall'
import { backup, CALM, clock, dark, handOver, report, type Call, type Kind, type State } from '../../site/night'

const NOTES: Record<Kind, string> = {
  supply: 'Bay 3 of files-02 is dead, spare on the shelf. Bay 4 is fine, we replaced it last month. Don’t worry about B4, it’s always been touchy.',
  overload: 'B4 went because shop-02’s supply is dying, so swap it. Bay 3 of files-02 is dead too, and bay 4 is on its last legs, be quick.',
  label: 'shop-02’s supply is cooked. I stickered a spare for the shop and left it on the store table. Bay 4 of files-02 is fine.',
}

const HELP = 'status · smart 3 · smart 4 · log · backup important · backup all · man <command>'

/** What the console answers, and what a command changes. */
function run(s: State, line: string): { out: string[]; next?: State } {
  const { night, drive } = s
  const words = line.trim().toLowerCase().split(/\s+/)
  if (words[0] === 'status') return { out: [
    `A4 ${s.feed.breakers.A4}, ${night.load}%   B4 ${s.feed.breakers.B4}`,
    `files-02 ${drive.lost ? 'mirror LOST' : drive.rebuilding !== null ? 'rebuilt or rebuilding' : 'degraded: bay 3 failed'}`,
    night.copying ? `backup (${night.copying.what}) ${Math.floor(night.copying.done * 100)}%` : `backups done: ${night.copied.join(', ') || 'none tonight'}`,
  ] }
  if (words[0] === 'smart' && words[1] === '3') return { out: ['bay 3: FAILED, does not answer.'] }
  if (words[0] === 'smart' && words[1] === '4') {
    const moved = Math.round((100 - night.health) * 3)
    return { out: [`bay 4  serial f2-4  in service since 2021`, `reallocated sectors: ${moved}   pending: ${Math.round(moved / 8)}`, night.health === 0 ? 'DOES NOT ANSWER' : moved > 0 ? 'PASSED, but the counts are rising' : 'PASSED'] }
  }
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
  const line = (i: 0 | 1) => trace.map((p, x) => `${(x / Math.max(1, trace.length - 1)) * 300},${130 - Math.min(125, p[i])}`).join(' ')
  return (
    <>
      <svg viewBox="0 0 300 134" role="img" aria-label="Load on A4 and B4" className="w-full bg-black">
        <line x1="0" x2="300" y1="30" y2="30" stroke="#ff6b5f" strokeDasharray="4 3" />
        <text x="4" y="26" fill="#ff6b5f" fontSize="9">100%: trips after a minute and a half</text>
        <polyline points={line(0)} fill="none" stroke="#6fb8ff" strokeWidth="2" />
        <polyline points={line(1)} fill="none" stroke="#efb85f" strokeWidth="2" />
      </svg>
      <p className="text-sm"><b className="text-[#6fb8ff]">A4</b> {trace.at(-1)![0]}% · <b className="text-[#efb85f]">B4</b> {trace.at(-1)![1]}%</p>
    </>
  )
}

/** The computer on the control desk. The player walks there and sits down at it; the room goes on around them. */
export function Desk({ state, change, manual, phone, close, lines, setLines }: { state: State; change: (next: State) => void; manual: () => void; phone: () => void; close: () => void; lines: string[]; setLines: (next: string[]) => void }) {
  const { night } = state
  const send = (line: string) => {
    if (!line.trim()) return
    const made = run(state, line)
    setLines([...lines, `desk> ${line}`, ...made.out].slice(-200))
    if (made.next) change(made.next)
  }
  const programs: Program[] = [
    ...night.ringing ? [{ id: 'phone', title: 'Phone', dark: true, body: <Button onClick={phone}>The phone is ringing. Answer</Button> }] : [],
    { id: 'work', title: 'Console', dark: true, wide: true, body: <Computer book="nightdesk" prompt="desk>" lines={lines} send={send} /> },
    { id: 'log', title: 'Live log', dark: true, body: <LogView columns={[{ name: 'Time' }, { name: 'From', filter: true }, { name: 'Message' }]} rows={night.log.map((l) => [clock(l.t), l.you ? 'you' : 'monitoring', l.text])} /> },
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
    { id: 'notes', title: 'Handover', dark: true, body: (
      <>
        <p className="border-l-3 border-warn pl-3 text-sm italic">Day shift’s note: “{NOTES[night.kind]}”</p>
        <Button variant="secondary" onClick={manual}>Read the manual</Button>
        <Button variant="secondary" onClick={() => change(handOver(state))}>Hand over and end the shift</Button>
      </>
    ) },
  ]
  // Four windows side by side on a laptop screen; each can be moved, resized or filled.
  return (
    <div className="contents [&_.desk-wide]:w-[min(40rem,100%)]! [&_.desk-window]:w-[min(30rem,100%)] [&_.logview-rows]:max-h-36! [&_.term]:h-72!">
      <Desktop name={`Control desk · ${clock(night.t)}`} note={night.t < CALM ? 'A quiet minute to look round' : night.ringing ? 'The phone is ringing' : 'Night desk'} system="ubuntu" programs={programs} close={close} />
    </div>
  )
}

export function Manual({ close }: { close: () => void }) {
  return (
    <>
      <h2 className="font-serif text-xl font-semibold">Night manual · the clocks wait while you read</h2>
      <p className="text-sm"><b>Feeds.</b> Each cage has an A and a B breaker. With one off, the other carries everything. A breaker holds 100%. The file servers hang on the same pair as cage 2.</p>
      <p className="text-sm"><b>A tripped breaker.</b> Find the cause before closing it. Push it fully off, then on. A supply with an amber lamp is faulty: unplug its cord before pulling it.</p>
      <p className="text-sm"><b>Mirrors.</b> {FAILED.server} holds each file twice. A rebuild reads the surviving drive from end to end, and so does a backup. Check a drive with <code>smart</code> before trusting it. Losing power during a rebuild loses the mirror.</p>
      <p className="text-sm"><b>The round.</b> Before handing over, walk the round sheet on the desk. Aim at a panel or a part and use it to read it.</p>
      <p className="text-sm"><b>Honesty.</b> Tell the customer what is true, including what is not fixed yet.</p>
      <Button onClick={close}>Close the manual</Button>
    </>
  )
}

const CALLS: Record<Call, { from: string; says: string; truth: string; gloss: string }> = {
  slow: { from: 'Night contact, the shop', says: '“Pages are crawling and one of our servers says it has no second supply. Is something going on?”', truth: 'One of your two power feeds is down and I am working on it. You are running, without the spare.', gloss: 'Nothing to worry about, just routine work tonight.' },
  status: { from: 'Night contact, the shop', says: '“I saw power come back. Are we fully safe again?”', truth: 'Two servers are. shop-02 is still on one feed until its supply is replaced.', gloss: 'Yes, all sorted.' },
  dark: { from: 'Night contact, the shop', says: '“Our whole site is down! What happened?”', truth: 'Your cage lost power on both feeds. I am restoring it now and will tell you why.', gloss: 'Looks like a problem on your side.' },
}
export function Phone({ call, say }: { call: Call; say: (how: 'truth' | 'gloss') => void }) {
  const c = CALLS[call]
  return (
    <>
      <h2 className="font-serif text-xl font-semibold">{c.from}</h2>
      <p className="text-sm">{c.says}</p>
      {(['truth', 'gloss'] as const).map((how) => <Button key={how} variant="secondary" onClick={() => say(how)}>{c[how]}</Button>)}
    </>
  )
}

export function Report({ state, again, resume, close }: { state: State; again: () => void; resume?: () => void; close: () => void }) {
  const { lines, advice, log } = report(state)
  return (
    <>
      <h2 className="font-serif text-xl font-semibold">{state.night.ended === 'lost' ? 'The files are lost' : 'End of shift'}</h2>
      {lines.map((l) => <p key={l.name} className="text-sm"><b className={l.ok ? 'text-ok' : 'text-warn'}>{l.ok ? 'Good' : 'Not good'}</b> · {l.name}: {l.detail}</p>)}
      {advice.map((a) => <p key={a} className="border-l-3 border-warn pl-3 text-sm">{a}</p>)}
      <ol className="max-h-48 shrink-0 overflow-y-auto border border-line p-3 text-xs">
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
