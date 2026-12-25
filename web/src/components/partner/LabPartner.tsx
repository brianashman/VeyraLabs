import { preloaded } from '../../lib/preload'
import { MessageCircleQuestion, PanelRight, PictureInPicture2, X } from 'lucide-react'
import { Suspense, useCallback, useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent as ReactPointerEvent } from 'react'
import { useLocation } from 'react-router'
import { Hint } from '../disclosure'
import { Button } from '../ui'
import { onAskPartner, onOpenPartner, onTerminalSelection, pickedText, type Picked } from '../../lib/labContext'
import { usePrefs } from '../../lib/prefs'
import { morph, rectFor, saveLayout, loadLayout, pageSpace, clampFloat, DOCK_LIMITS, type Mode, type Layout, cornerLift, viewport } from './geometry'
import './partner.css'

// The chat and its library are downloaded the first time the partner is opened.
const PartnerChat = preloaded(() => import('./PartnerChat'))

export type Explain = { id: number; text: string }

const TIP = 'veyralabs.partner.tip'
const HIGHLIGHTING = 'Highlight text on a page or in the terminal and choose Ask about this. It goes into your message, and nothing is sent until you press send.'

const pages: Record<string, string> = { '': 'today', learn: 'learn', problems: 'problems', create: 'create', skills: 'skills', history: 'history', settings: 'settings' }

/**
 * The lab partner: one surface in three shapes. A tab in the right margin, a panel docked beside the work,
 * and a window that can be put anywhere. It changes shape in place, so it is always clear where it went.
 */
