import { keyName } from '../../places/feel'
import { useState } from 'react'
import { answer, ask, call, clock, departs, PARCELS, PEOPLE, reply, report, report_in, requests, says, type Morning, type Who } from '../../site/morning'
import { unsaved, type Site } from '../../site/model'
import { grade, type Scenario } from '../../site/scenario'
import { lessons } from '../../site/warehouse'
import { Button } from '../../components/ui'
import { Ending, ShiftReport } from '../../places/Ending'
import { TalkScreen } from '../../places/TalkScreen'
import { PhoneCall } from '../../places/PhoneCall'
import { useKept } from '../../places/reports'
import { Told } from '../../places/Told'

/** Against how they started the day: nobody has lost patience before anything has happened. */
const mood = (trust: number, start: number) => trust >= start + 10 ? 'has time for you' : trust > start - 8 ? 'is with you so far' : trust > start - 20 ? 'is losing patience' : 'has had enough'

/** The clock, the lorry and the parcels, and the phone when it rings. */
export function MorningBar({ m, answerPhone, read }: { m: Morning; answerPhone: () => void; read: (message: string) => void }) {
  const unread = m.unread ?? [], newest = unread[unread.length - 1]
  return (
    <div className="flex flex-col items-start gap-2">
      <p className="border border-line bg-surface/90 px-3 py-1.5 font-mono text-sm">
        <strong>{clock(m.t)}</strong> · {m.gone ? 'lorry gone' : `lorry leaves ${clock(departs(m))}`} · labelled {Math.floor(m.labelled)}/{PARCELS} · aboard {Math.floor(m.gone?.loaded ?? m.loaded)}/{PARCELS}
      </p>
      {m.ringing && <Button size="sm" onClick={answerPhone}>{PEOPLE[call(m.ringing).person].name} is calling <kbd>{keyName('p')}</kbd></Button>}
      {newest && <Button size="sm" variant="secondary" className="pointer-events-auto bg-surface" onClick={() => read(newest)}>Message from {PEOPLE[call(newest).person].name.split(' ')[0]}{unread.length > 1 ? ` and ${unread.length - 1} more` : ''}</Button>}
    </div>
  )
}

export function CallSheet({ m, set, close, message }: { m: Morning; set: (next: Morning) => void; close: () => void; message?: string }) {
  // The call being answered stays on the screen after it is over.
  const [id] = useState(message ?? m.ringing)
  const [after, setAfter] = useState('')
  if (!id) return null
  const c = call(id), name = PEOPLE[c.person].name
  return (
    <PhoneCall name={name} note={message ? 'sent you a message' : 'on the phone'} text={after || c.text}>
      {after ? <Button size="sm" variant="secondary" onClick={close}>{message ? 'Put the phone away' : 'Hang up'}</Button>
        : c.playerReplies.map((r, i) => <Button key={r.text} size="sm" variant="secondary" onClick={() => { set(answer(m, i, message)); setAfter(r.followUp) }}>{r.text}</Button>)}
    </PhoneCall>
  )
}

export function PersonSheet({ who, m, net, set, close }: { who: Who; m: Morning; net: Site; set: (next: Morning) => void; close: () => void }) {
  // What they say is taken as you walk up, so it does not change while you read it.
  const [line, setLine] = useState(() => says(m, net, who))
  const [after, setAfter] = useState('')
  const name = PEOPLE[who].name
  return (
    <TalkScreen name={name} note={`${PEOPLE[who].role} · ${mood(m.trust[who], PEOPLE[who].startingTrust)}`} text={after || line?.text || 'Nothing new to tell you just now.'} leave={close}>
      {line && line.replies.map((r, i) => <Button key={r.text} size="sm" variant="secondary" onClick={() => { set(reply(m, line, i)); setAfter(r.followUp); setLine(undefined) }}>{r.text}</Button>)}
      {requests(m, who, net).map((r) => <Button key={r.id} size="sm" variant="ghost" onClick={() => {
        const done = ask(report_in(m, who), net, r.id)
        set(done.morning)
        setAfter(done.answer.replace(/[“”]/g, ''))
        setLine(undefined)
      }}>Ask: {r.label} · {r.minutes} min</Button>)}
    </TalkScreen>
  )
}

/** A line of what was done in the room, from the site's own record. */
function told(e: Site['events'][number], net: Site) {
  const device = net.devices[e.fields?.device ?? '']?.name.toLowerCase()
  return e.kind === 'cable' ? (e.fields?.port === '0' ? `You unplugged the ${device}.` : `You plugged the ${device} into port ${e.fields?.port}.`)
    : ({ 'config-saved': 'You saved the switch configuration.', reload: 'The switch restarted from its saved configuration.', 'port-security': `Port security shut port ${e.fields?.port}: it saw a device it did not know.`,
      'ups-off': 'The battery backup’s output went off.', 'ups-on': 'The battery backup’s output came on.', 'switch-off': 'You switched the switch off.', 'switch-on': 'You switched the switch on.',
      'server-shutdown': 'You shut the server down.', 'server-start': 'You started the server.', 'battery-out': 'You pulled the battery.', 'battery-fitted': 'You fitted the new battery.' } as Record<string, string>)[e.kind]
}

