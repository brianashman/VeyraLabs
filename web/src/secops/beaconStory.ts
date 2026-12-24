/** What can be read, handled and spoken to in the security room during "The server that calls out". */
import { gearSpots } from './gear'
import { accessSpots, spots, type Spot } from './story'

const from = (list: Spot[], id: string, change: Partial<Spot> = {}): Spot => ({ ...list.find((s) => s.id === id)!, ...change })
const all = (id: string, change?: Partial<Spot>) => from(spots, id, change)
const other = (id: string, change?: Partial<Spot>) => from(accessSpots, id, change)

export const beaconSpots: Spot[] = [
  other('phone'), other('elena'), other('morgan'),
  all('wall', { text: ['STO-RDS01 (10.20.1.15) keeps asking for updates.winhealth-status.example. It began on Saturday 7 March at about 09:04 UTC.', 'Nobody at the firm knows the name. Something on the server is calling out: find how it got there, and shut them out.'] }),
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
  { id: 'invoice', name: 'Folder on the filing cabinet', at: [6.55, 1.2, 0.9], box: [0.3, 0.16, 0.3], sheet: { at: [6.55, 1.12, 0.9], flat: true, turn: -Math.PI / 2, w: 0.24, h: 0.3, size: 30 },
    lines: ['APEXNET', 'Invoice 2291', 'Remote support', 'account set up:', '"apex.support"', 'Paid'], title: 'ApexNet invoice',
    text: ['ApexNet Consulting, invoice 2291: “Remote support account set up (apex.support).” No invoice or letter ever closes it.'],
    clue: 'ApexNet had an account called apex.support, and nothing shows it was ever closed.' },
  ...gearSpots,
]
