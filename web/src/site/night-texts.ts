/**
 * Which of the written words (night-texts.json) the shift uses, and how they are matched to tonight's variation.
 * To change what somebody says, change the JSON. To use another call, add its number to USED and ring it in night.ts.
 */
import texts from './night-texts.json' with { type: 'json' }
import type { State } from './night'

export type Who = 'customer' | 'oncall' | 'security' | 'dayshift'
export type Reply = { say: string; honest: boolean; trust: number; back: string; promises: number }
export type Call = { who: Who; from: string; says: string; replies: Reply[] }

const WHO: Record<string, Who> = { p_customer: 'customer', p_oncall: 'oncall', p_security: 'security', p_dayshift: 'dayshift' }
const FROM: Record<Who, string> = { customer: 'Maren Solberg, the shop', oncall: 'Tove Reyes, on call', security: 'Oskar Lind, security', dayshift: 'Samira Patel, day shift' }
const USED = ['c_02', 'c_03', 'c_05', 'c_07', 'c_10', 'c_13', 'c_17', 'c_19', 'c_22', 'c_25', 'c_29', 'c_31', 'c_34', 'c_38', 'c_40', 'c_43', 'c_46']

export const CALLS: Record<string, Call> = Object.fromEntries(texts.calls.filter((c) => USED.includes(c.id)).map((c) => [c.id, {
  who: WHO[c.person], from: FROM[WHO[c.person]], says: c.text,
  replies: c.playerReplies.map((r) => ({ say: r.text, honest: r.honest, trust: r.trustChange, back: r.followUp, promises: /ten minutes/i.test(r.text) ? 600 : /five minutes|call back|update you/i.test(r.text) ? 300 : 0 })),
}]))

export const MANUAL = texts.manual.map((m) => ({ title: m.title, body: m.body }))
export const REPORTS: Record<string, { title: string; text: string }> = Object.fromEntries(texts.reports.map((r) => [r.id, { title: r.title, text: r.text }]))

/** Log lines that belong to something that has happened, keyed by the kind of moment. */
export function logs(s: State): { t: number; source: string; text: string }[] {
  const { night } = s
  const at = (start: string) => night.log.find((l) => l.text.startsWith(start))?.t
  const moments: [string, number | undefined][] = [
    ['shiftStart', 0], ['oneFeedOnly', at('Monitoring')], ['pagesSlow', night.load > 12 ? at('The sales export') : undefined],
    ['driveClicking', at('files-02 bay 4 is clicking')], ['backupRunning', at('You started a backup of everything')], ['rebuildStarted', at('You put a new drive')],
    ['wrongBreaker', at('You switched B3') ?? at('You switched A3')], ['breakerTrippedAgain', at('B4 tripped again')], ['cageDark', at('Cage 2 and the file')],
    ['powerRestored', at('Power is back')], ['dataLost', s.drive.lost ? night.t : undefined],
  ]
  // On the overload night nothing is wrong with shop-02 or bay 4, so no line may say there is.
  const lies = night.kind === 'overload' ? /bay 4|sdd|PSU-B AC|fan tachometer|cord isolated/ : /$^/
  const out: { t: number; source: string; text: string }[] = []
  let quiet = 0
  for (const line of texts.logs) {
    if (lies.test(line.text)) continue
    if (line.when === 'background') {
      const t = 20 + quiet++ * 47
      if (t <= night.t) out.push({ t, source: line.source, text: line.text })
    } else {
      const moment = moments.find(([name]) => name === line.when)?.[1]
      if (moment !== undefined) out.push({ t: moment, source: line.source, text: line.text })
    }
  }
  return out
}
