import { RotateCcw, Square } from 'lucide-react'
import { post, type Attempt } from '../lib/api'
import ConfirmButton from './ConfirmButton'

/** Start an open problem over, or stop it. Both work on simulated and real VM problems. */
export default function SessionControls({ attempt, onChanged, size = 'md' }: { attempt: Attempt; onChanged: (next: Attempt) => void; size?: 'sm' | 'md' }) {
  if (attempt.status !== 'active' && attempt.status !== 'paused') return null
  const vm = attempt.labId && !attempt.boxed ? attempt.environment : null
  const onTheVm = vm && attempt.status === 'active'
  const url = `/api/attempts/${attempt.id}`

  const stop = async () => {
    let next = await post<Attempt>(`${url}/abandon`)
    if (next.needsRestore) {
      try {
        next = await post<Attempt>(`${url}/restore`, { confirmed: true })
      } catch (e) {
        onChanged(next) // stopped, but the VM still needs restoring: show that
        throw e
      }
    }
    onChanged(next)
  }

  return (
    <>
      {!attempt.investigation && <ConfirmButton size={size} title="Start this problem over?" confirm="Start over"
        description={`The machine goes back to how it was when you started, with the fault in place. Everything you changed on it is lost.${vm ? ` ${vm} is reverted to its clean baseline and the fault is set up again. Problems open in containers on it end.` : attempt.boxed ? ' Its container is created again.' : ''}${attempt.savedAt ? ' Your saved copy is kept.' : ''} Your hypothesis and the hints you used stay.`}
        action={async () => onChanged(await post<Attempt>(`${url}/reset`, { confirmed: true }))}>
        <RotateCcw size={14} /> Start over
      </ConfirmButton>}
      <ConfirmButton size={size} variant="danger" title="Stop this problem?" confirm={onTheVm ? 'Stop and clean the VM' : 'Stop'}
        description={`The attempt ends without a score.${onTheVm ? ` ${vm} is reverted to its clean baseline, with no fault on it. Problems open in containers on it end.` : vm ? ' The VM is not touched.' : attempt.boxed ? ' Its container is deleted; the VM is not touched.' : attempt.investigation ? ' Its logs and your answers are discarded.' : ' The simulated server is discarded.'}`}
        action={stop}>
        <Square size={14} /> Stop
      </ConfirmButton>
    </>
  )
}
