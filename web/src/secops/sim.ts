/** The security room's typed consoles: each line becomes changes to the shared site model. */
import { setBadge } from '../site/physical'
import { args, flatten, notRecognized, parse } from '../site/psline'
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
    'Get-ADDefaultDomainPasswordPolicy', 'Set-ADDefaultDomainPasswordPolicy -Identity corp.example -LockoutThreshold <wrong tries>', 'Get-ADUser -Filter *      every account    Remove-ADUser <name>'] },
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

type Result = { out: string[]; site: Site }

/** The consoles that are PowerShell windows. */
const windows: Console[] = ['dc', 'rds', 'stock']

/** The domain, in each of the ways the policy commands can name it. */
const domain = ['corp.example', 'corp', 'dc=corp,dc=example', '(get-addomain)']
const supply = 'Supply values for the following parameters:'

/** The command still waiting for its -Identity, read from what the console shows. PowerShell asks for a mandatory value left out. */
export function asking(at: Console, log: string[]) {
  const start = `${consoles[at].prompt} `
  return log.at(-1) === supply ? log.findLast((line) => line.startsWith(start))?.slice(start.length) : undefined
}

/** One typed line: what it prints, and the site after it. `asked` is the command this line answers. */
export function run(at: Console, line: string, site: Site, asked?: string): Result {
  if (asked && !line.trim()) return { out: ["Set-ADDefaultDomainPasswordPolicy : Cannot bind argument to parameter 'Identity' because it is null."], site }
  if (!asked && (!windows.includes(at) || /^\s*(help|\?)?\s*$/i.test(line))) return one(at, line, site)
  let statements = parse(asked ?? line).map((statement) => {
    const flat = flatten(statement)
    return 'error' in flat ? flat : { words: flat.words.map((w) => w.replaceAll('\u0001', ',')) }
  })
  if (asked) {
    // Only the command that asked runs again, then what came after it. What came before has already run.
    const from = statements.findIndex((s) => 'words' in s && command(at, s.words, site).out.at(-1) === supply)
    const [first, ...rest] = statements.slice(Math.max(0, from))
    statements = 'words' in first ? [{ words: [...first.words, '-Identity', line.trim().replace(/^(["'])(.*)\1$/, '$2')] }, ...rest] : rest
  }
  const out: string[] = []
  let next = site
  for (const statement of statements) {
    const result = 'error' in statement ? { out: [statement.error], site: next } : command(at, statement.words, next)
    out.push(...result.out)
    next = result.site
    // The rest of the line waits for the answer.
    if (result.out.at(-1) === supply) break
  }
  return { out, site: next }
}

/** A stable process number for a program's name. */
const pid = (name: string) => 1000 + 4 * [...name].reduce((sum, c) => (sum * 31 + c.charCodeAt(0)) % 2000, 7)

/** One PowerShell command. The other ways of asking for the same thing are turned into the one the server knows. */
function command(at: Console, words: string[], site: Site): Result {
  const whatIf = words.findIndex((w) => /^-whatif$/i.test(w))
  if (whatIf >= 0) {
    const rest = words.filter((_, i) => i !== whatIf), tried = command(at, rest, site)
    return tried.site === site ? tried : { out: [`What if: ${rest.join(' ')} would be carried out. Nothing was changed.`], site }
  }
  const low = words.map((w) => w.toLowerCase())
  const [name, second = ''] = low
  const same = (out: string[]) => ({ out, site })
  const as = (line: string) => one(at, line, site)
  /** The value after a parameter, which may be cut short or written -Name:value. */
  const value = (param: string) => {
    const i = low.findIndex((w) => w.startsWith('-') && param.startsWith(w.slice(1).split(':')[0]))
    return i < 0 ? undefined : low[i].includes(':') ? low[i].slice(low[i].indexOf(':') + 1) : low[i + 1]
  }

  if (at === 'dc') {
    const named = low.slice(1).find((w) => site.accounts[w])
    if (name === 'set-aduser' && named) {
      const enabled = value('enabled')
      if (enabled !== '$true' && enabled !== '$false') return same(['Only -Enabled $true or $false is simulated for Set-ADUser.'])
      return as(`${enabled === '$true' ? 'enable' : 'disable'}-adaccount ${named}`)
    }
    if (name === 'search-adaccount') {
      const found = Object.values(site.accounts).filter((a) => low.some((w) => w.startsWith('-lock')) ? a.locked : low.some((w) => w.startsWith('-accountdis')) && !a.enabled)
      return same(found.length ? ['SamAccountName', '--------------', ...found.map((a) => a.name)] : [])
    }
    const group = [...new Set(Object.values(site.accounts).flatMap((a) => a.groups))].find((g) => low.slice(1).includes(g.toLowerCase()))
    if (name === 'get-adgroupmember') return same(group ? Object.values(site.accounts).filter((a) => a.groups.includes(group)).map((a) => a.name) : ['Cannot find a group with that name.'])
    if (name === 'get-adprincipalgroupmembership') return same(named ? site.accounts[named].groups : ['Cannot find an account with that name.'])
    if (name === 'add-adgroupmember' || name === 'remove-adgroupmember') {
      if (!group || !named) return same([`Name the group and the account: ${words[0]} "Domain Admins" -Members <name>`])
      const groups = site.accounts[named].groups.filter((g) => g !== group)
      return { out: [], site: setAccount(site, named, { groups: name === 'add-adgroupmember' ? [...groups, group] : groups }) }
    }
    if (name === 'net' && second === 'user') {
      const given = low.slice(2).filter((w) => !w.startsWith('/')), [who, password] = given
      const account = site.accounts[who]
      if (!account) return same(who ? ['The user name could not be found.'] : ['User accounts:', ...Object.keys(site.accounts)])
      const active = low.find((w) => w.startsWith('/active:'))?.slice(8)
      let next = site
      if (active === 'yes' || active === 'no') next = setAccount(next, who, { enabled: active === 'yes' })
      if (password) next = setAccount(next, who, { passwordReset: true })
      return next === site ? same([`User name       ${account.name}`, `Account active  ${account.enabled ? 'Yes' : 'No'}`, `Groups          ${account.groups.join(', ')}`])
        : { out: ['The command completed successfully.'], site: next }
    }
  } else {
    const device = site.devices[at]
    const services = Object.entries(device.services ?? {})
    const service = services.find(([n, s]) => s.state !== 'deleted' && low.slice(1).includes(n.toLowerCase()))
    const set = (start?: string, state?: string): Result => {
      if (!service) return same(['Cannot find any service with that name.'])
      const kinds = { disabled: 'disabled', manual: 'manual', demand: 'manual', automatic: 'auto', auto: 'auto' } as const
      if (start !== undefined && !(start in kinds)) return same(['The start type is Automatic, Manual or Disabled.'])
      let next = setService(site, at, service[0], start === undefined ? {} : { start: kinds[start as keyof typeof kinds] })
      if (state === 'stopped') next = one(at, `stop-service ${service[0]}`, next).site
      return { out: [], site: next }
    }
    if (name === 'qwinsta' || (name === 'query' && (second === 'user' || second === 'session'))) return as('quser')
    if (name === 'rwinsta') return as(`logoff ${second}`)
    if (name === 'reset' && second === 'session') return as(`logoff ${low[2] ?? ''}`)
    if (name === 'tasklist') return as('get-process')
    if (name === 'taskkill' || (name === 'stop-process' && value('id') !== undefined)) {
      const number = Number(name === 'taskkill' ? low[low.indexOf('/pid') + 1] : value('id'))
      const image = name === 'taskkill' && low.includes('/im') ? low[low.indexOf('/im') + 1]?.replace(/\.exe$/, '') : undefined
      const found = (device.processes ?? []).find((p) => p === image || pid(p) === number)
      return found ? as(`stop-process ${found}`) : same(['Cannot find a process with that name or number.'])
    }
    if (name === 'set-service') return set(value('startuptype'), value('status'))
    if (name === 'net' && second === 'stop') return !service ? same(['The service name is invalid.']) : service[1].state === 'stopped' ? same([`The ${service[0]} service is not started.`]) : as(`stop-service ${service[0]}`)
    if (name === 'sc') return same(['In PowerShell, sc means Set-Content. Type sc.exe to reach the service manager.'])
    if (name === 'sc.exe' && second !== 'delete') {
      if (!service) return same(['[SC] OpenService FAILED 1060: The specified service does not exist as an installed service.'])
      const [title, s] = service
      if (second === 'stop') return as(`stop-service ${title}`)
      if (second === 'config') {
        const start = /start=\s*(\w+)/.exec(low.join(' '))?.[1]
        const done = start === undefined ? same(['Use: sc.exe config <name> start= disabled']) : set(start)
        return done.out.length ? done : { out: ['[SC] ChangeServiceConfig SUCCESS'], site: done.site }
      }
      const path = (device.files ?? []).find((f) => f.toLowerCase().includes(title.toLowerCase().replace('svc', '')))
      if (second === 'query') return same([`SERVICE_NAME: ${title}`, `        STATE              : ${s.state === 'running' ? '4  RUNNING' : '1  STOPPED'}`])
      if (second === 'qc') return same([`SERVICE_NAME: ${title}`, `        START_TYPE         : ${s.start === 'auto' ? '2   AUTO_START' : s.start === 'manual' ? '3   DEMAND_START' : '4   DISABLED'}`, `        BINARY_PATH_NAME   : ${path ?? '(the file is gone)'}`])
    }
    if (name === 'schtasks') {
      if (low.includes('/delete')) return as(`unregister-scheduledtask ${low[low.indexOf('/tn') + 1] ?? ''}`)
      return as('get-scheduledtask')
    }
  }
  return as(words.join(' '))
}

/** A line as a console reads it, once any PowerShell has been worked out. */
function one(at: Console, line: string, site: Site): Result {
  const said = line.trim().replace(/\s+/g, ' ')
  const low = said.toLowerCase().replace(/"/g, '')
  const words = low.split(' ')
  const same = (out: string[]) => ({ out, site })
  const to = (next: Site, out: string[] = []) => ({ out, site: next })
  const unknown = () => same(windows.includes(at) ? [notRecognized(said.split(' ')[0]), 'Type help for the commands this server knows.'] : [`'${said}' is not recognised here. Type help.`])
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
    if (words[0] === 'get-addefaultdomainpasswordpolicy') return same(['DistinguishedName : DC=corp,DC=example', `LockoutThreshold : ${site.lockout ?? 0}${site.lockout ? '' : '   (accounts are never locked)'}`])
    if (words[0] === 'set-addefaultdomainpasswordpolicy') {
      const given = args(words.slice(1), ['identity', 'lockoutthreshold'])
      const identity = given.named.identity ?? given.loose[0]
      if (identity === undefined) return same(['cmdlet Set-ADDefaultDomainPasswordPolicy at command pipeline position 1', supply])
      if (!identity) return same(["Set-ADDefaultDomainPasswordPolicy : Missing an argument for parameter 'Identity'."])
      if (!domain.includes(identity)) return same([`Set-ADDefaultDomainPasswordPolicy : Cannot find an object with identity: '${identity}' under: 'DC=corp,DC=example'.`])
      const many = Number(given.named.lockoutthreshold || NaN)
      if (!Number.isInteger(many) || many < 0) return same(['Add -LockoutThreshold and a number, for example: -LockoutThreshold 5'])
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
      const word = (text: string) => (text === 'auto' ? 'Automatic' : text[0].toUpperCase() + text.slice(1))
      return same(list.length ? ['Status   Name           StartType', ...list.map(([name, s]) => `${word(s.state).padEnd(8)} ${name.padEnd(14)} ${word(s.start)}`)] : ['Nothing unusual is installed.'])
    }
    if ((words[0] === 'stop-service' || (words[0] === 'sc.exe' && words[1] === 'delete')) && service) {
      const [name, s] = service
      if (s.state === 'deleted') return same([`There is no service called ${name}.`])
      if (words[0] === 'stop-service') return to(setProcess(setService(site, at, name, { state: 'stopped' }), at, name.toLowerCase().replace('svc', ''), false))
      return to(setService(site, at, name, { state: 'deleted' }), ['[SC] DeleteService SUCCESS'])
    }
    if (words[0] === 'get-process') return same(processes.length ? ['    Id  ProcessName', ...processes.map((p) => `${String(pid(p)).padStart(6)}  ${p}`)] : ['Nothing unusual is running.'])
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
