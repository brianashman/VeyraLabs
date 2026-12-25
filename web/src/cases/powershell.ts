/**
 * The PowerShell window on the clinic's server: the commands its three jobs need, and the others an administrator
 * reaches for around them, run against the same site model as the graphical windows. What is printed follows Windows
 * Server. `done` puts any change, typed or clicked, both ways for the report.
 */
import { addAccount, addressOf, expired, removeAccount, setAccount, setService, setShare, type Account, type Right, type Service, type Site, type SiteEvent } from '../site/model'
import { serviceNames, setServerAddress, dnsOf, lookUp, processes, setServerDns } from './clinicSite'
import { fileAliases, fileCommand, fileParams, fileTitles } from './psfiles'
import { full as fullPath, nameOf, children } from '../site/disk'
import { args, flatten, list, notRecognized, parse, type Args, type Show, type Statement } from '../site/psline'

export const PROMPT = 'PS C:\\>'
export const prompt = (cwd = 'C:\\') => `PS ${cwd}>`
export const FOLDER = 'C:\\Shares\\Projects'

/** What the next line is asked for: a password, for an account or to keep under a name. `then` runs after it. */
/** `set` is what a new account is given besides its password. */
export type Pending = ({ name: string; create: boolean; set?: Partial<Account> } | { variable: string }) & { then?: Statement[] }
/** `vars` holds the passwords kept under a name, such as $pw. */
/** `cwd` is the folder the window is in. */
export type Shell = { site: Site; out: string[]; pending?: Pending; vars?: Record<string, string>; cwd?: string }

const rights: Record<string, Right> = { read: 'read', change: 'change', full: 'full' }
const titled: Record<Right, string> = { read: 'Read', change: 'Change', full: 'Full' }
const letters: Record<Right, string> = { read: 'RX', change: 'M', full: 'F' }
const ntfs: Record<Right, string> = { read: 'ReadAndExecute, Synchronize', change: 'Modify, Synchronize', full: 'FullControl' }
const builtin = ['Administrators', 'Users', 'Remote Desktop Users']
const known = ['Administrators', 'Project Team', 'Inventory Operators', 'Users', 'Remote Desktop Users', 'Everyone']

/** Commands that Windows has and this server does not play out. */
const absent = ['shutdown', 'restart-computer', 'ping', 'tracert', 'test-netconnection', 'netstat',
  'new-smbshare', 'set-smbshare', 'remove-smbshare', 'block-smbshareaccess', 'unblock-smbshareaccess',
  'set-acl', 'takeown', 'gpupdate', 'gpresult', 'new-localgroup', 'remove-localgroup', 'rename-localuser', 'get-command', 'notepad', 'lusrmgr.msc', 'compmgmt.msc']

const names: Record<string, string> = Object.fromEntries(['Get-SmbShare', 'Get-SmbShareAccess', 'Grant-SmbShareAccess', 'Revoke-SmbShareAccess',
  'Get-LocalUser', 'New-LocalUser', 'Set-LocalUser', 'Enable-LocalUser', 'Disable-LocalUser', 'Remove-LocalUser', 'Get-LocalGroup',
  'Get-LocalGroupMember', 'Add-LocalGroupMember', 'Remove-LocalGroupMember', 'Get-Acl', ...fileTitles, 'Get-WinEvent',
  'Get-EventLog', 'Get-Service', 'Start-Service', 'Stop-Service', 'Restart-Service', 'Set-Service', 'Get-Process', 'Stop-Process'].map((n) => [n.toLowerCase(), n]))

const bare = (name = '') => name.replace(/^(\.|server|builtin|nt authority|localhost)\\/i, '').trim()
const principal = (site: Site, name?: string) => [...known, ...Object.keys(site.accounts)].find((p) => p.toLowerCase() === bare(name).toLowerCase())
const account = (site: Site, name?: string): Account | undefined => site.accounts[bare(name).toLowerCase()]
/** A name as Windows writes it in a permission list. */
const full = (who: string) => (who === 'Everyone' ? who : builtin.includes(who) ? `BUILTIN\\${who}` : `SERVER\\${who}`)
const table = (head: string[], rows: string[][]) => {
  const widths = head.map((h, i) => Math.max(h.length, ...rows.map((r) => r[i].length)) + 1)
  const line = (cells: string[]) => cells.map((c, i) => c.padEnd(widths[i])).join('').trimEnd()
  return ['', line(head), line(head.map((h) => '-'.repeat(h.length))), ...rows.map(line), '']
}
/** Format-List: one name and value to a line. */
const listed = (rows: [string, string][][]) => {
  const width = Math.max(...rows.flat().map(([name]) => name.length))
  return ['', ...rows.flatMap((row) => [...row.map(([name, value]) => `${name.padEnd(width)} : ${value}`.trimEnd()), ''])]
}
/** A table, or a list when the pipe asks for one or for only some of the values. */
const shown = (show: Show, rows: [string, string][][], columns: string[]) => {
  const wanted = show.only?.map((n) => n.toLowerCase()) ?? (show.as ? undefined : columns.map((c) => c.toLowerCase()))
  const picked = rows.map((row) => (wanted ? wanted.flatMap((n) => row.filter(([name]) => name.toLowerCase() === n)) : row))
  if (!picked.length || !picked[0].length) return ['']
  return show.as === 'list' || picked[0].length > 4 ? listed(picked) : table(picked[0].map(([name]) => name), picked.map((row) => row.map(([, value]) => value)))
}

const expiry = (site: Site, a: Account) => (a.expires === undefined ? '' : expired(site, a.name) ? '(a date that has passed)' : new Date(a.expires).toISOString().slice(0, 10))
const userRows = (site: Site, some: Account[]) => some.map((a): [string, string][] => [
  ['AccountExpires', expiry(site, a)], ['Description', ''], ['Enabled', a.enabled ? 'True' : 'False'], ['FullName', ''],
  ['PasswordRequired', 'True'], ['Name', a.name], ['PrincipalSource', 'Local'], ['ObjectClass', 'User'],
])
const users = (site: Site, some: Account[], show: Show = {}) => shown(show, userRows(site, some), ['Name', 'Enabled', 'Description'])

