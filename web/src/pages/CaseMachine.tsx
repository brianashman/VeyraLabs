import { useState } from 'react'
import { createStarter, groups, jobs, passwords, principals, stockFault, verdict, GUEST, STAFF, type JobId } from '../cases/clinicSite'
import { cn } from '../components/ui'
import Computer from '../places/Computer'
import { prompt as promptIn, run, type Shell } from '../cases/powershell'
import { access, expired, reaches, removeAccount, setAccount, setDevice, setShare, type Right, type Site } from '../site/model'

type Props = { site: Site; change: (next: Site) => void }

// What goes inside the windows of the two computers, drawn in the grey of a Windows dialog.
export const field = '!w-auto !border-[#8a8a8a] !bg-white !px-2 !py-1 !text-sm !text-[#111]'
export const push = 'pc-push cursor-pointer border border-[#8a8a8a] bg-[#e1e1e1] px-3 py-1 text-[#111] hover:border-[#0067c0] hover:bg-[#e5f1fb] disabled:cursor-default disabled:opacity-50'

const rights: [Right, string][] = [['read', 'Read'], ['change', 'Change'], ['full', 'Full control']]

/** `ntfs` marks the folder's own list, where Windows calls the change right Modify. */
function Entries({ label, acl, change, ntfs }: { label: string; acl: Record<string, Right>; change: (next: Record<string, Right>) => void; ntfs?: boolean }) {
  const others = principals.filter((p) => !(p in acl))
  const [add, setAdd] = useState('')
  const chosen = others.includes(add) ? add : others[0]
  return (
    <>
      <table aria-label={label} className="w-full border border-[#8a8a8a] bg-white text-left">
        <thead><tr className="border-b border-[#ccc]"><th className="px-2 py-1 font-semibold">Group or user</th><th className="px-2 py-1 font-semibold">Allow</th><th><span className="sr-only">Remove</span></th></tr></thead>
        <tbody>
          {Object.entries(acl).map(([who, right]) => (
            <tr key={who}>
              <td className="px-2 py-0.5">{who}</td>
              <td className="px-2 py-0.5"><select aria-label={`${who} on ${label}`} value={right} onChange={(e) => change({ ...acl, [who]: e.target.value as Right })} className={field}>{rights.map(([r, name]) => <option key={r} value={r}>{ntfs && r === 'change' ? 'Modify' : name}</option>)}</select></td>
              <td className="px-2 py-0.5 text-right"><button type="button" className={push} aria-label={`Remove ${who} from ${label}`} onClick={() => change(Object.fromEntries(Object.entries(acl).filter(([p]) => p !== who)))}>Remove</button></td>
            </tr>
          ))}
        </tbody>
      </table>
      {chosen && (
        <p className="flex justify-end gap-2">
          <select aria-label={`Add to ${label}`} value={chosen} onChange={(e) => setAdd(e.target.value)} className={field}>{others.map((p) => <option key={p}>{p}</option>)}</select>
          <button type="button" className={push} onClick={() => change({ ...acl, [chosen]: 'read' })}>Add…</button>
        </p>
      )}
    </>
  )
}

export function Share({ site, change }: Props) {
  const [tab, setTab] = useState<'share' | 'folder'>('share')
  const share = site.shares.Projects
  return (
    <>
      <div role="tablist" className="flex border-b border-[#8a8a8a]">
        {([['share', 'Share Permissions'], ['folder', 'Security (NTFS)']] as const).map(([id, name]) => (
          <button key={id} type="button" role="tab" aria-selected={tab === id} onClick={() => setTab(id)} className={cn('cursor-pointer border border-b-0 border-[#8a8a8a] px-3 py-1', tab === id ? 'bg-white font-semibold' : 'bg-[#e1e1e1]')}>{name}</button>
        ))}
      </div>
      {tab === 'share'
        ? <Entries key="share" label="Share permissions" acl={share.access} change={(access) => change(setShare(site, 'Projects', { access }))} />
        : <Entries key="folder" ntfs label="Folder permissions" acl={share.folder ?? {}} change={(folder) => change(setShare(site, 'Projects', { folder }))} />}
    </>
  )
}

