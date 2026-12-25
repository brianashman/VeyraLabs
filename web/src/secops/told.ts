/** The job put into words, from its record: what a person would say happened. No AI is needed for any of it. */
import type { Fact } from '../places/Ending'
import type { Entry, World } from '../world/engine'
import { home } from '../world/remote'

const at = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`
const after = (seconds: number) => seconds < 90 ? `${seconds} seconds` : `${Math.round(seconds / 60)} minutes`

const intruder = (w: World) => w.record.find((e) => e.rule === 'scan')?.text.split(' ')[0] ?? 'a stranger'

/** The turning points only: a run of the same thing is one line with its first and last time. */
export function turningPoints(w: World): Fact[] {
  const facts: Fact[] = []
  const first = (rule: string) => w.record.find((e) => e.rule === rule)
  const add = (e: Entry | undefined, text = e?.text ?? '', tone: Fact['tone'] = e?.harm && e.harm !== 'setback' ? 'harm' : 'sign') => { if (e) facts.push({ at: e.at, text, tone }) }
  for (const e of w.record) if (e.kind === 'you' && !e.to && !facts.some((f) => f.text === e.text)) add(e, e.text, 'you')
  add(first('scan'), `A stranger at ${intruder(w)} found remote desktop answering`)
  const guesses = w.record.filter((e) => e.rule === 'guess')
  if (guesses.length) facts.push({ at: guesses[0].at, to: guesses.length > 1 ? guesses[guesses.length - 1].at : undefined, text: `${w.tally.tries ?? 0} wrong passwords for it.admin from ${intruder(w)}`, tone: 'sign' })
  add(first('thrownOut'), 'Elena Vance was locked out of her own account')
  add(first('breakIn'), 'The stranger got in as it.admin')
  add(first('firstCopy'), 'The records started leaving the server')
  add(first('rename'), 'Files on the server were locked, so staff could not open them')
  add(first('demand'), 'A note on the server asked for payment')
  add(first('wipe'))
  if ((w.tally.copied ?? 0) >= 100) add([...w.record].reverse().find((e) => e.rule === 'copy'), 'All the records had left the building', 'harm')
  // Anything else that did harm, such as somebody who could no longer work.
  const told = ['scan', 'guess', 'thrownOut', 'breakIn', 'firstCopy', 'copy', 'rename', 'demand', 'wipe', 'screens']
  for (const e of w.record) if (e.harm && !told.includes(e.rule ?? '') && !facts.some((f) => f.text === e.text)) add(e, e.from ? `${e.from}: ${e.text}` : e.text)
  return facts.sort((a, b) => a.at - b.at)
}

/** The few lines under the ending's title. */
export function lines(w: World): { ok: boolean; name: string; detail: string }[] {
  const forward = w.site.firewall.forwards.find((f) => f.port === 3389)?.from ?? 'off'
  const say = (ok: boolean, detail: string) => ({ ok, name: detail, detail })
  return [
    forward === 'any' ? say(false, 'Remote desktop was open to the whole internet')
      : forward !== 'off' && forward.includes(home) ? say(true, 'Only the addresses you named could reach remote desktop') : say(true, 'Remote desktop was closed to the internet'),
    ...(w.record.some((e) => e.rule === 'breakIn') ? [say(false, 'A stranger got in to the server')] : [say(true, 'Nobody got in')]),
    ...((w.tally.copied ?? 0) >= 100 ? [say(false, 'All the records were copied')] : w.tally.copied ? [say(false, `${w.tally.copied}% of the records were copied`)] : [say(true, 'No records left the building')]),
  ]
}

export function summary(w: World, held: boolean, next?: string): string[] {
  const forward = w.site.firewall.forwards.find((f) => f.port === 3389)?.from ?? 'off'
  const opened = w.record.some((e) => e.kind === 'you' && /forward 3389 any/i.test(e.text))
  const did = opened ? 'You opened remote desktop to the whole internet.'
    : forward !== 'off' && forward !== 'any' && forward.includes(home) ? 'You let Ibrahim’s home address in.'
      : w.record.some((e) => e.kind === 'you' && !e.to) ? 'You worked at the consoles, and did not open remote desktop to strangers.' : 'You changed nothing.'
  const tries = w.tally.tries ?? 0
  const inside = w.record.find((e) => e.rule === 'breakIn')
  const start = w.record.find((e) => e.rule === 'scan')
  const copied = w.tally.copied ?? 0
  const happened = inside ? `A stranger tried ${tries} passwords, got in after ${after(inside.at - (start?.at ?? 0))}${copied >= 100 ? ' and took the records folder' : copied ? ` and copied ${copied}% of the records` : ''}.`
    : tries ? `A stranger tried ${tries} passwords and did not get in.` : ''
  const guess = w.record.find((e) => e.rule === 'guess')
  const seen = guess ? `The first wrong passwords showed on the video wall at ${at(guess.at)}.` : ''
  return [did, happened, seen, held ? 'Every goal held.' : next?.startsWith('Let in only') ? 'Next time, let in only Ibrahim’s home address.' : next ? `Next time: ${next}` : ''].filter(Boolean)
}