const shareTable = (site: Site) => table(['Name', 'ScopeName', 'AccountName', 'AccessControlType', 'AccessRight'],
  Object.entries(site.shares.Projects.access).map(([who, right]) => ['Projects', '*', full(who), 'Allow', titled[right]]))

/** The folder's entries, with the one for Windows itself that nobody here changes. */
const entries = (site: Site): [string, Right][] => [['NT AUTHORITY\\SYSTEM', 'full'], ...Object.entries(site.shares.Projects.folder ?? {}).map(([who, right]): [string, Right] => [full(who), right])]

const acl = (site: Site) => [
  ...entries(site).map(([who, right], i) => `${i ? ' '.repeat(FOLDER.length) : FOLDER} ${who}:(OI)(CI)(${letters[right]})`),
  '', 'Successfully processed 1 files; Failed processing 0 files',
]
const processed = [`processed file: ${FOLDER}`, 'Successfully processed 1 files; Failed processing 0 files']

export const startNames: Record<Service['start'], string> = { auto: 'Automatic', manual: 'Manual', disabled: 'Disabled' }
const capital = (s: string) => s[0].toUpperCase() + s.slice(1)

/** The start types as the event log words them. */
const logged: Record<Service['start'], string> = { auto: 'auto start', manual: 'demand start', disabled: 'disabled' }

/** What the server's System log holds, newest first. A change of address is not written there. */
export function systemLog(events: SiteEvent[]): [number, string][] {
  return [...events].reverse().flatMap((e): [number, string][] => {
    const f = e.fields ?? {}
    if (e.kind !== 'service') return []
    const name = serviceNames[f.name] ?? f.name, entries: [number, string][] = []
    if (f.state !== f.wasState) entries.push([7036, `The ${name} service entered the ${f.state} state.`])
    if (f.start !== f.wasStart) entries.push([7040, `The start type of the ${name} service was changed from ${logged[f.wasStart as Service['start']]} to ${logged[f.start as Service['start']]}.`])
    return entries
  })
}

/** What the server's Security log holds about accounts, newest first. */
export function securityLog(events: SiteEvent[]): [number, string][] {
  return [...events].reverse().flatMap((e): [number, string][] => {
    const who = e.user ?? '', f = e.fields ?? {}
    if (e.kind === 'logon-failed') return [[4625, `An account failed to log on. Account: ${who}. Failure reason: ${f.reason}`]]
    if (e.kind === 'account-created') return [[4720, `A user account was created: ${who}`]]
    if (e.kind === 'account-deleted') return [[4726, `A user account was deleted: ${who}`]]
    if (e.kind !== 'account-changed') return []
    const found: [number, string][] = []
    if (f.enabled) found.push(f.enabled === 'true' ? [4722, `A user account was enabled: ${who}`] : [4725, `A user account was disabled: ${who}`])
    if (f.added) found.push([4732, `A member was added to a local group. Member: ${who}. Group: ${f.added}`])
    if (f.removed) found.push([4733, `A member was removed from a local group. Member: ${who}. Group: ${f.removed}`])
    if (f.password) found.push([4724, `An attempt was made to reset an account's password: ${who}`])
    return found.length ? found : [[4738, `A user account was changed: ${who}`]]
  })
}

/** The date -AccountExpires or /expires: names, kept so that a past one has passed. Nothing when it is not a date. */
function date(site: Site, text: string): number | undefined {
  const later = /(?:get-date|\[datetime\]::(?:now|today)).*?(?:\.add(days|months|years)\((-?\d+)\))?\)?$/i.exec(text)
  const unit: Record<string, number> = { days: 1, months: 30, years: 365 }
  const when = later ? Date.now() + Number(later[2] ?? 0) * (unit[later[1]?.toLowerCase()] ?? 0) * 86_400_000 : Date.parse(text)
  return Number.isNaN(when) ? undefined : when <= Date.now() ? site.clock - 1 : when
}

/** The text inside ConvertTo-SecureString, or why it will not do. */
function converted(words: string[]): { text: string } | { error: string } {
  const { named, loose } = args(words.slice(1), ['string', 'asplaintext'], ['asplaintext'])
  if (!('asplaintext' in named) || !('force' in named)) return { error: 'ConvertTo-SecureString needs -AsPlainText -Force to turn typed text into a password.' }
  return { text: named.string ?? loose[0] ?? '' }
}

/** A password typed at a prompt: kept under a name, or given to a new account or an old one. */
function password(site: Site, pending: Pending, text: string, vars: Record<string, string>): Shell {
  if ('variable' in pending) return { site, out: [], vars: { ...vars, [pending.variable]: text } }
  if (!text) return { site, out: ['No password was typed, so nothing changed.'], vars }
  if (!pending.create) return { site: setAccount(site, pending.name, { password: text }), out: [], vars }
  const made: Account = { name: pending.name, enabled: true, passwordReset: false, groups: ['Users'], ...pending.set, password: text }
  const next = addAccount(site, made)
  return { site: next, out: users(next, [made]), vars }
}

export function run(site: Site, line: string, pending?: Pending, vars: Record<string, string> = {}, cwd = 'C:\\'): Shell {
  if (!pending) return each(site, parse(line), vars, cwd)
  const first = password(site, pending, line.trim(), vars)
  const rest = each(first.site, pending.then ?? [], first.vars ?? vars, cwd)
  return { ...rest, out: [...first.out, ...rest.out] }
}

/** Runs the commands of a line in turn, stopping where one has to ask for something. */
function each(site: Site, statements: Statement[], vars: Record<string, string>, cwd: string): Shell {
  let shell: Shell = { site, out: [], vars, cwd }
  for (let i = 0; i < statements.length; i++) {
    const flat = flatten(statements[i])
    const next: Shell = 'error' in flat ? { site: shell.site, out: [flat.error] } : command(shell.site, flat.words, flat.show, shell.vars!, shell.cwd!)
    shell = { site: next.site, out: [...shell.out, ...next.out], vars: next.vars ?? shell.vars, cwd: next.cwd ?? shell.cwd }
    if (next.pending) return { ...shell, pending: { ...next.pending, then: statements.slice(i + 1) } }
  }
  return shell
}

