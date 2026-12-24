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
  tool?: 'console' | 'board' | 'report'
  at: [number, number, number]
  box: [number, number, number]
  sheet: { at: [number, number, number]; turn?: number; flat?: boolean; w: number; h: number; size: number; paper?: string }
  lines: string[]
  title: string
  text: string[]
  clue: string
}

/** A tool has its own drawing in the room, so its sheet is too small to see. */
const unseen = (at: [number, number, number]) => ({ at, w: 0.001, h: 0.001, size: 1 })

export const spots: Spot[] = [
  {
    id: 'wall', name: 'DNS watch on the video wall', at: [0, 1.95, -4.38], box: [4.4, 1.5, 0.1], sheet: unseen([0, 1.95, -4.42]), lines: [],
    title: 'DNS watch',
    text: ['STO-RDS01 (10.20.1.15) keeps asking for updates.winhealth-status.example. It began on Saturday 7 March at 09:04 UTC and has repeated about every ten minutes since.',
      'Nobody at the firm knows the name. Something on the server is calling out: find what put it there, and how they got in.'],
    clue: 'The server has asked for updates.winhealth-status.example since Saturday 09:04 UTC.',
  },
  { id: 'console', name: 'Analyst console', tool: 'console', at: [1.3, 1.08, -2.36], box: [0.72, 0.46, 0.14], sheet: unseen([1.3, 1.08, -2.4]), lines: [], title: 'Analyst console', text: [], clue: '' },
  { id: 'board', name: 'Evidence board', tool: 'board', at: [-6.86, 1.55, 2], box: [0.12, 1.5, 2.6], sheet: unseen([-6.9, 1.55, 2]), lines: [], title: 'Evidence board', text: [], clue: '' },
  { id: 'report', name: 'Incident report', tool: 'report', at: [0, 0.86, 1.8], box: [0.5, 0.18, 0.4], sheet: unseen([0, 0.8, 1.8]), lines: [], title: 'Incident report', text: [], clue: '' },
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
    id: 'address', name: 'Label on the IT computer', at: [-6.45, 0.98, -3.0], box: [0.3, 0.3, 0.3], sheet: { at: [-6.268, 0.98, -3.0], turn: Math.PI / 2, w: 0.2, h: 0.09, size: 42, paper: '#e9edf2' },
    lines: ['IT · 10.20.10.100'],
    title: 'Address label', text: ['The label on the administrator’s computer reads “IT · 10.20.10.100”.', 'Addresses beginning 10. are inside the firm.'],
    clue: 'The administrator’s own computer is 10.20.10.100.',
  },
  {
    id: 'firewall', name: 'Tag on the firewall', at: [5.93, 1.36, -2.0], box: [0.1, 0.24, 0.5], sheet: { at: [5.925, 1.36, -2.0], turn: -Math.PI / 2, w: 0.4, h: 0.18, size: 40, paper: '#f2df7a' },
    lines: ['3389 → 10.20.1.15', 'for the contractor', 'REMOVE AFTER'],
    title: 'A tag on fw-edge-01', text: ['“3389 → 10.20.1.15, for the contractor. REMOVE AFTER.”', '3389 is remote desktop. 10.20.1.15 is STO-RDS01. Anyone on the internet can knock on it.'],
    clue: 'Remote desktop (3389) is forwarded from the internet to STO-RDS01, and was meant to be temporary.',
  },
  {
    id: 'order', name: 'Work order in the rack room', at: [4.6, 0.82, -3.8], box: [0.4, 0.12, 0.3], sheet: { at: [4.6, 0.776, -3.8], flat: true, w: 0.3, h: 0.4, size: 31 },
    lines: ['WORK ORDER  14 July 2025', 'Set up remote desktop', 'from home for audit.', 'Port forward added.', 'End date:  ______', 'Removed:   ______'],
    title: 'The contractor’s work order', text: ['14 July 2025: remote desktop from home, set up for an audit. A port forward was added.', 'End date and “removed” are both blank.'],
    clue: 'The forward dates from July 2025 and was never removed.',
  },
  {
    id: 'form', name: 'Form on the manager’s desk', at: [-4.7, 0.82, 5.9], box: [0.4, 0.12, 0.34], sheet: { at: [-4.7, 0.776, 5.9], flat: true, w: 0.3, h: 0.38, size: 32 },
    lines: ['HOME WORKING', 'Ibrahim Lindqvist', 'Days: Mon Tue Fri', 'Home connection:', '192.0.2.61', 'Approved ✓'],
    title: 'Home working form', text: ['Ibrahim Lindqvist works from home on Monday, Tuesday and Friday. Home connection: 192.0.2.61. Approved.', 'Not every address from outside is an intruder.'],
    clue: '192.0.2.61 is Ibrahim working from home. It is expected.',
  },
  {
    id: 'badges', name: 'Door badge printout', at: [1.9, 1.42, 7.86], box: [0.64, 0.66, 0.14], sheet: { at: [1.9, 1.42, 7.9], turn: Math.PI, w: 0.58, h: 0.62, size: 28 },
    lines: ['DOOR · IT badge', 'Tue 3   07:49 in  17:40 out', 'Wed 4   07:55 in  17:32 out', 'Thu 5   08:15 in  17:36 out', 'Fri 6   08:07 in  17:25 out', '', 'Sat 7   no badges at all', 'Sun 8   no badges at all'],
    title: 'Door badge printout', text: ['Office time. The IT badge: Tuesday 07:49 to 17:40, Wednesday 07:55 to 17:32, Thursday 08:15 to 17:36, Friday 08:07 to 17:25.', 'Saturday and Sunday: no badge of anyone. The building was empty.', 'Office time is six hours behind the logs.'],
    clue: 'The administrator was in on Tuesday afternoon. On Saturday the building was empty.',
  },
  {
    id: 'poster', name: 'Password notice', at: [6.86, 1.55, 4.4], box: [0.12, 0.8, 0.66], sheet: { at: [6.9, 1.55, 4.4], turn: -Math.PI / 2, w: 0.6, h: 0.72, size: 42, paper: '#e9edf2' },
    lines: ['PASSWORDS', '8 characters or more.', 'Change it each', 'new season.', 'Easy to remember!'],
    title: 'Password notice', text: ['“8 characters or more. Change it each new season. Easy to remember!”', 'Rules like this make passwords built from a season and a year, which is what gets guessed first.'],
    clue: 'The password rule invites easy-to-guess passwords.',
  },
  {
    id: 'theory', name: 'Manager’s whiteboard', at: [-6.86, 1.6, 5.9], box: [0.12, 1.0, 1.6], sheet: { at: [-6.88, 1.6, 5.9], turn: Math.PI / 2, w: 1.5, h: 0.9, size: 40, paper: '#f7f8f6' },
    lines: ['IT did it?', '• IT’s account', '• IT’s commands', '• same week', 'Suspend on Monday?'],
    title: 'The manager’s theory', text: ['“IT did it? The account, the commands, the same week. Suspend on Monday?”', 'A theory with a person’s job on it. Check where each sign-in came from, and who was in the building.'],
    clue: 'The manager suspects the administrator. That is only a theory.',
  },
]
