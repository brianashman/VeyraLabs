/** A screen's state, reachable by ".\vl drive" while developing; nothing of this is in a release build.
 *  `set` takes a function of the state before, and `rules` loads the pure functions that change it. */
export type Hook<S> = { get: () => S; set: (next: (was: S) => S) => void; rules?: () => Promise<unknown> }

export function dev<S>(name: string, hook: Hook<S>) {
  if (!import.meta.env.DEV) return
  const at = window as unknown as { __dev?: Record<string, unknown> }
  ;(at.__dev ??= {})[name] = hook
}
