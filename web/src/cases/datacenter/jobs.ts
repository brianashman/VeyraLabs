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
  /** What the customer or the staff get from it, and the word the status wall shows while it fails. */
  service: string
  down: string
  /** Runs on the built-in simulated server, so it needs no VM. */
  simulated?: boolean
}

export const jobs: Job[] = [
  { id: 'disk-deleted-log', service: 'Metrics export', down: 'FAILING', server: 'db-01', title: 'Full disk, nothing to find', look: 'The metrics export fails, and the drive lights are amber.' },
  { id: 'web-wrong-address', service: 'Status page', down: 'DOWN', server: 'web-01', title: 'Running, listening, and still refused', look: 'The status page does not load.' },
  { id: 'process-runaway', service: 'Shop app', down: 'SLOW', server: 'app-01', title: 'The server that got slow', look: 'Even simple commands take a long time.' },
]

/** The basement's jobs. They run on a real Rocky Linux VM; the firewall one can also be simulated. */
export const rockyJobs: Job[] = [
  { id: 'rocky-volume-full', service: 'Reports', down: 'FAILING', server: 'vault-01', title: 'The reports volume is full', look: 'There is no room for the next report.' },
  { id: 'rocky-web-port', service: 'Intranet site', down: 'DOWN', server: 'web-02', title: 'The web server will not start on its new port', look: 'The site moved to a new port and has been down since.' },
  { id: 'rocky-zone', service: 'Public site', down: 'DOWN', server: 'edge-01', title: 'The port was opened, and nobody can reach it', look: 'The site works on the server, but not from other computers.', simulated: true },
]

/** How a job's server looks. Every job has a ticket, so it is broken until it has been put right. */
export type Look = 'broken' | 'healthy'
export type Shown = { look: Look; line: string }