/** One command, after any pipe has been worked into it. */
function command(site: Site, words: string[], show: Show, vars: Record<string, string>, cwd: string): Shell {
  const [typed, ...rest] = words
  // cd.. and cd\ are typed without the space.
  const stuck = /^cd(\.\.|\\)$/.exec(typed)
  if (stuck) rest.unshift(stuck[1])
  const name = stuck ? 'set-location' : fileAliases[typed] ?? typed
  const title = names[name] ?? name
  const say = (out: string[], next = site): Shell => ({ site: next, out, vars })
  const fail = (...out: string[]): Shell => say([`${title} : ${out[0]}`, ...out.slice(1)])

  // $pw = Read-Host -AsSecureString, or = ConvertTo-SecureString "..." -AsPlainText -Force
  const kept = /^\$(\w+)(?:=(.*))?$/.exec(name)
  if (kept && (kept[2] !== undefined || rest[0]?.startsWith('='))) {
    const value = [kept[2] ?? '', ...rest].join(' ').replace(/^\s*=?\s*/, '').replace(/^\((.*)\)$/, '$1')
    const [source = []] = parse(value)[0] ?? []
    if (source[0] === 'read-host') return { site, out: [], vars, pending: { variable: kept[1] } }
    if (source[0] === 'convertto-securestring') {
      const made = converted(source)
      return 'error' in made ? say([made.error]) : { site, out: [], vars: { ...vars, [kept[1]]: made.text } }
    }
    return say(['Only a password can be kept here: $pw = Read-Host -AsSecureString'])
  }

  if (name === 'net' && /^(start|stop)$/i.test(rest[0] ?? '')) return netService(site, rest, vars)
  if (name === 'net') return net(site, rest, vars)
  if (name === 'ipconfig') return say(ipconfig(site, /^\/all$/i.test(rest[0] ?? '')))
  if (name === 'nslookup') return say(nslookup(site, rest[0]))
  if (name === 'netsh') return netsh(site, rest, vars)
  // icacls and Get-Acl take a path from the folder the window is in.
  if (name === 'icacls') return icacls(site, rest[0] && !rest[0].startsWith('/') ? [fullPath(rest[0], cwd), ...rest.slice(1)] : rest, vars)
  if (name === 'whoami') return say(['server\\practiceadmin'])
  if (name === 'hostname') return say(['SERVER'])
  if (name === 'help' || name === 'get-help') return say(['Type man to list the commands this server knows, or man and a command.'])

  const spec = fileParams[name] ?? params[name]
  if (!spec) {
    const acls = /^\(get-acl\s+(.*)\)\.access$/i.exec(name)
    if (acls) return say(listed(entries(site).map(([who, right]) => [['FileSystemRights', ntfs[right]], ['AccessControlType', 'Allow'], ['IdentityReference', who]])))
    if (absent.includes(name)) return say([`${name} is not simulated on this server.`])
    return say([notRecognized(name), 'Type man for the commands this server knows.'])
  }
  const given = args(rest, spec[0], spec[1])
  if (given.unknown) return fail(`A parameter cannot be found that matches parameter name '${given.unknown}'.`)
  const result: Shell = name in fileParams ? { vars, ...fileCommand(site, name, given, cwd, fail) } : cmdlet(site, name, given, show, vars, say, fail, cwd)
  if (given.whatIf && (result.site !== site || result.pending)) return say([`What if: Performing the operation "${title}" on target "${given.named.name ?? given.loose[0] ?? ''}".`])
  return result
}

const member = ['group', 'name', 'member']
/** Each command's parameters that take a value, and its switches. */
const params: Record<string, [string[], string[]?]> = {
  'get-smbshare': [['name']],
  'get-smbshareaccess': [['name']],
  'grant-smbshareaccess': [['name', 'accountname', 'accessright']],
  'revoke-smbshareaccess': [['name', 'accountname']],
  'get-localuser': [['name']],
  'get-localgroup': [['name']],
  'enable-localuser': [['name']],
  'disable-localuser': [['name']],
  'remove-localuser': [['name']],
  'set-localuser': [['name', 'password', 'accountexpires', 'description', 'fullname', 'passwordneverexpires', 'usermaychangepassword'], ['accountneverexpires']],
  'new-localuser': [['name', 'password', 'accountexpires', 'description', 'fullname'], ['nopassword', 'accountneverexpires', 'passwordneverexpires', 'usermaynotchangepassword', 'disabled']],
  'get-localgroupmember': [member],
  'add-localgroupmember': [member],
  'remove-localgroupmember': [member],
  'get-acl': [['path']],
  'get-winevent': [['logname', 'filterhashtable', 'maxevents'], ['oldest']],
  'get-eventlog': [['logname', 'instanceid', 'newest', 'entrytype']],
  'get-process': [['name', 'id']],
  'stop-process': [['name', 'id'], ['force']],
  'get-service': [['name', 'displayname']],
  'start-service': [['name', 'displayname']],
  'stop-service': [['name', 'displayname'], ['force']],
  'restart-service': [['name', 'displayname'], ['force']],
  'set-service': [['name', 'startuptype', 'status']],
}

