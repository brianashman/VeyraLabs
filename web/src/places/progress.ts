/** How far each job has got, kept in this browser beside the job's own saved state. */
export type Progress = 'started' | 'done'
const key = (job: string) => `veyralabs.progress.${job}`

export const progressOf = (job: string) => localStorage.getItem(key(job)) as Progress | null

const told = new Set<string>()

/** A finished job stays finished when it is opened or played again. */
export function reached(job: string, progress: Progress) {
  if (progressOf(job) !== 'done') localStorage.setItem(key(job), progress)
  // The server counts a solved job toward skills, once. It ignores the jobs that are marked as problems.
  if (progress === 'done' && !told.has(job)) {
    told.add(job)
    void fetch(`/api/places/jobs/${job}`, { method: 'POST' }).catch(() => told.delete(job))
  }
}