export function Groups({ site, change, user }: Props & { user: string }) {
  const mine = site.accounts[user].groups
  const others = groups.filter((g) => !mine.includes(g))
  const [add, setAdd] = useState('')
  const chosen = others.includes(add) ? add : others[0]
  return (
    <fieldset className="flex flex-col gap-2 border border-[#bbb] px-3 pb-3">
      <legend className="px-1 font-semibold">Member Of</legend>
      <ul className="border border-[#8a8a8a] bg-white">
        {mine.map((g) => (
          <li key={g} className="flex items-center justify-between px-2 py-0.5">{g}
            <button type="button" className={push} aria-label={`Remove from ${g}`} onClick={() => change(setAccount(site, user, { groups: mine.filter((x) => x !== g) }))}>Remove</button>
          </li>
        ))}
      </ul>
      {chosen && (
        <p className="flex justify-end gap-2">
          <select aria-label="Group to add" value={chosen} onChange={(e) => setAdd(e.target.value)} className={field}>{others.map((g) => <option key={g}>{g}</option>)}</select>
          <button type="button" className={push} onClick={() => change(setAccount(site, user, { groups: [...mine, chosen] }))}>Add…</button>
        </p>
      )}
    </fieldset>
  )
}

export function Account({ site, change, name = 'jmorgan' }: Props & { name?: string }) {
  const user = site.accounts[name]
  const expiry = user.expires === undefined ? 'never' : expired(site, name) ? 'passed' : 'future'
  return (
    <>
      <fieldset className="flex flex-col gap-2 border border-[#bbb] px-3 pb-3">
        <legend className="px-1 font-semibold">General</legend>
        <label className="flex items-center gap-2"><input type="checkbox" checked={!user.enabled} onChange={(e) => change(setAccount(site, name, { enabled: !e.target.checked }))} /> Account is disabled</label>
        <label className="flex items-center gap-2">Account expires
          <select value={expiry} onChange={(e) => change(setAccount(site, name, { expires: e.target.value === 'never' ? undefined : e.target.value === 'passed' ? site.clock - 1 : Date.UTC(new Date().getFullYear() + 1, 11, 31) }))} className={field}>
            <option value="never">Never</option><option value="passed">Two days ago</option><option value="future">End of next year</option>
          </select>
        </label>
      </fieldset>
      <Groups site={site} change={change} user={name} />
    </>
  )
}

function NewUser({ site, change }: Props) {
  const [draft, setDraft] = useState({ name: '', password: passwords[0], mustChange: false })
  // The account made here: any that the clinic did not already have.
  const user = Object.values(site.accounts).find((a) => !['ana', 'sam', 'jmorgan'].includes(a.name))
  const taken = site.accounts[draft.name.trim().toLowerCase()]
  if (!user) return (
    <>
      <form className="flex flex-col gap-2" onSubmit={(e) => { e.preventDefault(); const name = draft.name.trim().toLowerCase(); if (!site.accounts[name]) change(createStarter(site, name, draft.password, draft.mustChange)) }}>
        <label className="flex items-center justify-between gap-2">User name <input value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} className={field} autoComplete="off" maxLength={20} /></label>
        <label className="flex items-center justify-between gap-2">Temporary password
          <select value={draft.password} onChange={(e) => setDraft({ ...draft, password: e.target.value })} className={field}>{passwords.map((p) => <option key={p}>{p}</option>)}</select>
        </label>
        <label className="flex items-center gap-2"><input type="checkbox" checked={draft.mustChange} onChange={(e) => setDraft({ ...draft, mustChange: e.target.checked })} /> User must change password at next logon</label>
        {taken && <p role="alert" className="text-[#c42b1c]">There is already an account called {taken.name}.</p>}
        <p className="text-right"><button type="submit" className={push} disabled={!draft.name.trim() || !!taken}>Create</button></p>
      </form>
    </>
  )
  return (
    <>
      <p>Account <b>{user.name}</b>, with a temporary password.</p>
      <label className="flex items-center gap-2"><input type="checkbox" checked={!!user.mustChange} onChange={(e) => change(setAccount(site, user.name, { mustChange: e.target.checked }))} /> User must change password at next logon</label>
      <Groups site={site} change={change} user={user.name} />
      <p className="text-right"><button type="button" className={push} onClick={() => change(removeAccount(site, user.name))}>Delete account</button></p>
    </>
  )
}

