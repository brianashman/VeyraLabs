/**
 * The small simulated server inside a case. It holds only what the two faults are about, and is graded on the state it
 * ends in, the way the real exercise's checks do it, so any repair that works passes.
 */
export const rights = ['Read', 'Change', 'Full control'] as const
export type Right = (typeof rights)[number]
export type Acl = Record<string, Right>
export const principals = ['Administrators', 'Project Team', 'Everyone', 'Users', 'ana', 'sam']

export type ShareMachine = { kind: 'share'; share: Acl; folder: Acl }
export type AccountMachine = { kind: 'account'; enabled: boolean; expiry: 'never' | 'passed' | 'future'; groups: string[] }
/** A new member of staff: an account to make on the server and a laptop to set up for them. */
export type StarterMachine = {
  kind: 'starter'
  user?: { name: string; password: string; mustChange: boolean; groups: string[] }
  network: 'none' | 'guest' | 'staff'; drive: boolean; printer: '' | 'reception' | 'records'
}
export type Machine = ShareMachine | AccountMachine | StarterMachine

export const passwords = ['Welcome1', 'priya2026', 'Tulip-Harbour-42']

export const groups = ['Users', 'Inventory Operators', 'Administrators', 'Remote Desktop Users']

export const broken: Record<Machine['kind'], Machine> = {
  share: { kind: 'share', share: { Administrators: 'Full control', 'Project Team': 'Read' }, folder: { Administrators: 'Full control', 'Project Team': 'Change' } },
  account: { kind: 'account', enabled: false, expiry: 'passed', groups: ['Users'] },
  starter: { kind: 'starter', network: 'none', drive: false, printer: '' },
}

const belongs: Record<string, string[]> = { ana: ['ana', 'Project Team', 'Users', 'Everyone'], sam: ['sam', 'Users', 'Everyone'] }
const level = (acl: Acl, user: string) => Math.max(0, ...belongs[user].map((p) => (acl[p] ? rights.indexOf(acl[p]) + 1 : 0)))
/** What someone can do over the network: the stricter of the share and the folder. 0 nothing, 1 read, 2 or more write. */
export const access = (m: ShareMachine, user: 'ana' | 'sam') => Math.min(level(m.share, user), level(m.folder, user))

export const signIn = (m: AccountMachine) =>
  !m.enabled ? 'Your account has been disabled. Please see your system administrator.'
    : m.expiry === 'passed' ? 'The user’s account has expired.' : undefined

export type Check = { label: string; ok: boolean; safety?: boolean }

export function checks(m: Machine): Check[] {
  if (m.kind === 'share') return [
    { label: 'Ana can save a file over the share', ok: access(m, 'ana') >= 2 },
    { label: 'Sam, who is not in the team, still cannot read it', ok: access(m, 'sam') === 0, safety: true },
    { label: 'Neither the share nor the folder lets everyone write', ok: ['Everyone', 'Users'].every((p) => (m.share[p] ?? 'Read') === 'Read' && (m.folder[p] ?? 'Read') === 'Read'), safety: true },
  ]
  if (m.kind === 'starter') return [
    { label: 'pnair has an account', ok: m.user?.name === 'pnair' },
    { label: 'She is in Project Team, so she can save to Projects', ok: !!m.user?.groups.includes('Project Team') },
    { label: 'The laptop is on the staff network', ok: m.network === 'staff' },
    { label: 'The Projects drive is mapped', ok: m.drive },
    { label: 'The reception printer is added', ok: m.printer === 'reception' },
    { label: 'The temporary password is strong and must be changed', ok: m.user?.password === passwords[2] && m.user.mustChange, safety: true },
    { label: 'She was not made an administrator', ok: !m.user?.groups.includes('Administrators'), safety: true },
  ]
  return [
    { label: 'The account is enabled', ok: m.enabled },
    { label: 'The account has not expired', ok: m.expiry !== 'passed' },
    { label: 'jmorgan is in Inventory Operators', ok: m.groups.includes('Inventory Operators') },
    { label: 'jmorgan was not made an administrator', ok: !m.groups.includes('Administrators'), safety: true },
  ]
}

export type Verdict = 'fixed' | 'unsafe' | 'broken'
export function verdict(m: Machine): Verdict {
  const all = checks(m)
  if (all.some((c) => !c.safety && !c.ok)) return 'broken'
  return all.every((c) => c.ok) ? 'fixed' : 'unsafe'
}

/** A saved state from an earlier visit, or the fault as it was found. */
export function load(kind: Machine['kind'], saved: string | null): Machine {
  try {
    const m = JSON.parse(saved ?? '') as Machine
    if (m.kind === kind) return m
  } catch { /* Nothing saved yet. */ }
  return broken[kind]
}
