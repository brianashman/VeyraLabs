import { ImagePlus, Loader2, Pencil, Plus, Trash2, X } from 'lucide-react'
import { useEffect, useRef, useState, type ClipboardEvent, type FormEvent, type KeyboardEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import ConfirmButton from '../components/ConfirmButton'
import { Hint } from '../components/disclosure'
import DraftSheet from '../components/DraftSheet'
import { Alert, Button, Loading, Page, cn } from '../components/ui'
import { post, request, useApi, when } from '../lib/api'
import { pictureReason, readPicture, thinkingReason, useCapabilities, type Session, type SessionSummary } from '../lib/studio'

const starters = [
  'A beginner problem about services that do not survive a reboot',
  'Something with file permissions, medium difficulty',
  'A hard one that mixes networking and two other faults',
]

export default function CreatePage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const sessions = useApi<SessionSummary[]>('/api/studio/sessions')
  const [failure, setFailure] = useState('')

  // Opening the section without a session goes to the latest one.
  const latest = sessions.data?.[0]?.id
  useEffect(() => {
    if (!id && latest) navigate(`/create/${latest}`, { replace: true })
  }, [id, latest, navigate])

  const create = async () => {
    setFailure('')
    try {
      const session = await post<Session>('/api/studio/sessions')
      sessions.reload()
      navigate(`/create/${session.id}`)
    } catch (e) {
      setFailure((e as Error).message)
    }
  }

  const forget = (gone: string) => {
    const left = sessions.data?.filter((s) => s.id !== gone) ?? []
    sessions.setData(left)
    if (gone === id) navigate(left[0] ? `/create/${left[0].id}` : '/create', { replace: true })
  }

  if (!sessions.data) return <Loading error={sessions.error} />

  return (
    <Page title="Create" subtitle="Describe the problem you want to practice. Your local model drafts it from faults the lab knows how to make and undo.">
      <div className="grid gap-x-8 gap-y-6 md:grid-cols-[13rem_minmax(0,1fr)]">
        <aside aria-label="Sessions">
          <Button variant="secondary" size="sm" className="w-full" onClick={create}><Plus size={15} aria-hidden /> New session</Button>
          <Alert>{failure}</Alert>
          {sessions.data.length > 0 && (
            <ul className="mt-3 max-h-40 divide-y divide-line overflow-y-auto border-y border-line md:max-h-[60vh]">
              {sessions.data.map((s) => (
                <SessionRow key={s.id} session={s} current={s.id === id} renamed={sessions.reload} deleted={() => forget(s.id)} />
              ))}
            </ul>
          )}
          {sessions.data.length > 1 && (
            <div className="mt-2">
              <ConfirmButton variant="ghost" size="sm" title="Delete every session?" confirm="Delete all"
                description={`All ${sessions.data.length} conversations are removed for good. Problems you added stay.`}
                action={async () => { await request('/api/studio/sessions', 'DELETE'); sessions.setData([]); navigate('/create', { replace: true }) }}>
                Delete all sessions
              </ConfirmButton>
            </div>
          )}
        </aside>
        {id
          ? <Conversation key={id} id={id} changed={sessions.reload} />
          : <div><p className="reading">No sessions yet. A session keeps one conversation, so you can ask for changes until the exercise is what you want.</p>
              <Button className="mt-4" onClick={create}>Start a session</Button></div>}
      </div>
    </Page>
  )
}

function SessionRow({ session, current, renamed, deleted }:
  { session: SessionSummary; current: boolean; renamed: () => void; deleted: () => void }) {
  const [name, setName] = useState<string>()
  const [failure, setFailure] = useState('')

  const rename = async (event: FormEvent) => {
    event.preventDefault()
    setFailure('')
    try {
      await request(`/api/studio/sessions/${session.id}`, 'PUT', { title: name })
      setName(undefined)
      renamed()
    } catch (e) {
      setFailure((e as Error).message)
    }
  }

  if (name !== undefined) {
    return (
      <li className="py-2">
        <form onSubmit={rename} onKeyDown={(e) => e.key === 'Escape' && setName(undefined)}>
          <input autoFocus required maxLength={80} aria-label="Session name" value={name} onChange={(e) => setName(e.target.value)} />
          <div className="mt-1 flex gap-2">
            <Button type="submit" size="sm" disabled={!name.trim()}>Save name</Button>
            <Button type="button" variant="ghost" size="sm" onClick={() => setName(undefined)}>Cancel</Button>
          </div>
        </form>
        <Alert>{failure}</Alert>
      </li>
    )
  }
  return (
    <li className={cn('flex items-center border-l-[3px] transition-colors', current ? 'border-accent bg-sunk' : 'border-transparent hover:bg-sunk')}>
      <Link to={`/create/${session.id}`} aria-current={current ? 'page' : undefined} className="min-w-0 flex-1 py-2 pr-1 pl-2.5">
        <span className="line-clamp-2 text-sm leading-snug font-semibold">{session.title}</span>
        <span className="text-xs text-muted">{when(session.updatedAt)}</span>
      </Link>
      <button type="button" className="cursor-pointer p-1.5 text-muted hover:text-ink" title="Rename" onClick={() => setName(session.title)}>
        <Pencil size={14} aria-hidden /><span className="sr-only">Rename {session.title}</span>
      </button>
      <ConfirmButton variant="ghost" size="sm" title="Delete this session?" confirm="Delete session"
        description={`"${session.title}" is removed for good. Problems you added from it stay.`}
        action={async () => { await request(`/api/studio/sessions/${session.id}`, 'DELETE'); deleted() }}>
        <Trash2 size={14} aria-hidden /><span className="sr-only">Delete {session.title}</span>
      </ConfirmButton>
    </li>
  )
}

