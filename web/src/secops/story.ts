/**
 * The physical evidence in the security operations room. The logs are Veyra's `the-whole-break-in` with a fixed seed,
 * so what is written here agrees with them every time. The story is in docs/cases/secops.md.
 */
export const investigation = 'veyra.the-whole-break-in'
export const seed = 4242
export const unknownName = 'winhealth-status'

export type Spot = {
  id: string
  name: string
  /** Opens a tool instead of a sheet of paper. */
  tool?: 'console' | 'board' | 'report' | 'fw' | 'dc' | 'rds' | 'sw' | 'rule' | 'badges' | 'cameras' | 'talk' | 'hand' | 'phone'
  at: [number, number, number]
  box: [number, number, number]
  sheet: { at: [number, number, number]; turn?: number; flat?: boolean; w: number; h: number; size: number; paper?: string }
  lines: string[]
  title: string
  text: string[]
  clue: string
}

/** A tool has its own drawing in the room, so its sheet is too small to see. */
const unseen = (at: [number, number, number], turn = 0) => ({ at, turn, w: 0.001, h: 0.001, size: 1 })

export const spots: Spot[] = [
  {
    id: 'wall', name: 'DNS watch on the video wall', at: [0, 1.95, -4.38], box: [4.4, 1.5, 0.1], sheet: unseen([0, 1.95, -4.42]), lines: [],
    title: 'DNS watch',
    text: ['STO-RDS01 (10.20.1.15), the remote desktop server, keeps contacting an internet domain nobody here recognizes. It does a DNS lookup (asking for the address behind a domain name) for updates.winhealth-status.example. It started on Saturday 7 March at 09:04 UTC and happens about every ten minutes.',
      'Nobody at the firm knows this name, so a program on the server may be contacting an intruder. Find what put the program there and how somebody got in.'],
    clue: 'STO-RDS01 has looked up updates.winhealth-status.example since Saturday 09:04 UTC.',
  },
  { id: 'fw', name: 'Firewall console', tool: 'fw', at: [4.6, 0.93, -3.9], box: [0.4, 0.3, 0.3], sheet: unseen([4.6, 0.9, -3.9]), lines: [], title: 'Firewall console', text: [], clue: '' },
  { id: 'rds', name: 'STO-RDS01 console', tool: 'rds', at: [4.75, 1.02, -0.8], box: [0.3, 0.3, 0.4], sheet: unseen([4.75, 1, -0.8], -Math.PI / 2), lines: [], title: 'Server console', text: [], clue: '' },
  { id: 'dc', name: 'Domain controller console', tool: 'dc', at: [-6.53, 1.1, -2.4], box: [0.16, 0.46, 0.72], sheet: unseen([-6.53, 1.1, -2.4], Math.PI / 2), lines: [], title: 'Domain controller', text: [], clue: '' },
  { id: 'rule', name: 'Detection rule desk', tool: 'rule', at: [-1.0, 1.08, -2.36], box: [0.72, 0.46, 0.14], sheet: unseen([-1, 1.08, -2.4]), lines: [], title: 'Detection rule', text: [], clue: '' },
  { id: 'console', name: 'Analyst console', tool: 'console', at: [1.3, 1.08, -2.36], box: [0.72, 0.46, 0.14], sheet: unseen([1.3, 1.08, -2.4]), lines: [], title: 'Analyst console', text: [], clue: '' },
  { id: 'board', name: 'Evidence board', tool: 'board', at: [-6.86, 1.55, 2], box: [0.12, 1.5, 2.6], sheet: unseen([-6.9, 1.55, 2], Math.PI / 2), lines: [], title: 'Evidence board', text: [], clue: '' },
  { id: 'report', name: 'Incident report', tool: 'report', at: [0, 0.86, 1.8], box: [0.5, 0.18, 0.4], sheet: unseen([0, 0.8, 1.8]), lines: [], title: 'Incident report', text: [], clue: '' },
  {
    id: 'locker', name: 'Evidence locker', at: [6.66, 0.9, 4.6], box: [0.5, 1.6, 0.98], sheet: unseen([6.66, 0.9, 4.6]), lines: ['EVIDENCE LOCKER', 'Sign in everything you seal.', 'Date · item · where found · by whom'],
    title: 'Evidence locker', text: ['Put anything you unplug as evidence in this locker. Seal it, and write down where you found it and who took it. Nothing has been written on the sheet since January.'],
    clue: 'Anything taken as evidence gets sealed, signed in and locked away.',
  },
  {
    id: 'keys', name: 'Key cabinet', at: [6.84, 1.45, 5.6], box: [0.22, 0.6, 0.48], sheet: unseen([6.84, 1.45, 5.6]), lines: [],
    title: 'Key cabinet', text: ['The spare keys for the rack, bay, closet and roof are all on their hooks. Nobody has signed one out.'],
    clue: 'All four spare keys are in the cabinet, so nobody needed one.',
  },
  {
    id: 'ticket', name: 'Help desk slip', at: [2.55, 1.13, 5.0], box: [0.34, 0.14, 0.28], sheet: { at: [2.55, 1.108, 5.0], flat: true, w: 0.3, h: 0.22, size: 40, paper: '#f4f1e8' },
    lines: ['HELP DESK  Tue 3 Mar', '14:50  RDS server is', 'crawling. Can IT look?', '(front desk)'],
    title: 'Help desk slip', text: ['Tuesday 3 March, 14:50 office time: “The remote desktop server is crawling. Can IT look?”', 'The office is six hours behind the logs: 14:50 here is 20:50 UTC.'],
    clue: 'Staff asked IT to look at the slow server on Tuesday at 14:50 (20:50 UTC).',
  },
  {
    id: 'note', name: 'Sticky note on the IT desk', at: [-6.15, 0.8, -1.75], box: [0.3, 0.12, 0.3], sheet: { at: [-6.15, 0.776, -1.75], flat: true, turn: Math.PI / 2, w: 0.24, h: 0.22, size: 44, paper: '#f2df7a' },
    lines: ['Tue after 3:', 'looked at RDS', 'from my desk.', 'whoami, ipconfig.', 'Nothing odd.'],
    title: 'The administrator’s note', text: ['“Tue after 3: looked at RDS from my desk. whoami, ipconfig. Nothing odd.”'],
    clue: 'The administrator says they ran checks on Tuesday after 15:00, from their own desk.',
  },
  {
    id: 'address', name: 'Label on the IT computer', at: [-6.45, 0.98, -3.0], box: [0.3, 0.3, 0.3], sheet: { at: [-6.279, 0.98, -3.0], turn: Math.PI / 2, w: 0.2, h: 0.09, size: 42, paper: '#e9edf2' },
    lines: ['IT · 10.20.10.100'],
    title: 'Address label', text: ['The label on the administrator’s computer reads “IT · 10.20.10.100”.', 'Addresses beginning 10. are inside the firm.'],
    clue: 'The administrator’s own computer is 10.20.10.100.',
  },
  {
    id: 'firewall', name: 'Tag on the firewall', at: [5.945, 1.36, -2.0], box: [0.1, 0.34, 0.66], sheet: { at: [5.945, 1.38, -2.0], turn: -Math.PI / 2, w: 0.6, h: 0.27, size: 46, paper: '#f2df7a' },
    lines: ['3389 → 10.20.1.15', 'for the contractor', 'REMOVE AFTER', '(Ibrahim uses it too!)'],
    title: 'A tag on fw-edge-01', text: ['“3389 → 10.20.1.15, for the contractor. REMOVE AFTER.”', 'Port 3389 is remote desktop, and 10.20.1.15 is STO-RDS01. This firewall rule lets anyone on the internet try to sign in to the server. Ibrahim also uses it from home.'],
    clue: 'Remote desktop (3389) is forwarded from the internet to STO-RDS01, and was meant to be temporary.',
  },
  {
    id: 'form', name: 'Form on the manager’s desk', at: [-4.7, 0.82, 5.9], box: [0.4, 0.12, 0.34], sheet: { at: [-4.7, 0.776, 5.9], flat: true, w: 0.3, h: 0.38, size: 32 },
    lines: ['HOME WORKING', 'Ibrahim Lindqvist', 'Days: Mon Tue Fri', 'Home connection:', '192.0.2.61', 'Approved ✓'],
    title: 'Home working form', text: ['Ibrahim Lindqvist works from home on Monday, Tuesday and Friday. Home connection: 192.0.2.61. Approved.', 'So a sign-in from 192.0.2.61 is expected. It is not an intruder.'],
    clue: '192.0.2.61 is Ibrahim working from home. It is expected.',
  },
  {
    id: 'badges', name: 'Door badge printout', at: [1.9, 1.42, 7.86], box: [0.64, 0.66, 0.14], sheet: { at: [1.9, 1.42, 7.9], turn: Math.PI, w: 0.58, h: 0.62, size: 28 },
    lines: ['DOOR · IT badge', 'Tue 3   07:49 in  17:40 out', 'Wed 4   07:55 in  17:32 out', 'Thu 5   08:15 in  17:36 out', 'Fri 6   08:07 in  17:25 out', '', 'Sat 7   no badges at all', 'Sun 8   no badges at all'],
    title: 'Door badge printout', text: ['Office time. The IT badge: Tuesday 07:49 to 17:40, Wednesday 07:55 to 17:32, Thursday 08:15 to 17:36, Friday 08:07 to 17:25.', 'Saturday and Sunday: no badge of anyone. The building was empty.', 'Office time is six hours behind the logs.'],
    clue: 'The administrator was in on Tuesday afternoon. On Saturday the building was empty.',
  },
]

