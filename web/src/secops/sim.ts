/**
 * The response half of the security room: a simulated firewall, domain controller and server that take typed commands,
 * and the night that follows. What is graded is the state they are left in, never the commands used to get there.
 */
export const attacker = '198.51.100.226', sprayer = '198.51.100.189', home = '192.0.2.61', nextAttacker = '203.0.113.77'

export type Device = 'fw' | 'dc' | 'rds'
export type Rule = { watch: 'failed' | 'remote'; from: 'any' | 'outside'; except: string; count: number; minutes: number }
export type State = {
  forward: 'any' | 'listed' | 'off'
  allowed: string[]
  blocked: string[]
  session: boolean
  enabled: boolean
  reset: boolean
  service: 'running' | 'stopped' | 'gone'
  process: boolean
  files: boolean
  rule?: Rule
}

export const start = (): State => ({ forward: 'any', allowed: [], blocked: [], session: true, enabled: true, reset: false, service: 'running', process: true, files: true })

export const devices: Record<Device, { title: string; prompt: string; help: string[] }> = {
  fw: {
    title: 'fw-edge-01 · firewall', prompt: 'fw-edge-01>',
    help: ['show rules                 the port forward and block list', 'show states                connections open now', 'forward 3389 off           close the port forward',
      'forward 3389 only <ip>     let just this address use it', 'forward 3389 any           open it to everyone', 'block <ip>    unblock <ip>', 'kill <ip>                  drop connections from an address'],
  },
  dc: {
    title: 'STO-DC01 · domain controller', prompt: 'PS STO-DC01>',
    help: ['Get-ADUser it.admin', 'Disable-ADAccount it.admin', 'Enable-ADAccount it.admin', 'Set-ADAccountPassword it.admin -Reset'],
  },
  rds: {
    title: 'STO-RDS01 · remote desktop server', prompt: 'PS STO-RDS01>',
    help: ['quser                      who is signed in', 'logoff <id>                end a session', 'Get-Service WinHealthSvc', 'Stop-Service WinHealthSvc', 'sc.exe delete WinHealthSvc',
      'Get-Process winhealth      Stop-Process -Name winhealth', 'dir C:\\ProgramData\\WinHealth', 'Remove-Item -Recurse C:\\ProgramData\\WinHealth'],
  },
}

const ip = /^(\d{1,3}\.){3}\d{1,3}$/

