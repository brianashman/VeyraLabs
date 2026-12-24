import { useState } from 'react'
import { answer, ask, call, clock, departs, PARCELS, PEOPLE, reply, report, report_in, requests, says, type Morning, type Who } from '../../site/morning'
import type { Site } from '../../site/model'
import { Button } from '../../components/ui'

const sheet = 'absolute top-1/2 left-1/2 flex max-h-[85%] w-[min(36rem,92%)] -translate-x-1/2 -translate-y-1/2 flex-col gap-3 overflow-y-auto border border-line bg-surface p-5'
const mood = (trust: number) => trust >= 70 ? 'has time for you' : trust >= 50 ? 'is with you so far' : trust >= 35 ? 'is losing patience' : 'has had enough'

/** The clock, the lorry and the parcels, and the phone when it rings. */
export function MorningBar({ m, answerPhone }: { m: Morning; answerPhone: () => void }) {
  return (
    <div className="absolute top-4 left-1/2 flex -translate-x-1/2 flex-col items-center gap-2">
      <p className="border border-line bg-surface/90 px-3 py-1.5 font-mono text-sm whitespace-nowrap">
        <strong>{clock(m.t)}</strong> · {m.gone ? 'lorry gone' : `lorry leaves ${clock(departs(m))}`} · labelled {Math.floor(m.labelled)}/{PARCELS} · aboard {Math.floor(m.gone?.loaded ?? m.loaded)}/{PARCELS}
      </p>
      {m.ringing && <Button size="sm" onClick={answerPhone}>{PEOPLE[call(m.ringing).person].name} is calling <kbd>C</kbd></Button>}
    </div>
  )
}

export function CallSheet({ m, set, close }: { m: Morning; set: (next: Morning) => void; close: () => void }) {
  // The call being answered stays on the screen after it is over.
  const [id] = useState(m.ringing)
  const [after, setAfter] = useState('')
  if (!id) return null
  const c = call(id), name = PEOPLE[c.person].name
  return (
    <section aria-label={`Call from ${name}`} className={sheet}>
      <h2 className="font-serif text-xl font-semibold">{name}, on the phone</h2>
      <p>“{c.text}”</p>
      {after ? <><p className="text-muted">“{after}”</p><div><Button onClick={close}>Hang up</Button></div></>
        : c.playerReplies.map((r, i) => <Button key={r.text} variant="secondary" onClick={() => { set(answer(m, i)); setAfter(r.followUp) }}>{r.text}</Button>)}
    </section>
  )
}

export function PersonSheet({ who, m, net, set, close }: { who: Who; m: Morning; net: Site; set: (next: Morning) => void; close: () => void }) {
  // What they say is taken as you walk up, so it does not change while you read it.
  const [line, setLine] = useState(() => says(m, net, who))
  const [after, setAfter] = useState('')
  const name = PEOPLE[who].name
  return (
    <section aria-label={name} className={sheet}>
      <h2 className="font-serif text-xl font-semibold">{name}</h2>
      <p className="text-sm text-muted">{PEOPLE[who].role} · {mood(m.trust[who])}</p>
      {line ? <p>“{line.text}”</p> : <p className="text-muted">Nothing new to tell you just now.</p>}
      {line && line.replies.map((r, i) => <Button key={r.text} variant="secondary" onClick={() => { set(reply(m, line, i)); setAfter(r.followUp); setLine(undefined) }}>{r.text}</Button>)}
      {after && <p role="status">“{after}”</p>}
      {requests(m, who).length > 0 && (
        <div className="flex flex-col gap-2 border-t border-line pt-3">
          <p className="text-sm font-semibold">Ask for something (it takes time)</p>
          {requests(m, who).map((r) => <Button key={r.id} variant="secondary" onClick={() => {
            const done = ask(report_in(m, who), net, r.id)
            set(done.morning)
            setAfter(done.answer.replace(/[“”]/g, ''))
            setLine(undefined)
          }}>{r.label} · {r.minutes} min</Button>)}
        </div>
      )}
      <div><Button onClick={close}>Back</Button></div>
    </section>
  )
}

export function ReportSheet({ m, net, again, other }: { m: Morning; net: Site; again: () => void; other: () => void }) {
  const r = report(m, net)
  return (
    <section aria-label="How the morning went" className={sheet}>
      <h2 className="font-serif text-xl font-semibold">{r.ending.title}</h2>
      <p>{r.ending.text}</p>
      <ul className="flex flex-col gap-1 border-t border-line pt-3 text-sm">
        {r.lines.map((l) => <li key={l.name} className={l.ok ? 'text-good' : 'text-warn'}><strong>{l.ok ? 'Yes' : 'No'}</strong> · {l.name}: {l.detail}</li>)}
      </ul>
      {r.after.map((line) => <p key={line} className="text-sm">{line}</p>)}
      <ul className="flex flex-col gap-1 border-t border-line pt-3 text-sm">
        {r.people.map((p) => <li key={p.name}><strong>{p.name}:</strong> {p.says}</li>)}
      </ul>
      <details className="text-sm text-muted"><summary>What happened, in order</summary>
        <ul className="mt-2 flex flex-col gap-1">{r.log.map((e, i) => <li key={i} className={e.you ? 'text-ink' : ''}>{clock(e.t)} {e.text}</li>)}</ul>
      </details>
      <div className="flex gap-2"><Button onClick={again}>Play this morning again</Button><Button variant="secondary" onClick={other}>Other job</Button></div>
    </section>
  )
}
