import { post, when, type Attempt } from '../lib/api'
import ConfirmButton from './ConfirmButton'

/** Save, resume and discard a problem that uses a whole VM. Containers and simulated problems save themselves and show none of this. */
export default function SaveControls({ attempt, onChanged, size = 'md' }: { attempt: Attempt; onChanged: (next: Attempt) => void; size?: 'sm' | 'md' }) {
  if (!attempt.labId || attempt.boxed) return null
  const call = (path: string) => async () => onChanged(await post<Attempt>(`/api/attempts/${attempt.id}/${path}`, { confirmed: true }))
  const open = attempt.status === 'active' || attempt.status === 'paused'
  return (
    <>
      {attempt.status === 'active' && (
        <ConfirmButton size={size} title="Save this problem?" confirm="Save"
          description={`Veyra Labs shuts ${attempt.environment} down, snapshots its disk and starts it again. Files and the practice service are kept; anything else still running in the VM stops.${attempt.savedAt ? ' The earlier save of this problem is replaced.' : ''}`}
          action={call('save')}>
          Save progress
        </ConfirmButton>
      )}
      {open && attempt.savedAt && (
        <ConfirmButton size={size} variant={attempt.status === 'paused' ? 'primary' : 'ghost'} confirm="Load it"
          title={attempt.status === 'paused' ? 'Resume this problem?' : 'Go back to your last save?'}
          description={`${attempt.environment} reverts to the copy saved ${when(attempt.savedAt)}. Anything on the VM that is not saved is lost.`}
          action={call('resume')}>
          {attempt.status === 'paused' ? 'Resume' : 'Back to last save'}
        </ConfirmButton>
      )}
      {!open && attempt.savedAt && (
        <ConfirmButton size={size} variant="ghost" confirm="Delete it" title="Delete the saved copy?"
          description="This removes the VM snapshot for this problem and frees its disk space. It cannot be undone."
          action={call('delete-save')}>
          Delete saved copy
        </ConfirmButton>
      )}
    </>
  )
}
