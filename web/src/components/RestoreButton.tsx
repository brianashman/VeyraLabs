import { RotateCcw } from 'lucide-react'
import { post, type Attempt } from '../lib/api'
import ConfirmButton from './ConfirmButton'

/** Reverting a VM discards everything on it since the snapshot, so it always asks first. */
export default function RestoreButton({ attempt, onRestored }: { attempt: Attempt; onRestored: (next: Attempt) => void }) {
  const lost = attempt.status !== 'active' ? ''
    : attempt.savedAt ? ' Changes since your last save are lost; the saved copy stays, so you can resume it.'
    : ' This problem has no saved copy, so it ends here. Cancel and save it first to keep it.'
  return (
    <ConfirmButton variant="danger" title={`Restore ${attempt.environment}?`} confirm="Revert the VM"
      description={`The VM reverts to its baseline snapshot. Everything changed on it since then is lost, and problems open in containers on it end.${lost}`}
      action={async () => onRestored(await post<Attempt>(`/api/attempts/${attempt.id}/restore`, { confirmed: true }))}>
      <RotateCcw size={16} /> Restore VM
    </ConfirmButton>
  )
}