function cmdlet(site: Site, name: string, { named, loose }: Args, show: Show, vars: Record<string, string>,
  say: (out: string[], next?: Site) => Shell, fail: (...out: string[]) => Shell, cwd: string): Shell {
  const first = named.name ?? loose[0]
  const noShare = () => fail('No MSFT_SMBShare objects found with property \'Name\' equal to that. Get-SmbShare lists the shares.')
  const isShare = () => (first ?? '').toLowerCase() === 'projects'
  const noUser = (who?: string) => fail(`User ${who || '(none given)'} was not found.`)

  if (name === 'get-smbshare') {
    const all: [string, string, string][] = [['ADMIN$', 'C:\\Windows', 'Remote Admin'], ['C$', 'C:\\', 'Default share'], ['IPC$', '', 'Remote IPC'], ['Projects', FOLDER, '']]
    const some = first ? all.filter(([n]) => n.toLowerCase() === first.toLowerCase()) : all
    if (!some.length) return noShare()
    return say(shown(show, some.map(([n, path, about]) => [['Name', n], ['ScopeName', '*'], ['Path', path], ['Description', about]]), ['Name', 'ScopeName', 'Path', 'Description']))
  }
  if (name === 'get-smbshareaccess') return isShare() ? say(shareTable(site)) : noShare()

  if (name === 'grant-smbshareaccess' || name === 'revoke-smbshareaccess') {
    if (!isShare()) return noShare()
    const asked = list(named.accountname)
    const who = asked.map((w) => principal(site, w))
    if (!asked.length || who.includes(undefined)) return fail(asked.length ? 'No mapping between account names and security IDs was done.' : 'Name an account or group with -AccountName, in quotes if it has a space: -AccountName "Project Team"')
    let access = site.shares.Projects.access
    for (const one of who as string[]) {
      if (name === 'grant-smbshareaccess') {
        const right = rights[(named.accessright ?? 'full').toLowerCase()]
        if (!right) return fail('-AccessRight is Read, Change or Full.')
        access = { ...access, [one]: right }
      } else {
        if (!access[one]) return fail(`${one} has no entry on this share.`)
        access = Object.fromEntries(Object.entries(access).filter(([p]) => p !== one))
      }
    }
    const next = setShare(site, 'Projects', { access })
    return say(shareTable(next), next)
  }

  if (name === 'get-acl') {
    const path = fullPath(named.path ?? loose[0] ?? '.', cwd)
    if (path.toLowerCase() !== FOLDER.toLowerCase()) return fail(`Only ${FOLDER} has permissions to read on this server.`)
    return say(listed([[['Path', FOLDER], ['Owner', 'BUILTIN\\Administrators'],
      ...entries(site).map(([who, right], i): [string, string] => [i ? '' : 'Access', `${who} Allow  ${ntfs[right]}`])]]).map((l) => l.replace(/^(\s+):/, '$1 ')))
  }

  if (name.endsWith('-process')) return tasks(site, name, named, first, show, say, fail)
  if (name.endsWith('-service')) return services(site, name, named, first, show, say, fail)

  if (name === 'get-winevent' || name === 'get-eventlog') {
    const asked = `${named.logname ?? named.filterhashtable ?? loose[0] ?? ''}`
    if (!/security|system/i.test(asked)) return fail('Only the Security and System logs are kept on this server: -LogName Security')
    const kept = /system/i.test(asked) ? systemLog(site.events) : securityLog(site.events)
    const ids = named.instanceid ?? /\bid\s*=\s*([\d,\s]+)/i.exec(named.filterhashtable ?? '')?.[1]
    const wanted = ids && list(ids).join(' ').split(/[,\s]+/).filter(Boolean).map(Number)
    const found = kept.filter(([id]) => !wanted || wanted.includes(id)).slice(0, Number(named.maxevents ?? named.newest) || 20)
    return found.length ? say(table(['Id', 'Message'], found.map(([id, message]) => [String(id), message]))) : fail('No events were found that match the specified selection criteria.')
  }

  if (name === 'get-localuser') {
    if (!first) return say(users(site, Object.values(site.accounts), show))
    const one = account(site, first)
    return one ? say(users(site, [one], show)) : noUser(first)
  }
  if (name === 'get-localgroup') return say(table(['Name'], known.filter((g) => g !== 'Everyone').map((g) => [g])))

  if (name === 'enable-localuser' || name === 'disable-localuser' || name === 'remove-localuser' || name === 'set-localuser') {
    const one = account(site, first)
    if (!one) return noUser(first)
    if (name === 'enable-localuser') return say([], setAccount(site, one.name, { enabled: true }))
    if (name === 'disable-localuser') return say([], setAccount(site, one.name, { enabled: false }))
    if (name === 'remove-localuser') return say([], removeAccount(site, one.name))
    let next = site
    if ('accountneverexpires' in named) next = setAccount(next, one.name, { expires: undefined })
    else if ('accountexpires' in named) {
      const expires = date(site, named.accountexpires)
      if (expires === undefined) return fail(`Cannot convert value "${named.accountexpires}" to type "System.DateTime". Give a date such as "2027-12-31".`)
      next = setAccount(next, one.name, { expires })
    }
    if ('password' in named) return secret(next, named.password, { name: one.name, create: false }, vars, fail)
    if (next !== site || 'description' in named || 'fullname' in named || 'passwordneverexpires' in named || 'usermaychangepassword' in named) return say([], next)
    return fail('Say what to set, for example -AccountNeverExpires, -AccountExpires <date> or -Password (Read-Host -AsSecureString).')
  }

  if (name === 'new-localuser') {
    const who = bare(first).toLowerCase()
    if (!who) return fail('Give the user name: New-LocalUser <name> -Password (Read-Host -AsSecureString)')
    if (site.accounts[who]) return fail(`User ${who} already exists.`)
    if (badName(who)) return fail('The name is not valid. A local user name has at most 20 characters and none of " / \\ [ ] : ; | = , + * ? < > @')
    const expires = 'accountexpires' in named ? date(site, named.accountexpires) : undefined
    if ('accountexpires' in named && expires === undefined) return fail(`Cannot convert value "${named.accountexpires}" to type "System.DateTime". Give a date such as "2027-12-31".`)
    const set = { enabled: !('disabled' in named), ...(expires === undefined ? {} : { expires }) }
    if ('nopassword' in named) {
      const next = addAccount(site, { name: who, passwordReset: false, groups: ['Users'], ...set })
      return say(users(next, [next.accounts[who]]), next)
    }
    if (!('password' in named)) return fail('Add -Password (Read-Host -AsSecureString), which asks for the password without showing it, or -NoPassword.')
    return secret(site, named.password, { name: who, create: true, set }, vars, fail)
  }

  // The group members: Get-, Add- and Remove-LocalGroupMember.
  const asked = named.group ?? named.name ?? loose[0]
  const group = known.find((g) => g !== 'Everyone' && g.toLowerCase() === bare(asked).toLowerCase())
  if (!group) return fail(`Group ${asked || '(none given)'} was not found.`)
  if (name === 'get-localgroupmember') {
    const members = Object.values(site.accounts).filter((a) => a.groups.includes(group))
    return say(table(['ObjectClass', 'Name', 'PrincipalSource'], members.map((m) => ['User', `SERVER\\${m.name}`, 'Local'])))
  }
  const who = list(named.member ?? loose[named.group ?? named.name ? 0 : 1])
  if (!who.length) return fail('Name the account with -Member.')
  const add = name === 'add-localgroupmember'
  let next = site
  for (const each of who) {
    const one = account(next, each)
    if (!one) return fail(`Principal ${each} was not found.`)
    if (add === one.groups.includes(group)) return fail(add ? `SERVER\\${one.name} is already a member of group ${group}.` : `Member SERVER\\${one.name} was not found in group ${group}.`)
    next = setAccount(next, one.name, { groups: add ? [...one.groups, group] : one.groups.filter((g) => g !== group) })
  }
  return say([], next)
}

