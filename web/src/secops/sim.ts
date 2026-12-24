/** The security room's typed consoles: each line becomes changes to the shared site model. */
import { setBadge } from '../site/physical'
import { block, configure, connections, drop, endSession, inPort, record, removeAccount, removeFile, save, setAccount, setDevice, setForward, setProcess, setService, type Port, type Site } from '../site/model'

export type Console = 'fw' | 'dc' | 'rds' | 'stock' | 'sw' | 'access'

const serverHelp = ['quser                      who is signed in', 'logoff <id>                end a session', 'Get-Service    Stop-Service <name>    sc.exe delete <name>',
  'Get-Process    Stop-Process -Name <name>', 'dir                        files that stand out', 'Remove-Item <file name>', 'wevtutil epl Security <file>   keep a copy of the security log',
  'Get-ScheduledTask    Unregister-ScheduledTask <name>', 'Test-Backup    Restore-Backup          the backup drive plugged in']

export const consoles: Record<Console, { title: string; prompt: string; help: string[] }> = {
  fw: {
    title: 'Firewall', prompt: 'firewall>',
    help: ['show rules                 port forwards and the block list', 'show states                connections from outside', 'forward 3389 off           close a port forward',
      'forward 3389 only <ip>     let just this address use it', 'forward 3389 any           open it to everyone', 'block <ip>    unblock <ip>', 'kill <ip>                  drop connections from an address',
      'isolate STO-RDS01          cut it off from every network    restore STO-RDS01'],
  },
  dc: { title: 'Domain controller', prompt: 'PS DC>', help: ['Get-ADUser <name>', 'Disable-ADAccount <name>', 'Enable-ADAccount <name>', 'Set-ADAccountPassword <name> -Reset', 'Unlock-ADAccount <name>',
    'Get-ADDefaultDomainPasswordPolicy', 'Set-ADDefaultDomainPasswordPolicy -LockoutThreshold <wrong tries>', 'Get-ADUser -Filter *      every account    Remove-ADUser <name>'] },
  rds: { title: 'STO-RDS01 · remote desktop server', prompt: 'PS STO-RDS01>', help: serverHelp },
  stock: { title: 'Stock server', prompt: 'PS STOCK>', help: serverHelp },
  access: {
    title: 'Badges and doors', prompt: 'access>',
    help: ['show badges                who holds what', 'show doors                 who may enter', 'show log                   every badge read',
      'revoke <badge>', 'issue <holder> <role,role>  a new badge', 'restore <badge>'],
  },
  sw: {
    title: 'sw-bay · switch', prompt: 'sw-bay#',
    help: ['show ports                 state of every port', 'show mac                   which hardware address is on which port', 'shutdown <port>    no shutdown <port>',
      'port-security <port>       let only the device on it now use it', 'write memory               keep the changes after a power cut'],
  },
}

const ip = /^(\d{1,3}\.){3}\d{1,3}$/
const leaf = (path: string) => path.split('\\').pop()!.toLowerCase()

