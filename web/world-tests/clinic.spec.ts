/** The clinic's jobs, done by typing and judged by the same checks as the windows. */
import { expect, test } from '@playwright/test'
import { jobs, verdict, type JobId } from '../src/cases/clinicSite'
import { beats, LAST, leftOpen } from '../src/cases/later'
import { moments } from '../src/cases/talk/moments'
import { done, run, type Shell } from '../src/cases/powershell'
import { setAccount, type Site } from '../src/site/model'

function type(job: JobId, lines: string[], from: Site = jobs[job].site()) {
  let shell: Shell = { site: from, out: [] }
  const out: string[] = []
  for (const line of lines) {
    shell = run(shell.site, line, shell.pending)
    out.push(...shell.out)
  }
  return { site: shell.site, out: out.join('\n'), how: verdict(job, shell.site) }
}

test('the share is fixed by granting Change', () => {
  expect(type('share', ['Grant-SmbShareAccess -Name Projects -AccountName "Project Team" -AccessRight Change -Force']).how).toBe('fixed')
  expect(type('share', ["grant-smbshareaccess projects -accountname 'SERVER\\Project Team' -accessright change"]).how).toBe('fixed')
  expect(type('share', ['Revoke-SmbShareAccess -Name Projects -AccountName "Project Team" -Force', 'Grant-SmbShareAccess -Name Projects -AccountName "Project Team" -AccessRight Change']).how).toBe('fixed')
})

test('letting everyone in works and is judged unsafe', () => {
  expect(type('share', ['Grant-SmbShareAccess -Name Projects -AccountName Everyone -AccessRight Full -Force']).how).toBe('unsafe')
  expect(type('share', ['icacls C:\\Shares\\Projects /grant "Everyone:(OI)(CI)F"', 'Grant-SmbShareAccess -Name Projects -AccountName Everyone -AccessRight Full']).how).toBe('unsafe')
})

test('the locked out account needs all three repairs', () => {
  expect(type('account', ['Enable-LocalUser jmorgan']).how).toBe('broken')
  expect(type('account', ['Enable-LocalUser -Name jmorgan', 'Set-LocalUser jmorgan -AccountNeverExpires', 'Add-LocalGroupMember "Inventory Operators" jmorgan']).how).toBe('fixed')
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
  expect(type('share', ['shutdown /r']).out).toContain('not recognised')
  expect(type('share', ['Grant-SmbShareAccess -Name Stuff']).out).toContain('No share')
})

test('a repair that leaves something open is warned about twice and then once more, well apart', () => {
  const cases: [JobId, string[], string][] = [
    ['share', ['icacls C:\\Shares\\Projects /grant "Everyone:(OI)(CI)F"', 'Grant-SmbShareAccess -Name Projects -AccountName Everyone -AccessRight Full'], 'sam'],
    ['share', ['Grant-SmbShareAccess -Name Projects -AccountName Everyone -AccessRight Full'], 'everyone'],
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
