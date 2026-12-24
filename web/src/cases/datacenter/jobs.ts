/**
 * The data centers' jobs. Each is one of the app's own problems, started and graded as it always is; the room only
 * shows which server it is on and how that server is doing.
 */
export type Job = {
  id: string
  server: string
  title: string
  /** What the hall is showing you, in a line. */
  look: string
  /** Runs on the built-in simulated server, so it needs no VM. */
  simulated?: boolean
}

export const jobs: Job[] = [
  { id: 'disk-deleted-log', server: 'db-01', title: 'Full disk, nothing to find', look: 'Its drive lights are amber.' },
  { id: 'web-wrong-address', server: 'web-01', title: 'Running, listening, and still refused', look: 'Its status screen says the page is not answering.' },
  { id: 'process-runaway', server: 'app-01', title: 'The server that got slow', look: 'Something on it will not rest.' },
]

/** The basement's jobs. They run on a real Rocky Linux VM; the firewall one can also be simulated. */
export const rockyJobs: Job[] = [
  { id: 'rocky-volume-full', server: 'vault-01', title: 'The reports volume is full', look: 'Reports cannot be written.' },
  { id: 'rocky-web-port', server: 'web-02', title: 'The web server will not start on its new port', look: 'Moved to a new port, and it stayed down.' },
  { id: 'rocky-zone', server: 'edge-01', title: 'The port was opened, and nobody can reach it', look: 'The firewall was changed. Nobody gets through.', simulated: true },
]

/** How a job's server looks. Every job has a ticket, so it is broken until it has been put right. */
export type Look = 'broken' | 'healthy'
export type Shown = { look: Look; line: string }
