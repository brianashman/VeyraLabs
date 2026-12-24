import { usePrefs } from '../lib/prefs'

/** Shown where a problem or investigation is started. The app reads the choice as it starts, and it is remembered. */
export function WritingChoice({ label = 'Require a written hypothesis and explanation' }: { label?: string }) {
  const { prefs, set } = usePrefs()
  return (
    <label className="flex gap-3 text-sm">
      <input type="checkbox" checked={prefs.writing !== 'optional'} onChange={(e) => set({ writing: e.target.checked ? 'required' : 'optional' })} />
      <span>{label}</span>
    </label>
  )
}

/** What grading looks at, said once above the steps of an open exercise. */
export function WhatIsChecked({ what }: { what: string }) {
  return (
    <p className="note text-sm [--note:var(--line)]">
      <b>Checked: {what}.</b> What you write does not change the score, and it cannot be evaluated without an AI model.
      Writing it is still recommended: it trains how you think.
    </p>
  )
}
