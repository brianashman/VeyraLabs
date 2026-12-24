import { lazy, useState, type ComponentProps, type ComponentType } from 'react'

const waiting: (() => Promise<unknown>)[] = []
let started = false
const ahead = (fetch: () => Promise<unknown>) => void fetch().catch(() => {})

/**
 * A component in its own file that is fetched ahead once the app is up. After that it is drawn at once:
 * React's own lazy() shows the loading line on a first visit even when the code is already here, and
 * then holds it for about 300 ms.
 */
export function preloaded<T extends ComponentType<any>>(load: () => Promise<{ default: T }>) {
  let ready: T | undefined
  const fetch = () => load().then((module) => { ready = module.default; return module })
  const Later = lazy(fetch)
  // One declared by a page that was itself fetched ahead arrives after the others have gone.
  if (started) ahead(fetch)
  else waiting.push(fetch)
  return function Preloaded(props: ComponentProps<T>) {
    // Chosen once, so a page is not rebuilt when its code arrives.
    const [Chosen] = useState<ComponentType<any>>(() => ready ?? Later)
    return <Chosen {...props} />
  }
}

/** Fetches them all in the background. The files come from this computer, so it costs next to nothing. */
export function preloadAll() {
  const start = () => { started = true; waiting.splice(0).forEach(ahead) }
  if ('requestIdleCallback' in window) requestIdleCallback(start, { timeout: 2000 })
  else setTimeout(start, 200)
}
