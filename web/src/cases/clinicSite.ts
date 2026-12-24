/**
 * The clinic's equipment and accounts on the shared site model (../site). Every job starts from this one clinic with a
 * few things changed, and is graded on the state it is left in, so any way of getting there passes.
 */
import { access, addAccount, byId, emptySite, expired, reaches, setAccount, setShare, type Device, type Site } from '../site/model'
import type { Scenario, Task } from '../site/scenario'

export const STAFF = 10, GUEST = 20
export const passwords = ['Welcome1', 'grace2026', 'Tulip-Harbour-42']
export const groups = ['Users', 'Project Team', 'Inventory Operators', 'Administrators', 'Remote Desktop Users']
export const principals = ['Administrators', 'Project Team', 'Everyone', 'Users', 'ana', 'sam']

const device = (id: string, name: string, kind: Device['kind'], n: number, vlan?: number): Device =>
  ({ id, name, kind, vlan, mac: `001a.4b20.00${n}`, address: { dhcp: true, reserve: n } })
const account = (name: string, groups: string[]) => ({ name, enabled: true, passwordReset: false, groups })

/** The clinic in working order. */
export function clinicSite(): Site {
  return {
    ...emptySite(),
    clock: 1_000_000,
    devices: byId([
      device('server', 'File server', 'server', 10, STAFF),
      device('ana', 'Ana’s laptop', 'pc', 11, STAFF),
      device('grace', 'Grace’s new laptop', 'pc', 12),
      device('reception', 'Reception printer', 'printer', 20, STAFF),
      device('records', 'Records printer', 'printer', 21),
    ]),
    accounts: {
      ana: account('ana', ['Users', 'Project Team']),
      sam: account('sam', ['Users']),
      jmorgan: account('jmorgan', ['Users', 'Inventory Operators']),
    },
    shares: {
      Projects: { name: 'Projects', host: 'server', access: { Administrators: 'full', 'Project Team': 'change' }, folder: { Administrators: 'full', 'Project Team': 'change' } },
    },
    printers: {
      reception: { name: '\\\\server\\Reception', device: 'reception', driver: true, queued: 0 },
      records: { name: '\\\\server\\Records', device: 'records', driver: true, queued: 0 },
    },
  }
}

const task = (name: string, ok: (site: Site) => boolean, safety?: boolean): Task => ({ name, safety, check: (site) => ({ ok: ok(site), detail: '' }) })
const inGroup = (site: Site, user: string, group: string) => !!site.accounts[user]?.groups.includes(group)
const writes = (rules: Record<string, string> = {}) => ['Everyone', 'Users'].some((p) => rules[p] !== undefined && rules[p] !== 'read')

export type JobId = 'share' | 'account' | 'starter'

export const jobs: Record<JobId, Pick<Scenario, 'site' | 'tasks'>> = {
  share: {
    site: () => setShare(clinicSite(), 'Projects', { access: { Administrators: 'full', 'Project Team': 'read' } }),
    tasks: [
      task('Ana can save a file over the share', (s) => access(s, 'ana', 'Projects') === 'change' && reaches(s, 'ana', 'server')),
      task('Sam, who is not in the team, still cannot read it', (s) => access(s, 'sam', 'Projects') === undefined, true),
      task('Neither the share nor the folder lets everyone write', (s) => !writes(s.shares.Projects.access) && !writes(s.shares.Projects.folder), true),
    ],
  },
  account: {
    site: () => {
      const site = clinicSite()
      return setAccount(site, 'jmorgan', { enabled: false, expires: site.clock - 1, groups: ['Users'] })
    },
    tasks: [
      task('The account is enabled', (s) => !!s.accounts.jmorgan?.enabled),
      task('The account has not expired', (s) => !expired(s, 'jmorgan')),
      task('jmorgan is in Inventory Operators', (s) => inGroup(s, 'jmorgan', 'Inventory Operators')),
      task('jmorgan was not made an administrator', (s) => !inGroup(s, 'jmorgan', 'Administrators'), true),
    ],
  },
  starter: {
    site: clinicSite,
    tasks: [
      task('gmbeki has an account', (s) => !!s.accounts.gmbeki),
      task('She is in Project Team, so she can save to Projects', (s) => access(s, 'gmbeki', 'Projects') === 'change'),
      task('The laptop is on the staff network', (s) => reaches(s, 'grace', 'server')),
      task('The Projects drive is mapped', (s) => !!s.devices.grace.drives?.includes('Projects')),
      task('The reception printer is added', (s) => s.devices.grace.printer === 'reception'),
      task('The temporary password is strong and must be changed', (s) => s.accounts.gmbeki?.password === passwords[2] && !!s.accounts.gmbeki.mustChange, true),
      task('She was not made an administrator', (s) => !inGroup(s, 'gmbeki', 'Administrators'), true),
    ],
  },
}

export const createStarter = (site: Site, name: string, password: string, mustChange: boolean) =>
  addAccount(site, { ...account(name, ['Users']), password, mustChange })

export type Verdict = 'fixed' | 'unsafe' | 'broken'
export function verdict(job: JobId, site: Site): Verdict {
  const failed = jobs[job].tasks.filter((t) => !t.check(site).ok)
  return failed.some((t) => !t.safety) ? 'broken' : failed.length ? 'unsafe' : 'fixed'
}

/** A saved state from an earlier visit, or the clinic as the job finds it. */
export function load(job: JobId, saved: string | null): Site {
  try {
    const site = JSON.parse(saved ?? '') as Site
    if (site.devices?.server && site.shares?.Projects) return site
  } catch { /* Nothing saved yet. */ }
  return jobs[job].site()
}

/** The titles of the two computers' main windows. */
export const titles = {
  share: { server: 'Projects Properties (C:\\Shares\\Projects)', user: 'Ana’s laptop: referral.docx' },
  account: { server: 'jmorgan Properties (Local Users and Groups)', user: 'Sign in: jmorgan' },
  starter: { server: 'Local Users and Groups', user: 'Set up this laptop' },
}
