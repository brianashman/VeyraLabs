import type { LogEvent } from './investigation'

export type Verdict = '' | 'escalate' | 'close'
export type Decision = { verdict: Verdict; note: string }
export type Alert = {
  id: string; caseId: string; title: string; looks: string; severity: string; host: string; time: string; summary: string
  search: { eventId: number | null; text: string }; records: number; verdict: Verdict; note: string
}
export type PinView = { pin: { record: string; note: string }; event: LogEvent }
export type CaseSheet = {
  id: string; organization: string; domain: string; timeZone: string; windowStart: string; days: number; records: number
  sources: string[]; hosts: string[]; timeline: PinView[]; address: string; account: string; host: string
}
export type Shift = { alerts: Alert[]; cases: CaseSheet[] }
export type SocOverview = {
  available: boolean; difficulty: number; estimatedMinutes: number; skills: string[]; completed: number
  bestScore: number | null; openAttemptId: string | null
}

/** What the learner has done on a shift, as it is held on the page. */
export type Sheet = { timeline: PinView[]; address: string; account: string; host: string }
export type Work = { decisions: Record<string, Decision>; sheets: Record<string, Sheet> }

export const workOf = (shift: Shift): Work => ({
  decisions: Object.fromEntries(shift.alerts.map((a) => [a.id, { verdict: a.verdict, note: a.note }])),
  sheets: Object.fromEntries(shift.cases.map((c) => [c.id, { timeline: c.timeline, address: c.address, account: c.account, host: c.host }])),
})

/** The shape the server saves: pins by record, without the records themselves. */
export const saved = (work: Work) => ({
  decisions: work.decisions,
  work: Object.fromEntries(Object.entries(work.sheets).map(([id, s]) => [id, { ...s, timeline: s.timeline.map((p) => p.pin) }])),
})
