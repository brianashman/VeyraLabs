/**
 * The manual pages of the simulated consoles: what each command does and an example. Completion and hints are worked
 * out from these, so a new command needs one line here. They describe the consoles; they do not run anything.
 */
export type Command = { use: string; does: string; example?: string }

const cmd = (use: string, does: string, example?: string): Command => ({ use, does, example })

const server = [
  cmd('quser', 'Lists who is signed in, with the number of each session.'),
  cmd('logoff <id>', 'Ends a session by its number from quser.', 'logoff 2'),
  cmd('Get-Service', 'Lists installed services that stand out, and whether each runs.'),
  cmd('Stop-Service <name>', 'Stops a running service. It can start again after a restart.'),
  cmd('Set-Service <name> -StartupType Disabled', 'Keeps a service from starting. Stop it as well.', 'Set-Service SomeSvc -StartupType Disabled -Status Stopped'),
  cmd('sc.exe qc <name>', 'Shows how a service starts and which file it runs.'),
  cmd('taskkill /f /im <name>', 'Ends a running program, by its file name.', 'taskkill /f /im notepad.exe'),
  cmd('query user', 'The same list as quser.'),
  cmd('net stop <name>', 'Stops a running service, as Stop-Service does.'),
  cmd('sc.exe delete <name>', 'Removes a service, so that it does not come back.'),
  cmd('Get-Process', 'Lists running programs that stand out.'),
  cmd('Stop-Process -Name <name>', 'Ends a running program.'),
  cmd('dir', 'Lists files that stand out.'),
  cmd('Remove-Item <file>', 'Deletes a file. A program in use has to be stopped first.'),
    cmd('wevtutil epl Security <file>', 'Copies the security log to a file, so it survives being cleared.'),
]