/** One typed line on one device: what it prints, and the state after it. */
export function run(device: Device, line: string, s: State): { out: string[]; state: State } {
  const said = line.trim().replace(/\s+/g, ' ')
  const low = said.toLowerCase().replace(/"/g, '')
  const words = low.split(' ')
  const same = (out: string[]) => ({ out, state: s })
  const changed = (next: Partial<State>, out: string[] = []) => ({ out, state: { ...s, ...next } })
  if (!said) return same([])
  if (low === 'help' || low === '?') return same(devices[device].help)

  if (device === 'fw') {
    const forward = s.forward === 'off' ? 'none' : `wan tcp/3389 -> 10.20.1.15:3389   from ${s.forward === 'any' ? 'ANY' : s.allowed.join(', ')}`
    if (low === 'show rules') return same(['Port forward:  ' + forward, 'Blocked:       ' + (s.blocked.join(', ') || 'none')])
    if (low === 'show states') {
      return same(s.session ? [`tcp ${attacker}:56253 -> 10.20.1.15:3389  ESTABLISHED`] : ['No connections from outside to 3389.'])
    }
    if (low === 'forward 3389 off') return changed({ forward: 'off', allowed: [] }, ['Port forward removed. Open connections stay until killed.'])
    if (low === 'forward 3389 any') return changed({ forward: 'any', allowed: [] }, ['3389 is open to the internet.'])
    if (words[0] === 'forward' && words[1] === '3389' && words[2] === 'only' && ip.test(words[3] ?? '')) {
      return changed({ forward: 'listed', allowed: [words[3]] }, [`3389 now accepts ${words[3]} only. Open connections stay until killed.`])
    }
    if (words[0] === 'block' && ip.test(words[1] ?? '')) return changed({ blocked: [...new Set([...s.blocked, words[1]])] }, [`Blocking new connections from ${words[1]}.`])
    if (words[0] === 'unblock' && ip.test(words[1] ?? '')) return changed({ blocked: s.blocked.filter((b) => b !== words[1]) }, ['Unblocked.'])
    if (words[0] === 'kill' && ip.test(words[1] ?? '')) {
      return words[1] === attacker && s.session ? changed({ session: false }, ['1 state killed.']) : same(['0 states killed.'])
    }
  }

  if (device === 'dc') {
    const account = words.includes('it.admin')
    if (words[0] === 'get-aduser' && account) return same([`SamAccountName : it.admin`, `Enabled        : ${s.enabled ? 'True' : 'False'}`, `PasswordLastSet: ${s.reset ? 'just now' : '8 January 2026'}`, 'MemberOf       : Domain Admins'])
    if (words[0] === 'disable-adaccount' && account) return changed({ enabled: false })
    if (words[0] === 'enable-adaccount' && account) return changed({ enabled: true })
    if (words[0] === 'set-adaccountpassword' && account) {
      return words.includes('-reset') ? changed({ reset: true }, ['New password set and handed to the administrator by phone.']) : same(['Set-ADAccountPassword : add -Reset to set a new one without knowing the old one.'])
    }
  }

  if (device === 'rds') {
    const service = words.includes('winhealthsvc')
    const missing = (verb: string) => [`${verb} : Cannot find any service with service name 'WinHealthSvc'.`]
    if (low === 'quser') return same(s.session ? [' USERNAME    SESSIONNAME   ID  STATE   LOGON TIME', ' it.admin    rdp-tcp#3      3  Active  3/7/2026 2:58 AM'] : ['No User exists for *'])
    if (words[0] === 'logoff') return words[1] === '3' && s.session ? changed({ session: false }) : same([`Session ${words[1] ?? ''} not found.`])
    if (words[0] === 'get-service' && service) {
      return same(s.service === 'gone' ? missing('Get-Service') : [`Status   Name          StartType`, `${s.service === 'running' ? 'Running' : 'Stopped'}  WinHealthSvc  Automatic`])
    }
    if (words[0] === 'stop-service' && service) return s.service === 'gone' ? same(missing('Stop-Service')) : changed({ service: 'stopped', process: false })
    if (words[0] === 'sc.exe' && words[1] === 'delete' && service) {
      if (s.service === 'gone') return same(['[SC] OpenService FAILED 1060: The specified service does not exist.'])
      return changed({ service: 'gone' }, s.process ? ['[SC] DeleteService SUCCESS', 'The program it started is still running.'] : ['[SC] DeleteService SUCCESS'])
    }
    if (words[0] === 'get-process' && low.includes('winhealth')) return same(s.process ? ['  Id  ProcessName', '4812  winhealth'] : ['Get-Process : Cannot find a process with the name "winhealth".'])
    if (words[0] === 'stop-process' && low.includes('winhealth')) return changed({ process: false, service: s.service === 'running' ? 'stopped' : s.service })
    if ((words[0] === 'dir' || words[0] === 'get-childitem') && low.includes('winhealth')) return same(s.files ? ['Mode   Name', '-a---  winhealth.exe'] : ['Cannot find path because it does not exist.'])
    if (words[0] === 'remove-item' && low.includes('winhealth')) {
      return s.process ? same(['Remove-Item : winhealth.exe is in use by another process.']) : changed({ files: false })
    }
  }
  return same([`'${said}' is not recognised here. Type help.`])
}

/** What one record of the week looks like to a rule. */
export type Seen = { kind: 'failed' | 'remote'; from: string; time: number }

const inside = (address: string) => /^(10\.|127\.|192\.168\.)/.test(address)

/** The addresses a rule would raise an alert for. */
export function alerts(rule: Rule, seen: Seen[]): string[] {
  const skip = rule.except.split(/[\s,]+/).filter(Boolean)
  const times = new Map<string, number[]>()
  for (const e of seen) {
    if (e.kind !== rule.watch || !e.from || e.from === '-' || skip.includes(e.from) || (rule.from === 'outside' && inside(e.from))) continue
    let list = times.get(e.from)
    if (!list) times.set(e.from, (list = []))
    list.push(e.time)
  }
  return [...times].filter(([, t]) => {
    t.sort((a, b) => a - b)
    return t.some((_, i) => i + rule.count <= t.length && t[i + rule.count - 1] - t[i] <= rule.minutes * 60_000)
  }).map(([from]) => from)
}

/** The next attempt, as the records would show it: a new address, a slow handful of guesses, then one sign-in. */
export const nextAttempt: Seen[] = [
  ...Array.from({ length: 12 }, (_, i): Seen => ({ kind: 'failed', from: nextAttacker, time: i * 45_000 })),
  { kind: 'remote', from: nextAttacker, time: 12 * 45_000 },
]

export type Check = { text: string; ok: boolean; night: string }

/** Grades the state that was left, and says what the night did with it. */
export function night(s: State, week: Seen[]): Check[] {
  const reachable = s.forward === 'any' && !s.blocked.includes(nextAttacker)
  const ibrahim = s.forward !== 'off' && !s.blocked.includes(home) && (s.forward === 'any' || s.allowed.includes(home))
  const caught = !!s.rule && alerts(s.rule, nextAttempt).includes(nextAttacker)
  const noisy = s.rule ? alerts(s.rule, week).filter((a) => a !== attacker && a !== sprayer) : []
  const check = (text: string, ok: boolean, good: string, bad: string): Check => ({ text, ok, night: ok ? good : bad })
  return [
    check('The intruder’s session is over', !s.session, 'Nobody was left signed in.', `The session from ${attacker} was still open. They made a second service before dawn.`),
    check('The stolen password no longer works', s.reset || !s.enabled,
      'The old password was tried once and refused.', reachable ? `${nextAttacker} signed in as it.admin with the same password.` : 'Nobody could reach it tonight, but the password still works.'),
    check('The service is deleted', s.service === 'gone', 'No service came back after the restart.', 'The server restarted at 3 AM and the service was there again.'),
    check('Its program is gone', !s.process && !s.files, 'Nothing called out.', s.process ? 'winhealth.exe kept calling out all night.' : 'winhealth.exe is still on the disk, ready to be started.'),
    check('Strangers cannot reach remote desktop', !reachable && s.forward !== 'any',
      `${nextAttacker} knocked on 3389 and got nothing.`, `3389 still answers the internet. A new address, ${nextAttacker}, started guessing at 2 AM.`),
    check('Ibrahim can still work from home', ibrahim, 'Ibrahim signed in from home at 08:29.', 'Ibrahim rang at 08:35: the remote desktop does not answer.'),
    check('The administrator can still work', s.enabled, 'The administrator signed in as usual.', 'The administrator’s account is disabled, so nobody can run the domain.'),
    check('Your rule catches the next attempt', caught, `Your rule raised an alert for ${nextAttacker}.`, s.rule ? 'Your rule stayed silent while a new address tried.' : 'No rule was saved, so nobody was told.'),
    check('Your rule leaves ordinary work alone', !!s.rule && noisy.length === 0,
      'No alert for staff.', s.rule ? `It also flags ${noisy.join(', ')}.` : 'There is no rule.'),
  ]
}
