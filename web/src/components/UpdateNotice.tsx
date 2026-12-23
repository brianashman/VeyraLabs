import { ShieldAlert } from 'lucide-react'
import { useState } from 'react'
import { chooseUpdates, headline, useUpdates, type NewRelease } from '../lib/updates'
import CopyButton from './CopyButton'
import { Alert, Button, cn } from './ui'

/** Where to get a newer version, and how to tell the file arrived as published. */
export function Release({ release }: { release: NewRelease }) {
  return (
    <>
      <p className="flex flex-wrap items-center gap-x-4">
        {release.download && <a className="underline" href={release.download}>Download {release.file}</a>}
        <a className="underline" href={release.page} target="_blank" rel="noreferrer">Release notes</a>
      </p>
      {release.sha256 && (
        <p className="flex items-center gap-1 text-xs text-muted">
          <span className="min-w-0 break-all">SHA-256: <code>{release.sha256}</code></span>
          <CopyButton text={release.sha256} what="checksum" />
        </p>
      )}
    </>
  )
}

const DISMISSED = 'veyralabs.update.dismissed'

export default function UpdateNotice() {
  const updates = useUpdates()
  const [dismissed, setDismissed] = useState(() => localStorage.getItem(DISMISSED))
  const [failure, setFailure] = useState('')
  if (!updates) return null
  const banner = 'border-b border-line bg-sunk px-5 py-3 text-sm sm:px-8'
  const choose = (automatic: boolean) => chooseUpdates(automatic).catch((e: Error) => setFailure(e.message))

  if (updates.automatic === null) {
    return (
      <section aria-label="Update checks" className={banner}>
        <p><b>Check for new versions automatically?</b> At most once a day, Veyra Labs would ask GitHub whether a newer release exists. It sends nothing about you, and never downloads or installs anything by itself.</p>
        <div className="mt-2 flex flex-wrap gap-2">
          <Button size="sm" onClick={() => void choose(true)}>Check automatically</Button>
          <Button size="sm" variant="ghost" onClick={() => void choose(false)}>No, I will check myself</Button>
        </div>
        <Alert>{failure}</Alert>
      </section>
    )
  }

  const release = updates.newer
  if (!release || dismissed === release.version) return null
  return (
    <section aria-label="Update available" className={banner}>
      <p className={cn('flex items-center gap-2 font-semibold', release.security && 'text-bad')}>
        {release.security && <ShieldAlert size={18} aria-hidden className="shrink-0" />}
        {headline(release)}
      </p>
      <Release release={release} />
      <Button size="sm" variant="ghost" className="mt-1" onClick={() => { localStorage.setItem(DISMISSED, release.version); setDismissed(release.version) }}>Hide this notice</Button>
    </section>
  )
}
