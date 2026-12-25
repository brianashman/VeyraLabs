/**
 * What is aimed at changes all the time while the view turns. Held by a page, each change drew the whole page again;
 * held here, only the few things that show it are drawn.
 */
import { useState, useSyncExternalStore, type ReactNode } from 'react'

export type Aim<T> = { get: () => T | undefined; set: (next: T | undefined) => void; listen: (hear: () => void) => () => void }

export function aimStore<T>(): Aim<T> {
  let value: T | undefined
  const heard = new Set<() => void>()
  return {
    get: () => value,
    set: (next) => {
      if (next === value) return
      value = next
      heard.forEach((hear) => hear())
    },
    listen: (hear) => {
      heard.add(hear)
      return () => void heard.delete(hear)
    },
  }
}
export const useAim = <T,>() => useState(() => aimStore<T>())[0]
export const useAimed = <T,>(aim: Aim<T>) => useSyncExternalStore(aim.listen, aim.get)
/** What it shows is all that is drawn again when the aim changes. */
export const Aimed = <T,>({ at, children }: { at: Aim<T>; children: (aimed: T | undefined) => ReactNode }) => children(useAimed(at))
