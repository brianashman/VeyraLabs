/**
 * Every place that can be walked and the jobs in it. A new place is one entry here: the chooser page reads nothing
 * else. `system` is the one a place belongs to, which puts it first when that system is chosen in the top bar.
 */
import { jobs, rockyJobs } from '../cases/datacenter/jobs'

/** `minutes` is a rough guess for someone who has not done the job before. */
export type Job = { id: string; title: string; brief: string; to: string; minutes: number; vm?: 'needed' | 'optional' }
export type PlaceEntry = { id: string; name: string; note: string; size: 'Small' | 'Medium' | 'Large'; system?: 'linux' | 'windows' | 'rocky'; jobs: Job[] }

export const places: PlaceEntry[] = [
  {
    id: 'office', size: 'Medium', name: 'Wren House Operations Room', note: 'Ubuntu servers with tickets to work, on real or simulated machines.', system: 'linux',
    jobs: [{ id: 'night', title: 'The night shift', brief: 'Walk the office and fix what is broken.', to: '/night?view=3d', minutes: 30 }],
  },
  {
    id: 'clinic', size: 'Medium', name: 'The clinic', note: 'Windows Server. Read the room, then fix it at the server or on a real machine.', system: 'windows',
    jobs: [
      { id: 'win-share-cannot-save', title: 'The clinic that cannot save', brief: 'The team opens the share, but every save is refused.', to: '/case/win-share-cannot-save', minutes: 10 },
      { id: 'win-account-blocked', title: 'Back from leave, locked out', brief: 'A colleague cannot sign in and has stock work to do.', to: '/case/win-account-blocked', minutes: 10 },
      { id: 'new-starter', title: 'A new starter on Monday', brief: 'Make an account for a new nurse, and set up the laptop.', to: '/case/new-starter', minutes: 20 },
    ],
  },
  {
    id: 'warehouse', size: 'Large', name: 'The warehouse', note: 'Networking: patch leads and a switch console. Simulated.',
    jobs: [
      { id: 'warehouse-outage', title: 'Morning outage', brief: 'Labels and scanners are dead after an electrician’s visit.', to: '/case/warehouse?job=outage', minutes: 15 },
      { id: 'warehouse-bench', title: 'Build packing bench 2', brief: 'Cable, address and secure a new bench.', to: '/case/warehouse?job=bench', minutes: 20 },
      { id: 'warehouse-ups', title: 'The cabinet that goes dark', brief: 'The room with the network switch keeps losing power.', to: '/case/warehouse?job=power', minutes: 15 },
    ],
  },
  {
    id: 'security', size: 'Medium', name: 'The security room', note: 'Logs, firewall, accounts, doors and cameras. Simulated response.',
    jobs: [
      { id: 'secops-access', title: 'Home by remote desktop', brief: 'Let one colleague work from home without letting anyone else in.', to: '/secops?job=access', minutes: 10 },
      { id: 'secops-beacon', title: 'The server that calls out', brief: 'Find how someone got in, then shut them out.', to: '/secops?job=beacon', minutes: 30 },
      { id: 'secops-bay-box', title: 'The box in the loading bay', brief: 'A lost badge, a gap in the footage and a strange device.', to: '/secops?job=bay', minutes: 30 },
    ],
  },
  {
    id: 'hall', size: 'Large', name: 'Tidewater Colocation', note: 'Ubuntu servers with something wrong, simulated, and a parts store.', system: 'linux',
    jobs: jobs.map((j) => ({ id: j.id, title: j.title, brief: j.look, to: `/datacenter?job=${j.id}`, minutes: 10 })).concat({ id: 'hall-drive', title: 'A drive has failed', brief: 'A drive in files-02 has failed. Swap it without pulling a good one.', to: '/datacenter?job=drive', minutes: 10 }),
  },
  {
    id: 'basement', size: 'Small', name: 'Wren House Lower Ground', note: 'Rocky Linux in a small server room.', system: 'rocky',
    // The ones anyone can play come first.
    jobs: [...rockyJobs].sort((a, b) => Number(!!b.simulated) - Number(!!a.simulated))
      .map((j) => ({ id: j.id, title: j.title, brief: j.look, to: `/basement?job=${j.id}`, minutes: 10, vm: j.simulated ? 'optional' as const : 'needed' as const })),
  },
]

/** The places with the ones for this system first. */
export const suggested = (system: string) => [...places].sort((a, b) => Number(b.system === system) - Number(a.system === system))
