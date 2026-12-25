/**
 * The computers people left on around the buildings, by whose desk it is. Each is a picture of several windows
 * (picture.ts). They are the background of a place: nothing here says how a job's own machines are doing, so nothing can
 * contradict them, and other machines are named instead.
 */
import type { Picture } from './picture'

const linux = ['#6ea2f5', '#252b3a', '#2f6fc4', '#7a5a9e', '#23806f'], office = ['#2f7f73', '#8a6a2c', '#46628a', '#7d4f46', '#5c5577']

export const desks = {
  /** Writes programs: an editor, with the tests running in a terminal beside it. */
  developer: { system: 'linux', name: 'build-01', tiles: linux, panes: [
    { title: 'Editor', at: [0, 0, 58, 100], tabs: ['labels.py', 'test_labels.py', 'README'], code: 4 },
    { title: 'Terminal', at: [59.5, 0, 40.5, 56], terminal: true, tabs: ['tests', 'git', '~'], lines: [['$ pytest -q', 'said'], '............', '....', ['16 passed in 2.1s', 'good'], ['$ _', 'said']] },
    { title: 'Notes', at: [59.5, 58, 40.5, 42], doc: 8 },
  ] },
  /** The same trade another evening: the second workspace, with the documentation open. */
  reviewer: { system: 'linux', name: 'build-02', tiles: linux, space: 1, panes: [
    { title: 'Changes to review', at: [0, 0, 42, 100], mail: [['Parcel labels', 'Longer names on one line'], ['Stock report', 'Dates in local time'], ['Sign-in page', 'Clearer error text'], ['Backups', 'Keep fourteen days'], ['Printing', 'Try twice, then say so']], unread: 2 },
    { title: 'Editor', at: [43.5, 0, 56.5, 62], tabs: ['report.ts', 'dates.ts'], code: 11 },
    { title: 'Terminal', at: [43.5, 64, 56.5, 36], terminal: true, tabs: ['git', 'server'], lines: [['$ git status -sb', 'said'], '## report-dates', ' M src/dates.ts'] },
  ] },
  /** Looks after machines: shells on several of them, and the mail. */
  operations: { system: 'linux', name: 'ops-desk', tiles: linux, panes: [
    { title: 'Terminal', at: [0, 0, 60, 60], terminal: true, tabs: ['print-01', 'mail-01', 'wifi-01', '~'], lines: [['ops@print-01:~$ uptime', 'said'], ' 21:04  up 41 days, 2 users', ['ops@print-01:~$ df -h /', 'said'], 'Size  Used  Avail  Use%', '58G   21G   35G    38%'] },
    { title: 'Terminal', at: [0, 62, 60, 38], terminal: true, tabs: ['build-01'], lines: [['ops@build-01:~$ sudo apt update', 'said'], 'All packages are up to date.'] },
    { title: 'Mail', at: [61.5, 0, 38.5, 100], mail: [['Facilities', 'Lift service on Thursday'], ['Print room', 'Toner has arrived'], ['Rota', 'Swaps for next week'], ['Supplier', 'Your order is on its way'], ['Library', 'Two books are due'], ['Canteen', 'Menu for the week']], unread: 1 },
  ] },
  /** Watches: graphs, with a console under them. */
  watching: { system: 'linux', name: 'watch-02', tiles: linux, panes: [
    { title: 'Network', at: [0, 0, 49, 64], charts: ['wifi-01 · in and out', 'print-01 · jobs an hour'] },
    { title: 'Storage', at: [50.5, 0, 49.5, 64], charts: ['build-01 · disk', 'mail-01 · queue'] },
    { title: 'Terminal', at: [0, 66, 100, 34], terminal: true, tabs: ['wifi-01', 'mail-01'], lines: [['ops@wifi-01:~$ ip -br link', 'said'], 'eth0   UP     wlan0   UP     wlan1   UP'] },
  ] },
  lockedLinux: { system: 'linux', name: '', tiles: [], panes: [], locked: 'Mira Holt' },
  /** Office work, on Windows. */
  mail: { system: 'windows', name: 'Front office', tiles: office, panes: [
    { title: 'Mail', at: [2, 3, 62, 80], mail: [['Reception', 'Visitors on Thursday'], ['Accounts', 'Invoices for approval'], ['Rosa Lind', 'Minutes from today'], ['Training', 'Fire drill dates'], ['Post room', 'A parcel is waiting'], ['Travel', 'Your train tickets']], unread: 2 },
    { title: 'Calendar', at: [58, 18, 40, 78], table: [['Mon', 'Tue', 'Wed', 'Thu', 'Fri'], ['9:00', '', '10:30', '', '9:15'], ['', '13:00', '', '14:00', '']] },
  ] },
  accounts: { system: 'windows', name: 'Accounts', tiles: office, panes: [
    { title: 'Costs by month', at: [2, 2, 66, 92], table: [['Item', 'April', 'May', 'June'], ['Paper', '118', '96', '131'], ['Postage', '240', '262', '251'], ['Heating', '610', '402', '188'], ['Repairs', '75', '0', '320'], ['Travel', '94', '133', '87']] },
    // The sum of April.
    { title: 'Calculator', at: [70, 38, 28, 56], art: { w: 200, h: 240, draw: (g) => {
      g.fillStyle = '#1a242214'
      g.fillRect(10, 12, 180, 44)
      g.fillStyle = '#1a2422'
      g.font = "600 28px 'Source Sans 3 Variable', sans-serif"
      g.fillText('1 137', 116, 36)
      for (let i = 0; i < 16; i++) { g.fillStyle = i % 4 === 3 ? '#2f7f73' : '#1a24221f'; g.fillRect(10 + (i % 4) * 46, 68 + Math.floor(i / 4) * 42, 40, 36) }
    } } },
  ] },
  writing: { system: 'windows', name: 'Editorial', tiles: office, panes: [
    { title: 'Chapter 7, third draft', at: [3, 2, 56, 94], doc: 21 },
    { title: 'Comments', at: [61, 8, 36, 80], mail: [['Rosa', 'Cut this paragraph?'], ['Tom', 'Check the date'], ['Rosa', 'Lovely ending'], ['Ines', 'New cover sketch']], unread: 1 },
  ] },
  /** A plan on the drawing board, and the folder it came from. */
  drawing: { system: 'windows', name: 'Studio', tiles: office, panes: [
    { title: 'Ground floor, sheet 3', at: [2, 2, 70, 94], art: { w: 700, h: 520, draw: (g) => {
      g.fillStyle = '#f1f4f3'
      g.fillRect(0, 0, 700, 520)
      g.strokeStyle = '#2f5c6e'
      g.lineWidth = 6
      g.strokeRect(70, 60, 560, 390)
      g.lineWidth = 4
      g.beginPath()
      for (const [a, b, c, d] of [[290, 60, 290, 230], [290, 290, 290, 450], [70, 250, 210, 250], [290, 180, 630, 180], [470, 180, 470, 330], [470, 390, 470, 450]]) { g.moveTo(a, b); g.lineTo(c, d) }
      g.stroke()
      g.lineWidth = 1.5
      g.beginPath()
      for (const [px, py] of [[290, 290], [210, 250], [470, 390]]) { g.moveTo(px, py); g.arc(px, py, 60, -Math.PI / 2, 0) }
      for (let i = 0; i < 9; i++) { g.moveTo(330 + i * 14, 80); g.lineTo(330 + i * 14, 150) }
      g.moveTo(70, 485); g.lineTo(630, 485)
      g.stroke()
    } } },
    { title: 'Files', at: [70, 20, 28, 70], table: [['Name'], ['Sheet 1'], ['Sheet 2'], ['Sheet 3'], ['Photos'], ['Letters']] },
  ] },
  lockedWindows: { system: 'windows', name: '', tiles: [], panes: [], locked: 'Tom Adair' },
} satisfies Record<string, Picture>

export type Desk = keyof typeof desks

const trades: Record<string, Desk[]> = {
  machines: ['developer', 'operations', 'watching', 'reviewer', 'lockedLinux', 'developer', 'mail'],
  making: ['drawing', 'writing', 'mail', 'drawing', 'lockedWindows'],
  office: ['accounts', 'mail', 'writing', 'accounts', 'mail', 'lockedWindows'],
}
const trade: Record<string, keyof typeof trades> = { veyra: 'machines', tidewater: 'machines', kiln: 'making', lumen: 'making', foxglove: 'making', slate: 'making' }

/** Whose desk it is decides what is on it; the number, from 0 to 9, which of their desks. */
export function deskOf(company: string | undefined, n: number): Desk {
  const list = trades[trade[company ?? ''] ?? 'office']
  return list[n % list.length]
}