export const books: Record<string, Command[]> = {
  nightdesk: [
    cmd('status', 'Shows both breakers for cage 2, the state of files-02 and any backup.'),
    cmd('smart <bay>', 'Reads a drive’s own health counters. A passing drive can still be failing.', 'smart 4'),
    cmd('log', 'The last things monitoring saw.'),
    cmd('jobs', 'The backup server’s job log for files-02: what ran, and what did not finish.'),
    cmd('backup important', 'Copies the important folders off files-02. Half a minute of reading.'),
    cmd('backup all', 'Copies everything off files-02. About two and a half minutes of hard reading.'),
  ],
  firewall: [
    cmd('show rules', 'Lists the port forwards and the block list.'),
    cmd('show states', 'Lists the connections open from outside.'),
    cmd('forward <port> off', 'Closes a port forward. Connections already open stay.', 'forward 3389 off'),
    cmd('forward <port> only <ip>', 'Lets just one address use a forward.', 'forward 3389 only 203.0.113.7'),
    cmd('forward <port> any', 'Opens a forward to everyone.'),
    cmd('block <ip>', 'Puts an address on the block list.'),
    cmd('unblock <ip>', 'Takes an address off the block list.'),
    cmd('kill <ip>', 'Drops the open connections from an address.'),
    cmd('isolate <server>', 'Cuts a server off from every network. Nothing on it can be reached until restore.', 'isolate STO-RDS01'),
    cmd('restore <server>', 'Puts an isolated server back.'),
  ],
  domain: [
    cmd('Get-ADUser <name>', 'Shows an account: whether it is enabled, its groups and its password age.'),
    cmd('Disable-ADAccount <name>', 'Stops an account from signing in.'),
    cmd('Enable-ADAccount <name>', 'Lets an account sign in again.'),
    cmd('Set-ADAccountPassword <name> -Reset', 'Sets a new password without knowing the old one.'),
    cmd('Unlock-ADAccount <name>', 'Lets a locked account sign in again.'),
    cmd('Get-ADGroupMember <group>', 'Lists who is in a group.', 'Get-ADGroupMember "Domain Admins"'),
    cmd('Search-ADAccount -AccountDisabled', 'Lists the disabled accounts. -LockedOut lists the locked ones.'),
    cmd('net user <name> /domain', 'Shows an account. /active:no stops it signing in.', 'net user it.admin /domain'),
    cmd('Get-ADDefaultDomainPasswordPolicy', 'Shows how many wrong passwords lock an account.'),
    cmd('Set-ADDefaultDomainPasswordPolicy -Identity <domain> -LockoutThreshold <tries>', 'Locks an account after that many wrong passwords. The domain here is corp.example.', 'Set-ADDefaultDomainPasswordPolicy -Identity corp.example -LockoutThreshold 5'),
  ],
  server,
  clinic: [
    cmd('Get-SmbShare', 'Lists the shared folders on this server.'),
    cmd('Get-SmbShareAccess -Name <share>', 'Shows who the share lets in over the network.', 'Get-SmbShareAccess -Name Projects'),
    cmd('Grant-SmbShareAccess -Name <share> -AccountName <who> -AccessRight <Read|Change|Full> -Force', 'Lets an account or group in over the network. Quote a name with a space.', 'Grant-SmbShareAccess -Name Projects -AccountName "Project Team" -AccessRight Change -Force'),
    cmd('Revoke-SmbShareAccess -Name <share> -AccountName <who> -Force', 'Takes an entry off the share.'),
    cmd('icacls <folder>', 'Shows who the folder on the disk (NTFS) lets in.', 'icacls C:\\Shares\\Projects'),
    cmd('icacls <folder> /grant:r <who:rights>', 'Sets a folder entry. M is modify, R is read, F is full control.', 'icacls C:\\Shares\\Projects /grant:r "Project Team:(OI)(CI)M"'),
    cmd('icacls <folder> /remove <who>', 'Takes an entry off the folder.'),
    cmd('Get-LocalUser <name>', 'Shows whether accounts are enabled. Leave the name out for all. Add | Format-List * for the end date.', 'Get-LocalUser jmorgan | Format-List *'),
    cmd('New-LocalUser <name> -Password (Read-Host -AsSecureString)', 'Creates an account and asks for its password.'),
    cmd('Set-LocalUser <name> -AccountNeverExpires', 'Takes away an end date.'),
    cmd('Set-LocalUser <name> -Password (Read-Host -AsSecureString)', 'Sets a new password.'),
    cmd('Enable-LocalUser <name>', 'Lets an account sign in again.'),
    cmd('Disable-LocalUser <name>', 'Stops an account from signing in.'),
    cmd('Remove-LocalUser <name>', 'Deletes an account.'),
    cmd('net user <name> /logonpasswordchg:yes', 'Makes them choose their own password at the next sign-in.'),
    cmd('Get-LocalGroup', 'Lists the groups.'),
    cmd('Get-LocalGroupMember <group>', 'Lists who is in a group.', 'Get-LocalGroupMember "Project Team"'),
    cmd('Add-LocalGroupMember -Group <group> -Member <name>', 'Puts an account in a group.', 'Add-LocalGroupMember -Group "Project Team" -Member gmbeki'),
    cmd('Remove-LocalGroupMember -Group <group> -Member <name>', 'Takes an account out of a group.'),
    cmd('net user <name>', 'Shows one account. /active:yes turns it on and /expires:never takes away an end date.', 'net user jmorgan /active:yes /expires:never'),
    cmd('net localgroup <group> <name> /add', 'Puts an account in a group. /delete takes it out.', 'net localgroup "Project Team" gmbeki /add'),
    cmd('net share <share>', 'Shows a shared folder and who it lets in.', 'net share Projects'),
    cmd('Get-Acl <folder>', 'Shows the folder’s owner and permissions.', 'Get-Acl C:\\Shares\\Projects'),
    cmd('Get-WinEvent -LogName Security', 'Lists what the Security log holds about accounts, newest first.'),
    cmd('Get-WinEvent -LogName System', 'Lists service and network changes, newest first.'),
    cmd('Get-Service <name>', 'Shows whether services are running. Leave the name out for all.'),
    cmd('Start-Service <name>', 'Starts a stopped service.', 'Start-Service ClinicStock'),
    cmd('Stop-Service <name>', 'Stops a service.'),
    cmd('Restart-Service <name>', 'Stops a service and starts it again.'),
    cmd('Set-Service <name> -StartupType <Automatic|Manual|Disabled>', 'Sets whether a service starts with the server.', 'Set-Service ClinicStock -StartupType Automatic'),
    cmd('ipconfig', 'Shows the server’s address.'),
    cmd('netsh interface ip set address "Ethernet" dhcp', 'Gets the address automatically. Use static <address> <mask> <gateway> to set it by hand.'),
    cmd('Get-ChildItem <folder>', 'Lists what a folder holds. dir and ls do the same.', 'Get-ChildItem C:\\\\Shares\\\\Projects'),
    cmd('cd <folder>', 'Goes into a folder. cd .. goes back up.', 'cd C:\\\\Stock'),
    cmd('Get-Content <file>', 'Shows what a text file says.', 'Get-Content C:\\\\Stock\\\\stock.csv'),
    cmd('Set-Content <file> -Value <text>', 'Writes a file. Add-Content adds a line to the end.'),
    cmd('New-Item <path> -ItemType <File|Directory>', 'Makes a file or a folder.'),
    cmd('Rename-Item <path> -NewName <name>', 'Gives a file or folder another name.'),
    cmd('Copy-Item <path> -Destination <path>', 'Copies a file or folder. Move-Item moves it.'),
    cmd('Remove-Item <path>', 'Deletes a file or folder. Add -Recurse for a folder that is not empty.'),
    cmd('nslookup <name>', 'Asks the DNS server what address a name has.', 'nslookup intranet'),
    cmd('netsh interface ip set dns "Ethernet" static <address>', 'Sets the DNS server. Use dhcp to get it automatically.'),
    cmd('Get-Process', 'Lists what is running. Stop-Process -Name <name> ends it.'),
    cmd('whoami', 'Shows who you are signed in as.'),
    cmd('hostname', 'Shows the name of this server.'),
  ],
  access: [
    cmd('show badges', 'Lists who holds which badge.'),
    cmd('show doors', 'Lists the doors and who may enter each.'),
    cmd('show log', 'Lists every badge read.'),
    cmd('revoke <badge>', 'Stops a badge from opening doors.', 'revoke B-002'),
    cmd('restore <badge>', 'Makes a revoked badge work again.'),
    cmd('issue <holder> <roles>', 'Makes a new badge.', 'issue sam.okafor staff'),
  ],
  'small-switch': [
    cmd('show ports', 'Lists every port and its state.'),
    cmd('show mac', 'Shows which hardware address is on which port.'),
    cmd('shutdown <port>', 'Turns a port off.', 'shutdown 4'),
    cmd('no shutdown <port>', 'Turns a port back on.'),
    cmd('port-security <port>', 'Lets only the device now on the port use it.'),
    cmd('write memory', 'Keeps the changes after a power cut.'),
  ],
  switch: [
    cmd('show interfaces status', 'Lists each port with its state, VLAN and name. Words may be cut short: sh int status.'),
    cmd('show vlan brief', 'Lists the VLANs and the ports in each.'),
    cmd('show mac address-table', 'Shows which hardware address is on which port.'),
    cmd('show port-security', 'Shows what each secured port remembers.'),
    cmd('show running-config', 'Shows the configuration in use now.'),
    cmd('show startup-config', 'Shows the configuration a restart would load.'),
    cmd('configure terminal', 'Enters configuration.'),
    cmd('interface <port>', 'Chooses a port to configure, in configuration.', 'interface gi0/3'),
    cmd('interface range <ports>', 'Chooses several ports.', 'interface range gi0/5-6'),
    cmd('vlan <number>', 'Creates or chooses a VLAN, in configuration.', 'vlan 40'),
    cmd('no vlan <number>', 'Removes a VLAN.'),
    cmd('name <text>', 'Names the chosen VLAN.', 'name PACKING'),
    cmd('switchport mode access', 'Makes the port carry one VLAN, for a device.'),
    cmd('switchport mode trunk', 'Makes the port carry all VLANs, for another switch or router.'),
    cmd('switchport access vlan <number>', 'Puts the port in a VLAN.', 'switchport access vlan 10'),
    cmd('switchport port-security', 'Lets the port remember the first device it sees and shut out others.'),
    cmd('no switchport port-security', 'Turns port security off.'),
    cmd('shutdown', 'Turns the chosen port off.'),
    cmd('no shutdown', 'Turns the chosen port on.'),
    cmd('description <text>', 'Labels the port.', 'description PACKING'),
    cmd('write memory', 'Saves the running configuration, so it survives a restart.'),
    cmd('reload', 'Restarts the switch. Unsaved changes are lost.'),
    cmd('end', 'Leaves configuration.'),
    cmd('exit', 'Goes back one level.'),
  ],
}