export default function LabPartner() {
  const [mode, setMode] = useState<Mode>('closed')
  const [opened, setOpened] = useState(false)
  const [layout, setLayout] = useState(loadLayout)
  const [picked, setPicked] = useState<Picked | null>(null)
  const [explain, setExplain] = useState<Explain | null>(null)
  const [dropping, setDropping] = useState(false)
  const { prefs } = usePrefs()
  const { pathname } = useLocation()
  const [, first = '', second] = pathname.split('/')
  const attemptId = first === 'attempts' ? second ?? null : null
  const lessonId = first === 'learn' ? second ?? null : null

  const surface = useRef<HTMLElement>(null)
  const shown = useRef<Mode>('closed')
  const animation = useRef<Animation>(null)
  const returnFocus = useRef<HTMLElement>(null)
  // A drag moves the surface itself, so the change of shape must not also animate.
  const instant = useRef(false)
  // A selection already asked about is not offered again while it stays selected.
  const asked = useRef('')
  // The window width the surface was last placed for.
  const placedFor = useRef(0)
  const [tip, setTip] = useState(() => localStorage.getItem(TIP) !== 'seen')

  const still = () => prefs.reduceMotion || window.matchMedia('(prefers-reduced-motion: reduce)').matches

  const place = useCallback((next: Mode, at: Layout) => {
    const element = surface.current!
    placedFor.current = viewport().width
    const rect = rectFor(next, at)
    Object.assign(element.style, { left: `${rect.left}px`, top: `${rect.top}px`, width: `${rect.width}px`, height: `${rect.height}px` })
    // The body keeps its final size while the surface opens around it, so no text is re-wrapped mid-way.
    if (next !== 'closed') {
      element.style.setProperty('--partner-w', `${rect.width}px`)
      element.style.setProperty('--partner-h', `${rect.height}px`)
    }
  }, [])

  const reserve = (next: Mode, at: Layout) => {
    document.documentElement.style.setProperty('--partner-space', `${pageSpace(next, at)}px`)
    document.documentElement.style.setProperty('--partner-lift', `${cornerLift(next)}px`)
  }

  useLayoutEffect(() => {
    const element = surface.current!
    const from = shown.current
    shown.current = mode
    // Measured before cancelling, so a change of mind starts from wherever the surface has got to.
    const start = element.getBoundingClientRect()
    animation.current?.cancel()
    place(mode, layout)
    if (from === mode || instant.current || still()) {
      instant.current = false
      reserve(mode, layout)
      return
    }
    // The page gives up room only once the panel has arrived, and takes it back before the panel leaves,
    // so the terminal is re-measured once and never during the movement.
    if (mode !== 'dock') reserve(mode, layout)
    element.dataset.moving = ''
    const moving = morph(element, start, rectFor(mode, layout), from, mode)
    animation.current = moving
    moving.finished.then(() => {
      delete element.dataset.moving
      reserve(mode, layout)
    }, () => {})
    // Only a change of shape animates; dragging and resizing place the surface themselves.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode])

  useEffect(() => {
    const fit = () => {
      place(shown.current, layout)
      reserve(shown.current, layout)
    }
    window.addEventListener('resize', fit)
    // The docked panel starts under the top bar, so it grows as the bar scrolls away.
    const scrolled = () => { if (shown.current === 'dock' && !surface.current!.hasAttribute('data-moving')) place('dock', layout) }
    window.addEventListener('scroll', scrolled, { passive: true })
    // A scroll bar arriving once a page has loaded narrows the window without a resize event.
    const narrowed = new ResizeObserver(() => { if (viewport().width !== placedFor.current) fit() })
    narrowed.observe(document.documentElement)
    return () => {
      window.removeEventListener('resize', fit)
      window.removeEventListener('scroll', scrolled)
      narrowed.disconnect()
    }
  }, [layout, place])

  useEffect(() => () => ['--partner-space', '--partner-lift'].forEach((name) => document.documentElement.style.removeProperty(name)), [])

  const focusInside = () => surface.current?.querySelector<HTMLElement>('textarea')?.focus({ preventScroll: true })

  const open = useCallback((shape?: 'dock' | 'float') => {
    if (shown.current === 'closed') returnFocus.current = document.activeElement as HTMLElement | null
    setOpened(true)
    setMode(shape ?? loadLayout().shape)
  }, [])

  const close = () => {
    setMode('closed')
    returnFocus.current?.focus({ preventScroll: true })
  }

  const reshape = (shape: 'dock' | 'float') => {
    update({ ...layout, shape })
    setMode(shape)
  }

  const update = (next: Layout) => {
    setLayout(next)
    saveLayout(next)
  }

  // Ctrl+J opens it, brings the keyboard to it, and closes it from inside. Caught before the terminal sees it.
  useEffect(() => {
    const key = (event: globalThis.KeyboardEvent) => {
      if (!(event.ctrlKey || event.metaKey) || event.shiftKey || event.altKey || event.key.toLowerCase() !== prefs.partnerShortcut) return
      event.preventDefault()
      event.stopPropagation()
      if (shown.current === 'closed') open()
      else if (surface.current?.contains(document.activeElement)) close()
      else focusInside()
    }
    window.addEventListener('keydown', key, true)
    return () => window.removeEventListener('keydown', key, true)
    // close reads only refs.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, prefs.partnerShortcut])

  // A page can ask for words to be put in the box, such as a lesson asking for another explanation.
  useEffect(() => onAskPartner((text) => {
    setExplain({ id: Date.now(), text })
    if (shown.current === 'closed') open()
  }), [open])

  useEffect(() => onOpenPartner(() => shown.current === 'closed' ? open() : focusInside()), [open])

  // Offers to explain whatever is selected, once the selection has settled.
  useEffect(() => {
    let timer = 0
    const look = () => {
      clearTimeout(timer)
      timer = window.setTimeout(() => {
        // Clicking into the partner collapses the page's selection; keep what was picked.
        if (surface.current?.contains(document.activeElement)) return
        const next = pickedText()
        if (!next) asked.current = ''
        setPicked(next && next.text !== asked.current && next.text.length > 2 && next.text.length <= 2000 ? next : null)
      }, 250)
    }
    document.addEventListener('selectionchange', look)
    const stop = onTerminalSelection(look)
    const hide = () => setPicked((p) => p && { ...p, x: -1 })
    window.addEventListener('scroll', hide, { passive: true, capture: true })
    return () => {
      clearTimeout(timer)
      document.removeEventListener('selectionchange', look)
      window.removeEventListener('scroll', hide, { capture: true })
      stop()
    }
  }, [])
  useEffect(() => setPicked(null), [pathname])

  const dismissTip = () => {
    localStorage.setItem(TIP, 'seen')
    setTip(false)
  }

  const explainPicked = () => {
    if (!picked) return
    dismissTip()
    asked.current = picked.text
    setExplain({ id: Date.now(), text: picked.text })
    setPicked(null)
    if (mode === 'closed') open()
  }

  // Dragging the title bar moves the window; dragging a docked panel away lifts it off; the right edge docks it.
  const drag = (down: ReactPointerEvent<HTMLElement>) => {
    if (down.button !== 0 || (down.target as HTMLElement).closest('button')) return
    const bar = down.currentTarget
    const element = surface.current!
    const box = element.getBoundingClientRect()
    let at = layout.float
    let lifted = shown.current === 'float'
    let dx = down.clientX - box.left
    const dy = down.clientY - box.top
    bar.setPointerCapture(down.pointerId)
    const move = (event: PointerEvent) => {
      if (!lifted) {
        if (event.clientX - down.clientX > -32 && event.clientY - down.clientY < 32) return
        lifted = true
        dx = Math.min(dx, at.width - 80)
        instant.current = true
        setMode('float')
      }
      at = clampFloat({ ...at, x: event.clientX - dx, y: event.clientY - dy })
      place('float', { ...layout, float: at })
      setDropping(event.clientX > window.innerWidth - 56)
    }
    const up = (event: PointerEvent) => {
      bar.removeEventListener('pointermove', move)
      bar.removeEventListener('pointerup', up)
      bar.removeEventListener('pointercancel', up)
      setDropping(false)
      if (!lifted) return
      const dock = event.type === 'pointerup' && event.clientX > window.innerWidth - 56
      update({ ...layout, shape: dock ? 'dock' : 'float', float: dock ? layout.float : at })
      if (dock) setMode('dock')
    }
    bar.addEventListener('pointermove', move)
    bar.addEventListener('pointerup', up)
    bar.addEventListener('pointercancel', up)
  }

  const resized = (width: number, height: number): Layout => shown.current === 'dock'
    ? { ...layout, dockWidth: Math.round(Math.min(DOCK_LIMITS.max, Math.max(DOCK_LIMITS.min, width))) }
    : { ...layout, float: clampFloat({ ...layout.float, width, height }) }

  const resize = (down: ReactPointerEvent<HTMLElement>) => {
    const grip = down.currentTarget
    const box = surface.current!.getBoundingClientRect()
    let next = layout
    grip.setPointerCapture(down.pointerId)
    down.preventDefault()
    const move = (event: PointerEvent) => {
      next = shown.current === 'dock' ? resized(box.right - event.clientX, box.height) : resized(event.clientX - box.left, event.clientY - box.top)
      place(shown.current, next)
    }
    const up = () => {
      grip.removeEventListener('pointermove', move)
      grip.removeEventListener('lostpointercapture', up)
      update(next)
      reserve(shown.current, next)
    }
    grip.addEventListener('pointermove', move)
    grip.addEventListener('lostpointercapture', up)
  }

  const resizeByKey = (event: KeyboardEvent) => {
    const step = { ArrowLeft: [-24, 0], ArrowRight: [24, 0], ArrowUp: [0, -24], ArrowDown: [0, 24] }[event.key]
    if (!step) return
    event.preventDefault()
    const box = surface.current!.getBoundingClientRect()
    // A docked panel grows leftwards, so its arrows are the other way round.
    const next = resized(box.width + (mode === 'dock' ? -step[0] : step[0]), box.height + step[1])
    update(next)
    place(mode, next)
    reserve(mode, next)
  }

  const isOpen = mode !== 'closed'
  const shortcut = prefs.partnerShortcut === 'off' ? '' : `Ctrl+${prefs.partnerShortcut.toUpperCase()}`
  // Never hidden with no other way in.
  const hidden = !isOpen && !prefs.partnerButton && !!shortcut
  return (
    <>
      {dropping && <div className="partner-dropzone" style={{ width: layout.dockWidth }} aria-hidden />}
      {!isOpen && prefs.askAboutSelection && picked && picked.x >= 0 && (
        <button type="button" className="partner-chip pop" onPointerDown={(e) => e.preventDefault()} onClick={explainPicked}
          style={{ left: Math.min(picked.x, window.innerWidth - 170), top: Math.min(picked.y + 8, window.innerHeight - 44) }}>
          <MessageCircleQuestion size={15} aria-hidden /> Ask about this
        </button>
      )}
      {/* Shown until dismissed, and only beside reading: elsewhere it covered buttons on a first visit. */}
      {!isOpen && tip && first === 'learn' && window.innerWidth >= 640 && (
        <div className="partner-tip appear" role="note">
          <p><b>Tip:</b> {HIGHLIGHTING}</p>
          <Button size="sm" variant="secondary" className="mt-2" onClick={dismissTip}>Got it</Button>
        </div>
      )}
      <aside ref={surface} className="partner" data-mode={mode} style={hidden || mode === 'closed' && /^\/(secops|case|datacenter|basement)\b/.test(pathname) ? { visibility: 'hidden' } : undefined} aria-label="Lab partner" data-lenis-prevent
        onKeyDown={(e) => { if (e.key === 'Escape' && isOpen) close() }}>
        <button type="button" className="partner-tab" onClick={() => open()} aria-expanded={isOpen} title={shortcut ? `Lab partner (${shortcut})` : 'Lab partner'} tabIndex={isOpen ? -1 : 0} inert={isOpen}>
          <MessageCircleQuestion size={15} aria-hidden />
          <span>Lab partner</span>
        </button>
        <div className="partner-body" inert={!isOpen}>
          <header className="partner-bar partner-row" style={{ '--row': 0 } as React.CSSProperties} onPointerDown={drag}>
            <h2 className="mr-auto flex items-center gap-0.5 font-serif text-lg font-semibold [&>span]:flex">Lab partner<Hint about="highlighting">{HIGHLIGHTING}</Hint></h2>
            {mode === 'float'
              ? <button type="button" className="partner-icon" aria-label="Dock to the side" title="Dock to the side" onClick={() => reshape('dock')}><PanelRight size={17} aria-hidden /></button>
              : <button type="button" className="partner-icon" aria-label="Open as a window" title="Open as a window" onClick={() => reshape('float')}><PictureInPicture2 size={17} aria-hidden /></button>}
            <button type="button" className="partner-icon" aria-label="Close" title="Close (Esc)" onClick={close}><X size={18} aria-hidden /></button>
          </header>
          {opened && (
            <Suspense fallback={<p className="delayed px-4 py-3 font-serif text-muted italic">Loading…</p>}>
              <PartnerChat attemptId={attemptId} lessonId={lessonId} page={pages[first] ?? 'main'} open={isOpen} explain={explain} picked={picked?.text ?? ''}
                onExplained={() => setExplain(null)} onExplainPicked={explainPicked} />
            </Suspense>
          )}
          <div className="partner-grip" role="separator" tabIndex={0} aria-label="Resize the lab partner. Use the arrow keys."
            aria-orientation={mode === 'dock' ? 'vertical' : undefined} onPointerDown={resize} onKeyDown={resizeByKey} />
        </div>
      </aside>
    </>
  )
}
