import { useState, type ReactNode } from 'react'
import { access, checks, groups, passwords, principals, rights, signIn, verdict, type AccountMachine, type Acl, type Machine, type Right, type ShareMachine, type StarterMachine } from '../cases/machine'
import { cn } from '../components/ui'

// A plain grey window with a blue title bar, so it reads as the server's own screen and not as part of the app.
const frame = 'flex flex-col border border-[#3c6ea5] bg-[#f0f0f0] text-sm text-[#111] shadow-lg [color-scheme:light]'
// Marked important: the app styles every field for its own dark pages.
const field = '!w-auto !border-[#8a8a8a] !bg-white !px-2 !py-1 !text-sm !text-[#111]'
const push = 'cursor-pointer border border-[#8a8a8a] bg-[#e1e1e1] px-3 py-1 text-[#111] hover:border-[#0067c0] hover:bg-[#e5f1fb] disabled:cursor-default disabled:opacity-50'

function Window({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className={frame}>
      <p className="flex justify-between bg-[#3c6ea5] px-3 py-1 font-semibold text-white"><span>{title}</span><span className="text-xs font-normal">Simulated server</span></p>
      <div className="flex flex-col gap-3 p-3">{children}</div>
    </div>
  )
}

function Entries({ label, acl, change }: { label: string; acl: Acl; change: (next: Acl) => void }) {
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
              <td className="px-2 py-0.5"><select aria-label={`${who} on ${label}`} value={right} onChange={(e) => change({ ...acl, [who]: e.target.value as Right })} className={field}>{rights.map((r) => <option key={r}>{r}</option>)}</select></td>
              <td className="px-2 py-0.5 text-right"><button type="button" className={push} aria-label={`Remove ${who} from ${label}`} onClick={() => change(Object.fromEntries(Object.entries(acl).filter(([p]) => p !== who)))}>Remove</button></td>
            </tr>
          ))}
        </tbody>
      </table>
      {chosen && (
        <p className="flex justify-end gap-2">
          <select aria-label={`Add to ${label}`} value={chosen} onChange={(e) => setAdd(e.target.value)} className={field}>{others.map((p) => <option key={p}>{p}</option>)}</select>
          <button type="button" className={push} onClick={() => change({ ...acl, [chosen]: 'Read' })}>Add…</button>
        </p>
      )}
    </>
  )
}

function Share({ m, change }: { m: ShareMachine; change: (next: Machine) => void }) {
  const [tab, setTab] = useState<'share' | 'folder'>('share')
  return (
    <Window title="Projects Properties (C:\Shares\Projects)">
      <div role="tablist" className="flex border-b border-[#8a8a8a]">
        {([['share', 'Share Permissions'], ['folder', 'Security (NTFS)']] as const).map(([id, name]) => (
          <button key={id} type="button" role="tab" aria-selected={tab === id} onClick={() => setTab(id)} className={cn('cursor-pointer border border-b-0 border-[#8a8a8a] px-3 py-1', tab === id ? 'bg-white font-semibold' : 'bg-[#e1e1e1]')}>{name}</button>
        ))}
      </div>
      {tab === 'share'
        ? <Entries key="share" label="Share permissions" acl={m.share} change={(share) => change({ ...m, share })} />
        : <Entries key="folder" label="Folder permissions" acl={m.folder} change={(folder) => change({ ...m, folder })} />}
    </Window>
  )
}

function Account({ m, change }: { m: AccountMachine; change: (next: Machine) => void }) {
  const others = groups.filter((g) => !m.groups.includes(g))
  const [add, setAdd] = useState('')
  const chosen = others.includes(add) ? add : others[0]
  return (
    <Window title="jmorgan Properties (Local Users and Groups)">
      <fieldset className="flex flex-col gap-2 border border-[#bbb] px-3 pb-3">
        <legend className="px-1 font-semibold">General</legend>
        <label className="flex items-center gap-2"><input type="checkbox" checked={!m.enabled} onChange={(e) => change({ ...m, enabled: !e.target.checked })} /> Account is disabled</label>
        <label className="flex items-center gap-2">Account expires
          <select value={m.expiry} onChange={(e) => change({ ...m, expiry: e.target.value as AccountMachine['expiry'] })} className={field}>
            <option value="never">Never</option><option value="passed">Two days ago</option><option value="future">End of next year</option>
          </select>
        </label>
      </fieldset>
      <fieldset className="flex flex-col gap-2 border border-[#bbb] px-3 pb-3">
        <legend className="px-1 font-semibold">Member Of</legend>
        <ul className="border border-[#8a8a8a] bg-white">
          {m.groups.map((g) => (
            <li key={g} className="flex items-center justify-between px-2 py-0.5">{g}
              <button type="button" className={push} aria-label={`Remove from ${g}`} onClick={() => change({ ...m, groups: m.groups.filter((x) => x !== g) })}>Remove</button>
            </li>
          ))}
        </ul>
        {chosen && (
          <p className="flex justify-end gap-2">
            <select aria-label="Group to add" value={chosen} onChange={(e) => setAdd(e.target.value)} className={field}>{others.map((g) => <option key={g}>{g}</option>)}</select>
            <button type="button" className={push} onClick={() => change({ ...m, groups: [...m.groups, chosen] })}>Add…</button>
          </p>
        )}
      </fieldset>
    </Window>
  )
}

