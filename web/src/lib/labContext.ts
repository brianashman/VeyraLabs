// What is on screen that the lab partner may read. The terminal registers itself here, so the partner
// does not import the terminal library and nothing is read until it asks.

export type TerminalSource = { host: HTMLElement; lines: () => string; selection: () => string }

let terminal: TerminalSource | undefined
const listeners = new Set<() => void>()

export const terminalSelectionChanged = () => listeners.forEach((listener) => listener())

export function registerTerminal(source: TerminalSource) {
  terminal = source
  return () => {
    if (terminal === source) terminal = undefined
    terminalSelectionChanged()
  }
}

export const readTerminal = () => terminal?.lines() ?? ''

export function onTerminalSelection(listener: () => void) {
  listeners.add(listener)
  return () => void listeners.delete(listener)
}

export type Picked = { text: string; x: number; y: number }

/** The selected text in the terminal or on the page, and where to put a button beside it. */
export function pickedText(): Picked | null {
  const inTerminal = terminal?.selection().trim()
  if (terminal && inTerminal) {
    const box = terminal.host.getBoundingClientRect()
    return { text: inTerminal, x: box.right - 160, y: box.bottom - 52 }
  }
  const selection = window.getSelection()
  const text = selection?.toString().trim()
  if (!selection || !text || !selection.rangeCount) return null
  const from = selection.anchorNode instanceof Element ? selection.anchorNode : selection.anchorNode?.parentElement
  // Only what the page shows: not the partner's own words, and not something being typed.
  if (!from?.closest('main') || from.closest('input, textarea, .xterm')) return null
  const box = selection.getRangeAt(0).getBoundingClientRect()
  return { text, x: box.right, y: box.bottom }
}
