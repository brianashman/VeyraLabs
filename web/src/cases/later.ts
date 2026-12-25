/**
 * What goes on in the clinic while the player works: who waits, what the laptop shows, and what comes of a repair that
 * works and leaves something open. All of it is read from the site, so it can never disagree with the server.
 */
import { access, expired, reaches, type Site } from '../site/model'
import { stockFault, verdict, type JobId } from './clinicSite'
import { strong } from './powershell'

/** One thing somebody notices. `walk` sends them to the laptop first, and `screen` is what it then shows. */
export type Beat = { at: number; from: string; text: string; walk?: 'sam'; screen?: string[] }

/** After the last warning, this long still to put it right. */
export const LAST = 130

const staff = (site: Site) => Object.values(site.accounts).find((a) => !['ana', 'sam', 'jmorgan'].includes(a.name))

/** What is left open, as a word, or nothing while the job is unfinished or right. */
export function leftOpen(job: JobId, site: Site): string | undefined {
  // An administrator who can sign in is one, whatever else is still missing.
  if (job === 'account') return canSignIn(site) && site.accounts.jmorgan.groups.includes('Administrators') ? 'admin' : undefined
  if (verdict(job, site) !== 'unsafe') return
  if (job === 'starter') {
    const made = site.accounts.gmbeki
    return made?.groups.includes('Administrators') ? 'admin' : strong(made?.password, 'gmbeki') ? 'kept' : 'weak'
  }
  if (access(site, 'sam', 'Projects')) return 'sam'
  const share = site.shares.Projects
  return share.access.Administrators === 'full' && share.folder?.Administrators === 'full' ? 'everyone' : 'locked'
}

/** Two warnings and a last chance, each something a person here saw. */
export function beats(open: string, job: JobId): Beat[] {
  const last = (text: string): Beat => ({ at: 90, from: 'Dr. Okafor', text })
  if (job === 'share' && open === 'sam') return [
    { at: 12, from: 'Dr. Okafor', text: 'Before you go: can anybody outside the team get into Projects now? Sam is still here.' },
    { at: 40, from: 'Sam', walk: 'sam', screen: ['Sam Lee', 'referral_Patel.docx', 'Dear colleague, I am', 'referring Mrs Patel…'], text: 'I tried Projects. That is Mrs Patel’s referral letter on my screen. I should not be able to read it.' },
    last('I sign the audit at noon. If Sam can still read patient letters, it goes in. Close it now.'),
  ]
  if (job === 'share') return [
    { at: 12, from: 'Dr. Okafor', text: 'The audit person comes at noon. Look at who the folder lets in before then.' },
    open === 'locked'
      ? { at: 40, from: 'Ana', text: 'The backup program says it cannot get into Projects any more. It runs as an administrator.' }
      : { at: 40, from: 'Ana', text: 'The auditor’s draft note has come in: “Projects: the folder lets every account write. Only the share stops them over the network.”' },
    last(open === 'locked' ? 'No backup tonight means no audit pass. Give Administrators full control again, on both lists.' : 'Last chance before I sign the audit. Take the entry for everybody off the folder.'),
  ]
  if (job === 'account') return [
    { at: 12, from: 'J. Morgan', screen: ['jmorgan', 'Server Manager', 'Add or remove users', 'Delete shared folders'], text: 'It is offering me “Add or remove users”. Am I meant to have that?' },
    { at: 40, from: 'Dr. Okafor', text: 'Why can the stock keeper change everybody’s account? Stock is Inventory Operators, nothing more.' },
    last('Take J. out of Administrators before noon, or it goes in the audit.'),
  ]
  if (open === 'admin') return [
    { at: 12, from: 'Ana', text: 'Grace says the laptop offered to remove the antivirus, and let them. Is that right for a nurse?' },
    { at: 40, from: 'Dr. Okafor', text: 'My new nurse can delete my account. I would rather Grace could not.' },
    last('Take Grace out of Administrators before noon, please.'),
  ]
  if (open === 'kept') return [
    { at: 12, from: 'Dr. Okafor', text: 'Does Grace have to change that password? As it is, you know it too.' },
    { at: 40, from: 'Ana', text: 'Grace wrote the temporary password on a sticky note. If it never changes, that note works for ever.' },
    last('Tick “must change at next logon” before noon, please.'),
  ]
  return [
    { at: 12, from: 'Sam', text: 'New people here usually get “Welcome1”, don’t they? Asking for no reason.' },
    { at: 40, from: 'Sam', walk: 'sam', screen: ['Welcome, Grace', 'signed in by: Sam', '(second guess)'], text: 'I signed in as Grace on my second guess. Sorry. You need a better temporary password.' },
    last('Somebody else can be my nurse with that password. Fix it before noon.'),
  ]
}

/** Said once when a job has been left a long while. Nothing is lost by it. */
export const slow: Record<JobId, { at: number; from: string; text: string }> = {
  share: { at: 240, from: 'Ana', text: 'The courier has gone without the referral. It goes tomorrow now, and I have to ring the patient.' },
  account: { at: 240, from: 'J. Morgan', text: 'The delivery is in the corridor and I cannot book it in. I am counting boxes on paper.' },
  starter: { at: 240, from: 'Ana', text: 'Grace is taking blood pressures and writing them on the back of an envelope. We will type them in later.' },
}

/** One patient more for every so often the job is unfinished. */
export const waiting = (seconds: number) => Math.min(3, Math.floor(seconds / 45))

export const canSignIn = (site: Site) => !!site.accounts.jmorgan?.enabled && !expired(site, 'jmorgan')

/** What the consulting room's laptop shows now, when that is no longer what it showed on arriving. */
export function screenNow(job: JobId, site: Site): string[] | undefined {
  if (job === 'share') {
    const may = reaches(site, 'ana', 'server') ? access(site, 'ana', 'Projects') : undefined
    if (may === 'change') return ['referral.docx', 'Saved to', '\\\\server\\Projects']
    return may ? undefined : ['\\\\server\\Projects', 'Access is denied.']
  }
  if (job === 'account') {
    const user = site.accounts.jmorgan
    if (!user.enabled) return
    if (expired(site, 'jmorgan')) return ['jmorgan', 'The user’s account', 'has expired.']
    return user.groups.includes('Inventory Operators') ? ['Welcome, J. Morgan', ...(stockFault(site) ? ['Stock list:', 'not responding'] : ['Stock list: open'])] : user.groups.includes('Administrators') ? ['Welcome, J. Morgan', 'Server Manager'] : ['Welcome, J. Morgan', 'Stock list:', 'access denied']
  }
  const made = staff(site), laptop = site.devices.grace
  if (!laptop.vlan) return
  if (!reaches(site, 'grace', 'server')) return ['Clinic-Guest', 'No server found']
  if (!made) return ['Sign in', 'No account yet']
  return [`Welcome, ${made.name}`, laptop.drives?.length ? (access(site, made.name, 'Projects') === 'change' ? 'P: Projects' : 'P: access denied') : 'No P: drive yet', laptop.printer ? `Printer: ${laptop.printer === 'records' ? 'Records' : 'Reception'}` : 'No printer yet']
}
