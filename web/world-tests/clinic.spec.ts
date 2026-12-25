/** The clinic's jobs, done by typing and judged by the same checks as the windows. */
import { expect, test } from '@playwright/test'
import { jobs, saved, stale, verdict, type JobId } from '../src/cases/clinicSite'
import { beats, LAST, leftOpen } from '../src/cases/later'
import { moments } from '../src/cases/talk/moments'
import { done, run, type Shell } from '../src/cases/powershell'
import { setAccount, type Site } from '../src/site/model'

function type(job: JobId, lines: string[], from: Site = jobs[job].site()) {
  let shell: Shell = { site: from, out: [] }
  const out: string[] = []
  for (const line of lines) {
    shell = run(shell.site, line, shell.pending, shell.vars)
    out.push(...shell.out)
  }
  return { site: shell.site, out: out.join('\n'), how: verdict(job, shell.site) }
}

test('the share is fixed by granting Change', () => {
  expect(type('share', ['Grant-SmbShareAccess -Name Projects -AccountName "Project Team" -AccessRight Change -Force']).how).toBe('fixed')
  expect(type('share', ["grant-smbshareaccess projects -accountname 'SERVER\\Project Team' -accessright change"]).how).toBe('fixed')
  expect(type('share', ['Revoke-SmbShareAccess -Name Projects -AccountName "Project Team" -Force', 'Grant-SmbShareAccess -Name Projects -AccountName "Project Team" -AccessRight Change']).how).toBe('fixed')
})

test('a wide share is accepted while the folder keeps people out', () => {
  expect(type('share', ['Grant-SmbShareAccess -Name Projects -AccountName Everyone -AccessRight Full -Force']).how).toBe('fixed')
})

test('wide on the share and on the folder is judged unsafe', () => {
  expect(type('share', ['icacls C:\\Shares\\Projects /grant "Everyone:(OI)(CI)F"', 'Grant-SmbShareAccess -Name Projects -AccountName Everyone -AccessRight Full']).how).toBe('unsafe')
})

const repairs = ['Enable-LocalUser -Name jmorgan', 'Set-LocalUser jmorgan -AccountNeverExpires', 'Add-LocalGroupMember "Inventory Operators" jmorgan']

test('the locked out account needs all three repairs and the stock service', () => {
  expect(type('account', ['Enable-LocalUser jmorgan']).how).toBe('broken')
  expect(type('account', repairs).how).toBe('broken')
  for (const start of [['Start-Service ClinicStock'], ['net start "Clinic Stock"'], ['Set-Service -Name ClinicStock -StartupType Automatic -Status Running']]) {
    expect(type('account', [...repairs, ...start]).how).toBe('fixed')
  }
})

test('the services and the network are read and changed by typing', () => {
  const fixed = type('account', [...repairs, 'Start-Service ClinicStock']).site
  expect(type('account', ['Get-Service'], fixed).out).toContain('Clinic Stock')
  expect(type('account', ['Get-WinEvent -LogName System'], fixed).out).toContain('Clinic Stock service entered the running state.')
  expect(type('account', ['Stop-Service Server'], fixed).how).toBe('broken')
  const off = type('account', ['netsh interface ip set address "Ethernet" static 10.0.0.9 255.255.255.0 10.0.0.1'], fixed)
  expect(off.how).toBe('broken')
  expect(type('account', ['netsh interface ip set address name="Ethernet" source=dhcp'], off.site).how).toBe('fixed')
  expect(type('account', ['ipconfig'], fixed).out).toContain('192.168.10.10')
  expect(done(jobs.account.site(), fixed).map((s) => s.command)).toContain('Start-Service ClinicStock')
  const disabled = type('account', ['Set-Service ClinicStock -StartupType Disabled', 'Start-Service ClinicStock'])
  expect(type('account', ['Get-WinEvent -LogName System'], disabled.site).out).toContain('changed from demand start to disabled')
  expect(disabled.out).toContain('it is disabled')
})

