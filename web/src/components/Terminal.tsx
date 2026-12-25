import { HubConnectionBuilder, LogLevel, type HubConnection } from '@microsoft/signalr'
import { FitAddon } from '@xterm/addon-fit'
import { SearchAddon } from '@xterm/addon-search'
import { Terminal as Xterm } from '@xterm/xterm'
import '@xterm/xterm/css/xterm.css'
import { ChevronDown, ChevronUp, RotateCcw, Search, X } from 'lucide-react'
import { useContext, useEffect, useRef, useState } from 'react'
import { registerTerminal, terminalSelectionChanged } from '../lib/labContext'
import { usePrefs } from '../lib/prefs'
import { terminalScheme } from '../lib/terminal'
import { MachineColours, TextScale } from '../screens/scale'
import { Hint } from './disclosure'
import { Button, cn } from './ui'

type Status = 'connecting' | 'connected' | 'closed' | 'error'

/** A live shell for one attempt. The server decides which machine that is. */
const MONO = "'JetBrains Mono Variable', ui-monospace, monospace"

/** `host` is what a simulated server calls itself where it stands, such as web-01. */
export default function Terminal({ attemptId, host: name = 'veyra-sim', colours: chosen, short }: { attemptId: string; host?: string; colours?: ReturnType<typeof terminalScheme>; /** The list of keys sits behind a help button, for a narrow window. */ short?: boolean }) {
  const host = useRef<HTMLDivElement>(null)
  const [status, setStatus] = useState<Status>('connecting')
  const [message, setMessage] = useState('')
  const [session, setSession] = useState(0)
  const { prefs, theme } = usePrefs()
  // A computer in a 3D place has colours of its own, which give way to a choice made in Settings.
  const machine = useContext(MachineColours)
  const set = terminalScheme(prefs.terminalColours, theme)
  const scheme = chosen ?? (machine && prefs.terminalColours === 'theme' ? { ...set, bar: 'border-white/10 text-[#a3adc0]', theme: { ...set.theme, ...machine } } : set)
  const { terminalBlink, terminalCursor, terminalFontSize, terminalLineHeight, terminalScrollback, reduceMotion } = prefs
  const xterm = useRef<Xterm>(null)
  const fitter = useRef<FitAddon>(null)
  // A computer in a 3D place has its own text size.
  const scale = useContext(TextScale)
  const scaled = useRef(scale)
  const search = useRef<SearchAddon>(null)
  const [finding, setFinding] = useState(false)
  const [query, setQuery] = useState('')
  const [missing, setMissing] = useState(false)
  // Looks upwards first, as the line wanted has usually scrolled past.
  const find = (text: string, down = false, incremental = false) => {
    const found = text ? (down ? search.current?.findNext(text, { incremental }) : search.current?.findPrevious(text, { incremental })) : undefined
    if (!text) xterm.current?.clearSelection()
    setMissing(found === false)
  }
  // A match left selected would make Ctrl+C copy instead of interrupt.
  const closeFind = () => {
    setFinding(false)
    setMissing(false)
    xterm.current?.clearSelection()
    xterm.current?.focus()
  }
  const colours = useRef(scheme.theme)
  // Colours change in place, so a new theme never drops the session.
  useEffect(() => {
    colours.current = scheme.theme
    if (xterm.current) xterm.current.options.theme = { ...scheme.theme, overviewRulerBorder: scheme.theme.background }
  }, [scheme.theme])

  // The size changes in place too.
  useEffect(() => {
    scaled.current = scale
    if (!xterm.current) return
    xterm.current.options.fontSize = Math.round(terminalFontSize * scale)
    fitter.current?.fit()
  }, [scale, terminalFontSize])

  useEffect(() => {
    const term = new Xterm({
      allowTransparency: true,
      cursorBlink: terminalBlink && !reduceMotion,
      cursorStyle: terminalCursor,
      fontFamily: MONO,
      fontSize: Math.round(terminalFontSize * scaled.current),
      lineHeight: terminalLineHeight,
      scrollback: terminalScrollback,
      theme: { ...colours.current, overviewRulerBorder: colours.current.background },
    })
    xterm.current = term
    const fit = new FitAddon()
    term.loadAddon(fit)
    fitter.current = fit
    const finder = new SearchAddon()
    term.loadAddon(finder)
    search.current = finder
    term.open(host.current!)
    // A full-screen program such as an editor has Escape to itself; the office reads this.
    const full = term.buffer.onBufferChange((buffer) => (host.current!.dataset.full = String(buffer.type === 'alternate')))
    fit.fit()
    // The font arrives after the first measurement, and runs of spaces then drift out of line until it measures again.
    let gone = false
    void Promise.all([document.fonts.load(`${terminalFontSize}px ${MONO}`), document.fonts.load(`bold ${terminalFontSize}px ${MONO}`)]).then(() => {
      if (gone) return
      term.options.fontFamily = 'monospace'
      term.options.fontFamily = MONO
      fit.fit()
    })

    // Ctrl+C copies when text is selected (otherwise it interrupts); Ctrl+V pastes.
    term.attachCustomKeyEventHandler((event) => {
      if (event.type !== 'keydown' || !(event.ctrlKey || event.metaKey)) return true
      const key = event.key.toLowerCase()
      if (key === 'f' && event.shiftKey) {
        setFinding(true)
        event.preventDefault()
        return false
      }
      if (key === 'v') return false
      if (key === 'c' && term.hasSelection()) {
        void navigator.clipboard.writeText(term.getSelection())
        term.clearSelection()
        event.preventDefault()
        return false
      }
      return true
    })

    // The lab partner may read the latest lines and the selection, only when the learner asks it something.
    const unregister = registerTerminal({
      host: host.current!,
      selection: () => term.getSelection(),
      lines: () => {
        const buffer = term.buffer.active
        const end = buffer.baseY + buffer.cursorY
        let text = ''
        for (let y = Math.max(0, end - 39); y <= end; y++) {
          const line = buffer.getLine(y)
          if (line) text += (line.isWrapped || !text ? '' : '\n') + line.translateToString(true)
        }
        return text.trim()
      },
    })
    term.onSelectionChange(terminalSelectionChanged)

    let disposed = false
    const connection: HubConnection = new HubConnectionBuilder().withUrl('/hubs/terminal').configureLogging(LogLevel.Warning).build()
    const send = (method: string, ...args: unknown[]) => {
      if (connection.state === 'Connected') void connection.send(method, ...args)
    }
    connection.on('output', (text: string) => term.write(text))
    connection.on('closed', () => setStatus('closed'))
    connection.onclose((lost) => {
      if (disposed) return
      setStatus('closed')
      if (lost) setMessage('The connection was lost. Check that Veyra Labs is running, then choose Reconnect.')
    })
    // Large pastes are split to stay under the hub's message limit.
    term.onData((data) => {
      for (let i = 0; i < data.length; i += 8000) send('Input', data.slice(i, i + 8000))
    })
    term.onResize(({ cols, rows }) => send('Resize', cols, rows))
    const observer = new ResizeObserver(() => fit.fit())
    observer.observe(host.current!)

    setStatus('connecting')
    setMessage('')
    const started = connection
      .start()
      .then(() => connection.invoke('Rename', attemptId, name))
      .then(() => connection.invoke('Open', attemptId, term.cols, term.rows))
      .then(() => {
        if (disposed) return
        setStatus('connected')
        term.focus()
      })
      .catch((error: Error) => {
        if (disposed) return
        setStatus('error')
        // Only the app's own refusals are worth showing; anything else is the connection's own wording.
        const said = error.message.split('HubException: ')[1]
        setMessage(said ?? 'Check that Veyra Labs is running, then choose Reconnect.')
      })

    return () => {
      disposed = gone = true
      unregister()
      full.dispose()
      observer.disconnect()
      void started.finally(() => connection.stop())
      term.dispose()
      xterm.current = null
      search.current = null
    }
  }, [attemptId, name, session, terminalBlink, terminalCursor, terminalFontSize, terminalLineHeight, terminalScrollback, reduceMotion])

  return (
    <div className="flex h-full min-h-0 flex-col overflow-hidden" style={{ background: scheme.theme.background }}>
      <div className={cn('flex min-h-10 items-center gap-2 border-b px-4 py-1 font-mono text-xs', scheme.bar)}>
        <span className={cn('h-2 w-2', status === 'connected' ? 'bg-[#4f9a4c]' : status === 'connecting' ? 'animate-pulse bg-[#b98a2a]' : 'bg-[#cf5f45]')} />
        <span role="status">{status === 'connected' ? 'Connected' : status === 'connecting' ? 'Connecting…' : status === 'closed' ? 'Session ended' : 'Could not connect'}</span>
        {message && <span role="alert" className="min-w-0 text-[#cf5f45]">{message}</span>}
        {short || machine ? <span className="ml-auto"><Hint about="the list of keys">Ctrl+C copies a selection, Ctrl+V pastes, and Ctrl+Shift+F then Shift+Tab leaves the terminal.</Hint></span>
          : <span className="ml-auto hidden sm:inline">Ctrl+C copies a selection · Ctrl+V pastes<span className="hidden lg:inline"> · Ctrl+Shift+F, then Shift+Tab, leaves</span></span>}
        <span className="sr-only">Tab is used by the shell. To leave the terminal press Control Shift F, then Shift Tab.</span>
        <Button size="sm" variant="ghost" className="text-inherit hover:text-inherit max-sm:ml-auto" aria-expanded={finding}
          title="Find in the terminal (Ctrl+Shift+F)" onClick={() => (finding ? closeFind() : setFinding(true))}>
          <Search size={14} aria-hidden /> Find
        </Button>
        {(status === 'closed' || status === 'error') && (
          <Button size="sm" variant="ghost" className="text-inherit hover:text-inherit" onClick={() => setSession((s) => s + 1)}>
            <RotateCcw size={14} /> Reconnect
          </Button>
        )}
      </div>
      {finding && (
        <form role="search" className={cn('flex flex-wrap items-center gap-2 border-b px-4 py-1 font-mono text-xs', scheme.bar)}
          onSubmit={(e) => { e.preventDefault(); find(query) }}
          onKeyDown={(e) => {
            if (e.key === 'Escape') { e.stopPropagation(); closeFind() }
            if (e.key === 'Enter' && e.shiftKey) { e.preventDefault(); find(query, true) }
          }}>
          <input aria-label="Find in the terminal" className="w-56! py-1!" autoFocus value={query}
            onChange={(e) => { setQuery(e.target.value); find(e.target.value, false, true) }} />
          <Button type="submit" size="sm" variant="ghost" className="text-inherit hover:text-inherit" aria-label="Previous match" title="Previous match (Enter)"><ChevronUp size={14} /></Button>
          <Button type="button" size="sm" variant="ghost" className="text-inherit hover:text-inherit" aria-label="Next match" title="Next match (Shift+Enter)" onClick={() => find(query, true)}><ChevronDown size={14} /></Button>
          <span role="status">{missing ? 'No match' : ''}</span>
          <Button type="button" size="sm" variant="ghost" className="ml-auto text-inherit hover:text-inherit" aria-label="Close find" onClick={closeFind}><X size={14} /></Button>
        </form>
      )}
      <div className="min-h-0 flex-1 p-2 pb-[calc(0.5rem+var(--partner-lift,0px))]">
        <div ref={host} className="h-full w-full" />
      </div>
    </div>
  )
}