/** The server's own screen, where the work is done by hand. */
export function ServerScreen({ job, ...props }: Props & { job: JobId }) {
  return job === 'starter' ? <NewUser {...props} /> : job === 'share' ? <Share {...props} /> : <Account {...props} />
}

/** What the server's PowerShell window has printed. */
export type Terminal = { lines: string[]; pending?: Shell['pending']; vars?: Shell['vars']; cwd?: string }

/** The same server, by typing. What it changes is what the windows show. */
export function PowerShell({ site, change, terminal, show }: Props & { terminal: Terminal; show: (next: Terminal) => void }) {
  const prompt = terminal.pending ? 'Password:' : promptIn(terminal.cwd)
  return (
    <Computer book="clinic" prompt={prompt} secret={!!terminal.pending} lines={terminal.lines} send={(line) => {
      const next = run(site, line, terminal.pending, terminal.vars, terminal.cwd)
      if (next.site !== site) change(next.site)
      show({ pending: next.pending, vars: next.vars, cwd: next.cwd ?? terminal.cwd, lines: [...terminal.lines, `${prompt} ${terminal.pending ? '*'.repeat(line.length) : line}`, ...next.out].slice(-300) })
    }} />
  )
}

/** How the job stands, check by check. Shown once it has been tried. */
export function Graded({ job, site }: { job: JobId; site: Site }) {
  const how = verdict(job, site)
  return (
    <div role="status" className="flex flex-col gap-1 border-t border-line pt-3 text-sm">
      <p className={cn('font-semibold', how === 'fixed' ? 'text-good' : 'text-warn')}>
        {how === 'fixed' ? 'Done. It works, and it is safe.' : how === 'unsafe' ? 'It works, but it is not safe yet.' : 'Not done yet.'}
      </p>
      <ul>{jobs[job].tasks.map((t) => { const { ok, detail } = t.check(site); return <li key={t.name} className={ok ? 'text-muted' : 'text-warn'}>{ok ? '✓' : '✗'} {t.name}{!ok && <span className="block pl-4 text-muted">{detail}</span>}</li> })}</ul>
    </div>
  )
}

/** What a computer's user is told when they try something. It is forgotten when anything on the site changes. */
function useAnswer(site: Site) {
  const [said, setSaid] = useState<{ site: Site; text: string; ok: boolean }>()
  const now = said?.site === site ? said : undefined
  return {
    say: (text: string, ok: boolean) => setSaid({ site, text, ok }),
    answer: now && <p role="alert" className={cn('border px-2 py-1.5', now.ok ? 'border-[#2e7d32] bg-[#e8f5e9]' : 'border-[#c42b1c] bg-[#fdecea]')}>{now.text}</p>,
  }
}