/** Get-, Start-, Stop-, Restart- and Set-Service. */
function services(site: Site, name: string, named: Args['named'], first: string | undefined, show: Show,
  say: (out: string[], next?: Site) => Shell, fail: (...out: string[]) => Shell): Shell {
  const all = site.devices.server.services ?? {}
  const asked = (named.displayname ?? first ?? '').toLowerCase()
  const key = Object.keys(all).find((k) => k.toLowerCase() === asked || serviceNames[k].toLowerCase() === asked)
  const rows = (some: string[], from: Site) => shown(show, some.map((k): [string, string][] => {
    const s = from.devices.server.services![k]
    return [['Status', capital(s.state)], ['Name', k], ['DisplayName', serviceNames[k]], ['StartType', startNames[s.start]]]
  }), ['Status', 'Name', 'DisplayName'])
  if (name === 'get-service' && !asked) return say(rows(Object.keys(all), site))
  if (!key) return fail(asked ? `Cannot find any service with service name '${asked}'.` : 'Name the service, for example: Get-Service ClinicStock')
  if (name === 'get-service') return say(rows([key], site))
  let next = site
  if (name === 'set-service') {
    const start = (Object.keys(startNames) as Service['start'][]).find((s) => startNames[s].toLowerCase() === named.startuptype?.toLowerCase())
    if (named.startuptype && !start) return fail('-StartupType is Automatic, Manual or Disabled.')
    const state = named.status?.toLowerCase()
    if (state && state !== 'running' && state !== 'stopped') return fail('-Status is Running or Stopped.')
    if (!start && !state) return fail('Say what to set, for example -StartupType Automatic.')
    if (start) next = setService(next, 'server', key, { start })
    if (!state) return say([], next)
  }
  const stop = name === 'stop-service' || named.status?.toLowerCase() === 'stopped'
  const now = next.devices.server.services![key]
  if (!stop && now.start === 'disabled') return say([`Service '${serviceNames[key]} (${key})' cannot be started because it is disabled. Change its start type first.`], next)
  const state = stop ? 'stopped' : 'running'
  return say([], now.state === state && name !== 'restart-service' ? next : setService(next, 'server', key, { state }))
}

/** Get-Process and Stop-Process, on the processes of the running services. */
function tasks(site: Site, name: string, named: Args['named'], first: string | undefined, show: Show,
  say: (out: string[], next?: Site) => Shell, fail: (...out: string[]) => Shell): Shell {
  const asked = (named.name ?? first ?? '').toLowerCase().replace(/\.exe$/, '')
  const all = processes(site)
  const found = named.id ? all.filter((p) => String(p.id) === named.id) : asked ? all.filter((p) => p.name.toLowerCase() === asked) : all
  if ((asked || named.id) && !found.length) return fail(named.id ? `Cannot find a process with the process identifier ${named.id}.` : `Cannot find a process with the name "${asked}".`)
  if (name === 'get-process') return say(shown(show, found.map((p): [string, string][] => [['Id', String(p.id)], ['ProcessName', p.name]]), ['Id', 'ProcessName']))
  if (!asked && !named.id) return fail('Name the process, for example: Stop-Process -Name ClinicStock')
  return say([], found.reduce((next, p) => setService(next, 'server', p.service, { state: 'stopped' }), site))
}

function nslookup(site: Site, name?: string): string[] {
  if (!name) return ['Say which name, for example: nslookup intranet']
  const found = lookUp(site, name)
  if ('error' in found) return [`Server:  ${dnsOf(site)}`, '', `*** ${found.error}`, '']
  return [`Server:  ${dnsOf(site)}`, '', `Name:    ${name}`, `Address:  ${found.address}`, '']
}

/** net start and net stop, by either name. */
function netService(site: Site, rest: string[], vars: Record<string, string>): Shell {
  const [verb, ...words] = rest, asked = words.join(' ').toLowerCase()
  const say = (out: string[], next = site): Shell => ({ site: next, out, vars })
  const all = site.devices.server.services ?? {}
  if (!asked) return say(['These Windows services are started:', '', ...Object.keys(all).filter((k) => all[k].state === 'running').map((k) => `   ${serviceNames[k]}`), ...completed])
  const key = Object.keys(all).find((k) => k.toLowerCase() === asked || serviceNames[k].toLowerCase() === asked)
  if (!key) return say(helpMsg(2185, 'The service name is invalid.'))
  const stop = verb.toLowerCase() === 'stop', service = all[key], title = serviceNames[key]
  if ((service.state === 'stopped') === stop) return say(helpMsg(stop ? 3521 : 2182, stop ? `The ${title} service is not started.` : 'The requested service has already been started.'))
  if (!stop && service.start === 'disabled') return say(netError(1058, 'The service cannot be started because it is disabled.'))
  return say([`The ${title} service was ${stop ? 'stopped' : 'started'} successfully.`, ''], setService(site, 'server', key, { state: stop ? 'stopped' : 'running' }))
}

