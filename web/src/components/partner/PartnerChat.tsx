import {
  ActionBarPrimitive, AssistantRuntimeProvider, ComposerPrimitive, MessagePrimitive, ThreadPrimitive, useExternalStoreRuntime,
  type AppendMessage, type ThreadMessageLike,
} from '@assistant-ui/react'
import { ArrowDown, ArrowUp, Check, Copy, RotateCcw, Square } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { request } from '../../lib/api'
import { readTerminal } from '../../lib/labContext'
import { asksAboutScreen, hasPicture, screenPicture, screenText } from '../../lib/screen'
import { useAiReady } from '../../lib/models'
import { ModelNeeded } from '../ModelPicker'
import { formatted } from '../Debrief'
import { Fold, Hint } from '../disclosure'
import Working from '../Working'
import { Alert, Button } from '../ui'
import { usePrefs } from '../../lib/prefs'
import { askSettings, mayBeSetting, type Proposal } from '../../lib/settings'
import { useSettingChanges } from '../../lib/useSettingChanges'
import SettingChanges from '../SettingChanges'
import type { Explain } from './LabPartner'

type Msg = { id: string; role: 'user' | 'assistant'; text: string; running?: boolean; mode?: string; used?: string[]; settings?: Proposal; wish?: string; sent?: Sent }
/** What went with a question about the screen: shown under it, and never stored. */
type Sent = { text: string; picture: string; note: string }
type Context = { server: string; local: boolean; phase: 'none' | 'open' | 'finished'; title: string; ticket: string; hypothesis: string; hints: string[] }
type Include = { ticket: boolean; hypothesis: boolean; terminal: boolean; records?: boolean; succinct?: boolean }

const THREADS = 'veyralabs.partner.threads'
const INCLUDE = 'veyralabs.partner.include'
const ALLOWED = 'veyralabs.partner.allowed-records'

function stored<T>(storage: Storage, key: string, fallback: T): T {
  try {
    return JSON.parse(storage.getItem(key) ?? 'null') ?? fallback
  } catch {
    return fallback
  }
}

const convert = (m: Msg): ThreadMessageLike => ({
  id: m.id,
  role: m.role,
  content: [{ type: 'text', text: m.text }],
  ...(m.role === 'assistant' ? { status: m.running ? { type: 'running' } : { type: 'complete', reason: 'stop' } } : {}),
})