/** The same room set to the warehouse's incident: the tools stay, the papers change. */
export const baySpots: Spot[] = (() => {
  const keep = (id: string, change: Partial<Spot> = {}): Spot => ({ ...spots.find((s) => s.id === id)!, ...change })
  return [
    keep('wall', { name: 'Switch ports on the video wall', title: 'sw-bay', clue: 'The wall shows every port of the warehouse switch.',
      text: ['Each light is a port on the warehouse’s switch: green has something plugged in, amber is up with nothing in it, grey is shut.', 'The firm knows its own equipment: hardware addresses beginning 001a.4b are theirs.'] }),
    keep('console'), keep('fw'), keep('dc'), keep('rds', { name: 'Stock server console' }), keep('rule'),
    { id: 'sw', name: 'Switch console', tool: 'sw', at: [6.02, 1.86, -2.0], box: [0.14, 0.14, 0.5], sheet: unseen([6.02, 1.86, -2.0], -Math.PI / 2), lines: [], title: 'Switch', text: [], clue: '' },
    keep('ticket', { name: 'Call-out slip', title: 'Call-out slip', lines: ['KESTREL FREIGHT', 'Cleaner: a small box', 'blinking behind the', 'bay cartons, Tue.'],
      text: ['“There is a small box with a blinking light behind the cartons in the loading bay, Tuesday morning. It was not there on Monday.”'], clue: 'A box appeared in the loading bay between Monday and Tuesday.' }),
    keep('address', { name: 'Lost badge slip', title: 'Lost badge', lines: ['LOST PROPERTY', 'Jo Park, badge B-014', 'Missing since Friday.', 'Jo works 7 to 4.'],
      text: ['“I can’t find my badge since Friday. I’ve been following people in.” Jo works 07:00 to 16:00.'], clue: 'Jo lost badge B-014 on Friday and never works after 16:00.' }),
    keep('note', { name: 'Sticky note', title: 'A note from the bay', lines: ['Mo types the', 'scanner PIN wrong', 'a few times a day.', 'Not a break-in!'],
      text: ['“Mo types the scanner PIN wrong a few times a day. Not a break-in!”', 'A rule that alerts on two or three mistakes will raise false alarms.'], clue: 'Staff mistype now and then; a rule must allow for it.' }),
    keep('form', { name: 'Equipment list', title: 'Equipment list', lines: ['ON THE SWITCH', '1 server  2 office', '3 scanners  4 printer', '7 guest  8 door cam', '9 bay cam  11 router', 'All others: SPARE'],
      text: ['Port 1 stock server, 2 office PC, 3 scanner access point, 4 label printer, 7 guest Wi-Fi, 8 closet door camera, 9 bay camera, 11 internet router. All others are spare.'], clue: 'Only ports 1, 2, 3, 4, 7, 8, 9 and 11 should have anything on them.' }),
    { id: 'badges', name: 'Badge console', tool: 'badges', at: [-5.2, 1.08, 5.75], box: [0.6, 0.42, 0.2], sheet: unseen([-5.2, 1.08, 5.75]), lines: [], title: 'Badges', text: [], clue: '' },
    { id: 'cameras', name: 'Camera recordings', tool: 'cameras', at: [-1.78, 1.08, -2.3], box: [0.55, 0.42, 0.2], sheet: unseen([-1.78, 1.08, -2.3], 0.25), lines: [], title: 'Cameras', text: [], clue: '' },
  ]
})()

