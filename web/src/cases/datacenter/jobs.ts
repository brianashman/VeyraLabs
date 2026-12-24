/**
 * The Ubuntu hall's jobs. Each is one of the app's own problems, started and graded as it always is; the hall only
 * shows which server it is on and how that server is doing.
 */
export type Job = {
  id: string
  server: string
  title: string
  /** What the hall is showing you, in a line. */
  look: string
}

export const jobs: Job[] = [
  { id: 'disk-deleted-log', server: 'db-01', title: 'Full disk, nothing to find', look: 'Its drive lights are amber.' },
  { id: 'web-wrong-address', server: 'web-01', title: 'Running, listening, and still refused', look: 'Its status screen says the page is not answering.' },
  { id: 'process-runaway', server: 'app-01', title: 'The server that got slow', look: 'Something on it will not rest.' },
]

/** How a job's server looks: not started, broken or working. */
export type Look = 'idle' | 'broken' | 'healthy'
