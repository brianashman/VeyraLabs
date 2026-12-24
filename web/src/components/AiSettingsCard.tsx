import { CheckCircle2, Loader2 } from 'lucide-react'
import { useEffect, useState, type FormEvent } from 'react'
import { post, request, useApi } from '../lib/api'
import { Hint } from './disclosure'
import ModelAbilities from './ModelAbilities'
import { Alert, Button, Section } from './ui'

type Server = 'lmstudio' | 'unsloth' | 'other'
type Settings = { endpoint: string; model: string; temperature: number; maxTokens: number; timeoutSeconds: number; hasApiKey: boolean
  server: Server; servers: { server: Server; endpoint: string; hasApiKey: boolean }[] }
type Report = { ok: boolean; problem: string; message: string; models: string[] }
type Found = { name: string; endpoint: string; needsKey: boolean; models: number }

/** Connection settings by default; `advanced` shows the generation limits instead. Saving either keeps the other. */
export default function AiSettingsCard({ advanced }: { advanced?: boolean }) {
  const saved = useApi<Settings>('/api/ai/settings')
  const [form, setForm] = useState<Settings>()
  const [apiKey, setApiKey] = useState('')
  const [models, setModels] = useState<string[]>([])
  const [busy, setBusy] = useState('')
  const [failure, setFailure] = useState('')
  const [notice, setNotice] = useState('')
  const [found, setFound] = useState<Found[]>()
  useEffect(() => setForm(saved.data), [saved.data])
  const title = advanced ? 'AI generation' : 'Local AI server'
  if (!form) return <Section title={title}><Alert>{saved.error}</Alert></Section>

  // A blank key field means "keep the saved key".
  const body = () => ({ ...form, apiKey: apiKey || null })
  const run = async (name: string, action: () => Promise<void>) => {
    setBusy(name)
    setFailure('')
    setNotice('')
    setFound(undefined)
    try {
      await action()
    } catch (e) {
      setFailure((e as Error).message)
    } finally {
      setBusy('')
    }
  }
  const save = (event: FormEvent) => {
    event.preventDefault()
    void run('save', async () => {
      saved.setData(await request<Settings>('/api/ai/settings', 'PUT', body()))
      setApiKey('')
      setNotice('Saved.')
    })
  }
  // A saved key belongs to an address, so the field says whether there is one for the address shown.
  const authority = (address: string) => { try { return new URL(address).origin } catch { return address } }
  const keyed = (form.servers ?? []).some((s) => s.hasApiKey && authority(s.endpoint) === authority(form.endpoint))
  /** Fills in the address last used for this choice, or the one that server usually has. */
  const choose = async (server: Server) => {
    let endpoint = form.servers?.find((s) => s.server === server)?.endpoint
    setApiKey('')
    setModels([])
    setFound(undefined)
    setFailure('')
    setNotice('')
    if (!endpoint && server === 'lmstudio') endpoint = 'http://localhost:1234/v1'
    if (!endpoint && server === 'unsloth') {
      setForm({ ...form, server, endpoint: 'http://localhost:8888/v1', model: '' })
      // Unsloth starts on one of two ports: use the one that answers.
      const answered = await post<Found[]>('/api/ai/find').catch(() => [])
      endpoint = answered.find((s) => s.name === 'Unsloth')?.endpoint ?? 'http://localhost:8888/v1'
    }
    setForm({ ...form, server, endpoint: endpoint ?? form.endpoint, model: '' })
  }
  const test = () => run('test', async () => {
    const result = await post<Report>('/api/ai/test', body())
    setModels(result.models)
    if (result.ok) setNotice(result.message)
    else setFailure(result.message)
    if (result.problem === 'unreachable') setFound(await post<Found[]>('/api/ai/find'))
  })
  const number = (key: 'temperature' | 'maxTokens' | 'timeoutSeconds', label: string, help: string, min: number, max: number, step = 1) => (
    <div>
      {/* The "?" stays outside the label: a button inside it would take the label's name from the box. */}
      <label htmlFor={`ai-${key}`}>{label}</label><Hint about={label.toLowerCase()}>{help}</Hint>
      <input id={`ai-${key}`} type="number" required className="mt-1" min={min} max={max} step={step} value={form[key]} onChange={(e) => setForm({ ...form, [key]: Number(e.target.value) })} />
    </div>
  )

  const remote = !/^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?(\/|$)/i.test(form.endpoint.trim())

  return (
    <Section id="model" title={title}>
      <p className="max-w-[68ch]">
        {advanced
          ? 'Limits sent with each request to the model. The defaults suit most local models.'
          : 'LM Studio by default: start its local server and there is nothing to set up. Unsloth, Ollama and other servers that speak the OpenAI format work too. A remote one receives your explanations and questions.'}
      </p>
      <form onSubmit={save} className="mt-4 grid gap-3 sm:grid-cols-3">
        {!advanced && <>
        <label className="sm:col-span-3">Server
          <select className="mt-1" value={form.server} disabled={!!busy} onChange={(e) => void choose(e.target.value as Server)}>
            <option value="lmstudio">LM Studio</option>
            <option value="unsloth">Unsloth</option>
            <option value="other">Other</option>
          </select>
        </label>
        <div className="sm:col-span-3">
          <label htmlFor="ai-endpoint">Server address</label><Hint about="the server address">LM Studio shows it on its Developer tab and usually uses port 1234. Unsloth usually uses 8888 or 8000, and Ollama 11434.</Hint>
          <input id="ai-endpoint" required type="url" placeholder="http://localhost:1234/v1" className="mt-1" value={form.endpoint} onChange={(e) => setForm({ ...form, endpoint: e.target.value })} />
        </div>
        {remote && (
          <p className="note text-sm [--note:var(--warn)] sm:col-span-3">
            This server is not on this computer. Your explanations and tutor questions will be sent to it, so leave out anything private.
            {form.endpoint.trim().toLowerCase().startsWith('http:') && ' It also uses plain http, so they and any API key travel unencrypted.'}
          </p>
        )}
        <label className="sm:col-span-2">Model
          <select className="mt-1" value={form.model} onChange={(e) => setForm({ ...form, model: e.target.value })}>
            <option value="">Automatic (first available)</option>
            {[...new Set([form.model, ...models])].filter(Boolean).map((m) => <option key={m} value={m}>{m}</option>)}
          </select>
        </label>
        <Button type="button" variant="secondary" className="self-end" disabled={!!busy}
          onClick={() => void test()}>
          {busy === 'test' && <Loader2 size={16} className="animate-spin" />} Test connection
        </Button>
        </>}
        {advanced && <>
        {number('temperature', 'Temperature', 'How varied the replies are. Low values are steadier, which suits grading.', 0, 2, 0.1)}
        {number('maxTokens', 'Max output tokens', 'The longest reply allowed. A token is about three quarters of a word.', 200, 32000, 100)}
        {number('timeoutSeconds', 'Timeout (seconds)', 'How long to wait for a reply before giving up.', 10, 900, 10)}
        </>}
        {!advanced && <>
        <label className="sm:col-span-3">Key, if the server asks for one {keyed && <span className="text-muted">(one is saved; leave blank to keep it)</span>}
          <input type="password" autoComplete="off" className="mt-1" value={apiKey} onChange={(e) => setApiKey(e.target.value)} placeholder={form.server === 'unsloth' ? 'sk-unsloth-…' : 'Not needed for LM Studio'} />
        </label>
        {form.server === 'unsloth' && (
          <p className="flex flex-wrap items-center gap-3 text-sm text-muted sm:col-span-3">Unsloth gives you a key that starts with sk-unsloth-.
            <Button type="button" size="sm" variant="secondary" disabled={!!busy} onClick={() => void test()}>Test this key</Button></p>
        )}
        </>}
        <div className="flex flex-wrap gap-2 sm:col-span-3">
          <Button type="submit" disabled={!!busy}>Save</Button>
          {!advanced && <Button type="button" variant="ghost" disabled={!!busy}
            onClick={() => run('find', async () => setFound(await post<Found[]>('/api/ai/find')))}>
            {busy === 'find' && <Loader2 size={16} className="animate-spin" />} Find servers on this computer
          </Button>}
          {!advanced && keyed && <Button type="button" variant="ghost" disabled={!!busy}
            onClick={() => run('forget', async () => {
              saved.setData(await request<Settings>('/api/ai/settings', 'PUT', { ...form, apiKey: '' }))
              setApiKey('')
              setNotice('The saved key was removed.')
            })}>Forget saved key</Button>}
        </div>
      </form>
      <div className="mt-3 space-y-2">
        {!advanced && saved.data && <ModelAbilities key={`${saved.data.endpoint}|${saved.data.model}`} model={saved.data.model} />}
        <Alert>{failure}</Alert>
        {notice && <p role="status" className="flex items-center gap-2 text-sm text-good"><CheckCircle2 size={16} /> {notice}</p>}
      </div>
      {found && (
        <ul className="mt-3 space-y-1" aria-label="Servers found on this computer">
          {found.length === 0 && <li className="text-sm text-muted">No server answered on the usual ports (1234, 8888, 8000 and 11434).</li>}
          {found.map((server) => (
            <li key={server.endpoint} className="flex flex-wrap items-center gap-2 text-sm">
              <span>On {server.name}’s usual port: {server.endpoint}, {server.needsKey ? 'asks for a key' : `${server.models} chat model${server.models === 1 ? '' : 's'}`}</span>
              <Button size="sm" variant="secondary" onClick={() => { setForm({ ...form, endpoint: server.endpoint, model: '' }); setModels([]); setFound(undefined); setFailure(''); setNotice('Address filled in. Test it, then save.') }}>Use this address</Button>
            </li>
          ))}
        </ul>
      )}
    </Section>
  )
}
