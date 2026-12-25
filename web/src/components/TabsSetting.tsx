import { useEffect, useRef } from 'react'
import { sections, tabOrder, tabSetting, type TabId } from '../lib/menus'
import { defaults, usePrefs } from '../lib/prefs'
import { Button } from './ui'

/** Which main tabs show, and in what order. A hidden page still opens from a link or the search. */
export default function TabsSetting() {
  const { prefs, set } = usePrefs()
  const order = tabOrder(prefs.tabOrder)
  const list = useRef<HTMLOListElement>(null)
  // The button just pressed keeps the keyboard, though its row has moved.
  const pressed = useRef('')
  useEffect(() => {
    if (pressed.current) list.current?.querySelector<HTMLButtonElement>(`[data-move="${pressed.current}"]`)?.focus()
    pressed.current = ''
  }, [prefs.tabOrder])

  const move = (id: TabId, by: -1 | 1) => {
    const next = [...order]
    const at = next.indexOf(id)
    if (!next[at + by]) return
    ;[next[at], next[at + by]] = [next[at + by], next[at]]
    pressed.current = `${id}${by}`
    set({ tabOrder: next.join(' ') })
  }
  const usual = prefs.tabOrder === defaults.tabOrder && order.every((id) => prefs[tabSetting(id)])

  return (
    <div className="max-w-sm space-y-3">
      <p className="text-sm text-muted">Untick a tab to hide it. Its pages still open from links and the search, and nothing you have done is lost. Settings always shows, last.</p>
      <ol ref={list} className="divide-y divide-line border-y border-line">
        {order.map((id, at) => {
          const name = sections.find((s) => 'tab' in s && s.tab === id)!.label
          return (
            <li key={id} className="flex items-center gap-2 py-1.5">
              <label className="flex flex-1 cursor-pointer items-center gap-3 font-semibold">
                <input type="checkbox" checked={prefs[tabSetting(id)]} onChange={(e) => set({ [tabSetting(id)]: e.target.checked })} />
                {name}
              </label>
              {([[-1, 'Up', at === 0], [1, 'Down', at === order.length - 1]] as const).map(([by, word, end]) => (
                <Button key={word} size="sm" variant="ghost" data-move={`${id}${by}`} aria-label={`Move ${name} ${word.toLowerCase()}`}
                  aria-disabled={end} className={end ? 'opacity-40' : ''} onClick={() => move(id, by)}>{word}</Button>
              ))}
            </li>
          )
        })}
      </ol>
      <Button size="sm" variant="secondary" disabled={usual}
        onClick={() => set({ ...Object.fromEntries(order.map((id) => [tabSetting(id), true])), tabOrder: defaults.tabOrder })}>Restore the usual tabs</Button>
    </div>
  )
}
