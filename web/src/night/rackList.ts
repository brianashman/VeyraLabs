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
  /** Set on a server that is real: each fault is a problem that leaves it broken on the simulated server. */
  real?: {
    faults: string[]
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
  { name: 'dns-01', job: 'Names', check: 'resolver' },
  { name: 'db-01', job: 'Database', check: 'postgres 5432' },
  {
    name: 'web-01', job: 'Inventory service', check: 'inventory /health',
    real: { faults: ['inventory-offline', 'inventory-port-taken', 'inventory-override', 'inventory-environment-file'], unit: 'veyra-inventory', thing: 'the inventory service', trouble: 'not answering', well: 'answering' },
  },
  { name: 'files-01', job: 'Shared folders', check: 'smb shares' },
  {
    name: 'backup-01', job: 'Nightly backups', check: 'nightly job',
    real: { faults: ['backup-not-running', 'backup-failing', 'backup-disk-full'], unit: 'veyra-backup', thing: 'the nightly backup', trouble: 'not backing up', well: 'backing up' },
  },
]

export type Real = Machine & { real: NonNullable<Machine['real']> }
export const realMachines = machines.filter((m): m is Real => !!m.real)

/** Where the front face of the row puts each rack. The row has room for six. */
export const rackX = (name: string) => 3.02 + machines.findIndex((m) => m.name === name) * 0.74
