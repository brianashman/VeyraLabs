import type { LogEvent } from './investigation'
import type { Prefs } from './prefs'

export type Verdict = '' | 'escalate' | 'close'
export type Decision = { verdict: Verdict; note: string }
export type Alert = {
  id: string; caseId: string; title: string; looks: string; severity: string; host: string; time: string; summary: string
  search: { eventId: number | null; text: string } | null; records: number; verdict: Verdict; note: string
  hints: string[]; hintCount: number
}
export type PinView = { pin: { record: string; note: string }; event: LogEvent }
export type CaseSheet = {
  id: string; organization: string; domain: string; timeZone: string; windowStart: string; days: number; records: number
  sources: string[]; hosts: string[]; timeline: PinView[]; address: string; account: string; host: string
}
export type Shift = { alerts: Alert[]; cases: CaseSheet[]; guidance: boolean; story: string }
export type ShiftOptions = {
  companies: number; mix: Prefs['socMix']; hardest: Prefs['socHardest']; maxAlerts: number; hints: boolean; guidance: boolean; skip: string[]
}
export const optionsOf = (p: Prefs): ShiftOptions => ({
  companies: p.socCompanies, mix: p.socMix, hardest: p.socHardest, maxAlerts: p.socAlerts, hints: p.socHints, guidance: p.socGuidance,
  skip: p.socSkip.split(' ').filter(Boolean),
})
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