test('a new starter, account typed and the password not shown', () => {
  const laptop = jobs.starter.site()
  laptop.devices.grace = { ...laptop.devices.grace, vlan: 10, drives: ['Projects'], printer: 'reception' }
  const made = type('starter', ['New-LocalUser gmbeki -Password (Read-Host -AsSecureString)', 'Blue-Kettle-Morning7', 'net user gmbeki /logonpasswordchg:yes', 'Add-LocalGroupMember -Group "Project Team" -Member gmbeki'], laptop)
  expect(made.how).toBe('fixed')
  expect(made.out).not.toContain('Kettle')
  expect(type('starter', ['New-LocalUser ana -NoPassword']).out).toContain('already exists')
})

test('every click has a command that does the same', () => {
  for (const [job, lines] of [['share', ['icacls C:\\Shares\\Projects /grant:r "Users:(OI)(CI)M"']], ['account', ['Disable-LocalUser ana', 'Add-LocalGroupMember Administrators jmorgan']]] as [JobId, string[]][]) {
    const from = jobs[job].site(), to = type(job, lines, from).site
    const again = type(job, done(from, to).map((s) => s.command), from).site
    expect(done(to, again)).toEqual([])
  }
})

test('what is not a command says so', () => {
  expect(type('share', ['shutdown /r']).out).toContain('not simulated')
  expect(type('share', ['Grant-SmbShareAccess -Name Stuff']).out).toContain('No MSFT_SMBShare')
})

test('a repair that leaves something open is warned about twice and then once more, well apart', () => {
  const cases: [JobId, string[], string][] = [
    ['share', ['icacls C:\\Shares\\Projects /grant "Everyone:(OI)(CI)F"', 'Grant-SmbShareAccess -Name Projects -AccountName Everyone -AccessRight Full'], 'sam'],
    ['share', ['icacls C:\\Shares\\Projects /grant "Users:(OI)(CI)M"', 'Grant-SmbShareAccess -Name Projects -AccountName "Project Team" -AccessRight Change'], 'everyone'],
    ['account', ['Enable-LocalUser jmorgan', 'Set-LocalUser jmorgan -AccountNeverExpires', 'Add-LocalGroupMember Administrators jmorgan'], 'admin'],
  ]
  for (const [job, lines, open] of cases) {
    const { site } = type(job, lines)
    expect(leftOpen(job, site)).toBe(open)
    const told = beats(open, job)
    expect(told).toHaveLength(3)
    expect(told[2].at).toBeGreaterThanOrEqual(told[0].at + 30)
    expect(told[2].at).toBeLessThan(LAST)
  }
  for (const job of Object.keys(jobs) as JobId[]) expect(leftOpen(job, jobs[job].site())).toBeUndefined()
})

test('each new line can be heard, and nobody is pleased while something is left open', () => {
  const all = Object.values(moments).flatMap((people) => Object.values(people).flat())
  expect(new Set(all.map((m) => m.id)).size).toBe(26)
  const pleased = ['t098', 't099', 't100', 't101']
  const unsafe = setAccount(jobs.account.site(), 'jmorgan', { enabled: true, expires: undefined, groups: ['Users', 'Inventory Operators', 'Administrators'] })
  const said = (site: Site) => Object.values(moments.account).flat().filter((m) => m.when({ site, read: [] }, { met: true, asked: [], mood: 0 })).map((m) => m.id)
  expect(said(unsafe)).toEqual(expect.arrayContaining(['t058', 't059', 't060', 't063']))
  expect(said(unsafe).filter((id) => pleased.includes(id))).toEqual([])
})

test('the other ways an administrator does the account job work too', () => {
  const groups = 'Add-LocalGroupMember -Group "Inventory Operators" -Member jmorgan'
  for (const lines of [
    ['net user jmorgan /active:yes /expires:never', 'net localgroup "Inventory Operators" jmorgan /add'],
    [`Get-LocalUser jmorgan | Enable-LocalUser; Get-LocalUser -Name jmorgan | Set-LocalUser -AccountNeverExpires; ${groups}`],
    ['elu jmorgan', 'slu -Name jmorgan -AccountExpires (Get-Date).AddYears(1)', 'algm "Inventory Operators" SERVER\\jmorgan'],
    ['Enable-LocalUser jmorgan', 'Set-LocalUser jmorgan -AccountExpires "2099-12-31"', groups],
  ]) expect(type('account', [...lines, 'Start-Service ClinicStock']).how, lines.join(' / ')).toBe('fixed')
  expect(type('account', ['Enable-LocalUser jmorgan', 'Set-LocalUser jmorgan -AccountExpires "2020-01-01"', groups]).how).toBe('broken')
})

