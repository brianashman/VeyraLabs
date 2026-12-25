export type LessonSummary = {
  id: string; title: string; skill: string; difficulty: number; minutes: number; summary: string
  completed: boolean; tried: boolean; practice: string[]
}
export type LessonList = { lessons: LessonSummary[]; next: { id: string; title: string; reason: string } | null }
export type WalkStep = { command: string; output: string; note: string }
export type LessonPart = { title: string; text: string[]; walk: WalkStep[] | null; demo: 'permissions' | 'service' | 'resolver' | 'ports' | null }
export type LessonView = {
  id: string; title: string; skill: string; difficulty: number; minutes: number; summary: string; parts: LessonPart[]
  checks: { id: string; prompt: string; options: string[] }[]
  practice: { id: string; title: string; difficulty: number; project: boolean; solved: boolean; investigation?: boolean }[]
  after: { id: string; title: string }[]; following: { id: string; title: string } | null
  completed: boolean; points: number; source: string
}
export type LessonResult = {
  right: number; total: number; answers: { correct: boolean; answer: string; why: string }[]
  skill: string; before: number; after: number
}