/** The conversation itself, built on assistant-ui. One is kept per problem, and one for everywhere else. */
export default function PartnerChat({ attemptId, lessonId, page, open, explain, picked, onExplained, onExplainPicked }: {
  attemptId: string | null; lessonId: string | null; page: string; open: boolean; explain: Explain | null; picked: string
  onExplained: () => void; onExplainPicked: () => void
}) {
  // One conversation per problem and per lesson, and one for everywhere else.
  const key = attemptId ?? (lessonId ? `lesson:${lessonId}` : 'general')
  const [threads, setThreads] = useState<Record<string, Msg[]>>(() => stored(sessionStorage, THREADS, {}))
  const [include, setInclude] = useState<Include>(() => stored(localStorage, INCLUDE, { ticket: true, hypothesis: true, terminal: true }))
  // The AI server the learner has agreed may receive text from the screen, when it is not this computer.
  const [allowed, setAllowed] = useState(() => stored(localStorage, ALLOWED, ''))
  const [context, setContext] = useState<Context>()
  const [terminal, setTerminal] = useState('')
  const [failure, setFailure] = useState('')
  const [running, setRunning] = useState('')
  const controller = useRef<AbortController>(null)
  const messages = threads[key] ?? []
  const records = include.records ?? true
  const { prefs, set } = usePrefs()
  const ai = useAiReady()
  const { propose } = useSettingChanges()
  // Text put in the box from the screen. A message holding any of it is never read as a wish to change a setting.
  const fromScreen = useRef<string[]>([])
  // Short answers used to be kept by this panel alone.
  useEffect(() => {
    if (include.succinct === undefined) return
    if (include.succinct) set({ aiSuccinct: true })
    setInclude((kept) => ({ ticket: kept.ticket, hypothesis: kept.hypothesis, terminal: kept.terminal, records: kept.records }))
  }, [include.succinct]) // eslint-disable-line react-hooks/exhaustive-deps

  // Kept for this browser tab only. A reply still being written is saved once it ends.
  useEffect(() => { if (!running) sessionStorage.setItem(THREADS, JSON.stringify(threads, (name, value) => (name === 'sent' ? undefined : value))) }, [threads, running])
  useEffect(() => localStorage.setItem(INCLUDE, JSON.stringify(include)), [include])
  useEffect(() => localStorage.setItem(ALLOWED, JSON.stringify(allowed)), [allowed])

  const refresh = () => {
    setTerminal(readTerminal())
    void request<Context>(`/api/helper/context${attemptId ? `?attemptId=${attemptId}` : ''}`).then(setContext, () => setContext(undefined))
  }
  useEffect(() => { setFailure(''); if (open) refresh() }, [attemptId, open]) // eslint-disable-line react-hooks/exhaustive-deps
  // A loaded model that has been idle takes a moment to wake, so wake it while the question is being typed.
  useEffect(() => { if (open) void request('/api/ai/warm', 'POST').catch(() => {}) }, [open])

  const remote = !!context && !context.local
  const screenAllowed = !remote || allowed === context!.server

  const update = (thread: string, change: (list: Msg[]) => Msg[]) => setThreads((all) => ({ ...all, [thread]: change(all[thread] ?? []).slice(-40) }))

  const send = async (question: string, mode: 'ask' | 'stuck' | 'screen' = 'ask', earlier = messages) => {
    if (mode === 'ask' && asksAboutScreen(question)) mode = 'screen'
    if (controller.current) return
    if (!ai.ready) { setFailure(ai.reason); return }
    const abort = (controller.current = new AbortController())
    const thread = key
    const reply = crypto.randomUUID()
    const asked = crypto.randomUUID()
    setFailure('')
    setRunning(thread)
    update(thread, () => [...earlier, { id: asked, role: 'user', text: question, mode },
      { id: reply, role: 'assistant', text: '', running: true }])
    let answer = ''
    try {
      // Only a line the learner wrote now, and nothing else, goes to the model that chooses settings.
      // An answer to "which do you mean?" is read with the line it answers, both typed by the learner.
      const before = messages.at(-1)?.wish
      const wish = before ? `${before}. ${question}` : question
      if (mode === 'ask' && earlier === messages && wish.length <= 200 && !question.includes('\n')
        && (before || mayBeSetting(question)) && !fromScreen.current.some((t) => question.includes(t))) {
        const plan = await askSettings(wish, abort.signal).catch(() => null)
        abort.signal.throwIfAborted()
        if (plan?.changes.length) {
          const settings = await propose(plan)
          answer = plan.changes.map((c) => `${c.name}: ${c.fromText} to ${c.toText}${settings.state[c.id] === 'done' ? '' : ' (waiting for your yes)'}.`).join('\n')
          update(thread, (list) => list.map((m) => (m.id === reply ? { ...m, text: answer, settings } : m)))
          return
        }
        if (plan?.reply) {
          answer = plan.reply
          update(thread, (list) => list.map((m) => (m.id === reply ? { ...m, text: answer, wish } : m)))
          return
        }
      }
      const lines = include.terminal && screenAllowed ? readTerminal() : ''
      setTerminal(lines)
      let sent: Sent | undefined
      if (mode === 'screen') {
        if (!screenAllowed) throw new Error('Your AI server is not on this computer. Allow sending screen text to it first, under Reading.')
        sent = { text: screenText(), picture: '', note: '' }
        if (hasPicture()) {
          const model = await request<{ vision: boolean }>('/api/ai/capabilities').catch(() => null)
          if (!model?.vision) sent.note = 'The loaded model cannot read pictures, so it only gets the words.'
          else {
            sent.picture = await screenPicture()
            if (!sent.picture) sent.note = 'The view could not be pictured, so it only gets the words.'
          }
        }
        const shown = sent
        update(thread, (list) => list.map((m) => (m.id === asked ? { ...m, sent: shown } : m)))
      }
      const response = await fetch('/api/helper/chat', {
        method: 'POST', signal: abort.signal, headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: mode === 'screen' ? 'ask' : mode, screen: sent?.text, picture: sent?.picture || undefined, question, attemptId, lessonId, page, terminal: lines, ticket: include.ticket, hypothesis: include.hypothesis, records, succinct: prefs.aiSuccinct,
          appearance: `theme ${prefs.theme}, accent ${prefs.accent}, text size ${prefs.textSize}, pointer ${prefs.pointer}, scrolling ${prefs.scrolling}, motion ${prefs.reduceMotion ? 'reduced' : 'full'}`,
          allowRemote: remote && screenAllowed,
          history: earlier.map((m) => ({ role: m.role, content: m.text })),
        }),
      })
      if (!response.ok) throw new Error((await response.json().catch(() => null))?.error ?? `The request failed (${response.status}).`)
      const used = decodeURIComponent(response.headers.get('X-Partner-Used') ?? '').split('\n').filter(Boolean)
      update(thread, (list) => list.map((m) => (m.id === reply ? { ...m, used } : m)))
      const reader = response.body!.pipeThrough(new TextDecoderStream()).getReader()
      for (let chunk = await reader.read(); !chunk.done; chunk = await reader.read()) {
        answer += chunk.value
        const text = answer
        update(thread, (list) => list.map((m) => (m.id === reply ? { ...m, text } : m)))
      }
    } catch (e) {
      if (!abort.signal.aborted) setFailure((e as Error).message)
    } finally {
      // A partial answer stays; with no answer at all, the conversation is as it was, so answering again never loses
      // the earlier answer. A new question goes back to the box.
      update(thread, (list) => answer ? list.map((m) => (m.id === reply ? { ...m, running: false } : m)) : messages)
      if (!answer && !abort.signal.aborted && mode === 'ask' && earlier === messages) runtime.thread.composer.setText(question)
      controller.current = null
      setRunning('')
      refresh()
    }
  }

  const runtime = useExternalStoreRuntime<Msg>({
    messages,
    convertMessage: convert,
    isRunning: running === key,
    isSendDisabled: !!running || !ai.ready,
    onNew: async (message: AppendMessage) => {
      const text = message.content.map((part) => (part.type === 'text' ? part.text : '')).join('').trim()
      if (text) await send(text)
    },
    onCancel: async () => controller.current?.abort(),
    onReload: async () => {
      const last = messages.findLastIndex((m) => m.role === 'user')
      const asked = messages[last]
      if (asked) await send(asked.text, asked.mode === 'stuck' || asked.mode === 'screen' ? asked.mode : 'ask', messages.slice(0, last))
    },
  })

  const input = useRef<HTMLTextAreaElement>(null)
  // Highlighted text goes into the box, after anything already typed. Nothing is sent until the learner sends it.
  useEffect(() => {
    if (!explain) return
    onExplained()
    fromScreen.current.push(...explain.text.split('\n').map((line) => line.trim()).filter((line) => line.length > 2))
    const typed = runtime.thread.composer.getState().text.trimEnd()
    runtime.thread.composer.setText(`${typed ? `${typed}\n` : ''}${explain.text}\n`.slice(0, 2000))
    // Not cancelled on rerun: clearing the request above reruns this at once.
    setTimeout(() => {
      const box = input.current
      if (!box) return
      box.focus({ preventScroll: true })
      box.setSelectionRange(box.value.length, box.value.length)
      box.scrollTop = box.scrollHeight
    }, 320)
  }, [explain]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => () => controller.current?.abort(), [])

  // Put the keyboard in the box once the panel has arrived.
  useEffect(() => {
    if (!open) return
    const timer = setTimeout(() => input.current?.focus({ preventScroll: true }), 300)
    return () => clearTimeout(timer)
  }, [open])

  const inProblem = context && context.phase !== 'none'
  const reading = [
    lessonId && 'this lesson',
    inProblem && include.ticket && 'the ticket',
    inProblem && include.hypothesis && context.hypothesis && 'your hypothesis',
    include.terminal && screenAllowed && terminal && `the last ${terminal.split('\n').length} terminal lines`,
    records && screenAllowed && 'app records as needed',
  ].filter(Boolean)
  const needsHypothesis = context?.phase === 'open' && !context.hypothesis

  return (
    <AssistantRuntimeProvider runtime={runtime}>
      <div className="partner-row border-b border-line px-4 py-2 text-sm" style={{ '--row': 1 } as React.CSSProperties}>
        <Fold id="partner.reading" title={reading.length ? `Reading ${reading.join(', ')}` : 'Reading only what you type'} titleClassName="text-sm">
          <div className="max-h-[min(13rem,calc(var(--partner-h,100vh)*0.25))] space-y-2 overflow-y-auto pb-1">
            {inProblem && (
              <>
                <Switch label="Ticket and hints you have seen" on={include.ticket} set={(ticket) => setInclude({ ...include, ticket })}
                  preview={[context.ticket, ...context.hints].join('\n')} />
                <Switch label="Your hypothesis" on={include.hypothesis} set={(hypothesis) => setInclude({ ...include, hypothesis })}
                  preview={context.hypothesis || 'Not written yet.'} />
              </>
            )}
            <Switch label="Terminal, last 40 lines" on={include.terminal} set={(on) => { setInclude({ ...include, terminal: on }); setTerminal(readTerminal()) }}
              preview={terminal || 'No terminal open.'} />
            <label className="flex items-start gap-2 font-semibold"><input type="checkbox" className="mt-0.5 shrink-0" checked={records} onChange={(e) => setInclude({ ...include, records: e.target.checked })} />Your progress, problems, VMs, activity and settings</label>
            <p className="text-muted">Only what a question is about is looked up, and each answer lists it. API keys are never read.</p>
            <p className="text-muted">
              Sent to {context?.server ?? 'your AI server'} only when you ask. Things that look like passwords or keys are blanked first, but check before sending.
              {context?.phase === 'open' && ' The answer to this problem is not included.'}
            </p>
          </div>
        </Fold>
        {remote && (
          <label className="mt-1 flex items-start gap-2">
            <input type="checkbox" checked={screenAllowed} onChange={(e) => setAllowed(e.target.checked ? context.server : '')} />
            <span>Your AI server is not on this computer. Allow sending terminal text and app records to {context.server}.</span>
          </label>
        )}
      </div>

      <ThreadPrimitive.Root className="partner-row flex min-h-0 flex-1 flex-col" style={{ '--row': 2 } as React.CSSProperties}>
        <ThreadPrimitive.Viewport className="relative min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain px-4 py-3">
          {messages.length === 0 && (
            <div className="font-serif text-muted">
              <p>Ask about what is in front of you. Select a command, an error or a log line and choose <b>Ask about this</b> to put it in your message.</p>
              {context?.phase === 'open' && <p className="mt-2">While a problem is open I help you reason, and leave the finding to you.</p>}
            </div>
          )}
          <ThreadPrimitive.Messages>
            {({ message }) => {
              const found = messages.find((m) => m.id === message.id)
              if (message.role === 'user') return <Asked sent={found?.sent} />
              if (!found?.settings) return <Answered used={found?.used} />
              return (
                <div className="appear border-l-3 border-accent pl-3" aria-live="polite">
                  <p className="label">Partner</p>
                  <SettingChanges proposal={found.settings} onChange={(settings) => update(key, (list) => list.map((m) => (m.id === found.id ? { ...m, settings } : m)))} />
                </div>
              )
            }}
          </ThreadPrimitive.Messages>
          <ThreadPrimitive.ScrollToBottom aria-label="Newest" className="sticky bottom-0 ml-auto grid h-8 w-8 cursor-pointer place-items-center border border-rule bg-surface disabled:invisible">
            <ArrowDown size={16} aria-hidden />
          </ThreadPrimitive.ScrollToBottom>
        </ThreadPrimitive.Viewport>

        <div className="border-t border-line px-4 pt-2 pb-3">
          <Alert>{failure}</Alert>
          {picked && (
            <div className="appear mb-2 flex items-center gap-2 text-sm">
              <code className="min-w-0 flex-1 truncate bg-sunk px-2 py-1">{picked}</code>
              <Button size="sm" variant="secondary" onClick={onExplainPicked}>Add to message</Button>
            </div>
          )}
          <div className="mb-2 flex flex-wrap items-center gap-x-3 gap-y-1">
            <Button size="sm" variant="secondary" disabled={!!running || needsHypothesis || !ai.ready} onClick={() => void send('I’m stuck.', 'stuck')}>I’m stuck</Button>
            <Button size="sm" variant="secondary" disabled={!!running || !ai.ready} onClick={() => void send('What’s on my screen?', 'screen')}>What’s on my screen?</Button>
            {needsHypothesis && <span className="text-sm text-muted">Save a hypothesis first.</span>}
            {messages.length > 0 && !running && (
              <Button size="sm" variant="ghost" className="ml-auto px-0" onClick={() => update(key, () => [])}>Clear</Button>
            )}
          </div>
          <div className="mb-2 flex items-center text-sm">
            <label className="flex items-center gap-2 font-semibold">
              <input type="checkbox" checked={prefs.aiSuccinct} onChange={(e) => set({ aiSuccinct: e.target.checked })} />
              Succinct answers
            </label>
            <Hint about="succinct answers">Saves tokens and gives shorter, to-the-point answers.</Hint>
          </div>
          <div className="mb-2 empty:hidden"><ModelNeeded placement="above" /></div>
          <ComposerPrimitive.Root className="flex items-end gap-2">
            <ComposerPrimitive.Input ref={input} rows={1} maxRows={6} maxLength={2000} autoFocus={false} placeholder="Ask your lab partner" aria-label="Ask your lab partner" />
            {running === key ? (
              <ComposerPrimitive.Cancel asChild><Button variant="secondary" aria-label="Stop" title="Stop"><Square size={13} aria-hidden /></Button></ComposerPrimitive.Cancel>
            ) : (
              <ComposerPrimitive.Send asChild><Button aria-label="Send" title="Send (Enter)"><ArrowUp size={16} aria-hidden /></Button></ComposerPrimitive.Send>
            )}
          </ComposerPrimitive.Root>
        </div>
      </ThreadPrimitive.Root>
    </AssistantRuntimeProvider>
  )
}

