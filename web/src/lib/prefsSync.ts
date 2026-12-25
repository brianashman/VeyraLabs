// Keeps the app's copy of the preferences in step with the browser's, apart from React so it can be tested.
// Only what was changed here is ever sent, so a newer choice made elsewhere is never undone by an older copy.

type Values = Record<string, unknown>
export type Kept = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>
export type Send = <T>(method: 'GET' | 'PATCH', body?: unknown) => Promise<T>

/** The changes made here that have not reached the app yet. */
const UNSAVED = 'veyralabs.prefs.unsaved'

export function prefsSync(kept: () => Kept, send: Send) {
  let saving: Promise<unknown> = Promise.resolve()
  const unsaved = (): Values => {
    try {
      const value: unknown = JSON.parse(kept().getItem(UNSAVED) ?? '{}')
      // Earlier versions only noted that something was unsaved, not what.
      return value && typeof value === 'object' ? (value as Values) : {}
    } catch {
      return {}
    }
  }
  const sendWaiting = async () => {
    const sent = unsaved()
    if (!Object.keys(sent).length) return
    await send('PATCH', sent)
    // What changed again while this was on its way stays for the next turn.
    const left = Object.fromEntries(Object.entries(unsaved()).filter(([k, v]) => v !== sent[k]))
    if (Object.keys(left).length) kept().setItem(UNSAVED, JSON.stringify(left))
    else kept().removeItem(UNSAVED)
  }
  const flush = () => (saving = saving.then(sendWaiting).catch(() => {}))
  /** Saves in the order the changes were made. */
  const save = (patch: Values) => {
    kept().setItem(UNSAVED, JSON.stringify({ ...unsaved(), ...patch }))
    void flush()
  }
  /** What the app has saved, with anything still waiting here on top. Nothing while the app cannot be reached. */
  const pull = async (current: Values): Promise<Values | null> => {
    // An earlier version noted only that something had not reached the app, so everything it held is sent once.
    if (kept().getItem(UNSAVED) === '1') save(current)
    await flush()
    const saved = await send<Values>('GET').catch(() => null)
    if (!saved) return null
    if (!Object.keys(saved).length) { save(current); return null }
    return { ...saved, ...unsaved() }
  }
  return { save, pull, saved: () => saving }
}
