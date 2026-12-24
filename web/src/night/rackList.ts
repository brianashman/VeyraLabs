/**
 * The servers in the night office, left to right. The racks, their lights and name plates, the monitoring screen, the
 * camera views, the labels, the terminal panel and the plain view all read this list. See docs/agents/office.md.
 */
export type Machine = {
  name: string
  /** What the plain view says it is for. */
  job: string
  /** Its line on the monitoring screen. */
  check: string
  /** Set on a server that is real: any simulated problem whose id matches can leave it broken. */
  real?: {
    suits: string
    /** The service its console looks at. */
    unit: string
    /** As in "the inventory service on web-01". */
    thing: string
    /** As in "web-01 is not answering" and "web-01 is answering". */
    trouble: string
    well: string
  }
}

export const machines: Machine[] = [
  { name: 'dns-01', job: 'Sign-ins and sudo', check: 'sign-ins', real: { suits: '^(account|sudo)-', unit: '', thing: 'signing in', trouble: 'locking people out', well: 'letting people in' } },
  { name: 'db-01', job: 'Storage and processes', check: 'disk and load', real: { suits: '^(disk|process|report)-', unit: '', thing: 'storage and processes', trouble: 'in trouble', well: 'healthy' } },
  { name: 'web-01', job: 'Inventory service', check: 'inventory /health', real: { suits: '^(inventory|web)-', unit: 'veyra-inventory', thing: 'the inventory service', trouble: 'not answering', well: 'answering' } },
  { name: 'files-01', job: 'Shared folders', check: 'shared folders', real: { suits: '^(share|folder)-', unit: '', thing: 'the shared folders', trouble: 'misbehaving', well: 'sharing properly' } },
  { name: 'backup-01', job: 'Nightly backups', check: 'nightly job', real: { suits: '^backup-', unit: 'veyra-backup', thing: 'the nightly backup', trouble: 'not backing up', well: 'backing up' } },
]

export type Real = Machine & { real: NonNullable<Machine['real']> }
export const realMachines = machines.filter((m): m is Real => !!m.real)

export const suits = (machine: Pick<Real, 'real'>, exercise: string) => new RegExp(machine.real.suits).test(exercise)

/** Where the front face of the row puts each rack. The row has room for six. */
export const rackX = (name: string) => 3.02 + machines.findIndex((m) => m.name === name) * 0.74