function Switch({ label, on, set, preview }: { label: string; on: boolean; set: (on: boolean) => void; preview: string }) {
  return (
    <div>
      <label className="flex items-center gap-2 font-semibold"><input type="checkbox" checked={on} onChange={(e) => set(e.target.checked)} />{label}</label>
      {on && <pre className="mt-1 max-h-20 overflow-auto bg-sunk p-2 font-mono text-xs whitespace-pre-wrap">{preview}</pre>}
    </div>
  )
}

function Asked({ sent }: { sent?: Sent }) {
  return (
    <MessagePrimitive.Root className="appear border-l-3 border-line pl-3">
      <p className="label">You</p>
      <p className="whitespace-pre-wrap"><MessagePrimitive.Parts>{({ part }) => (part.type === 'text' ? part.text : null)}</MessagePrimitive.Parts></p>
      {sent && (
        <details className="mt-1 text-sm text-muted">
          <summary className="cursor-pointer">Sent with it: {sent.text.split('\n').length} lines from your screen{sent.picture && ' and a picture'}</summary>
          <pre tabIndex={0} className="mt-1 max-h-32 overflow-auto bg-sunk p-2 font-mono text-xs whitespace-pre-wrap">{sent.text || 'No words on the screen.'}</pre>
        </details>
      )}
      {sent?.picture && <img src={sent.picture} alt="The picture of the view that was sent" className="mt-1 w-40 border border-line" />}
      {sent?.note && <p className="text-sm text-muted">{sent.note}</p>}
    </MessagePrimitive.Root>
  )
}

