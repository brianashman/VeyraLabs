/**
 * Every place that can be walked and the jobs in it. A new place is one entry here: the chooser page reads nothing
 * else. `system` is the one a place belongs to, which puts it first when that system is chosen in the top bar.
 */
import { jobs, rockyJobs } from '../cases/datacenter/jobs'

export type Job = { id: string; title: string; brief: string; to: string }
export type PlaceEntry = { id: string; name: string; note: string; system?: 'linux' | 'windows' | 'rocky'; jobs: Job[] }

export const places: PlaceEntry[] = [
  {
    id: 'clinic', name: 'The clinic', note: 'Windows Server. Read the room, then fix it at the server or on a real machine.', system: 'windows',
    jobs: [
      { id: 'win-share-cannot-save', title: 'The clinic that cannot save', brief: 'The team opens the share, but every save is refused.', to: '/case/win-share-cannot-save' },
      { id: 'win-account-blocked', title: 'Back from leave, locked out', brief: 'A colleague cannot sign in and has stock work to do.', to: '/case/win-account-blocked' },
      { id: 'new-starter', title: 'A new starter on Monday', brief: 'Make the account, set up the laptop, and keep it safe.', to: '/case/new-starter' },
    ],
  },
  {
    id: 'warehouse', name: 'The warehouse', note: 'Networking: patch leads and a switch console. Simulated.',
    jobs: [
      { id: 'warehouse-outage', title: 'Morning outage', brief: 'Labels and scanners are dead after an electrician’s visit.', to: '/case/warehouse?job=outage' },
      { id: 'warehouse-bench', title: 'Build packing bench 2', brief: 'Cable, address and secure a new bench.', to: '/case/warehouse?job=bench' },
    ],
  },
  {
    id: 'security', name: 'The security room', note: 'Logs, firewall, accounts, doors and cameras. Simulated response.',
    jobs: [
      { id: 'secops-beacon', title: 'The server that calls out', brief: 'Find how someone got in, then shut them out.', to: '/secops?job=beacon' },
      { id: 'secops-bay-box', title: 'The box in the loading bay', brief: 'A lost badge, a gap in the footage and a strange device.', to: '/secops?job=bay' },
    ],
  },
  {
    id: 'hall', name: 'The hosting hall', note: 'Three Ubuntu servers with something wrong, on the app’s simulated servers.', system: 'linux',
    jobs: jobs.map((j) => ({ id: j.id, title: j.title, brief: j.look, to: `/datacenter?job=${j.id}` })),
  },
  {
    id: 'basement', name: 'The basement', note: 'Rocky Linux. The firewall job can be simulated; the other two need your own Rocky virtual machine.', system: 'rocky',
    jobs: rockyJobs.map((j) => ({ id: j.id, title: j.title, brief: j.look, to: `/basement?job=${j.id}` })),
  },
]

/** The places with the ones for this system first. */
export const suggested = (system: string) => [...places].sort((a, b) => Number(b.system === system) - Number(a.system === system))
