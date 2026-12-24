/**
 * What the video wall shows, from the simulation: who may reach the server, what has just happened and how the main
 * systems are. The wall is three panels side by side, and each is drawn on its own so no words cross a join.
 */
import { connections, type Site } from '../site/model'
import { plain } from '../world/plain'

const SANS = '"Source Sans 3 Variable", sans-serif'
const amber = '#ffb65c', red = '#ff8a78', green = '#8fe0a8', pale = '#dbe6ef', dim = '#8fa3b5'
/** Records that are worth a second look. */
const worrying = ['failed', 'outbound', 'log-cleared', 'task-created', 'account-created', 'service-install']
const services: Record<number, string> = { 3389: 'Remote desktop', 443: 'Secure web', 22: 'SSH', 445: 'File sharing' }

/** How far an intrusion has got, which the wall and the server's screen show as it happens. */
export type Trouble = { tries: number; inside?: string; renamed: boolean; note: boolean; dark: boolean; lost: boolean; thrown: boolean }
export const calm: Trouble = { tries: 0, renamed: false, note: false, dark: false, lost: false, thrown: false }

type Line = { text: string; color?: string; size?: number; bold?: boolean; gap?: number }

/** Words on as many lines as they need, never wider than the panel and never past its foot. */
function write(g: CanvasRenderingContext2D, left: number, wide: number, foot: number, lines: Line[]) {
  let y = 100
  for (const { text, color = pale, size = 40, bold, gap = 0 } of lines) {
    y += gap
    g.font = `${bold ? 700 : 500} ${size}px ${SANS}`
    g.fillStyle = color
    let row = ''
    const rows: string[] = []
    for (const word of text.split(' ')) {
      if (row && g.measureText(`${row} ${word}`).width > wide) { rows.push(row); row = word } else row = row ? `${row} ${word}` : word
    }
    rows.push(row)
    if (y + rows.length * size * 1.2 > foot) return
    for (const r of rows) { g.fillText(r, left, y + size * 0.6, wide); y += size * 1.2 }
  }
}

/**
 * `quiet` is when a job began: of what happened before then, the wall shows only the symptom (the name lookups) and
 * what the player has pinned. The rest is theirs to find in the log.
 */
export function drawWall(g: CanvasRenderingContext2D, w: number, h: number, site: Site | undefined, quiet = 0, pinned: { host: string; summary: string }[] = [], trouble: Trouble = calm) {
  const third = w / 3, wide = third - 56
  g.textBaseline = 'middle'
  // The panels turn red one after another as more of the system is lost.
  const reds = trouble.lost ? 3 : trouble.renamed ? 2 : trouble.inside ? 1 : 0
  const panel = (i: number, title: string, lines: Line[]) => {
    g.fillStyle = i < reds ? '#3a1217' : '#0d1a28'
    g.fillRect(i * third + 10, 12, third - 20, h - 24)
    g.fillStyle = i < reds ? red : amber
    g.font = `700 44px ${SANS}`
    g.fillText(title, i * third + 28, 50, wide)
    write(g, i * third + 28, wide, h - 18, lines)
  }
  if (!site) return
  const { forwards, blocked } = site.firewall, outside = connections(site)

  const access: Line[] = []
  if (trouble.inside) access.push({ text: 'SOMEBODY IS IN', color: red, bold: true, size: 52 })
  // One large number with a short label; once somebody is in, that is the news instead.
  else if (trouble.tries >= 4) access.push({ text: String(trouble.tries), color: red, bold: true, size: 92 }, { text: 'wrong passwords', color: red, size: 32 })
  for (const f of forwards) {
    const device = site.devices[f.device]
    access.push({ text: `${services[f.port] ?? 'Port ' + f.port} on ${device?.name ?? f.device}`, bold: true, gap: 10 })
    access.push(device?.isolated ? { text: 'Cut off from every network', color: amber }
      : f.from === 'any' ? { text: 'OPEN to anyone on the internet', color: red, bold: true }
        : f.from === 'off' || !f.from.length ? { text: 'Closed to the internet', color: green }
          : { text: `Only from ${f.from.join(', ')}`, color: green })
  }
  if (!forwards.length) access.push({ text: 'Nothing is open to the internet.', color: green })
  access.push({ text: outside.length ? `In from outside now: ${outside.map((c) => `${c.user} (${c.source})`).join(', ')}` : 'Nobody is in from outside.', color: outside.length ? amber : dim, gap: 14 })
  if (blocked.length) access.push({ text: `Blocked: ${blocked.join(', ')}`, color: dim })
  panel(0, 'WHO CAN GET IN', access)

  // The same thing over and over is one line with a count.
  const said = new Map<string, { at: number; times: number; kind: string }>()
  for (const e of site.events) {
    const text = plain(e), had = said.get(text)
    if (e.time <= quiet && e.kind !== 'dns' && !pinned.some((p) => p.host === e.computer && p.summary === text)) continue
    said.delete(text)
    said.set(text, { at: e.time, times: (had?.times ?? 0) + 1, kind: e.kind })
  }
  const recent = [...said].slice(-3).reverse()
  panel(1, 'LATEST, newest first', recent.length ? recent.map(([text, e]) => ({
    text: `${new Date(e.at).toUTCString().slice(0, 3)} ${new Date(e.at).toISOString().slice(11, 16)}  ${text}${e.times > 1 ? ` (${e.times} times)` : ''}`, size: 34, gap: 16,
    color: worrying.includes(e.kind) ? red : e.kind === 'blocked' ? green : pale,
  })) : [{ text: 'No attempts yet.', color: dim }, { text: 'Sign-ins and refused connections show here as they happen.', color: dim, gap: 10 }])

  const systems = Object.values(site.devices).filter((d) => d.kind === 'server' || d.kind === 'firewall' || d.kind === 'router')
  const wallOf: Line[] = [{ text: 'Firewall', bold: true, gap: 10 }, { text: `Running, ${blocked.length ? `${blocked.length} address${blocked.length > 1 ? 'es' : ''} blocked` : 'nothing blocked'}`, color: green, size: 35 }]
  if (trouble.renamed) wallOf.unshift({ text: trouble.lost ? 'RECORDS LOST' : 'Files are being renamed', color: red, bold: true, size: 44 })
  if (trouble.thrown) wallOf.push({ text: 'Staff account locked: elena.vance', color: amber, size: 35 })
  panel(2, 'MAIN SYSTEMS', [...wallOf, ...systems.filter((d) => d.kind !== 'firewall').slice(0, 4).flatMap((d): Line[] => {
    const here = d.sessions?.length ?? 0, far = d.sessions?.filter((s) => s.source).length ?? 0
    return [{ text: d.name, bold: true, gap: 10 }, d.isolated ? { text: 'Cut off from the network', color: amber, size: 35 }
      : { text: `Running${here ? `, ${here} signed in` : ''}${far ? `, ${far} from outside` : ''}`, color: green, size: 35 }]
  })])
}
