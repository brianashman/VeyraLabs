/** What can be read, handled and spoken to in the security room during "The server that calls out". */
import { papers } from '../world/callsOutText'
import { gearSpots } from './gear'
import { accessSpots, spots, type Spot } from './story'

/** The piles of paper about the office, and which of the texts' places each one is. */
const piles: { id: string; name: string; at: [number, number, number]; turn?: number; match: RegExp }[] = [
  { id: 'p_cabinet', name: 'Folders on the filing cabinet', at: [6.55, 1.1, 0.9], turn: -Math.PI / 2, match: /filing cabinet|welcome packet/i },
  { id: 'p_closet', name: 'Papers in the rack room', at: [5.8, 0.47, 1.22], match: /(closet|rack room) (shelf|binder|door|safe)/i },
  { id: 'p_marcus', name: 'Marcus’s old desk', at: [-6.22, 0.817, -3.2], turn: Math.PI / 2, match: /marcus/i },
  { id: 'p_reception', name: 'Papers at the front desk', at: [2.35, 1.157, 4.86], match: /reception|front desk|morgan/i },
  { id: 'p_elena', name: 'Elena’s desk', at: [-5.45, 0.82, 6.0], match: /elena/i },
  { id: 'p_ibrahim', name: 'Ibrahim’s things on the bench', at: [-2.4, 0.54, 7.6], match: /ibrahim/i },
  { id: 'p_break', name: 'The break table', at: [5.1, 1.107, 6.85], match: /breakroom/i },
  { id: 'p_table', name: 'The meeting table', at: [0.31, 0.8, 1.98], match: /conference/i },
  { id: 'p_printer', name: 'The copier tray', at: [-6.27, 0.853, 4.2], turn: Math.PI / 2, match: /copier/i },
  { id: 'p_shelf', name: 'The supply shelves', at: [-5.7, 1.182, -4.24], match: /supply|hallway/i },
]
export const papersAt = (pile: string) => papers.filter((x) => piles.find((p) => p.match.test(x.place))?.id === pile)

const from = (list: Spot[], id: string, change: Partial<Spot> = {}): Spot => ({ ...list.find((s) => s.id === id)!, ...change })
const all = (id: string, change?: Partial<Spot>) => from(spots, id, change)
const other = (id: string, change?: Partial<Spot>) => from(accessSpots, id, change)

export const beaconSpots: Spot[] = [
  other('phone'), other('elena'), other('elena', { id: 'elena_door', at: [2.95, 1.35, 1.85], box: [0.5, 0.9, 0.6] }), other('morgan'),
  all('wall', { text: ['STO-RDS01 (10.20.1.15), the remote desktop server, keeps contacting an internet domain nobody here recognizes. It does a DNS lookup (asking for the address behind a domain name) for updates.winhealth-status.example. It started on Saturday 7 March at about 09:04 UTC.', 'Nobody at the firm knows this name, so a program on the server may be contacting an intruder. Find how it got there, and cut the intruder off.'] }),
  all('fw'), all('dc'), all('rds'), all('console'), all('report', { name: 'Report to the partners', title: 'Report to the partners', tool: 'report' }),
  all('locker', { text: ['Anything taken as evidence goes in here, sealed, with where it was found and who took it.'] }), all('keys'),
  all('ticket', { name: 'Help desk slip', lines: ['HELP DESK  Fri 6', '15:10  Server slow,', 'files take ages.', '(front desk)'],
    text: ['Friday: “Server slow, files take ages.” Nobody answered it.'], clue: 'The front desk reported a slow server on Friday.' }),
  all('firewall', { lines: ['3389 → 10.20.1.15', 'for ApexNet', 'two weeks only', 'ok’d: E.V.'],
    text: ['“3389 → 10.20.1.15, for ApexNet, two weeks only. OK’d: E.V.” The date under it has faded.', '3389 is remote desktop, and 10.20.1.15 is STO-RDS01.'],
    clue: 'Remote desktop was opened for ApexNet for two weeks, approved by E.V., and never closed.' }),
  all('note', { name: 'Note by the IT screen', title: 'A note by the IT screen', lines: ['Backups run', 'Fri and Sun night.', 'Disks on the', 'trolley. LOOK', 'before you restore!'],
    text: ['“Backups run Friday and Sunday night. Disks on the trolley. LOOK before you restore!”'], clue: 'There are backups from Friday and Sunday night. Look through one before restoring it.' }),
  other('form'),
  ...gearSpots,
  ...piles.map((p): Spot => ({
    id: p.id, name: p.name, at: p.at, box: [0.36, 0.14, 0.32], sheet: { at: [p.at[0], p.at[1] - 0.045, p.at[2]], flat: true, turn: p.turn, w: 0.24, h: 0.3, size: 34, paper: '#f4f1e8' },
    lines: ['PAPERS', `${papersAt(p.id).length} to read`], title: p.name, text: [], clue: '',
  })),
]