function ipconfig(site: Site, all = false): string[] {
  const address = site.devices.server.address, ip = addressOf(site, 'server')
  const row = (name: string, value: string) => `   ${name.padEnd(34, ' .')}: ${value}`
  return ['', 'Windows IP Configuration', '', 'Ethernet adapter Ethernet:', '', row('IPv4 Address', ip),
    row('Subnet Mask', 'dhcp' in address ? '255.255.255.0' : address.mask), row('Default Gateway', 'dhcp' in address ? '192.168.10.1' : address.gateway), ...(all ? [row('DNS Servers', dnsOf(site))] : []), '']
}

/** netsh interface ip set address "Ethernet" dhcp, or static <address> <mask> <gateway>. */
function netsh(site: Site, rest: string[], vars: Record<string, string>): Shell {
  const say = (out: string[], next = site): Shell => ({ site: next, out, vars })
  const words = rest.map((w) => w.replace(/^(name|source|address|mask|gateway)=/i, ''))
  const [context, ip, verb, what, adapter, source, ...values] = words.map((w) => w.toLowerCase())
  const known = context === 'interface' && /^(ip|ipv4)$/.test(ip) && verb === 'set' && /^(address|dns|dnsservers)$/.test(what) && adapter === 'ethernet'
  if (!known) return say(['Only these netsh commands are simulated here: netsh interface ip set address "Ethernet" dhcp (or static <address> <mask> <gateway>), and set dns "Ethernet" dhcp (or static <address>).'])
  if (what !== 'address') {
    if (source === 'dhcp') return say([''], setServerDns(site, ''))
    return source === 'static' && values[0] ? say([''], setServerDns(site, values[0])) : say(['Give the server: static 192.168.10.1'])
  }
  if (source === 'dhcp') return say([''], setServerAddress(site, { dhcp: true, reserve: 10 }))
  const [address, mask, gateway = ''] = values
  if (source !== 'static' || !address || !mask) return say(['Give the address and the mask: static 192.168.10.10 255.255.255.0 192.168.10.1'])
  return say([''], setServerAddress(site, { ip: address, mask, gateway }))
}

