import { useCallback, useEffect, useState } from 'react'

export type Check = { id: string; label: string; passed: boolean; collateral: boolean }
export type ScoreCard = { resolved: boolean; score: number; xp: number; checks: Check[]; breakdown: { label: string; points: number }[] }
export type Debrief = { card: ScoreCard; rootCause: string; learningObjectives: string[]; skills: string[]; questions?: import('./investigation').QuestionResult[] | null; takeaways?: string[]; approaches?: { how: string; when: string }[] }
export type Attempt = {
  id: string; exerciseId: string; title: string; difficulty: number; ticket: string; seed: number
  environment: string; labId: string | null; status: 'preparing' | 'active' | 'paused' | 'completed' | 'abandoned' | 'failed' | 'walked'
  startedAt: string; endedAt: string | null; hypothesis: string; explanation: string
  hints: { level: number; text: string; requestedAt: string }[]; hintCount: number
  environmentAvailable: boolean; needsRestore: boolean; boxed: boolean; investigation: boolean; writingOptional?: boolean; debrief: Debrief | null
  review: Review | null; tutor: { role: string; content: string }[]; failure: string; savedAt: string | null
  events: { at: string; action: string; result: string; failed: boolean }[]
  countedUnder?: string | null
  skillChanges: { skill: string; before: number; after: number }[]
  project: { deliverables: string[]; constraints: string[]; requirements: string[] } | null
}
export type Review = { verdict: string; causeScore: number; strengths: string; gaps: string; nextStep: string; model: string }
export type Exercise = {
  /** Has a simulation although its system mostly does not. */
  simulated?: boolean
  id: string; title: string; category: string; difficulty: number; estimatedMinutes: number; ticket: string
  prerequisites: string[]; attempts: number; solved: boolean; bestScore: number | null; custom: boolean; tools: string[]; skills: string[]
}
export type Skill = { skill: string; proficiency: number; attempts: number; resolved: number; hints: number; lastPracticed: string | null; questions: number; questionsRight: number; solved: number; work: number; known: number; bank: number; ceiling: number; read: number; lessons: number }
export type PathStep = { kind: 'lesson' | 'problem' | 'review'; id: string; title: string; why: string; minutes: number }
export type Dashboard = {
  xp: number; level: number; xpIntoLevel: number; xpForLevel: number; resolved: number; completed: number
  streakDays: number; daysPracticed: number; time: { short: PathStep | null; long: PathStep | null } | null; minutesPracticed: number; path: { step: PathStep; instead: PathStep | null } | null; skills: Skill[]
  achievements: { id: string; title: string; description: string; earned: boolean }[]
  totals: { problems: number; projects: number; investigations: number; questions: number; points: number; lessons: number }
  overall: number
  next: { exerciseId: string; title: string; reason: string } | null
}
export type Lab = { id: string; name: string; vmxPath: string; host: string; port: number; user: string; fingerprint: string; os: string }
export type LabState = { id: string; name: string; running: boolean; baseline: boolean; problem: string }
export type SystemStatus = { vmrunFound: boolean; keyExists: boolean; keyPath: string; publicKey: string; dataDirectory: string; snapshotName: string }
export type Inspection = { displayName: string; safe: boolean; findings: { id: string; label: string; passed: boolean; detail: string }[]; snapshots: string[] }

export const restartNeeded = 'Veyra Labs was updated since it started. Restart it: press Ctrl+C in its window, then run .\\start.ps1.'

export async function request<T>(url: string, method = 'GET', body?: unknown, signal?: AbortSignal): Promise<T> {
  const response = await fetch(url, {
    method,
    signal,
    headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  }).catch(() => {
    throw new Error('The Veyra Labs server is not reachable. Is it running?')
  })
  if (!response.ok) {
    const problem = await response.json().catch(() => null)
    throw new Error(problem?.error ?? `The request failed (${response.status}).`)
  }
  // Only a server without this route answers with the app's own page.
  if (response.headers.get('content-type')?.includes('text/html')) throw new Error(restartNeeded)
  return (response.status === 204 ? undefined : await response.json()) as T
}

export const post = <T>(url: string, body: unknown = {}, signal?: AbortSignal) => request<T>(url, 'POST', body, signal)

/** Loads data once per URL, with a manual reload. */
export function useApi<T>(url: string) {
  const [data, setData] = useState<T>()
  const [error, setError] = useState('')
  const reload = useCallback(() => {
    request<T>(url).then(
      (value) => { setData(value); setError('') },
      (e: Error) => setError(e.message),
    )
  }, [url])
  useEffect(reload, [reload])
  return { data, error, reload, setData }
}

const skillNames: Record<string, string> = { 'windows-powershell': 'Windows PowerShell', 'windows-dns': 'Windows DNS', 'users-groups': 'Users and Groups', selinux: 'SELinux', firewalld: 'firewalld', dnf: 'DNF', lvm: 'LVM' }
export const skillName = (id: string) => skillNames[id] ?? id.split('-').map((w) => w[0].toUpperCase() + w.slice(1)).join(' ')
export const difficultyName = (level: number) => ['', 'Foundation', 'Intermediate', 'Advanced', 'Expert'][level] ?? String(level)
export const when = (iso: string) => new Date(iso).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })
