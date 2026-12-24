import type { Attempt } from './api'

export type Option = { id: string; text: string }
export type Question = { id: string; prompt: string; type: string; options: Option[]; hints: string[]; hintCount: number }
export type Case = {
  briefing: string; organization: string; domain: string; timeZone: string; windowStart: string; days: number
  records: number; sources: string[]; hosts: string[]; questions: Question[]; stages: Option[]
  /** The alert the request is about, when it is about one. */
  alert?: { title: string; host: string; time: string; records: string[]; offset: number } | null
}
export type LogEvent = { id: string; time: string; source: string; host: string; eventId: number; summary: string; fields: { name: string; value: string }[] }
export type LogPage = { total: number; events: LogEvent[]; fields: string[]; groups: { value: string; count: number }[]; distinct: number }
export type QuestionResult = { id: string; prompt: string; correct: boolean; given: string; answer: string; explanation: string; evidence: LogEvent[] }
export type InvestigationSummary = {
  id: string; title: string; teaser: string; difficulty: number; estimatedMinutes: number
  attempts: number; solved: boolean; bestScore: number | null; openAttemptId: string | null; skills: string[]
}
export type InvestigationList = { available: boolean; investigations: InvestigationSummary[] }
export type { Attempt }

export const stamp = (time: string) => time.slice(5, 19).replace('T', ' ')
