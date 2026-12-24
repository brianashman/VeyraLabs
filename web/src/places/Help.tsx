import { useState } from 'react'
import { usePrefs } from '../lib/prefs'
import { wordsIn } from './words'

/** What the job's terms mean, closed until asked for. */
export function Words({ text }: { text: string }) {
  const words = wordsIn(text)
  if (!words.length) return null
  return (
    <details className="text-sm">
      <summary className="cursor-pointer">What do these words mean?</summary>
      <dl className="mt-2 flex flex-col gap-1">{words.map((w) => <div key={w.term}><dt className="inline font-semibold">{w.term}. </dt><dd className="inline">{w.means}</dd></div>)}</dl>
    </details>
  )
}

/** Hints one at a time and the job's terms, for the sheets of places without a work phone. */
export function Help({ hints, text }: { hints: string[]; text: string }) {
  const [given, setGiven] = useState(0)
  const offered = usePrefs().prefs.placeHints === false ? [] : hints
  return (
    <div className="flex flex-col gap-2">
      {given > 0 && <ol aria-label="Hints" className="flex flex-col gap-2 text-sm">{offered.slice(0, given).map((h, i) => <li key={h} className="border-l-2 border-accent pl-2"><strong>Hint {i + 1}.</strong> {h}</li>)}</ol>}
      {given < offered.length && <button type="button" onClick={() => setGiven(given + 1)} className="link cursor-pointer self-start text-sm">Stuck? Hint {given + 1} of {offered.length}. Hints cost nothing here.</button>}
      <Words text={text + ' ' + offered.slice(0, given).join(' ')} />
    </div>
  )
}
