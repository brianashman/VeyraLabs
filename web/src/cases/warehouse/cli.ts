/** The simulated switch's command line: a small part of Cisco's IOS, enough to configure this network. */
import { configure, inPort, looped, portUp, storm, reload, save, unsaved, type Config, type Port, type Site, type Switch } from '../../site/model'

export type Mode = { at: 'exec' } | { at: 'config' } | { at: 'if'; ports: number[] } | { at: 'vlan'; vlan: number }

export const prompt = (mode: Mode) => `sw-bay${{ exec: '', config: '(config)', if: '(config-if)', vlan: '(config-vlan)' }[mode.at]}#`

/** Words may be cut short, as on a real switch: "sh int status", "sw acc vlan 10". Returns what follows the pattern. */
function match(words: string[], pattern: string): string[] | undefined {
  const want = pattern.split(' ')
  if (words.length < want.length) return
  return want.every((w, i) => w.startsWith(words[i])) ? words.slice(want.length) : undefined
}

/** The pattern and nothing after it, so that "sh run" typed on a port is not taken for "shutdown". */
const is = (words: string[], pattern: string) => match(words, pattern)?.length === 0

/** "g0/3", "gi0/3", "gigabitethernet 0/3", "range gi0/5-6" or "range g0/5,g0/8". */
function portsIn(words: string[]): number[] | undefined {
  const range = !!words[0] && 'range'.startsWith(words[0])
  const text = words.slice(range ? 1 : 0).join('')
  const found: number[] = []
  for (const piece of text.split(',')) {
    const m = /^(?:g[a-z]*)?0\/(\d+)(?:-(?:(?:g[a-z]*)?0\/)?(\d+))?$/.exec(piece)
    if (!m) return
    const from = Number(m[1]), to = Number(m[2] ?? m[1])
    if (from < 1 || to > 12 || to < from || (!range && to !== from)) return
    for (let n = from; n <= to; n++) found.push(n)
  }
  return found.length && (range || found.length === 1) ? found : undefined
}

const setPorts = (running: Config, ports: number[], change: (p: Port) => Port): Config =>
  ({ ...running, ports: running.ports.map((p, i) => ports.includes(i + 1) ? change(p) : p) })

const status = (site: Site, n: number) => site.switch!.tripped.includes(n) ? 'err-disabled' : !site.switch!.running.ports[n - 1].up ? 'disabled' : site.switch!.running.ports[n - 1].mode === 'access' && !site.switch!.running.vlans[site.switch!.running.ports[n - 1].vlan] ? 'inactive' : inPort(site, n) || site.spare?.length === 2 && site.spare.includes(n) ? 'connected' : 'notconnect'

export const interfaceTable = (site: Site) => ['Port     Status        VLAN   Name', ...site.switch!.running.ports.map((p, i) =>
  `Gi0/${i + 1}`.padEnd(9) + status(site, i + 1).padEnd(14) + String(p.mode === 'trunk' ? 'trunk' : p.vlan).padEnd(7) + (p.name ?? ''))]

function configText(config: Config) {
  const lines: string[] = config.stp ? [] : ['no spanning-tree vlan 1-4094']
  for (const [id, name] of Object.entries(config.vlans)) if (id !== '1') lines.push(`vlan ${id}`, ` name ${name}`)
  config.ports.forEach((p, i) => {
    lines.push(`interface GigabitEthernet0/${i + 1}`)
    if (p.name) lines.push(` description ${p.name}`)
    lines.push(p.mode === 'trunk' ? ' switchport mode trunk' : ` switchport access vlan ${p.vlan}`)
    if (p.secure) lines.push(' switchport port-security')
    if (!p.up) lines.push(' shutdown')
  })
  return lines
}

/** What spanning tree is doing, and which ports it has had to block. */
function tree(site: Site) {
  if (!site.switch!.running.stp) return ['No spanning tree instance exists. (It is turned off on this switch.)']
  const loop = looped(site)
  return ['Port     Role   State', ...site.switch!.running.ports.flatMap((_, i) => {
    const n = i + 1, up = portUp(site, n) && (inPort(site, n) || site.spare?.includes(n))
    const blocked = loop && n === Math.max(...loop)
    return up ? [`Gi0/${n}`.padEnd(9) + (blocked ? 'Altn   BLK (blocking a loop)' : 'Desg   FWD')] : []
  })]
}