/** Which book a console's prompt calls for, when the caller does not say. */
export const bookFor = (prompt: string) =>
  prompt.startsWith('firewall') ? 'firewall' : prompt === 'PS DC>' ? 'domain' : prompt.startsWith('PS ') ? 'server'
    : prompt.startsWith('access') ? 'access' : 'switch'

const words = (line: string) => line.trim().split(/\s+/).filter(Boolean)

/** Whether what was typed is this command: whole words, or cut short as a switch allows. */
function fits(typed: string[], use: string[], short: boolean) {
  return typed.every((word, i) => {
    const want = use[i] ?? (use.at(-1)?.startsWith('<') ? use.at(-1)! : undefined)
    if (!want) return false
    return want.startsWith('<') || (short ? want.toLowerCase().startsWith(word.toLowerCase()) : want.toLowerCase() === word.toLowerCase())
  })
}

export const known = (book: Command[], line: string, short: boolean) => book.some((c) => fits(words(line), c.use.split(' '), short))

/**
 * What Tab can put in place of the last word: the next word of any command that fits so far, or, where a command wants
 * a name, address or number, one seen on the screen that starts the same way.
 */
export function complete(book: Command[], line: string, seen: string[], short: boolean): string[] {
  const typed = words(line)
  if (/\s$/.test(line)) typed.push('')
  if (!typed.length) return []
  const before = typed.slice(0, -1), last = typed.at(-1)!.toLowerCase()
  const next = book.filter((c) => fits(before, c.use.split(' '), short)).map((c) => c.use.split(' ')[before.length]).filter(Boolean)
  const fixed = next.filter((w) => !w.startsWith('<') && w.toLowerCase().startsWith(last))
  const named = next.some((w) => w.startsWith('<')) && last
    ? seen.join(' ').split(/[\s,()]+/).filter((w) => w.length > 2 && w.toLowerCase().startsWith(last) && /^[\w.\\:-]+$/.test(w)) : []
  return [...new Set([...fixed, ...named])].sort()
}

