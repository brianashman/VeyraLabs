/** How far each job has got, kept in this browser beside the job's own saved state. */
export type Progress = 'started' | 'done'
const key = (job: string) => `veyralabs.progress.${job}`

export const progressOf = (job: string) => localStorage.getItem(key(job)) as Progress | null

/** A finished job stays finished when it is opened or played again. */
export function reached(job: string, progress: Progress) {
  if (progressOf(job) !== 'done') localStorage.setItem(key(job), progress)
}
