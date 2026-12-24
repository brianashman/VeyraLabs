/**
 * The PowerShell window on the clinic's server: the commands its three jobs need, run against the same site model as
 * the graphical windows. `done` puts any change, typed or clicked, both ways for the report.
 */
import { addAccount, expired, removeAccount, setAccount, setShare, type Account, type Right, type Site } from '../site/model'

export const PROMPT = 'PS C:\\>'
export const FOLDER = 'C:\\Shares\\Projects'

/** `pending` names whose password the next line is. */
export type Shell = { site: Site; out: string[]; pending?: { name: string; create: boolean } }

const rights: Record<string, Right> = { read: 'read', change: 'change', full: 'full' }
const titled: Record<Right, string> = { read: 'Read', change: 'Change', full: 'Full' }
const letters: Record<Right, string> = { read: 'RX', change: 'M', full: 'F' }
const known = ['Administrators', 'Project Team', 'Inventory Operators', 'Users', 'Remote Desktop Users', 'Everyone']

/** The words of a line; quotes keep spaces together, and a bracketed expression is one word. */
function words(line: string): string[] {
  return (line.match(/\((?:[^()]|\([^()]*\))*\)|"[^"]*"(?::\S+)?|'[^']*'|[^\s"']+/g) ?? []).map((w) => w.replace(/^'(.*)'$/, '$1').replace(/^"([^"]*)"(.*)$/, '$1$2'))
}

/** A command's named values and the ones given by position, in order. */
function args(rest: string[], switches: string[] = []) {
  const named: Record<string, string> = {}, loose: string[] = []
  for (let i = 0; i < rest.length; i++) {
    const word = rest[i]
    if (!word.startsWith('-')) { loose.push(word); continue }
    const name = word.slice(1).toLowerCase()
    named[name] = switches.includes(name) || rest[i + 1] === undefined || rest[i + 1].startsWith('-') ? '' : rest[++i]
  }
  return { named, loose }
}

const bare = (name = '') => name.replace(/^(\.|server|builtin|nt authority)\\/i, '').trim()
const principal = (site: Site, name?: string) => [...known, ...Object.keys(site.accounts)].find((p) => p.toLowerCase() === bare(name).toLowerCase())
const account = (site: Site, name?: string): Account | undefined => site.accounts[bare(name).toLowerCase()]
const table = (head: string[], rows: string[][]) => {
  const widths = head.map((h, i) => Math.max(h.length, ...rows.map((r) => r[i].length)) + 2)
  const line = (cells: string[]) => cells.map((c, i) => c.padEnd(widths[i])).join('').trimEnd()
  return ['', line(head), line(head.map((h) => '-'.repeat(h.length))), ...rows.map(line), '']
}

const shareTable = (site: Site) => table(['Name', 'AccountName', 'AccessControlType', 'AccessRight'],
  Object.entries(site.shares.Projects.access).map(([who, right]) => ['Projects', who, 'Allow', titled[right]]))

const acl = (site: Site) => {
  const lines = Object.entries(site.shares.Projects.folder ?? {}).map(([who, right]) => `${who}:(OI)(CI)(${letters[right]})`)
  return [...(lines.length ? lines : ['(nobody has any permission)']).map((l, i) => (i ? ' '.repeat(FOLDER.length + 1) : `${FOLDER} `) + l), '']
}

const users = (site: Site, only?: Account) => table(['Name', 'Enabled', 'AccountExpires'],
  (only ? [only] : Object.values(site.accounts)).map((a) => [a.name, a.enabled ? 'True' : 'False', a.expires === undefined ? '' : expired(site, a.name) ? '(a date that has passed)' : new Date(a.expires).toISOString().slice(0, 10)]))

/** A password typed at a prompt, for a new account or an old one. */
function password(site: Site, pending: NonNullable<Shell['pending']>, text: string): Shell {
  if (!text) return { site, out: ['No password was typed, so nothing changed.'] }
  if (!pending.create) return { site: setAccount(site, pending.name, { password: text }), out: [] }
  const made: Account = { name: pending.name, enabled: true, passwordReset: false, groups: ['Users'], password: text }
  return { site: addAccount(site, made), out: users(addAccount(site, made), made) }
}

export function run(site: Site, line: string, pending?: Shell['pending']): Shell {
  if (pending) return password(site, pending, line.trim())
  const [first = '', ...rest] = words(line.trim())
  if (!first) return { site, out: [] }
  const command = first.toLowerCase()
  const fail = (...out: string[]): Shell => ({ site, out: [`${first} : ${out[0]}`, ...out.slice(1)] })
  const say = (out: string[], next = site): Shell => ({ site: next, out })
  const { named, loose } = args(rest, ['force', 'accountneverexpires', 'nopassword', 'passwordneverexpires'])
  const share = () => (named.name ?? loose[0] ?? '').toLowerCase() === 'projects'
  const noShare = () => fail('No share was found with that name. Get-SmbShare lists the shares.')
  const noUser = (name?: string) => fail(`User ${name || '(none given)'} was not found. Get-LocalUser lists the accounts.`)

  if (command === 'help' || command === 'get-help') return say(['Type man to list the commands this server knows.'])

  if (command === 'get-smbshare') return say(table(['Name', 'Path'], [['Projects', FOLDER]]))
  if (command === 'get-smbshareaccess') return share() ? say(shareTable(site)) : noShare()

  if (command === 'grant-smbshareaccess' || command === 'revoke-smbshareaccess') {
    if (!share()) return noShare()
    const who = principal(site, named.accountname)
    if (!who) return fail('Name an account or group with -AccountName, in quotes if it has a space: -AccountName "Project Team"')
    const before = site.shares.Projects.access
    let after: Record<string, Right>
    if (command === 'grant-smbshareaccess') {
      const right = rights[(named.accessright ?? 'full').toLowerCase()]
      if (!right) return fail('-AccessRight is Read, Change or Full.')
      after = { ...before, [who]: right }
    } else {
      if (!before[who]) return fail(`${who} has no entry on this share.`)
      after = Object.fromEntries(Object.entries(before).filter(([p]) => p !== who))
    }
    const next = setShare(site, 'Projects', { access: after })
    return say(shareTable(next), next)
  }

  if (command === 'icacls') {
    const [path = '', action, value = ''] = rest
    if (path.replace(/\\$/, '').toLowerCase() !== FOLDER.toLowerCase()) return fail(`Only ${FOLDER} is on this server. Try: icacls ${FOLDER}`)
    if (!action) return say(acl(site))
    const folder = site.shares.Projects.folder ?? {}
    const verb = action.toLowerCase()
    if (verb === '/remove' || verb === '/remove:g') {
      const who = principal(site, value)
      if (!who || !folder[who]) return fail(`${value || '(nobody)'} has no entry on this folder.`)
      return say([`processed file: ${FOLDER}`, 'Successfully processed 1 files'], setShare(site, 'Projects', { folder: Object.fromEntries(Object.entries(folder).filter(([p]) => p !== who)) }))
    }
    if (verb !== '/grant' && verb !== '/grant:r') return fail('Use /grant, /grant:r (replace) or /remove. Example: /grant:r "Project Team:(OI)(CI)M"')
    const found = /^(.*?):(?:\((?:OI|CI|IO|NP|I)\))*\(?(F|M|RX|R)\)?$/i.exec(value)
    const who = principal(site, found?.[1])
    if (!found || !who) return fail('Say who and how much: "Project Team:(OI)(CI)M". F is full control, M is modify, R is read.')
    const right: Right = found[2].toUpperCase() === 'F' ? 'full' : found[2].toUpperCase() === 'M' ? 'change' : 'read'
    const order: Right[] = ['read', 'change', 'full']
    // /grant adds to what is there; /grant:r replaces it, as on Windows.
    const next = verb === '/grant' && folder[who] && order.indexOf(folder[who]) > order.indexOf(right) ? folder[who] : right
    return say([`processed file: ${FOLDER}`, 'Successfully processed 1 files'], setShare(site, 'Projects', { folder: { ...folder, [who]: next } }))
  }

  if (command === 'get-localuser') {
    const name = named.name ?? loose[0]
    if (!name) return say(users(site))
    const one = account(site, name)
    return one ? say(users(site, one)) : noUser(name)
  }
  if (command === 'get-localgroup') return say(table(['Name'], known.filter((g) => g !== 'Everyone').map((g) => [g])))

  if (command === 'enable-localuser' || command === 'disable-localuser' || command === 'remove-localuser' || command === 'set-localuser') {
    const name = named.name ?? loose[0], one = account(site, name)
    if (!one) return noUser(name)
    if (command === 'enable-localuser') return say([], setAccount(site, one.name, { enabled: true }))
    if (command === 'disable-localuser') return say([], setAccount(site, one.name, { enabled: false }))
    if (command === 'remove-localuser') return say([], removeAccount(site, one.name))
    if ('accountneverexpires' in named) return say([], setAccount(site, one.name, { expires: undefined }))
    if ('accountexpires' in named) {
      const when = Date.parse(named.accountexpires)
      return Number.isNaN(when) ? fail('Give a date, such as -AccountExpires "2027-12-31", or use -AccountNeverExpires.') : say([], setAccount(site, one.name, { expires: when }))
    }
    if ('password' in named) return secret(site, named.password, { name: one.name, create: false }, fail)
    return fail('Say what to set: -AccountNeverExpires, -AccountExpires <date> or -Password (Read-Host -AsSecureString).')
  }

  if (command === 'new-localuser') {
    const name = bare(named.name ?? loose[0]).toLowerCase()
    if (!name) return fail('Give the user name: New-LocalUser <name> -Password (Read-Host -AsSecureString)')
    if (site.accounts[name]) return fail(`User ${name} already exists.`)
    if (name.length > 20 || /["/\\[\]:;|=,+*?<>@]/.test(name)) return fail('A local user name has at most 20 characters and none of " / \\ [ ] : ; | = , + * ? < > @')
    if ('nopassword' in named) return say([], addAccount(site, { name, enabled: true, passwordReset: false, groups: ['Users'] }))
    if (!('password' in named)) return fail('Add -Password (Read-Host -AsSecureString), which asks for the password without showing it.')
    return secret(site, named.password, { name, create: true }, fail)
  }

  if (command === 'net' && rest[0]?.toLowerCase() === 'user') {
    const one = account(site, rest[1])
    if (!rest[1]) return say(users(site))
    if (!one) return noUser(rest[1])
    const option = rest[2]?.toLowerCase()
    if (option === '/logonpasswordchg:yes' || option === '/logonpasswordchg:no') return say(['The command completed successfully.', ''], setAccount(site, one.name, { mustChange: option.endsWith('yes') }))
    if (option === '/active:yes' || option === '/active:no') return say(['The command completed successfully.', ''], setAccount(site, one.name, { enabled: option.endsWith('yes') }))
    return say(users(site, one))
  }

  if (command === 'get-localgroupmember' || command === 'add-localgroupmember' || command === 'remove-localgroupmember') {
    const given = named.group ?? named.name ?? loose[0]
    const group = known.find((g) => g !== 'Everyone' && g.toLowerCase() === bare(given).toLowerCase())
    if (!group) return fail(`Group ${given || '(none given)'} was not found. Put quotes round a name with a space: "Project Team"`)
    const members = Object.values(site.accounts).filter((a) => a.groups.includes(group))
    if (command === 'get-localgroupmember') return say(table(['ObjectClass', 'Name'], members.map((m) => ['User', `SERVER\\${m.name}`])))
    const who = named.member ?? loose[named.group ?? named.name ? 0 : 1], one = account(site, who)
    if (!one) return fail(`Principal ${who || '(none given)'} was not found. Name the account with -Member.`)
    const add = command === 'add-localgroupmember'
    if (add === one.groups.includes(group)) return fail(add ? `${one.name} is already a member of ${group}.` : `${one.name} is not a member of ${group}.`)
    return say([], setAccount(site, one.name, { groups: add ? [...one.groups, group] : one.groups.filter((g) => g !== group) }))
  }

  return { site, out: [`${first} : The term is not recognised on this server. Type man for the commands it knows.`] }
}

/** The value of -Password: asked for on the next line, or given in the line itself. */
function secret(site: Site, value: string, pending: NonNullable<Shell['pending']>, fail: (...out: string[]) => Shell): Shell {
  if (/^\(\s*read-host\b.*-assecurestring.*\)$/i.test(value)) return { site, out: [], pending }
  const plain = /^\(\s*convertto-securestring\s+(?:-string\s+)?("[^"]*"|'[^']*'|\S+)\s.*\)$/i.exec(value)
  if (plain) return password(site, pending, plain[1].replace(/^["']|["']$/g, ''))
  return fail('A password cannot be given as plain text here. Use -Password (Read-Host -AsSecureString) and type it when asked.')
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
  const was = before.devices.grace, is = after.devices.grace
  if (was && is) {
    if (was.vlan !== is.vlan) put(is.vlan ? `netsh wlan connect name=${is.vlan === 10 ? 'Clinic-Staff' : 'Clinic-Guest'}` : 'netsh wlan disconnect', `Laptop: Network, ${is.vlan ? (is.vlan === 10 ? 'Clinic-Staff' : 'Clinic-Guest') : 'not connected'}`)
    if (!was.drives?.length && is.drives?.length) put('net use P: \\\\server\\Projects /persistent:yes', 'Laptop: Map network drive')
    if (was.printer !== is.printer && is.printer) put(`Add-Printer -ConnectionName \\\\server\\${is.printer === 'reception' ? 'Reception' : 'Records'}`, `Laptop: Printer, \\\\server\\${is.printer === 'reception' ? 'Reception' : 'Records'}`)
  }
  return steps
}
