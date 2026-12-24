/** The clinic's jobs, done by typing and judged by the same checks as the windows. */
import { expect, test } from '@playwright/test'
import { jobs, verdict, type JobId } from '../src/cases/clinicSite'
import { done, run, type Shell } from '../src/cases/powershell'
import type { Site } from '../src/site/model'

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
