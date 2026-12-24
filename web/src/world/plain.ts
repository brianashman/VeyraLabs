/** A record of the log in plain words: who did what, and where. The raw line is always still there to look at. */
import type { SiteEvent } from '../site/model'

const machines: Record<string, string> = { rds: 'STO-RDS01', firewall: 'the firewall', mail: 'the mail server', evidence: 'the evidence locker' }

export function plain(e: SiteEvent): string {
  const m = machines[e.computer] ?? e.computer, f = e.fields ?? {}, who = e.user ?? 'Someone', from = e.source ? ` from ${e.source}` : ''
  switch (e.kind) {
    case 'signin': return `${who} signed in to ${m}${from}${f.logon ? ` by ${f.logon}` : ''}`
    case 'failed': return `${who} gave a wrong password to ${m}${from}`
    case 'logoff': return `${who} signed out of ${m}`
    case 'remote': return `${who} opened a remote session on ${m}${from}`
    case 'dns': return `${m} looked up the address of ${f.name}`
    case 'outbound': return `${m} sent ${f.sent ?? f.bytes ?? 'data'} out to ${f.to ?? f.name}`
    case 'connection': return `${e.source} tried to reach ${m} on port ${f.port}`
    case 'blocked': return `${m} refused a connection from ${e.source}`
    case 'forward': return f.from === 'any' ? `Port ${f.port} was opened to anyone on the internet` : /^(|off|none|nobody|undefined)$/.test(f.from ?? '') ? `Port ${f.port} was closed to the internet` : `Port ${f.port} now lets in only ${f.from}`
    case 'mail-sent': return `${who} emailed ${f.to}: “${f.subject}”`
    case 'service-install': return `${who} installed a service called ${f.name} on ${m}`
    case 'service': return `The service ${f.name} on ${m} is now ${f.state}`
    case 'task-created': return `A scheduled task, ${f.name}, was made on ${m}${f.runs ? `. It runs ${f.runs}` : ''}`
    case 'task-removed': return `The scheduled task ${f.name} was removed from ${m}`
    case 'process': return `The program ${f.name} started on ${m}`
    case 'folder-list': return `The files in ${f.path} on ${m} were listed`
    case 'cable': return `The network lead of ${m} was ${f.lead}`
    case 'disk-imaged': return `The disk of ${m} was copied`
    case 'sealed': return `The ${f.item} was sealed in the evidence locker`
    case 'restored': return `${m} was rebuilt from the ${f.from} backup`
    case 'log-cleared': return `The security log on ${m} was cleared${e.user ? ` by ${e.user}` : ''}`
    case 'account-changed': return `The account ${e.user} was changed`
    case 'account-created': return `The account ${e.user} was made`
    case 'account-deleted': return `The account ${e.user} was deleted`
    case 'account-locked': return `The account ${e.user} was locked after wrong passwords`
    case 'config-saved': return `The settings of ${m} were saved`
    case 'reload': return `${m} restarted`
    case 'share-changed': return `The shared folder ${f.name} on ${m} was changed`
    case 'port-security': return `${m} shut port ${f.port}`
    default: return raw(e)
  }
}

export const raw = (e: SiteEvent) => [e.computer, e.kind, e.source, e.user, ...Object.entries(e.fields ?? {}).map(([k, v]) => `${k}=${v}`)].filter(Boolean).join(' ')
