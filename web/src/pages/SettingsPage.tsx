import { copy } from '../lib/copy'
import { Check, Loader2, X } from 'lucide-react'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Alert, Button, Loading, Modal, Page, Section } from '../components/ui'
import { post, request, useApi, type Inspection, type Lab, type SystemStatus } from '../lib/api'
import ConfirmButton from '../components/ConfirmButton'
import { Fold, Hint } from '../components/disclosure'
import CopyButton from '../components/CopyButton'
import AiSettingsCard from '../components/AiSettingsCard'
import ModelMemory from '../components/ModelMemory'
import AutoVmSection from '../components/AutoVmSection'
import UpdateSection from '../components/UpdateSection'
import { SettingsTabs } from '../components/settings'
import { usePrefs } from '../lib/prefs'

declare const __VERSION__: string
declare const __COPY__: string

export default function SettingsPage() {
  const { system: os } = usePrefs().prefs
  const windows = os === 'windows'
  const rocky = os === 'rocky'
  const system = useApi<SystemStatus>('/api/system')
  const labs = useApi<Lab[]>('/api/labs')
  const [form, setForm] = useState({ vmxPath: '', name: '', host: '', port: 22, user: 'veyralab' })
  const [inspection, setInspection] = useState<Inspection>()
  const [busy, setBusy] = useState('')
  const [failure, setFailure] = useState('')
  const [snapshotFor, setSnapshotFor] = useState<Lab>()
  const [notice, setNotice] = useState('')
  const found = useApi<{ name: string; path: string }[]>('/api/labs/discovered')
  // The result of a lab action sits under the list of labs, often below the fold.
  const feedback = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (failure || notice) feedback.current?.scrollIntoView({ block: 'nearest' })
  }, [failure, notice])
  if (!system.data) return <Loading error={system.error} />
  const status = system.data

  const run = async (name: string, action: () => Promise<void>) => {
    setBusy(name)
    setFailure('')
    setNotice('')
    try {
      await action()
    } catch (e) {
      setFailure((e as Error).message)
    } finally {
      setBusy('')
    }
  }
  const register = (e: FormEvent) => {
    e.preventDefault()
    void run('register', async () => {
      await post('/api/labs', form)
      setNotice('Lab registered. Create its baseline snapshot next.')
      labs.reload()
    })
  }
  const script = windows ? 'lab-vm-setup.ps1' : 'lab-vm-setup.sh'
  const download = `curl${windows ? '.exe' : ''} -fsSLO https://raw.githubusercontent.com/vylera/veyra-labs/main/deploy/${script}`
  const command = windows
    ? `powershell -ExecutionPolicy Bypass -File ${script} "${status.publicKey}"`
    : `sudo bash ${script} "${status.publicKey}"`

  return (
    <Page title="Settings" subtitle={copy ? `AI model and lab machines. This is test copy ${copy}.` : 'AI model and lab machines.'} actions={<SettingsTabs />}>
        <AiSettingsCard />

        <ModelMemory />

        <Section id="labs" title="Real lab VMs" aside={labs.data && `${labs.data.length} registered`}>
          <p className="max-w-[68ch]">
            VMware Workstation with a {windows ? 'Windows Server guest' : rocky ? 'Rocky Linux guest (AlmaLinux and RHEL work too)' : 'Linux guest (any distribution that uses systemd)'} on a <b>Host-only</b><Hint about="Host-only">A VMware network that only this computer and the VM share. The VM cannot reach the internet or your home network.</Hint> network adapter. Use a VM you can afford to reset.
          </p>
          <ul className="note mt-3 list-disc space-y-1 pl-8 text-sm [--note:var(--warn)]" aria-label="Security notes">
            <li>Use a disposable VM with no personal files or reused passwords. Its lab user is {windows ? 'an administrator' : 'able to run anything as root without a password'}.</li>
            <li>Prefer <b>NAT</b><Hint about="NAT">A VMware network that lets the VM reach the internet through this computer, without being visible on your home network.</Hint> while installing, and switch to <b>Host-only</b> before exercises. Avoid Bridged: it puts a deliberately broken machine on your home network.</li>
            <li>Host-only is not total isolation: the VM can still reach services on this computer that listen on that network.</li>
            <li>The lab SSH key has no passphrase. Use it for lab VMs only.</li>
          </ul>
          {!status.vmrunFound && <div className="mt-3"><Alert>VMware's vmrun.exe was not found on this computer.</Alert></div>}

          {!!labs.data?.length && (
            <ul className="mt-4 divide-y divide-line border-y border-line" aria-label="Registered labs">
              {labs.data.map((lab) => (
                <li key={lab.id} className="flex flex-wrap items-center gap-2 py-3">
                  <div className="min-w-0 flex-1">
                    <b>{lab.name}</b> <span className="text-muted">{lab.user}@{lab.host}:{lab.port}</span>
                    <CopyButton text={`ssh -p ${lab.port} -i "${status.keyPath}" ${lab.user}@${lab.host}`} what={`SSH command for ${lab.name}`} />
                    <Fold id={`lab.${lab.id}`} title="File and host key" titleClassName="text-xs text-muted">
                      <p className="flex items-center gap-1 text-xs text-muted"><span className="min-w-0 break-all">{lab.vmxPath}</span><CopyButton text={lab.vmxPath} what=".vmx path" /></p>
                      <p className="flex items-center gap-1 text-xs text-muted"><span className="min-w-0 break-all">{lab.fingerprint}</span><CopyButton text={lab.fingerprint} what="host key fingerprint" /></p>
                    </Fold>
                  </div>
                  <Button size="sm" variant="ghost" disabled={!!busy}
                    onClick={() => run('check', async () => {
                      const result = await post<{ snapshot: boolean }>(`/api/labs/${lab.id}/check`)
                      setNotice(`${lab.name} is reachable, isolated and verified. ${result.snapshot ? 'The baseline snapshot exists.' : 'Create the baseline snapshot next.'}`)
                    })}>
                    {busy === 'check' && <Loader2 size={14} className="animate-spin" />} Check
                  </Button>
                  <Button size="sm" variant="secondary" disabled={!!busy} onClick={() => setSnapshotFor(lab)}>Create baseline snapshot</Button>
                  <ConfirmButton size="sm" variant="danger" title={`Restore ${lab.name}?`} confirm="Revert the VM"
                    description="The VM reverts to its baseline snapshot. Everything changed on it since then is lost, including open problems in containers and any whole-VM problem you have not saved."
                    action={async () => { await post(`/api/labs/${lab.id}/restore`, { confirmed: true }); setNotice(`${lab.name} is back at its baseline.`) }}>
                    Restore
                  </ConfirmButton>
                  <Button size="sm" variant="ghost" disabled={!!busy}
                    onClick={() => run('remove', async () => { await request(`/api/labs/${lab.id}`, 'DELETE'); labs.reload() })}>Forget</Button>
                </li>
              ))}
            </ul>
          )}
          <div ref={feedback} className="mt-2 space-y-2 empty:hidden">
            <Alert>{failure}</Alert>
            {notice && <p role="status" className="note appear text-good [--note:var(--good)]">{notice}</p>}
          </div>

          {labs.data && (
          <Fold id="settings.newlab" title="Set up a lab VM by hand" note="3 steps" defaultOpen={!labs.data.length} className="mt-4">
          <ol className="divide-y divide-line border-t border-line *:py-5">
            <li>
              <h3 className="font-serif text-lg font-semibold">1. Create the lab SSH key</h3>
              {status.keyExists ? <p className="flex flex-wrap items-center gap-x-2 text-muted">Ready: <code className="min-w-0 break-all">{status.keyPath}</code><CopyButton text={status.keyPath} what="key path" /></p> : (
                <Button size="sm" variant="secondary" className="mt-2" disabled={!!busy}
                  onClick={() => run('key', async () => { system.setData(await post<SystemStatus>('/api/system/ssh-key')) })}>Generate key</Button>
              )}
            </li>
            <li>
              <h3 className="font-serif text-lg font-semibold">2. Prepare the guest</h3>
              {windows ? (
                <p className="text-muted">
                  Install your own copy of Windows Server (Microsoft offers a free 180-day evaluation; Server Core is enough).
                  Keep the adapter on NAT for now, sign in as Administrator, and run these two commands in PowerShell inside the VM:
                </p>
              ) : (
                <p className="text-muted">
                  Keep the adapter on NAT for now, with OpenSSH server installed. From Windows, run <code>ssh yourname@VM-IP</code>{' '}
                  (<code>ip -4 a</code> in the VM shows the address) so you can paste these two commands:
                </p>
              )}
              {status.keyExists
                ? [download, command].map((line) => (
                  <div key={line} className="mt-2 flex items-start gap-2 border border-line bg-sunk p-3">
                    <code className="min-w-0 flex-1 text-xs break-all">{line}</code>
                    <CopyButton text={line} />
                  </div>
                ))
                : <p className="mt-2 text-muted">Generate the key first to see them.</p>}
              <p className="mt-2 text-muted">Then shut the VM down, set its adapter to Host-only, and power it on. Its address will change.</p>
            </li>
            <li>
              <h3 className="font-serif text-lg font-semibold">3. Check the VM and register it</h3>
              <form onSubmit={register} className="mt-2 grid gap-3 sm:grid-cols-2">
                {!!found.data?.length && (
                  <label className="sm:col-span-2">Your VMware VMs
                    <select className="mt-1" value={found.data.some((v) => v.path === form.vmxPath) ? form.vmxPath : ''}
                      onChange={(e) => {
                        const vm = found.data!.find((v) => v.path === e.target.value)
                        setForm({ ...form, vmxPath: vm?.path ?? '', name: vm?.name ?? '', host: '' })
                        setInspection(undefined)
                      }}>
                      <option value="">Choose a VM, or type its path below</option>
                      {found.data.map((v) => <option key={v.path} value={v.path}>{v.name}</option>)}
                    </select>
                  </label>
                )}
                <label className="sm:col-span-2">Path to the .vmx file
                  <div className="mt-1 flex gap-2">
                    <input required placeholder="C:\Virtual Machines\lab\lab.vmx" value={form.vmxPath} onChange={(e) => { setForm({ ...form, vmxPath: e.target.value }); setInspection(undefined) }} />
                    <Button type="button" variant="secondary" disabled={!form.vmxPath || !!busy}
                      onClick={() => run('inspect', async () => {
                        const result = await post<Inspection>('/api/labs/inspect', { vmxPath: form.vmxPath })
                        setInspection(result)
                        setForm((f) => ({ ...f, name: f.name || result.displayName }))
                      })}>Check safety</Button>
                  </div>
                </label>
                {inspection && (
                  <ul className="appear space-y-1 sm:col-span-2">
                    {inspection.findings.map((f) => (
                      <li key={f.id} className="flex gap-2">
                        {f.passed ? <Check size={16} strokeWidth={3} aria-label="Passed" className="mt-1 shrink-0 text-good" /> : <X size={16} strokeWidth={3} aria-label="Failed" className="mt-1 shrink-0 text-bad" />}
                        <span><b>{f.label}.</b> <span className="text-muted">{f.detail}</span></span>
                      </li>
                    ))}
                  </ul>
                )}
                <label>Name<input required placeholder="practice-server" className="mt-1" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></label>
                <label>IP address (run <code>{windows ? 'ipconfig' : 'ip -4 a'}</code> in the VM)
                  <span className="mt-1 flex gap-2">
                    <input required placeholder="192.168.56.128" value={form.host} onChange={(e) => setForm({ ...form, host: e.target.value })} />
                    <Button type="button" variant="secondary" disabled={!form.vmxPath || !!busy}
                      onClick={() => run('detect', async () => {
                        const result = await post<{ address: string }>('/api/labs/detect-ip', { vmxPath: form.vmxPath })
                        setForm((f) => ({ ...f, host: result.address }))
                      })}>
                      {busy === 'detect' && <Loader2 size={14} className="animate-spin" />} Detect
                    </Button>
                  </span>
                </label>
                <label>User<input required placeholder="veyralab" className="mt-1" value={form.user} onChange={(e) => setForm({ ...form, user: e.target.value })} /></label>
                <label>SSH port<input required type="number" min={1} max={65535} className="mt-1" value={form.port} onChange={(e) => setForm({ ...form, port: Number(e.target.value) })} /></label>
                <Button type="submit" className="justify-self-start" disabled={!!busy || !inspection?.safe || !status.keyExists}>
                  {busy === 'register' && <Loader2 size={16} className="animate-spin" />} Register lab
                </Button>
              </form>
            </li>
          </ol>
          </Fold>
          )}
        </Section>

        {!windows && !rocky && <AutoVmSection onCreated={labs.reload} />}

        <UpdateSection />

      <Modal open={!!snapshotFor} onClose={() => setSnapshotFor(undefined)} title={`Snapshot ${snapshotFor?.name}?`}
        description={`Veyra Labs will shut the VM down, save it as "${status.snapshotName}", and start it again. This takes a minute or two. Restores return to exactly this point.`}>
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={() => setSnapshotFor(undefined)}>Cancel</Button>
          <Button onClick={() => {
            const lab = snapshotFor!
            setSnapshotFor(undefined)
            void run('snapshot', async () => {
              await post(`/api/labs/${lab.id}/snapshot`, { confirmed: true })
              setNotice(`Snapshot created for ${lab.name}.`)
            })
          }}>Create snapshot</Button>
        </div>
      </Modal>
      <p className="mt-6 text-xs text-muted">Running Veyra Labs {__VERSION__}{__VERSION__.includes('-') && ` from ${__COPY__}`}</p>
    </Page>
  )
}