/** The command closest to a mistyped one, if any is close. */
export function closest(book: Command[], line: string): Command | undefined {
  const said = words(line).join(' ').toLowerCase()
  const distance = (a: string, b: string) => {
    let row = [...Array(b.length + 1).keys()]
    for (let i = 1; i <= a.length; i++) {
      const next = [i]
      for (let j = 1; j <= b.length; j++) next.push(Math.min(next[j - 1] + 1, row[j] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)))
      row = next
    }
    return row[b.length]
  }
  const scored = book.map((c) => {
    const plain = c.use.toLowerCase().replace(/ <.*$/, '')
    return { c, far: distance(said.split(' ').slice(0, plain.split(' ').length).join(' '), plain) / plain.length }
  }).sort((a, b) => a.far - b.far)[0]
  return scored && scored.far <= 0.34 ? scored.c : undefined
}

/** Commands people reach for that these consoles leave out. They are told so, not that they mistyped. */
export const elsewhere = ['ping', 'traceroute', 'tracert', 'ipconfig', 'ifconfig', 'ip', 'ls', 'cd', 'cat', 'grep', 'ssh', 'telnet', 'whoami', 'netstat', 'nslookup', 'dig', 'curl', 'sudo', 'ps', 'top', 'date', 'hostname', 'cls', 'type', 'more', 'net', 'arp', 'route']