test('a command that would do nothing on Windows does nothing here, and says why', () => {
  const start = jobs.account.site()
  for (const line of ['Enable-LocalUser jmorgan -WhatIf', 'Enable-LocalUser jmorgan -Recursive', 'Get-LocalUser jmorgan | Remove-LocalGroupMember', 'Get-LocalUser | Enable-LocalUser']) {
    const tried = type('account', [line], start)
    expect(tried.site.accounts, line).toEqual(start.accounts)
    expect(tried.out, line).not.toBe('')
  }
  expect(type('account', ['Get-Nothing']).out).toContain('is not recognized as the name of a cmdlet')
})

test('the account and its history can be read', () => {
  const { out } = type('account', ['Get-LocalUser jmorgan | Format-List *', 'Get-WinEvent -FilterHashtable @{LogName="Security";Id=4625,4725}', 'net user jmorgan'])
  expect(out).toMatch(/Enabled\s+: False/)
  expect(out).toContain('4625')
  expect(out).toContain('4725')
  expect(out).not.toContain('4733')
  expect(out).toMatch(/Account active\s+No/)
  expect(type('account', ['Enable-LocalUser jmorgan', 'Get-EventLog Security -InstanceId 4722']).out).toContain('was enabled')
})

test('a password kept in a variable, on one line or two', () => {
  for (const lines of [
    ['$pw = Read-Host -AsSecureString', 'Blue-Kettle-Morning7', 'New-LocalUser -Name gmbeki -Password $pw -FullName "Grace Mbeki"'],
    ['$pw = ConvertTo-SecureString "Blue-Kettle-Morning7" -AsPlainText -Force; New-LocalUser gmbeki -Password $pw'],
    ['$pw = Read-Host -AsSecureString; New-LocalUser gmbeki -Password $pw', 'Blue-Kettle-Morning7'],
    ['net user gmbeki * /add', 'Blue-Kettle-Morning7'],
  ]) {
    const made = type('starter', lines)
    expect(made.site.accounts.gmbeki?.password, lines.join(' / ')).toBe('Blue-Kettle-Morning7')
  }
})

test('the share is read and repaired the other ways too', () => {
  expect(type('share', ['grsmba Projects -Account "SERVER\\Project Team" -Access Change -Confirm:$false']).how).toBe('fixed')
  expect(type('share', ['Get-SmbShare Projects | Grant-SmbShareAccess -AccountName "Project Team" -AccessRight Change -Force']).how).toBe('fixed')
  const { out } = type('share', ['net share Projects', '(Get-Acl C:\\Shares\\Projects).Access', 'icacls C:\\Shares\\Projects', 'Get-SmbShare'])
  expect(out).toContain('SERVER\\Project Team, READ')
  expect(out).toContain('Modify, Synchronize')
  expect(out).toContain('SERVER\\Project Team:(OI)(CI)(M)')
  expect(out).toContain('ADMIN$')
})

test('what is saved says whether a typed password was strong, never what it was', () => {
  const laptop = jobs.starter.site()
  laptop.devices.grace = { ...laptop.devices.grace, vlan: 10, drives: ['Projects'], printer: 'reception' }
  for (const [typed, how] of [['Blue-Kettle-Morning7', 'fixed'], ['mypassword', 'unsafe']]) {
    const made = type('starter', ['New-LocalUser gmbeki -Password (Read-Host -AsSecureString)', typed, 'net user gmbeki /logonpasswordchg:yes', 'Add-LocalGroupMember -Group "Project Team" -Member gmbeki'], laptop)
    const kept = saved('starter', made.site)
    expect(JSON.stringify(kept)).not.toContain(typed)
    expect([verdict('starter', made.site), verdict('starter', kept)]).toEqual([how, how])
    expect(saved('starter', kept)).toEqual(kept)
  }
})

test('a state from before the server had files counts as starting again', () => {
  expect(stale(null)).toBe(false)
  expect(stale(JSON.stringify(jobs.share.site()))).toBe(false)
  expect(stale('{"devices":{"server":{}},"shares":{}}')).toBe(true)
})