/** The same room for the remote access job: the tools, the form with the home address, and the slip that asks. */
export const accessSpots: Spot[] = (() => {
  const keep = (id: string, change: Partial<Spot> = {}): Spot => ({ ...spots.find((s) => s.id === id)!, ...change })
  const person = (id: string, name: string, x: number, z: number): Spot => ({ id, name, tool: 'talk', at: [x, 1.2, z], box: [0.6, 0.7, 0.5], sheet: unseen([x, 1.2, z], Math.PI), lines: [], title: name, text: [], clue: '' })
  return [
    { id: 'phone', name: 'Duty phone', tool: 'phone' as const, at: [-0.29, 0.87, 1.72] as [number, number, number], box: [0.34, 0.2, 0.3] as [number, number, number], sheet: unseen([-0.29, 0.87, 1.72]), lines: [], title: 'Duty phone', text: [], clue: '' },
    person('elena', 'Elena Vance, office manager', -5.2, 6.59), person('morgan', 'J. Morgan, front desk', 3.2, 5.75),
    keep('fw'), keep('dc'), keep('rds'), keep('console'), keep('locker'), keep('keys'), keep('form'),
    keep('ticket', { name: 'Job slip', title: 'Job slip', lines: ['HELP DESK  Mon 9', 'Ibrahim needs remote', 'desktop to STO-RDS01', 'from home tonight.', 'Him. Nobody else.'],
      text: ['“Ibrahim needs remote desktop to STO-RDS01 from home tonight. Him. Nobody else.”', 'Remote desktop is port 3389. His home address is on the form on the manager’s desk.'],
      clue: 'Open remote desktop (3389) to Ibrahim’s home address and to nobody else.' }),
    keep('firewall', { title: 'A tag on fw-edge-01', lines: ['3389: CLOSED', 'since the audit.', 'Open for named', 'addresses only.'],
      text: ['“3389: closed since the audit. Open for named addresses only.”'], clue: 'The firewall is meant to open remote desktop to named addresses only.' }),
  ]
})()