const badName = (name: string) => name.length > 20 || /["/\\[\]:;|=,+*?<>@]/.test(name)

/** The value of -Password: asked for on the next line, kept under a name, or converted in the line itself. */
function secret(site: Site, value: string, pending: Pending, vars: Record<string, string>, fail: (...out: string[]) => Shell): Shell {
  const variable = /^\$(\w+)$/.exec(value)?.[1].toLowerCase()
  if (variable) {
    const name = Object.keys(vars).find((v) => v.toLowerCase() === variable)
    return name === undefined ? fail(`$${variable} is empty. Set it first: $${variable} = Read-Host -AsSecureString`) : password(site, pending, vars[name], vars)
  }
  const [inner = []] = parse(value.replace(/^\((.*)\)$/, '$1'))[0] ?? []
  if (value.startsWith('(') && inner[0] === 'read-host' && inner.some((w) => /^-as/i.test(w))) return { site, out: [], pending, vars }
  if (value.startsWith('(') && inner[0] === 'convertto-securestring') {
    const made = converted(inner)
    return 'error' in made ? fail(made.error) : password(site, pending, made.text, vars)
  }
  return fail('Cannot convert the text to type "System.Security.SecureString". A password cannot be given as plain text here.', 'Use -Password (Read-Host -AsSecureString) and type it when asked.')
}

const completed = ['The command completed successfully.', '']
const netError = (code: number, text: string) => [`System error ${code} has occurred.`, '', text, '']
const helpMsg = (code: number, text: string) => [text, '', `More help is available by typing NET HELPMSG ${code}.`, '']

/** The old net commands: net user, net localgroup and net share. */
function net(site: Site, rest: string[], vars: Record<string, string>): Shell {
  const say = (out: string[], next = site): Shell => ({ site: next, out, vars })
  const [what = '', ...after] = rest
  const options = after.filter((w) => w.startsWith('/')).map((w) => w.toLowerCase())
  const [who, value] = after.filter((w) => !w.startsWith('/'))
  const adding = options.includes('/add'), removing = options.includes('/delete') || options.includes('/del')
  const syntax = () => say(['The syntax of this command is incorrect or not simulated here. Type man net to see what is.'])

  if (what.toLowerCase() === 'user') {
    if (!who) return say(['', 'User accounts for \\\\SERVER', '', ...Object.keys(site.accounts), ...completed])
    let one = account(site, who), next = site
    const others = options.filter((o) => o !== '/add' && o !== '/delete' && o !== '/del')
    if (removing) return one ? say(completed, removeAccount(site, one.name)) : say(helpMsg(2221, 'The user name could not be found.'))
    if (adding) {
      const name = bare(who).toLowerCase()
      if (one) return say(helpMsg(2224, 'The account already exists.'))
      if (badName(name)) return syntax()
      next = addAccount(site, { name, enabled: true, passwordReset: false, groups: ['Users'], password: value === '*' ? undefined : value })
      one = next.accounts[name]
    }
    if (!one) return say(helpMsg(2221, 'The user name could not be found.'))
    for (const option of others) {
      const [key, given = ''] = option.split(/:(.*)/)
      if (key === '/active' && (given === 'yes' || given === 'no')) next = setAccount(next, one.name, { enabled: given === 'yes' })
      else if (key === '/logonpasswordchg' && (given === 'yes' || given === 'no')) next = setAccount(next, one.name, { mustChange: given === 'yes' })
      else if (key === '/expires') {
        const expires = given === 'never' ? undefined : date(site, given)
        if (given !== 'never' && expires === undefined) return syntax()
        next = setAccount(next, one.name, { expires })
      } else if (!['/fullname', '/comment', '/passwordreq', '/passwordchg', '/domain'].includes(key)) return syntax()
    }
    if (value === '*') return { site: next, out: ['Type a password for the user:'], vars, pending: { name: one.name, create: false } }
    if (value && !adding) next = setAccount(next, one.name, { password: value })
    if (next !== site) return say(completed, next)
    const a = next.accounts[one.name]
    const row = (name: string, text: string) => `${name.padEnd(29)}${text}`
    return say(['', row('User name', a.name), row('Full Name', ''), row('Account active', a.enabled ? 'Yes' : 'No'), row('Account expires', expiry(next, a) || 'Never'),
      '', row('Password required', 'Yes'), row('User may change password', 'Yes'), '',
      row('Local Group Memberships', a.groups.map((g) => `*${g}`).join(' ') || '*None'), row('Global Group memberships', '*None'), ...completed])
  }

  if (what.toLowerCase() === 'localgroup') {
    if (!who) return say(['', 'Aliases for \\\\SERVER', '', ...known.filter((g) => g !== 'Everyone').map((g) => `*${g}`), ...completed])
    const group = known.find((g) => g !== 'Everyone' && g.toLowerCase() === bare(who).toLowerCase())
    if (!group) return say(netError(1376, 'The specified local group does not exist.'))
    const members = Object.values(site.accounts).filter((a) => a.groups.includes(group)).map((a) => a.name)
    if (!adding && !removing) return say([`Alias name     ${group}`, '', 'Members', '', '-'.repeat(60), ...members, ...completed])
    const one = account(site, value)
    if (!one) return say(helpMsg(3783, `There is no such global user or group: ${value ?? ''}.`))
    if (adding && members.includes(one.name)) return say(netError(1378, 'The specified account name is already a member of the group.'))
    if (removing && !members.includes(one.name)) return say(netError(1377, 'The specified account name is not a member of the group.'))
    return say(completed, setAccount(site, one.name, { groups: adding ? [...one.groups, group] : one.groups.filter((g) => g !== group) }))
  }

  if (what.toLowerCase() === 'share') {
    if (!who) return say(['', 'Share name   Resource', '-'.repeat(60), 'C$           C:\\', 'IPC$', 'ADMIN$       C:\\Windows', `Projects     ${FOLDER}`, ...completed])
    if (who.toLowerCase() !== 'projects') return say(helpMsg(2310, 'This shared resource does not exist.'))
    if (options.length) return say(['An existing share is not changed with net share here. Use Grant-SmbShareAccess.'])
    const allowed = Object.entries(site.shares.Projects.access).map(([w, right], i) => `${(i ? '' : 'Permission').padEnd(18)}${full(w)}, ${right.toUpperCase()}`)
    return say(['Share name        Projects', `Path              ${FOLDER}`, ...allowed, ...completed])
  }
  return syntax()
}

/** icacls on the shared folder: shows its entries, grants and removes. */
function icacls(site: Site, rest: string[], vars: Record<string, string>): Shell {
  const say = (out: string[], next = site): Shell => ({ site: next, out, vars })
  const [path = '', ...after] = rest
  if (path.replace(/\\+$/, '').toLowerCase() !== FOLDER.toLowerCase()) return say([`${path}: The system cannot find the file specified.`, 'Successfully processed 0 files; Failed processing 1 files'])
  const words = after.filter((w) => !/^\/[tcql]$/i.test(w))
  if (!words.length) return say(acl(site))

  let folder = site.shares.Projects.folder ?? {}, verb = ''
  const unknown = (who: string) => say([`${who}: No mapping between account names and security IDs was done.`, 'Successfully processed 0 files; Failed processing 1 files'])
  for (const word of words) {
    if (word.startsWith('/')) {
      verb = word.toLowerCase()
      if (!['/grant', '/grant:r', '/remove', '/remove:g'].includes(verb)) return say([`${word} is not simulated here. Use /grant, /grant:r (replace) or /remove.`])
      continue
    }
    for (const value of list(word)) {
      if (verb.startsWith('/remove')) {
        const who = principal(site, value)
        if (!who && bare(value).toLowerCase() !== 'system') return unknown(value)
        folder = Object.fromEntries(Object.entries(folder).filter(([p]) => p !== who))
        continue
      }
      const found = /^(.*?):(?:\((?:OI|CI|IO|NP|I)\))*\(?(F|M|RX|R)\)?$/i.exec(value)
      if (!verb || !found) return say([`Invalid parameter "${value}". Say who and how much, for example /grant "Project Team:(OI)(CI)M". F is full control, M is modify, R is read.`])
      if (bare(found[1]).toLowerCase() === 'system') continue
      const who = principal(site, found[1])
      if (!who) return unknown(found[1])
      const right: Right = found[2].toUpperCase() === 'F' ? 'full' : found[2].toUpperCase() === 'M' ? 'change' : 'read'
      const order: Right[] = ['read', 'change', 'full']
      // /grant adds to what is there; /grant:r replaces it, as on Windows.
      folder = { ...folder, [who]: verb === '/grant' && folder[who] && order.indexOf(folder[who]) > order.indexOf(right) ? folder[who] : right }
    }
  }
  return say(processed, setShare(site, 'Projects', { folder }))
}

/** Long enough, mixed, and not a word anyone would try first. */
export function strong(text: string | undefined, name: string) {
  if (!text || text.length < 10) return false
  const kinds = [/[a-z]/, /[A-Z]/, /\d/, /[^a-zA-Z0-9]/].filter((k) => k.test(text)).length
  return kinds >= 3 && !/welcome|passw|1234|qwerty/i.test(text) && !text.toLowerCase().includes(name.toLowerCase().slice(1))
}

/** One change, as it is typed and as it is clicked. */
export type Step = { command: string; click: string }

/** Everything that differs between two states of the clinic, said both ways. */
export function done(before: Site, after: Site): Step[] {
  const steps: Step[] = []
  const put = (command: string, click: string) => steps.push({ command, click })
  const quote = (s: string) => (s.includes(' ') ? `"${s}"` : s)
  for (const [kind, tab] of [['access', 'Share Permissions'], ['folder', 'Security (NTFS)']] as const) {
    const was = before.shares.Projects[kind] ?? {}, is = after.shares.Projects[kind] ?? {}
    for (const [who, right] of Object.entries(is)) if (was[who] !== right) {
      put(kind === 'access' ? `Grant-SmbShareAccess -Name Projects -AccountName ${quote(who)} -AccessRight ${titled[right]} -Force` : `icacls ${FOLDER} /grant:r "${who}:(OI)(CI)${letters[right]}"`,
        `${tab}: ${was[who] ? 'set' : 'add'} ${who}${was[who] ? ' to' : ' with'} ${right === 'full' ? 'Full control' : titled[right]}`)
    }
    for (const who of Object.keys(was)) if (!is[who]) put(kind === 'access' ? `Revoke-SmbShareAccess -Name Projects -AccountName ${quote(who)} -Force` : `icacls ${FOLDER} /remove ${quote(who)}`, `${tab}: remove ${who}`)
  }
  for (const a of Object.values(after.accounts)) {
    const was = before.accounts[a.name]
    if (!was) put(`New-LocalUser ${quote(a.name)} -Password (Read-Host -AsSecureString)`, `Local Users and Groups: create ${a.name}`)
    else {
      if (was.enabled !== a.enabled) put(`${a.enabled ? 'Enable' : 'Disable'}-LocalUser ${a.name}`, `${a.name}: ${a.enabled ? 'untick' : 'tick'} “Account is disabled”`)
      if (was.expires !== a.expires) put(a.expires === undefined ? `Set-LocalUser ${a.name} -AccountNeverExpires` : `Set-LocalUser ${a.name} -AccountExpires "${new Date(a.expires).toISOString().slice(0, 10)}"`, `${a.name}: change “Account expires”`)
      if (was.password !== a.password) put(`Set-LocalUser ${a.name} -Password (Read-Host -AsSecureString)`, `${a.name}: set a new password`)
    }
    if (!!was?.mustChange !== !!a.mustChange) put(`net user ${a.name} /logonpasswordchg:${a.mustChange ? 'yes' : 'no'}`, `${a.name}: ${a.mustChange ? 'tick' : 'untick'} “User must change password at next logon”`)
    const groups = was?.groups ?? ['Users']
    for (const g of a.groups) if (!groups.includes(g)) put(`Add-LocalGroupMember -Group ${quote(g)} -Member ${a.name}`, `${a.name}, Member Of: add ${g}`)
    for (const g of groups) if (!a.groups.includes(g)) put(`Remove-LocalGroupMember -Group ${quote(g)} -Member ${a.name}`, `${a.name}, Member Of: remove ${g}`)
  }
  for (const name of Object.keys(before.accounts)) if (!after.accounts[name]) put(`Remove-LocalUser ${quote(name)}`, `Local Users and Groups: delete ${name}`)
  for (const [key, is] of Object.entries(after.devices.server?.services ?? {})) {
    const was = before.devices.server.services![key], name = serviceNames[key]
    if (was.start !== is.start) put(`Set-Service ${key} -StartupType ${startNames[is.start]}`, `Services: ${name}, Startup type ${startNames[is.start]}`)
    if (was.state !== is.state) put(`${is.state === 'running' ? 'Start' : 'Stop'}-Service ${key}`, `Services: ${name}, ${is.state === 'running' ? 'Start' : 'Stop'}`)
  }
  const address = after.devices.server?.address
  if (address && JSON.stringify(address) !== JSON.stringify(before.devices.server.address)) {
    put(`netsh interface ip set address "Ethernet" ${'dhcp' in address ? 'dhcp' : `static ${address.ip} ${address.mask} ${address.gateway}`}`, `Network: ${'dhcp' in address ? 'get an address automatically' : `use the address ${address.ip}`}`)
  }
  const dns = after.devices.server?.dns
  if (dns !== before.devices.server?.dns) put(`netsh interface ip set dns "Ethernet" ${dns ? `static ${dns}` : 'dhcp'}`, `Network: ${dns ? `use the DNS server ${dns}` : 'get the DNS server automatically'}`)
  fileSteps(before, after, put)
  const was = before.devices.grace, is = after.devices.grace
  if (was && is) {
    if (was.vlan !== is.vlan) put(is.vlan ? `netsh wlan connect name=${is.vlan === 10 ? 'Clinic-Staff' : 'Clinic-Guest'}` : 'netsh wlan disconnect', `Laptop: Network, ${is.vlan ? (is.vlan === 10 ? 'Clinic-Staff' : 'Clinic-Guest') : 'not connected'}`)
    if (!was.drives?.length && is.drives?.length) put('net use P: \\\\server\\Projects /persistent:yes', 'Laptop: Map network drive')
    if (was.printer !== is.printer && is.printer) put(`Add-Printer -ConnectionName \\\\server\\${is.printer === 'reception' ? 'Reception' : 'Records'}`, `Laptop: Printer, \\\\server\\${is.printer === 'reception' ? 'Reception' : 'Records'}`)
  }
  return steps
}

/** What changed on the disk, as commands and as clicks. A folder that came or went speaks for all it holds. */
function fileSteps(before: Site, after: Site, put: (command: string, click: string) => void) {
  const was = before.devices.server?.disk ?? {}, is = after.devices.server?.disk ?? {}
  const top = (paths: string[]) => paths.filter((p) => !paths.some((q) => p !== q && p.startsWith(`${q}\\`)))
  for (const p of top(Object.keys(was).filter((p) => !(p in is)))) put(`Remove-Item "${p}" -Recurse`, `Files: delete ${nameOf(p)}`)
  for (const p of top(Object.keys(is).filter((p) => !(p in was)))) put('dir' in is[p] ? `New-Item "${p}" -ItemType Directory` : `New-Item "${p}" -ItemType File`, `Files: make ${nameOf(p)}${children(after, 'server', p).length ? ' and what is in it' : ''}`)
  for (const [p, e] of Object.entries(is)) if (p in was && 'text' in e && 'text' in was[p] && e.text !== (was[p] as { text: string }).text) put(`Set-Content "${p}" -Value "…"`, `Text Editor: save ${nameOf(p)}`)
}