function Answered({ used }: { used?: string[] }) {
  return (
    <MessagePrimitive.Root className="appear group/answer border-l-3 border-accent pl-3" aria-live="polite">
      <p className="label">Partner</p>
      <div className="reading-face whitespace-pre-wrap">
        <MessagePrimitive.Parts>
          {({ part }) => part.type !== 'text' ? null : part.text ? formatted(part.text)
            : <span className="text-accent" role="status"><Working size={18} label="Thinking" /></span>}
        </MessagePrimitive.Parts>
      </div>
      {!!used?.length && <p className="mt-1 text-xs text-muted">Looked up: {used.join(' · ')}</p>}
      <ActionBarPrimitive.Root hideWhenRunning className="mt-1 flex gap-1 text-muted">
        <ActionBarPrimitive.Copy className="group/copy grid h-7 w-7 cursor-pointer place-items-center hover:bg-sunk hover:text-ink" aria-label="Copy answer" title="Copy answer">
          <Copy size={14} aria-hidden className="group-data-[copied]/copy:hidden" /><Check size={14} aria-hidden className="pop hidden group-data-[copied]/copy:block" />
        </ActionBarPrimitive.Copy>
        <ActionBarPrimitive.Reload className="grid h-7 w-7 cursor-pointer place-items-center hover:bg-sunk hover:text-ink disabled:hidden" aria-label="Answer again" title="Answer again">
          <RotateCcw size={14} aria-hidden />
        </ActionBarPrimitive.Reload>
      </ActionBarPrimitive.Root>
    </MessagePrimitive.Root>
  )
}