/** One typed line: what it prints, and the site after it. */
export function run(at: Console, line: string, site: Site): { out: string[]; site: Site } {
  const said = line.trim().replace(/\s+/g, ' ')
  const low = said.toLowerCase().replace(/"/g, '')
  const words = low.split(' ')
  const same = (out: string[]) => ({ out, site })
  const to = (next: Site, out: string[] = []) => ({ out, site: next })
  const unknown = () => same([`'${said}' is not recognised here. Type help.`])
  if (!said) return same([])
  if (low === 'help' || low === '?') return same(consoles[at].help)

  if (at === 'fw') {
    const { forwards, blocked } = site.firewall
    if (low === 'show rules') {
      return same([...forwards.map((f) => `forward tcp/${f.port} -> ${site.devices[f.device].name}   from ${f.from === 'any' ? 'ANY' : f.from === 'off' ? 'nobody (off)' : f.from.join(', ')}`),
        ...(forwards.length ? [] : ['No port forwards.']), `blocked: ${blocked.join(', ') || 'none'}`])
    }
    if (low === 'show states') {
      const open = connections(site)
      return same(open.length ? open.map((c) => `${c.source} -> ${site.devices[c.device].name}  ESTABLISHED (${c.user})`) : ['No connections from outside.'])
    }
    if (words[0] === 'forward' && forwards.some((f) => f.port === Number(words[1]))) {
      const port = Number(words[1])
      if (words[2] === 'off') return to(setForward(site, port, 'off'), ['Closed. Open connections stay until killed.'])
      if (words[2] === 'any') return to(setForward(site, port, 'any'), [`${port} is open to the internet.`])
      if (words[2] === 'only' && ip.test(words[3] ?? '')) return to(setForward(site, port, [words[3]]), [`${port} now accepts ${words[3]} only. Open connections stay until killed.`])
    }
    if ((words[0] === 'block' || words[0] === 'unblock') && ip.test(words[1] ?? '')) return to(block(site, words[1], words[0] === 'block'), [`${words[1]} ${words[0]}ed.`])
    if ((words[0] === 'isolate' || words[0] === 'restore') && words[1] === site.devices.rds?.name.toLowerCase()) {
      const held = words[0] === 'isolate', server = site.devices.rds, unplugged = site.gear?.lead === 'out'
      const off = held || unplugged
      return to({ ...site, devices: { ...site.devices, rds: { ...server, held, isolated: off, sessions: off ? [] : server.sessions } } },
        [held ? `${server.name} is cut off. Every session on it has ended, and nobody can use it.`
          : unplugged ? `${server.name} is no longer cut off by command, but its cable is still out.` : `${server.name} is back on the network.`])
    }
    if (words[0] === 'kill' && ip.test(words[1] ?? '')) {
      const had = connections(site).filter((c) => c.source === words[1]).length
      return to(drop(site, words[1]), [`${had} connection(s) dropped.`])
    }
  }

  if (at === 'dc') {
    if (words[0] === 'get-addefaultdomainpasswordpolicy') return same([`LockoutThreshold : ${site.lockout ?? 0}${site.lockout ? '' : '   (accounts are never locked)'}`])
    if (words[0] === 'set-addefaultdomainpasswordpolicy') {
      const many = Number(words[words.indexOf('-lockoutthreshold') + 1])
      if (!words.includes('-lockoutthreshold') || !Number.isInteger(many) || many < 0) return same(['Add -LockoutThreshold and a number, for example: -LockoutThreshold 5'])
      return to({ ...site, lockout: many || undefined }, [many ? `${many} wrong passwords now lock an account.` : 'Accounts are never locked.'])
    }
    if (words[0] === 'get-aduser' && words[1] === '-filter') return same(Object.values(site.accounts).map((a) => `${a.enabled ? 'enabled ' : 'disabled'} ${a.name.padEnd(20)} ${a.groups.join(', ')}`))
    const name = words.find((w) => site.accounts[w])
    if (words[0] === 'remove-aduser' && name) return to(removeAccount(site, name), [`${name} removed.`])
    if (!name) return /adaccount|aduser/.test(words[0]) ? same(['Cannot find an account with that name.']) : unknown()
    const account = site.accounts[name]
    if (words[0] === 'get-aduser') return same([`SamAccountName : ${account.name}`, `Enabled        : ${account.enabled ? 'True' : 'False'}`, `LockedOut      : ${account.locked ? 'True' : 'False'}`, `PasswordLastSet: ${account.passwordReset ? 'just now' : 'months ago'}`, `MemberOf       : ${account.groups.join(', ')}`])
    if (words[0] === 'disable-adaccount') return to(setAccount(site, name, { enabled: false }))
    if (words[0] === 'enable-adaccount') return to(setAccount(site, name, { enabled: true }))
    if (words[0] === 'unlock-adaccount') return to(setAccount(site, name, { locked: false }))
    if (words[0] === 'set-adaccountpassword') {
      return words.includes('-reset') ? to(setAccount(site, name, { passwordReset: true }), ['New password set.']) : same(['Add -Reset to set a new one without knowing the old one.'])
    }
  }

  if (at === 'rds' || at === 'stock') {
    const device = site.devices[at]
    const sessions = device.sessions ?? [], services = Object.entries(device.services ?? {}), processes = device.processes ?? [], files = device.files ?? []
    if (low === 'quser') return same(sessions.length ? [' USERNAME     ID   FROM', ...sessions.map((s) => ` ${s.user.padEnd(12)} ${s.id}    ${s.source ?? 'console'}`)] : ['No User exists for *'])
    if (words[0] === 'logoff') return sessions.some((s) => s.id === Number(words[1])) ? to(endSession(site, at, Number(words[1]))) : same([`Session ${words[1] ?? ''} not found.`])
    const service = services.find(([name]) => words.includes(name.toLowerCase()))
    if (words[0] === 'get-service') {
      const list = (service ? [service] : services).filter(([, s]) => s.state !== 'deleted')
      return same(list.length ? list.map(([name, s]) => `${s.state.padEnd(8)} ${name}   ${s.start}`) : ['Nothing unusual is installed.'])
    }
    if ((words[0] === 'stop-service' || (words[0] === 'sc.exe' && words[1] === 'delete')) && service) {
      const [name, s] = service
      if (s.state === 'deleted') return same([`There is no service called ${name}.`])
      if (words[0] === 'stop-service') return to(setProcess(setService(site, at, name, { state: 'stopped' }), at, name.toLowerCase().replace('svc', ''), false))
      return to(setService(site, at, name, { state: 'deleted' }), ['[SC] DeleteService SUCCESS'])
    }
    if (words[0] === 'get-process') return same(processes.length ? ['  Name', ...processes.map((p) => `  ${p}`)] : ['Nothing unusual is running.'])
    if (words[0] === 'stop-process') {
      const name = processes.find((p) => words.includes(p))
      if (!name) return same(['Cannot find a process with that name.'])
      const next = setProcess(site, at, name, false)
      const owner = services.find(([n, s]) => s.state === 'running' && n.toLowerCase().startsWith(name))
      return to(owner ? setService(next, at, owner[0], { state: 'stopped' }) : next)
    }
    const tasks = device.tasks ?? []
    if (words[0] === 'get-scheduledtask') return same(tasks.length ? ['  TaskName', ...tasks.map((t) => `  ${t}`)] : ['No tasks worth listing.'])
    if (words[0] === 'unregister-scheduledtask') {
      const task = tasks.find((t) => words.includes(t.toLowerCase()))
      return task ? to(record(setDevice(site, at, { tasks: tasks.filter((t) => t !== task) }), { computer: at, kind: 'task-removed', fields: { name: task } }), [`${task} removed.`]) : same(['No task has that name.'])
    }
    if (words[0] === 'test-backup' || words[0] === 'restore-backup') {
      const gear = site.gear, drive = gear && (['friday', 'sunday'] as const).find((d) => gear.drives[d] === 'server')
      if (!gear || !drive) return same(['No backup drive is plugged into this server.'])
      const bad = gear.infected.includes(drive)
      if (words[0] === 'test-backup') return to({ ...site, gear: { ...gear, tested: [...new Set([...gear.tested, drive])] } }, [`Looking through the ${drive} backup…`, bad ? 'FOUND  C:\\ProgramData\\winhealth\\winhealth.exe   This backup already has the program in it.' : 'Nothing that should not be there.'])
      if (!device.isolated) return same(['Refused: cut the server off before restoring it, or they watch you do it.'])
      const clean = { ...device, services: bad ? device.services : {}, processes: bad ? device.processes : [], files: bad ? device.files : [], tasks: bad ? device.tasks : [], sessions: [] }
      return to(record({ ...site, devices: { ...site.devices, [at]: clean }, gear: { ...gear, restored: drive } }, { computer: at, kind: 'restored', fields: { from: drive } }),
        [`Rebuilt from the ${drive} backup.`, ...(gear.tested.includes(drive) ? [] : ['You did not look through it first.'])])
    }
    if (words[0] === 'wevtutil' && words[1] === 'epl') {
      if (words[2] !== 'security' || !words[3]) return same(['wevtutil epl Security <file>, for example: wevtutil epl Security E:\\evidence\\sec.evtx'])
      return to({ ...site, devices: { ...site.devices, [at]: { ...device, logsSaved: site.clock } } }, ['The security log was copied.'])
    }
    if (words[0] === 'dir' || words[0] === 'get-childitem') return same(files.length ? files : ['Nothing unusual here.'])
    if (words[0] === 'remove-item') {
      // By its name, or by the folder it sits in.
      const file = files.find((f) => low.includes(leaf(f)) || words.some((w) => w === f.slice(0, f.lastIndexOf('\\')).toLowerCase()))
      if (!file) return same(['Cannot find path because it does not exist.'])
      return processes.some((p) => leaf(file).startsWith(p)) ? same([`${leaf(file)} is in use by a running process.`]) : to(removeFile(site, at, file))
    }
  }

  if (at === 'access' && site.premises) {
    const { badges, doors } = site.premises
    if (low === 'show badges') return same(Object.entries(badges).map(([id, b]) => `${id}  ${b.holder.padEnd(12)} ${b.roles.join(',').padEnd(18)} ${b.active ? 'active' : 'revoked'}`))
    if (low === 'show doors') return same(Object.entries(doors).map(([id, d]) => `${id.padEnd(8)} ${d.name.padEnd(20)} allows ${d.allow.join(', ')}`))
    if (low === 'show log') {
      return same(site.events.filter((e) => e.kind === 'door-open' || e.kind === 'door-denied')
        .map((e) => `${new Date(e.time).toISOString().slice(5, 16).replace('T', ' ')}  ${e.computer.padEnd(7)} ${e.fields?.badge}  ${(e.user ?? '?').padEnd(12)} ${e.kind === 'door-open' ? 'opened' : 'REFUSED'}`))
    }
    const id = Object.keys(badges).find((b) => b.toLowerCase() === words[1])
    if ((words[0] === 'revoke' || words[0] === 'restore')) {
      return id ? to(setBadge(site, id, { active: words[0] === 'restore' }), [`${id} ${words[0]}d.`]) : same(['No badge has that number.'])
    }
    if (words[0] === 'issue') {
      const roles = words.slice(2).join('').split(',').filter(Boolean)
      if (!words[1] || !roles.length) return same(['issue <holder> <role,role>, for example: issue sam.okafor staff'])
      const next = `B-${String(Math.max(...Object.keys(badges).map((b) => Number(b.slice(2)))) + 1).padStart(3, '0')}`
      return to(setBadge(site, next, { holder: words[1], roles, active: true }), [`${next} issued to ${words[1]} (${roles.join(', ')}).`])
    }
  }

  if (at === 'sw' && site.switch) {
    const sw = site.switch, ports = sw.running.ports
    const port = (change: Partial<Port>, n: number) => configure(site, { ...sw.running, ports: ports.map((p, i) => i === n - 1 ? { ...p, ...change } : p) })
    const n = Number(words[words.length - 1]), valid = Number.isInteger(n) && n >= 1 && n <= ports.length
    if (low === 'show ports') return same(ports.map((p, i) => `${String(i + 1).padStart(2)}  ${p.mode === 'trunk' ? 'trunk ' : sw.running.vlans[p.vlan].padEnd(8)}  ${!p.up ? 'shut' : inPort(site, i + 1) ? 'connected' : 'up, empty'}${p.secure ? '  secured' : ''}`))
    if (low === 'show mac' || low === 'show mac address-table') return same(ports.flatMap((p, i) => { const d = inPort(site, i + 1); return p.up && d ? [`${d.mac}   port ${i + 1}`] : [] }))
    if (words[0] === 'shutdown' && valid) return to(port({ up: false }, n), [`Port ${n} shut.`])
    if (words[0] === 'no' && words[1] === 'shutdown' && valid) return to(port({ up: true }, n), [`Port ${n} up.`])
    if (words[0] === 'port-security' && valid) return to(port({ secure: true }, n), [`Port ${n} now accepts only one device.`])
    if (low === 'write memory') return to(save(site), ['Configuration saved.'])
  }
  return unknown()
}