function NewLaptop({ site, change }: Props) {
  const { say, answer } = useAnswer(site)
  const laptop = site.devices.grace, online = reaches(site, 'grace', 'server'), mapped = !!laptop.drives?.length
  const user = Object.values(site.accounts).find((a) => !['ana', 'sam', 'jmorgan'].includes(a.name))
  const save = () => {
    if (!user) return say('There is no account to sign in with yet.', false)
    if (!online) return say('\\\\server cannot be found from this network.', false)
    const may = access(site, user.name, 'Projects') === 'change'
    say(may ? `Signed in as ${user.name}. A test file was saved to P:\\.` : `Signed in as ${user.name}. Access to P:\\ is denied.`, may)
  }
  const print = () => !reaches(site, 'grace', 'server') ? say('The printer is offline.', false)
    : laptop.printer && reaches(site, laptop.printer, 'server') ? say('A test page comes out at the front desk.', true) : say('The job sits in the queue. Nothing comes out.', false)
  return (
    <>
      <label className="flex items-center justify-between gap-2">Network
        <select value={laptop.vlan ?? ''} onChange={(e) => change(setDevice(site, 'grace', { vlan: Number(e.target.value) || undefined, drives: Number(e.target.value) === STAFF ? laptop.drives : [] }))} className={field}>
          <option value="">Not connected</option><option value={GUEST}>Wi-Fi: Clinic-Guest</option><option value={STAFF}>Wi-Fi: Clinic-Staff</option>
        </select>
      </label>
      <p className="flex items-center justify-between gap-2">Drive P: {mapped ? '\\\\server\\Projects' : 'not mapped'}
        <button type="button" className={push} disabled={mapped} onClick={() => online ? change(setDevice(site, 'grace', { drives: ['Projects'] })) : say('The network path was not found.', false)}>Map network drive</button>
      </p>
      <label className="flex items-center justify-between gap-2">Printer
        <select value={laptop.printer ?? ''} onChange={(e) => change(setDevice(site, 'grace', { printer: e.target.value || undefined }))} className={field}>
          <option value="">None</option><option value="records">{site.printers.records.name}</option><option value="reception">{site.printers.reception.name}</option>
        </select>
      </label>
      <p className="flex flex-wrap gap-2">
        <button type="button" className={push} disabled={!mapped} onClick={save}>Sign in and save a test file</button>
        <button type="button" className={push} disabled={!laptop.printer} onClick={print}>Print a test page</button>
      </p>
      {answer}
    </>
  )
}

function Try({ job, site }: { job: 'share' | 'account'; site: Site }) {
  const { say, answer } = useAnswer(site)
  const [signedIn, setSignedIn] = useState<Site>()
  const user = site.accounts.jmorgan
  const no = !user.enabled ? 'Your account has been disabled. Please see your system administrator.' : expired(site, 'jmorgan') ? 'The user’s account has expired.' : undefined
  return (
    <>
      <p className="flex flex-wrap gap-2">
        {job === 'share' ? (
          <>
            <button type="button" className={push} onClick={() => { const may = access(site, 'ana', 'Projects'); say(may === 'change' ? 'referral.docx was saved to \\\\server\\Projects.' : may ? 'You don’t have permission to save in this location.' : '\\\\server\\Projects is not accessible. Access is denied.', may === 'change') }}>Save to \\server\Projects</button>
            <button type="button" className={push} onClick={() => { const may = access(site, 'sam', 'Projects'); say(may ? `Sam opened the folder${may === 'change' ? ' and can save into it' : ' and can read every file'}.` : 'Sam: \\\\server\\Projects is not accessible. Access is denied.', !may) }}>Have Sam try to open it</button>
          </>
        ) : (
          <>
            <button type="button" className={push} onClick={() => { say(no ?? 'Welcome, J. Morgan.', !no); setSignedIn(no ? undefined : site) }}>Sign in</button>
            <button type="button" className={push} disabled={signedIn !== site} onClick={() => { const may = user.groups.includes('Inventory Operators') || user.groups.includes('Administrators'), fault = stockFault(site); say(fault ?? (may ? 'The stock list opens. The count can go ahead on Friday.' : 'Access denied: you may not manage stock on this server.'), !fault && may) }}>Open the stock list</button>
          </>
        )}
      </p>
      {answer}
    </>
  )
}

/** The user's own computer, where the work is put to the test. */
export function TryIt({ job, ...props }: Props & { job: JobId }) {
  return job === 'starter' ? <NewLaptop {...props} /> : <Try job={job} site={props.site} />
}