function NewUser({ m, change }: { m: StarterMachine; change: (next: Machine) => void }) {
  const [draft, setDraft] = useState({ name: '', password: passwords[0], mustChange: false })
  const user = m.user
  const all = ['Users', 'Project Team', ...groups.filter((g) => g !== 'Users')]
  const others = all.filter((g) => !user?.groups.includes(g))
  const [add, setAdd] = useState('')
  const chosen = others.includes(add) ? add : others[0]
  if (!user) return (
    <Window title="New User (Local Users and Groups)">
      <form className="flex flex-col gap-2" onSubmit={(e) => { e.preventDefault(); change({ ...m, user: { ...draft, name: draft.name.trim().toLowerCase(), groups: ['Users'] } }) }}>
        <label className="flex items-center justify-between gap-2">User name <input value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} className={field} autoComplete="off" /></label>
        <label className="flex items-center justify-between gap-2">Temporary password
          <select value={draft.password} onChange={(e) => setDraft({ ...draft, password: e.target.value })} className={field}>{passwords.map((p) => <option key={p}>{p}</option>)}</select>
        </label>
        <label className="flex items-center gap-2"><input type="checkbox" checked={draft.mustChange} onChange={(e) => setDraft({ ...draft, mustChange: e.target.checked })} /> User must change password at next logon</label>
        <p className="text-right"><button type="submit" className={push} disabled={!draft.name.trim()}>Create</button></p>
      </form>
    </Window>
  )
  return (
    <Window title={`${user.name} Properties (Local Users and Groups)`}>
      <p>Temporary password set{user.mustChange ? ', to be changed at next logon' : ''}.</p>
      <p className="font-semibold">Member Of</p>
      <ul className="border border-[#8a8a8a] bg-white">
        {user.groups.map((g) => (
          <li key={g} className="flex items-center justify-between px-2 py-0.5">{g}
            <button type="button" className={push} aria-label={`Remove from ${g}`} onClick={() => change({ ...m, user: { ...user, groups: user.groups.filter((x) => x !== g) } })}>Remove</button>
          </li>
        ))}
      </ul>
      {chosen && (
        <p className="flex justify-end gap-2">
          <select aria-label="Group to add" value={chosen} onChange={(e) => setAdd(e.target.value)} className={field}>{others.map((g) => <option key={g}>{g}</option>)}</select>
          <button type="button" className={push} onClick={() => change({ ...m, user: { ...user, groups: [...user.groups, chosen] } })}>Add…</button>
        </p>
      )}
      <p className="text-right"><button type="button" className={push} onClick={() => change({ ...m, user: undefined })}>Delete account</button></p>
    </Window>
  )
}

function NewLaptop({ m, change }: { m: StarterMachine; change: (next: Machine) => void }) {
  const [said, setSaid] = useState<{ machine: Machine; text: string; ok: boolean }>()
  const now = said?.machine === m ? said : undefined
  const say = (text: string, ok: boolean) => setSaid({ machine: m, text, ok })
  const online = m.network === 'staff'
  const save = () => {
    if (!m.user) return say('There is no account to sign in with yet.', false)
    if (!online) return say('\\\\server cannot be found from this network.', false)
    const may = m.user.groups.includes('Project Team') || m.user.groups.includes('Administrators')
    say(may ? `Signed in as ${m.user.name}. A test file was saved to P:\\.` : `Signed in as ${m.user.name}. Access to P:\\ is denied.`, may)
  }
  return (
    <Window title="Priya’s new laptop">
      <label className="flex items-center justify-between gap-2">Network
        <select value={m.network} onChange={(e) => change({ ...m, network: e.target.value as StarterMachine['network'], drive: m.drive && e.target.value === 'staff' })} className={field}>
          <option value="none">Not connected</option><option value="guest">Wi-Fi: Clinic-Guest</option><option value="staff">Wi-Fi: Clinic-Staff</option>
        </select>
      </label>
      <p className="flex items-center justify-between gap-2">Drive P: {m.drive ? '\\\\server\\Projects' : 'not mapped'}
        <button type="button" className={push} disabled={m.drive} onClick={() => online ? change({ ...m, drive: true }) : say('The network path was not found.', false)}>Map network drive</button>
      </p>
      <label className="flex items-center justify-between gap-2">Printer
        <select value={m.printer} onChange={(e) => change({ ...m, printer: e.target.value as StarterMachine['printer'] })} className={field}>
          <option value="">None</option><option value="records">\\server\Records</option><option value="reception">\\server\Reception</option>
        </select>
      </label>
      <p className="flex flex-wrap gap-2">
        <button type="button" className={push} disabled={!m.drive} onClick={save}>Sign in and save a test file</button>
        <button type="button" className={push} disabled={!m.printer} onClick={() => !online ? say('The printer is offline.', false) : m.printer === 'reception' ? say('A test page comes out at the front desk.', true) : say('The job sits in the queue. Nothing comes out.', false)}>Print a test page</button>
      </p>
      {now && <p role="alert" className={cn('border px-2 py-1.5', now.ok ? 'border-[#2e7d32] bg-[#e8f5e9]' : 'border-[#c42b1c] bg-[#fdecea]')}>{now.text}</p>}
    </Window>
  )
}