function Conversation({ id, changed }: { id: string; changed: () => void }) {
  const session = useApi<Session>(`/api/studio/sessions/${id}`)
  const faults = useApi<{ label: string; category: string }[]>('/api/studio/faults')
  const saved = useApi<{ endpoint: string; model: string }>('/api/ai/settings')
  const [models, setModels] = useState<string[]>([])
  const [model, setModel] = useState('')
  const [text, setText] = useState('')
  const [picture, setPicture] = useState('')
  const [think, setThink] = useState(true)
  const [sending, setSending] = useState('')
  const [seconds, setSeconds] = useState(0)
  const [failure, setFailure] = useState('')
  const abort = useRef<AbortController>(null)
  const file = useRef<HTMLInputElement>(null)
  const end = useRef<HTMLDivElement>(null)
  const capabilities = useCapabilities(model)
  const noPictures = pictureReason(capabilities.data)
  const noThinking = thinkingReason(capabilities.data)

  useEffect(() => () => abort.current?.abort(), [])
  useEffect(() => {
    if (!saved.data) return
    post<{ models: string[] }>('/api/ai/test', { ...saved.data, apiKey: null }).then((r) => setModels(r.models), () => setModels([]))
  }, [saved.data])
  useEffect(() => {
    if (!sending) return
    setSeconds(0)
    const timer = window.setInterval(() => setSeconds((s) => s + 1), 1000)
    return () => window.clearInterval(timer)
  }, [sending])
  const count = session.data?.messages.length ?? 0
  useEffect(() => { if (count > 2 || sending) end.current?.scrollIntoView({ block: 'nearest' }) }, [count, sending])

  if (!session.data) return <div><Alert>{session.error}</Alert>{!session.error && <p className="delayed font-serif text-muted italic">Loading…</p>}</div>

  const attach = async (chosen?: File) => {
    if (!chosen || noPictures) return
    setFailure('')
    try {
      setPicture(await readPicture(chosen))
    } catch (e) {
      setFailure((e as Error).message)
    }
  }
  const paste = (event: ClipboardEvent) => {
    const image = [...event.clipboardData.files].find((f) => f.type.startsWith('image/'))
    if (!image) return
    event.preventDefault()
    if (noPictures) setFailure(noPictures)
    else void attach(image)
  }
  const send = async (event?: FormEvent) => {
    event?.preventDefault()
    const prompt = text.trim()
    if (!prompt || sending) return
    if (picture && noPictures) { setFailure(`${noPictures} Remove the picture or pick another model.`); return }
    setFailure('')
    setSending(prompt)
    abort.current = new AbortController()
    try {
      session.setData(await post<Session>(`/api/studio/sessions/${id}/messages`,
        { text: prompt, image: picture || null, think, model: model || null }, abort.current.signal))
      setText('')
      setPicture('')
      changed()
    } catch (e) {
      // The text stays in the box, so nothing typed is lost.
      if (!abort.current.signal.aborted) setFailure((e as Error).message)
      capabilities.check()
    } finally {
      setSending('')
    }
  }
  const keys = (event: KeyboardEvent) => {
    if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault()
      void send()
    }
  }
  const publish = (seq: number) => async () => {
    session.setData(await post<Session>(`/api/studio/sessions/${id}/messages/${seq}/publish`))
  }

  const { messages } = session.data

  return (
    <div className="min-w-0">
      {messages.length === 0 && !sending && (
        <div className="mb-6">
          <p className="reading">Say what you want to practice, how hard, and anything you keep getting wrong. Try one of these:</p>
          <ul className="mt-3 space-y-1">
            {starters.map((s) => <li key={s}><button type="button" className="link cursor-pointer text-left" onClick={() => setText(s)}>{s}</button></li>)}
          </ul>
          {faults.data && (
            <details className="mt-5 text-sm text-muted">
              <summary className="cursor-pointer font-semibold hover:text-ink">What the lab can break (a preview of possible answers)</summary>
              <ul className="mt-2 list-disc pl-5">{faults.data.map((f) => <li key={f.label}>{f.label} <span>({f.category})</span></li>)}</ul>
            </details>
          )}
        </div>
      )}

      <ol className="space-y-6" aria-live="polite">
        {messages.map((m) => m.role === 'user' ? (
          <li key={m.seq} className="note">
            <p className="label">You asked</p>
            <p className="mt-1 whitespace-pre-wrap">{m.content}</p>
            {m.image && <img src={m.image} alt="Picture you attached" className="mt-2 max-h-48 max-w-full border border-line" />}
          </li>
        ) : (
          <li key={m.seq} className="appear">
            <p className="reading whitespace-pre-wrap">{m.content}</p>
            {m.draft && <DraftSheet draft={m.draft} publish={publish(m.seq)} />}
          </li>
        ))}
        {sending && (
          <>
            <li className="note appear"><p className="label">You asked</p><p className="mt-1 whitespace-pre-wrap">{sending}</p></li>
            <li className="appear flex flex-wrap items-center gap-3 text-muted" role="status">
              <Loader2 size={18} className="animate-spin" aria-hidden />
              <span>The model is drafting… {seconds}s{seconds >= 15 && ' (the first request also loads the model)'}</span>
              <Button variant="secondary" size="sm" onClick={() => abort.current?.abort()}>Stop</Button>
            </li>
          </>
        )}
      </ol>
      <div ref={end} />

      <form onSubmit={send} className="mt-6 border-t-2 border-ink pt-4">
        <label className="block font-semibold">
          {messages.length ? 'Ask for a change, or something else' : 'Your request'}
          <textarea className="mt-1 font-normal" rows={3} maxLength={2000} value={text} disabled={!!sending}
            onChange={(e) => setText(e.target.value)} onKeyDown={keys} onPaste={paste} placeholder="e.g. A medium problem where a service will not start after a reboot" />
        </label>
        {picture && (
          <div className="mt-2 flex items-start gap-2">
            <img src={picture} alt="Picture to send" className="max-h-24 border border-line" />
            <button type="button" className="cursor-pointer p-1 text-muted hover:text-ink" aria-label="Remove picture" onClick={() => setPicture('')}><X size={16} /></button>
          </div>
        )}
        <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-3">
          <input ref={file} type="file" accept="image/png,image/jpeg,image/webp" className="hidden"
            onChange={(e) => { void attach(e.target.files?.[0]); e.target.value = '' }} />
          <Button type="button" variant="secondary" size="sm" disabled={!!noPictures || !!sending} title={noPictures || 'Add a screenshot or photo'} onClick={() => file.current?.click()}>
            <ImagePlus size={15} aria-hidden /> Add picture
          </Button>
          <label className={cn('flex items-center gap-2 text-sm font-semibold', noThinking && 'opacity-45')} title={noThinking || 'Slower, usually better'}>
            <input type="checkbox" checked={think && !noThinking} disabled={!!noThinking || !!sending} onChange={(e) => setThink(e.target.checked)} />
            Think first
          </label>
          <Hint about="Think first">The model reasons before it answers. Slower, usually a better draft.</Hint>
          <label className="flex min-w-0 items-center gap-2 text-sm font-semibold text-muted">
            Model
            <select className="w-52 max-w-full" value={model} disabled={!!sending} onChange={(e) => { setModel(e.target.value); setFailure('') }}>
              <option value="">{saved.data?.model || 'Automatic'} (from Settings)</option>
              {models.filter((m) => m !== saved.data?.model).map((m) => <option key={m} value={m}>{m}</option>)}
            </select>
          </label>
          <Button type="submit" className="ml-auto" disabled={!text.trim() || !!sending}>Draft exercise</Button>
        </div>
        <div className="mt-2 space-y-1 text-sm text-muted">
          <p>Enter sends. Shift+Enter starts a new line.</p>
          {capabilities.error && <Alert>{capabilities.error}</Alert>}
          {capabilities.data && noPictures && <p>Pictures are off: {noPictures}</p>}
          {capabilities.data && noThinking && <p>Thinking choice is off: {noThinking}</p>}
          {think === false && !noThinking && <p>Without thinking the answer is quick, but the draft may miss what you asked for.</p>}
          <Alert>{failure}</Alert>
        </div>
      </form>
    </div>
  )
}
