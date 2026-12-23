import { CheckCircle2, Loader2 } from 'lucide-react'
import { useEffect, useState, type FormEvent } from 'react'
import { post, request, useApi } from '../lib/api'
import { Hint } from './disclosure'
import ModelAbilities from './ModelAbilities'
import { Alert, Button, Section } from './ui'

type Settings = { endpoint: string; model: string; temperature: number; maxTokens: number; timeoutSeconds: number; hasApiKey: boolean }

/** Connection settings by default; `advanced` shows the generation limits instead. Saving either keeps the other. */
export default function AiSettingsCard({ advanced }: { advanced?: boolean }) {
  const saved = useApi<Settings>('/api/ai/settings')
  const [form, setForm] = useState<Settings>()
  const [apiKey, setApiKey] = useState('')
  const [models, setModels] = useState<string[]>([])
  const [busy, setBusy] = useState('')
  const [failure, setFailure] = useState('')
  const [notice, setNotice] = useState('')
  useEffect(() => setForm(saved.data), [saved.data])
  const title = advanced ? 'AI generation' : 'AI model'
  if (!form) return <Section title={title}><Alert>{saved.error}</Alert></Section>

  // A blank key field means "keep the saved key".
  const body = () => ({ ...form, apiKey: apiKey || null })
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
  const save = (event: FormEvent) => {
    event.preventDefault()
    void run('save', async () => {
      saved.setData(await request<Settings>('/api/ai/settings', 'PUT', body()))
      setApiKey('')
      setNotice('Saved.')
    })
  }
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
          : 'LM Studio by default: start its local server. Any OpenAI-compatible endpoint works. A remote one receives your explanations and questions.'}
      </p>
      <form onSubmit={save} className="mt-4 grid gap-3 sm:grid-cols-3">
        {!advanced && <>
        <div className="sm:col-span-3">
          <label htmlFor="ai-endpoint">Endpoint</label><Hint about="the endpoint">The web address of the AI server. LM Studio shows it on its Developer tab.</Hint>
          <input id="ai-endpoint" required type="url" placeholder="http://localhost:1234/v1" className="mt-1" value={form.endpoint} onChange={(e) => setForm({ ...form, endpoint: e.target.value })} />
        </div>
        {remote && (
          <p className="note text-sm [--note:var(--warn)] sm:col-span-3">
            This endpoint is not on this computer. Your explanations and tutor questions will be sent to it, so leave out anything private.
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
          onClick={() => run('test', async () => {
            const result = await post<{ models: string[] }>('/api/ai/test', body())
            setModels(result.models)
            setNotice(`Connected. ${result.models.length} chat models found.`)
          })}>
          {busy === 'test' && <Loader2 size={16} className="animate-spin" />} Test and list models
        </Button>
        </>}
        {advanced && <>
        {number('temperature', 'Temperature', 'How varied the replies are. Low values are steadier, which suits grading.', 0, 2, 0.1)}
        {number('maxTokens', 'Max output tokens', 'The longest reply allowed. A token is about three quarters of a word.', 200, 32000, 100)}
        {number('timeoutSeconds', 'Timeout (seconds)', 'How long to wait for a reply before giving up.', 10, 900, 10)}
        </>}
        {!advanced && <>
        <label className="sm:col-span-3">API key {form.hasApiKey && <span className="text-muted">(one is saved; leave blank to keep it)</span>}
          <input type="password" autoComplete="off" className="mt-1" value={apiKey} onChange={(e) => setApiKey(e.target.value)} placeholder="Not needed for LM Studio" />
        </label>
        </>}
        <Button type="submit" className="justify-self-start" disabled={!!busy}>Save</Button>
      </form>
      <div className="mt-3 space-y-2">
        {!advanced && saved.data && <ModelAbilities key={`${saved.data.endpoint}|${saved.data.model}`} model={saved.data.model} />}
        <Alert>{failure}</Alert>
        {notice && <p role="status" className="flex items-center gap-2 text-sm text-good"><CheckCircle2 size={16} /> {notice}</p>}
      </div>
    </Section>
  )
}