const HELP: Record<Mode['at'], string[]> = {
  exec: ['configure terminal', 'show interfaces status', 'show vlan brief', 'show mac address-table', 'show port-security', 'show spanning-tree', 'show running-config', 'show startup-config', 'write memory', 'reload'],
  config: ['interface gi0/3            (or: interface range gi0/5-6)', 'spanning-tree vlan 1-4094', 'vlan 40', 'no vlan 40', 'exit', 'end'],
  if: ['switchport mode access | trunk', 'switchport access vlan 10', 'switchport port-security', 'no switchport port-security', 'shutdown', 'no shutdown', 'description PACKING', 'exit', 'end'],
  vlan: ['name PACKING', 'exit', 'end'],
}

export function run(before: Site, mode: Mode, line: string): { site: Site; mode: Mode; out: string[] } {
  const sw: Switch = before.switch!
  const raw = line.trim().split(/\s+/), words = raw.map((w) => w.toLowerCase())
  const done = (site: Site = before, next: Mode = mode, out: string[] = []) => {
    const shut = site.switch!.tripped.filter((n) => !sw.tripped.includes(n))
    const flap = storm(site) !== undefined ? [`%MAC_FLAP: hosts are flapping between Gi0/${site.spare![0]} and Gi0/${site.spare![1]}. The CPU is at 99%.`] : []
    return { site, mode: next, out: [...out, ...flap, ...shut.map((n) => `%PORT_SECURITY: unknown device on Gi0/${n}, port is now err-disabled`)] }
  }
  const bad = () => done(before, mode, ['% Invalid input. Type ? for the commands here.'])
  if (!words[0]) return done()
  if (words[0] === '?' || words[0] === 'help') return done(before, mode, HELP[mode.at])
  if (words[0] === 'end') return done(before, { at: 'exec' })
  if (words[0] === 'exit') return done(before, mode.at === 'if' || mode.at === 'vlan' ? { at: 'config' } : { at: 'exec' })

  // "do" runs a show or save command from inside configuration.
  if (mode.at !== 'exec' && words[0] === 'do') {
    const inner = run(before, { at: 'exec' }, raw.slice(1).join(' '))
    return { ...inner, mode }
  }

  if (mode.at === 'exec') {
    if (match(words, 'enable')) return done()
    if (match(words, 'configure terminal') || (words.length === 1 && words[0].length >= 4 && match(words, 'configure'))) return done(before, { at: 'config' }, ['Enter configuration commands, one per line.'])
    if (match(words, 'write') || match(words, 'write memory') || match(words, 'copy running-config startup-config') || (words[0] === 'wr')) {
      return done(save(before), mode, ['Building configuration...', '[OK]'])
    }
    if (match(words, 'reload')) {
      return done(reload(before), mode, [unsaved(before) ? 'Reloading. Unsaved changes are gone.' : 'Reloading.', '[up]'])
    }
    if (match(words, 'show interfaces status') || match(words, 'show interface status')) return done(before, mode, interfaceTable(before))
    if (match(words, 'show vlan brief') || match(words, 'show vlan')) {
      return done(before, mode, ['VLAN  Name        Ports', ...Object.entries(sw.running.vlans).map(([id, name]) =>
        id.padEnd(6) + name.padEnd(12) + sw.running.ports.flatMap((p, i) => p.mode === 'access' && p.vlan === Number(id) ? [i + 1] : []).join(', '))])
    }
    if (match(words, 'show mac address-table')) {
      return done(before, mode, ['VLAN   MAC address      Port', ...sw.running.ports.flatMap((p, i) => {
        const there = inPort(before, i + 1)
        return there && portUp(before, i + 1) ? [`${String(p.mode === 'trunk' ? 'trunk' : p.vlan).padEnd(7)}${there.mac}   Gi0/${i + 1}`] : []
      }), 'Makers: 4b10 stock kit, 4b20 guest Wi-Fi, 4b30 cameras, 4b00 router.'])
    }
    if (match(words, 'show spanning-tree')) return done(before, mode, tree(before))
    if (match(words, 'show port-security')) {
      const secure = sw.running.ports.flatMap((p, i) => p.secure ? [`Gi0/${i + 1}`.padEnd(9) + (sw.learnt[i + 1] ?? '(nothing yet)').padEnd(17) + (sw.tripped.includes(i + 1) ? 'SHUT: saw another device' : 'ok')] : [])
      return done(before, mode, secure.length ? ['Port     Remembers        State', ...secure] : ['Port security is off on every port.'])
    }
    if ((words.length > 2) && (match(words.slice(0, 3), 'show running-config interface') ?? match(words.slice(0, 3), 'show running-config int'))) {
      const ports = portsIn(words.slice(3))
      if (!ports) return done(before, mode, ['% No such interface. The ports are gi0/1 to gi0/12.'])
      const all = configText(sw.running)
      return done(before, mode, ports.flatMap((n) => { const from = all.indexOf(`interface GigabitEthernet0/${n}`), to = all.findIndex((l, i) => i > from && l.startsWith('interface')); return all.slice(from, to < 0 ? undefined : to) }))
    }
    if (match(words, 'show running-config')) return done(before, mode, configText(sw.running))
    if (match(words, 'show startup-config')) return done(before, mode, configText(sw.startup))
    if (match(words, 'show')) return done(before, mode, ['% Try: ' + HELP.exec.filter((h) => h.startsWith('show')).join(' | ')])
    return bad()
  }

  // From any configuration mode, another interface or VLAN can be chosen.
  let rest = match(words, 'interface')
  if (rest) {
    const ports = portsIn(rest)
    return ports ? done(before, { at: 'if', ports }) : done(before, mode, ['% No such interface. The ports are gi0/1 to gi0/12.'])
  }
  const no = words[0] === 'no' ? words.slice(1) : undefined
  if ((rest = match(words, 'vlan')) && mode.at !== 'if') {
    const id = Number(rest[0])
    if (!Number.isInteger(id) || id < 2 || id > 4094 || rest.length !== 1) return bad()
    const vlans = sw.running.vlans[id] ? sw.running.vlans : { ...sw.running.vlans, [id]: `VLAN${String(id).padStart(4, '0')}` }
    return done(configure(before, { ...sw.running, vlans }), { at: 'vlan', vlan: id })
  }
  if (no && (rest = match(no, 'vlan')) && mode.at !== 'if') {
    const id = Number(rest[0])
    if (id < 2 || !sw.running.vlans[id]) return bad()
    const vlans = { ...sw.running.vlans }
    delete vlans[id]
    return done(configure(before, { ...sw.running, vlans }), { at: 'config' })
  }
  // "spanning-tree vlan 1-4094", "spanning-tree mode rapid-pvst": either turns it back on.
  if (mode.at === 'config' && match(words, 'spanning-tree') && words.length > 1) return done(configure(before, { ...sw.running, stp: true }), mode)
  if (mode.at === 'config' && no && match(no, 'spanning-tree')) return done(configure(before, { ...sw.running, stp: false }), mode)
  if (mode.at === 'vlan') {
    if ((rest = match(words, 'name')) && rest.length === 1) return done(configure(before, { ...sw.running, vlans: { ...sw.running.vlans, [mode.vlan]: raw[raw.length - 1].slice(0, 11) } }))
    return bad()
  }
  if (mode.at !== 'if') return bad()

  const change = (c: (p: Port) => Port, out: string[] = []) => done(configure(before, setPorts(sw.running, mode.ports, c)), mode, out)
  if (is(words, 'switchport mode access')) return change((p) => ({ ...p, mode: 'access' }))
  if (is(words, 'switchport mode trunk')) return change((p) => ({ ...p, mode: 'trunk' }))
  if ((rest = match(words, 'switchport access vlan')) && rest.length === 1) {
    const id = Number(rest[0])
    if (!Number.isInteger(id) || id < 1 || id > 4094) return bad()
    if (sw.running.vlans[id]) return change((p) => ({ ...p, vlan: id }))
    // As on the real thing, naming a VLAN that does not exist creates it.
    const made = { ...sw.running, vlans: { ...sw.running.vlans, [id]: `VLAN${String(id).padStart(4, '0')}` } }
    return done(configure(before, setPorts(made, mode.ports, (p) => ({ ...p, vlan: id }))), mode, [`% Access VLAN does not exist. Creating vlan ${id}`])
  }
  if (is(words, 'switchport port-security')) return change((p) => ({ ...p, secure: true }), ['Port security on: the port remembers the first device it sees.'])
  if (is(words, 'switchport port-security mac-address sticky')) return change((p) => ({ ...p, secure: true }))
  if (no && is(no, 'switchport port-security')) return change((p) => ({ ...p, secure: false }))
  if (no && is(no, 'shutdown')) return change((p) => ({ ...p, up: true }))
  if (is(words, 'shutdown')) return change((p) => ({ ...p, up: false }))
  if ((rest = match(words, 'description')) && rest.length) return change((p) => ({ ...p, name: raw.slice(1).join(' ').slice(0, 24) }))
  return bad()
}
