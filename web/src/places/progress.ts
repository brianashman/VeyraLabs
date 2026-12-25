/** How far each job has got, kept in this browser beside the job's own saved state. */
export type Progress = 'started' | 'done'
const key = (job: string) => `veyralabs.progress.${job}`

export const progressOf = (job: string) => localStorage.getItem(key(job)) as Progress | null

const told = new Set<string>()

// The server counts a solved job toward skills, once. It ignores the jobs that are marked as problems.
function tell(job: string) {
  if (told.has(job)) return
  told.add(job)
  // An error answer is not success: it is said again next time.
  void fetch(`/api/places/jobs/${job}`, { method: 'POST' }).then((answer) => { if (!answer.ok) told.delete(job) }, () => told.delete(job))
}

/** Every finished job, said again when the app opens, in case the server missed one. */
export function tellDone() {
  for (const stored of Object.keys(localStorage)) {
    const job = stored.startsWith(key('')) ? stored.slice(key('').length) : ''
    if (job && progressOf(job) === 'done') tell(job)
  }
}

/** A finished job stays finished when it is opened or played again. */
export function reached(job: string, progress: Progress) {
  if (progressOf(job) !== 'done') localStorage.setItem(key(job), progress)
  if (progress === 'done') tell(job)
}
