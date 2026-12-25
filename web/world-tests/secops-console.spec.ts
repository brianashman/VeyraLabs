/** The security room's Windows consoles: the usual other ways of doing a thing change the site the same way. */
import { expect, test } from '@playwright/test'
import { incidents } from '../src/secops/incidents'
import { run, type Console } from '../src/secops/sim'
import { canReturn, type Site } from '../src/site/model'

const type = (at: Console, lines: string[], from: Site = incidents.beacon.site()) => {
  let site = from
  const out: string[] = []
  for (const line of lines) {
    const result = run(at, line, site)
    site = result.site
    out.push(...result.out)
  }
  return { site, out: out.join('\n') }
}

test('the malicious service is shut down for good in several ways', () => {
  for (const lines of [
    ['Stop-Service WinHealthSvc; Set-Service WinHealthSvc -StartupType Disabled'],
    ['Set-Service -Name WinHealthSvc -StartupType Disabled -Status Stopped'],
    ['sc.exe stop WinHealthSvc', 'sc.exe config WinHealthSvc start= disabled'],
    ['net stop WinHealthSvc', 'sc.exe delete WinHealthSvc'],
    ['Get-Service WinHealthSvc | Stop-Service -Force', 'sc.exe delete WinHealthSvc'],
  ]) {
    const { site } = type('rds', lines)
    expect(canReturn(site.devices.rds.services!.WinHealthSvc), lines.join(' / ')).toBe(false)
    expect(site.devices.rds.processes, lines.join(' / ')).toEqual([])
  }
  expect(canReturn(type('rds', ['Stop-Service WinHealthSvc']).site.devices.rds.services!.WinHealthSvc)).toBe(true)
})

test('the program, the session and the file go by the old tools too', () => {
  const { site } = type('rds', ['taskkill /f /im winhealth.exe', 'rwinsta 3', 'del C:\\ProgramData\\WinHealth\\winhealth.exe'])
  expect(site.devices.rds.processes).toEqual([])
  expect(site.devices.rds.sessions).toEqual([])
  expect(site.devices.rds.files).toEqual([])
  const id = /(\d+)\s+winhealth/.exec(type('rds', ['tasklist']).out)![1]
  expect(type('rds', [`Stop-Process -Id ${id} -Force`]).site.devices.rds.processes).toEqual([])
})

test('accounts are changed by pipe, by Set-ADUser and by net user', () => {
  for (const line of ['Get-ADUser it.admin | Disable-ADAccount', 'Set-ADUser -Identity it.admin -Enabled $false', 'net user it.admin /active:no /domain'])
    expect(type('dc', [line]).site.accounts['it.admin'].enabled, line).toBe(false)
  expect(type('dc', ['net user it.admin Harbour-Kettle-92 /domain']).site.accounts['it.admin'].passwordReset).toBe(true)
  expect(type('dc', ['Get-ADGroupMember "Domain Admins"']).out).toContain('it.admin')
})

test('nothing changes with -WhatIf, or from a command that is not understood', () => {
  const start = incidents.beacon.site()
  for (const line of ['Disable-ADAccount it.admin -WhatIf', 'Get-ADUser it.admin | Stop-Service', 'Set-ADUser it.admin -Department x'])
    expect(type('dc', [line], start).site, line).toBe(start)
  expect(type('rds', ['Get-Nothing']).out).toContain('is not recognized')
  expect(type('rds', ['sc delete WinHealthSvc']).out).toContain('Set-Content')
})

test('the box in the bay has no record before its cable is in', () => {
  const { events } = incidents.bay.site()
  const up = events.find((e) => e.kind === 'link-up' && e.fields?.mac === 'b827.eb9f.4c21')!.time
  const its = events.filter((e) => e.fields?.mac === 'b827.eb9f.4c21' || e.source === events.find((x) => x.kind === 'dhcp-lease')!.source)
  expect(its.filter((e) => e.time < up)).toEqual([])
})