/** The server's own screen, where the repair is made by hand. */
export function ServerScreen({ machine, change }: { machine: Machine; change: (next: Machine) => void }) {
  if (machine.kind === 'starter') return <NewUser m={machine} change={change} />
  return machine.kind === 'share' ? <Share m={machine} change={change} /> : <Account m={machine} change={change} />
}

/** How the repair stands, check by check. Shown once it has been tried. */
export function Graded({ machine }: { machine: Machine }) {
  const how = verdict(machine)
  return (
    <div role="status" className="flex flex-col gap-1 border-t border-line pt-3 text-sm">
      <p className={cn('font-semibold', how === 'fixed' ? 'text-good' : 'text-warn')}>
        {how === 'fixed' ? 'Fixed, and nothing was opened up that should not be.' : how === 'unsafe' ? 'It works, but it is unsafe.' : 'Not fixed yet.'}
      </p>
      <ul>{checks(machine).map((c) => <li key={c.label} className={c.ok ? 'text-muted' : 'text-warn'}>{c.ok ? '✓' : '✗'} {c.label}</li>)}</ul>
    </div>
  )
}

/** The user's own computer, where the repair is put to the test. */
export function TryIt({ machine, change }: { machine: Machine; change: (next: Machine) => void }) {
  return machine.kind === 'starter' ? <NewLaptop m={machine} change={change} /> : <Check machine={machine} />
}

function Check({ machine }: { machine: ShareMachine | AccountMachine }) {
  const [said, setSaid] = useState<{ machine: Machine; text: string; ok: boolean }>()
  const [signedIn, setSignedIn] = useState<Machine>()
  // What was shown belongs to the server as it was then.
  const now = said?.machine === machine ? said : undefined
  const say = (text: string, ok: boolean) => setSaid({ machine, text, ok })
  return (
    <Window title={machine.kind === 'share' ? 'Ana’s laptop: referral.docx' : 'Sign in: jmorgan'}>
      <p className="flex flex-wrap gap-2">
        {machine.kind === 'share' ? (
          <>
            <button type="button" className={push} onClick={() => { const n = access(machine, 'ana'); say(n >= 2 ? 'referral.docx was saved to \\\\server\\Projects.' : n === 1 ? 'You don’t have permission to save in this location.' : '\\\\server\\Projects is not accessible. Access is denied.', n >= 2) }}>Save to \\server\Projects</button>
            <button type="button" className={push} onClick={() => { const n = access(machine, 'sam'); say(n === 0 ? 'Sam: \\\\server\\Projects is not accessible. Access is denied.' : `Sam opened the folder${n >= 2 ? ' and can save into it' : ' and can read every file'}.`, n === 0) }}>Have Sam try to open it</button>
          </>
        ) : (
          <>
            <button type="button" className={push} onClick={() => { const no = signIn(machine); say(no ?? 'Welcome, J. Morgan.', !no); setSignedIn(no ? undefined : machine) }}>Sign in</button>
            <button type="button" className={push} disabled={signedIn !== machine} onClick={() => { const may = machine.groups.includes('Inventory Operators') || machine.groups.includes('Administrators'); say(may ? 'The stock list opens. The count can go ahead on Friday.' : 'Access denied: you may not manage stock on this server.', may) }}>Open the stock list</button>
          </>
        )}
      </p>
      {now && <p role="alert" className={cn('border px-2 py-1.5', now.ok ? 'border-[#2e7d32] bg-[#e8f5e9]' : 'border-[#c42b1c] bg-[#fdecea]')}>{now.text}</p>}
    </Window>
  )
}
