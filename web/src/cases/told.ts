/** A clinic job put into words from what happened in it, for its ending and report. No AI is needed. */
import type { Fact, Result } from '../places/Ending'
import type { Site } from '../site/model'
import { jobs, type JobId } from './clinicSite'
import type { Step } from './powershell'

/** What is noted while a job runs. `held` is the checks that passed at the last look. */
export type Log = { since: number; facts: Fact[]; held: string[]; ended?: boolean; steps?: (Step & { typed: boolean })[] }

/** Every change made, the way it was made first and the other way after it. */
export const bothWays = (log: Log) => (log.steps ?? []).map((s) => s.typed ? `${s.command}   (by hand: ${s.click})` : `${s.click}   (typed: ${s.command})`)

const otherWays: Record<JobId, string> = {
  share: 'Other good ways: take Project Team off the share and add it again with Change. Full control for Project Team also saves, but lets the team change permissions, which they do not need.',
  account: 'Other good ways: the three repairs work in any order, in the windows or in PowerShell.',
  starter: 'Other good ways: any strong temporary password, typed or picked, and the account can be made before or after the laptop is set up.',
}

export const newLog = (job: JobId | undefined, site: Site | undefined): Log =>
  ({ since: Date.now(), facts: [], held: job && site ? jobs[job].tasks.filter((t) => t.check(site).ok).map((t) => t.name) : [] })

export function note(log: Log, text: string, tone: Fact['tone'] = 'sign'): Log {
  if (log.facts.some((f) => f.text === text && f.tone === tone)) return log
  return { ...log, facts: [...log.facts, { at: Math.round((Date.now() - log.since) / 1000), text, tone }] }
}

/** Notes which checks a change made true, and which it broke. */
export function changed(log: Log, job: JobId, site: Site): Log {
  const held = jobs[job].tasks.filter((t) => t.check(site).ok).map((t) => t.name)
  let next = log
  for (const name of held) if (!log.held.includes(name)) next = note(next, `Check passed: ${name}`, 'sign')
  for (const task of jobs[job].tasks) if (log.held.includes(task.name) && !held.includes(task.name)) next = note(next, `No longer true: ${task.name}`, 'harm')
  return held.join() === log.held.join() ? log : { ...next, held }
}

export const results = (job: JobId | undefined, site: Site | undefined, theory: string[]): Result[] => job && site
  ? jobs[job].tasks.map((t) => ({ name: t.name, ...t.check(site) }))
  : theory.map((name) => ({ ok: true, name, detail: '' }))

export function summary(log: Log, clues: number, of: number, job?: JobId): string[] {
  const broke = log.facts.find((f) => f.tone === 'harm')
  const took = Math.max(1, Math.round((log.facts[log.facts.length - 1]?.at ?? 0) / 60))
  return [
    clues ? `You read ${clues} of the ${of} clues.` : 'You went straight to the computers without reading anything in the room.',
    `The job was done in about ${took} minute${took > 1 ? 's' : ''}, and nothing was opened up that should not be.`,
    broke ? `On the way, something that had worked stopped working for a while: “${broke.text.replace('No longer true: ', '')}”.` : 'Nothing that already worked was broken on the way.',
    broke ? 'Next time, change one thing and check it before the next.' : clues < 2 ? 'Next time, ask the people first: they know what changed.' : '',
    job ? otherWays[job] : '',
  ].filter(Boolean)
}
