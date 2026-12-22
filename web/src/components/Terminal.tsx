import { HubConnectionBuilder, LogLevel, type HubConnection } from '@microsoft/signalr'
import { FitAddon } from '@xterm/addon-fit'
import { Terminal as Xterm } from '@xterm/xterm'
import '@xterm/xterm/css/xterm.css'
import { RotateCcw } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { registerTerminal, terminalSelectionChanged } from '../lib/labContext'
import { usePrefs } from '../lib/prefs'
import { terminalScheme } from '../lib/terminal'
import { Button, cn } from './ui'

type Status = 'connecting' | 'connected' | 'closed' | 'error'

/** A live shell for one attempt. The server decides which machine that is. */
export default function Terminal({ attemptId }: { attemptId: string }) {
  const host = useRef<HTMLDivElement>(null)
  const [status, setStatus] = useState<Status>('connecting')
  const [message, setMessage] = useState('')
  const [session, setSession] = useState(0)
  const { prefs, theme } = usePrefs()
  const scheme = terminalScheme(prefs.terminalColours, theme)
  const { terminalBlink, terminalCursor, terminalFontSize, terminalScrollback, reduceMotion } = prefs
  const xterm = useRef<Xterm>(null)
  const colours = useRef(scheme.theme)
  // Colours change in place, so a new theme never drops the session.
  useEffect(() => {
    colours.current = scheme.theme
    if (xterm.current) xterm.current.options.theme = { ...scheme.theme, overviewRulerBorder: scheme.theme.background }
  }, [scheme.theme])

  useEffect(() => {
    const term = new Xterm({
      cursorBlink: terminalBlink && !reduceMotion,
      cursorStyle: terminalCursor,
      fontFamily: "'JetBrains Mono Variable', ui-monospace, monospace",
      fontSize: terminalFontSize,
      scrollback: terminalScrollback,
      theme: { ...colours.current, overviewRulerBorder: colours.current.background },
    })
    xterm.current = term
    const fit = new FitAddon()
    term.loadAddon(fit)
    term.open(host.current!)
    fit.fit()

    // Ctrl+C copies when text is selected (otherwise it interrupts); Ctrl+V pastes.
    term.attachCustomKeyEventHandler((event) => {
      if (event.type !== 'keydown' || !(event.ctrlKey || event.metaKey)) return true
      const key = event.key.toLowerCase()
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
    connection.onclose(() => !disposed && setStatus('closed'))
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
      .then(() => connection.invoke('Open', attemptId, term.cols, term.rows))
      .then(() => {
        if (disposed) return
        setStatus('connected')
        term.focus()
      })
      .catch((error: Error) => {
        if (disposed) return
        setStatus('error')
        setMessage(error.message.replace(/^.*HubException: /, ''))
      })

    return () => {
      disposed = true
      unregister()
      observer.disconnect()
      void started.finally(() => connection.stop())
      term.dispose()
      xterm.current = null
    }
  }, [attemptId, session, terminalBlink, terminalCursor, terminalFontSize, terminalScrollback, reduceMotion])

  return (
    <div className="flex h-full min-h-0 flex-col overflow-hidden" style={{ background: scheme.theme.background }}>
      <div className={cn('flex min-h-10 items-center gap-2 border-b px-4 py-1 font-mono text-xs', scheme.bar)}>
        <span className={cn('h-2 w-2', status === 'connected' ? 'bg-[#4f9a4c]' : status === 'connecting' ? 'animate-pulse bg-[#b98a2a]' : 'bg-[#cf5f45]')} />
        <span role="status">{status === 'connected' ? 'Connected' : status === 'connecting' ? 'Connecting…' : status === 'closed' ? 'Session ended' : 'Could not connect'}</span>
        {message && <span className="truncate text-[#cf5f45]">{message}</span>}
        <span className="ml-auto hidden sm:inline">Ctrl+C copies a selection · Ctrl+V pastes</span>
        {(status === 'closed' || status === 'error') && (
          <Button size="sm" variant="ghost" className="text-inherit hover:text-inherit" onClick={() => setSession((s) => s + 1)}>
            <RotateCcw size={14} /> Reconnect
          </Button>
        )}
      </div>
      <div className="min-h-0 flex-1 p-2 pb-[calc(0.5rem+var(--partner-lift,0px))]">
        <div ref={host} className="h-full w-full" />
      </div>
    </div>
  )
}