/** The end of a job that has no clock: the same ending and report as a morning. */
export function JobEnd({ job, net, back, again, other }: { job: Scenario; net: Site; back: () => void; again: () => void; other: () => void }) {
  const [open, setOpen] = useState<'ending' | 'report'>('ending')
  const results = grade(job, net), failed = results.filter((r) => !r.ok), full = !failed.length
  const title = full ? 'Job done' : 'Left unfinished'
  const sentence = full ? 'Every check passes.' : `${failed.length} of ${results.length} checks fail. The report says why, and what would have fixed it.`
  const report = {
    title: `${job.title}: ${title.toLowerCase()}`, job: 'Kestrel Freight', results, commands: [], stopped: lessons(failed.map((r) => r.name), !!net.spare), summary: [sentence],
    timeline: net.events.flatMap((e) => told(e, net) ?? []).map((text, i) => ({ at: i, stamp: `${i + 1}.`, text })),
  }
  const kept = useKept(report)
  const actions = <>
    <Button size="sm" variant="secondary" onClick={back}>{full ? 'Back to the room' : 'Keep working'}</Button>
    <Button size="sm" variant="secondary" onClick={again}>Start this job again</Button>
    <Button size="sm" variant="secondary" onClick={other}>Other job</Button>
  </>
  if (open === 'ending') return (
    <Ending wait={0} bad={!full} stamp="The job is over" title={title} sentence={sentence} points={failed.concat(results.filter((r) => r.ok)).slice(0, 3).map((r) => ({ ...r, detail: `${r.name}: ${r.detail}` }))}
      actions={<><Button size="sm" onClick={() => setOpen('report')}>Read the report</Button>{actions}</>} />
  )
  return <ShiftReport {...report} ai={<Told id={kept} />} close={back} actions={actions} />
}

/** The morning's end: what happened first, then the report if it is wanted. */
export function MorningEnd({ m, net, again, other }: { m: Morning; net: Site; again: () => void; other: () => void }) {
  const [open, setOpen] = useState<'ending' | 'report' | 'room'>('ending')
  const r = report(m, net), full = r.lines[0].ok
  const lorry = m.gone ? `The lorry left at ${clock(m.gone.at)} with ${m.gone.loaded} of ${PARCELS} parcels.` : 'The lorry was still at the door.'
  const next = m.guessed ? 'Next time, trace each lead before you move it, so you know what is at the other end.' : m.wrongPulls ? 'Next time, leave the leads that are working where they are.'
    : m.broken || m.promise ? 'Next time, only give a time you can keep, and go back to say how it went.' : unsaved(net) ? 'Next time, save the switch configuration before you leave.'
    : !full ? 'Next time, get the label printer and the scanners working before the rest.' : ''
  const told = {
    title: r.ending.title, job: 'Kestrel Freight', results: r.lines, said: r.people.map((p) => `${p.name}: ${p.says}`), commands: [],
    stopped: [...lessons(r.lines.filter((l) => !l.ok).map((l) => l.name), !!net.spare), ...r.after],
    summary: [m.moves ? `You moved ${m.moves} lead${m.moves > 1 ? 's' : ''}${m.guessed ? `, ${m.guessed} without knowing where ${m.guessed > 1 ? 'they' : 'it'} ran` : ''}.` : 'You moved no leads.', lorry, `It started like this: ${r.log[0].text}`, next].filter(Boolean),
    timeline: r.log.map((e) => ({ at: e.t, stamp: clock(e.t), text: e.text, tone: e.you ? 'you' as const : undefined })),
  }
  const kept = useKept(told)
  const actions = <>
    <Button size="sm" variant="secondary" onClick={again}>Play this morning again</Button>
    <Button size="sm" variant="secondary" onClick={other}>Other job</Button>
  </>
  if (open === 'room') return <Button size="sm" className="absolute bottom-12 right-4" onClick={() => setOpen('report')}>Open the report</Button>
  if (open === 'ending') return (
    <Ending wait={3000} bad={!full} stamp="The morning is over" title={r.ending.title} sentence={r.ending.text}
      points={r.lines.filter((l) => !l.ok).concat(r.lines.filter((l) => l.ok)).slice(0, 3).map((l) => ({ ...l, detail: `${l.name}: ${l.detail}` }))}
      actions={<><Button size="sm" onClick={() => setOpen('report')}>Read the report</Button>{actions}</>} />
  )
  return <ShiftReport {...told} ai={<Told id={kept} />} close={() => setOpen('room')} actions={actions} />
}
