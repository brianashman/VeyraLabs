/** Finished jobs' reports, kept in this browser, and the model's telling of them when one is loaded. */
import { useEffect, useSyncExternalStore } from 'react'
import { request } from '../lib/api'
import type { ModelState } from '../lib/models'
import type { Fact, Result } from './Ending'

export type Report = { title: string; job: string; results: Result[]; summary: string[]; timeline: Fact[]; stopped: string[]; commands: string[]; said?: string[]; techniques?: string[] }
export type Kept = Report & { id: string; when: string; ai?: string }

const KEY = 'veyralabs.reports'
const MOST = 20
const listeners = new Set<() => void>()
let cache: Kept[] | undefined
const all = () => cache ??= (() => { try { return JSON.parse(localStorage.getItem(KEY) ?? '[]') as Kept[] } catch { return [] } })()
function write(next: Kept[]) {
  cache = next.slice(0, MOST)
  localStorage.setItem(KEY, JSON.stringify(cache))
  for (const l of listeners) l()
}
export const useReports = () => useSyncExternalStore((l) => { listeners.add(l); return () => listeners.delete(l) }, all)

/** Adds a file's reports beside the ones here. A report here never makes way: what does not fit is counted. */
export function addReports(json: string) {
  let found: Kept[] = []
  try { const read = JSON.parse(json) as Kept[]; if (Array.isArray(read)) found = read.filter((r) => r?.id && r.when) } catch { /* not a list of reports */ }
  const here = all()
  const missing = found.filter((r) => !here.some((h) => h.id === r.id)).sort((a, b) => b.when.localeCompare(a.when))
  const added = missing.slice(0, Math.max(0, MOST - here.length))
  if (added.length) write([...here, ...added].sort((a, b) => b.when.localeCompare(a.when)))
  return { added: added.length, full: missing.length - added.length }
}

/** The same job ending the same way is the same report. */
export function idOf(report: Report) {
  let hash = 0
  for (const c of `${report.job}|${report.title}|${report.timeline.map((f) => `${f.stamp ?? f.at} ${f.text}`).join('|')}`) hash = (hash * 31 + c.charCodeAt(0)) | 0
  return hash.toString(36)
}

const asking = new Set<string>()
/** Asks the model to tell the job from the fact list alone. Says nothing if it fails. By itself it only asks a model that
 * is already in memory, so finishing a job never loads one; `asked` is the player pressing the button. */
export async function tell(id: string, asked = false) {
  const report = all().find((r) => r.id === id)
  if (!report || report.ai || asking.has(id)) return
  asking.add(id)
  try {
    const models = await request<ModelState>('/api/ai/models')
    if (!(models.managed && !asked ? models.models.some((m) => !m.embedding && m.instances.length) : models.ready)) return
    const facts = [...report.summary, ...report.results.map((r) => `${r.ok ? 'Held' : 'Lost'}: ${r.name}. ${r.detail}`),
      ...report.timeline.map((f) => `${f.stamp ?? `${f.at}s`} ${f.tone === 'you' ? 'You: ' : ''}${f.text}`)]
    const response = await fetch('/api/places/summary', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ title: report.title, facts }), signal: AbortSignal.timeout(180_000) })
    if (!response.ok) return
    const text = (await response.text()).trim()
    if (text) write(all().map((r) => r.id === id ? { ...r, ai: text } : r))
  } catch { /* The app's own summary stands. */ }
  finally { asking.delete(id) }
}

/** Keeps a finished job's report, and starts the model on it while the ending plays. */
export function useKept(report: Report | undefined) {
  const id = report && idOf(report)
  useEffect(() => {
    if (!report || !id) return
    if (!all().some((r) => r.id === id)) write([{ ...report, id, when: new Date().toISOString() }, ...all()])
    void tell(id)
    // The id stands for the whole report.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id])
  return id
}
