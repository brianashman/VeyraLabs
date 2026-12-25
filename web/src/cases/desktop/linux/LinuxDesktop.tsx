/** A simulated Linux server's desktop, over its attempt: the same machine as the terminal beside it. */
import { useLayoutEffect, useRef } from 'react'
import Shell from '../../../screens/os/Shell'
import { linuxDesktopLook } from '../../../screens/os/linux/look'
import { linuxApps } from './apps'
import { useMachine } from './machine'

export default function LinuxDesktop({ attempt, restarts = 0, close }: { attempt: string; restarts?: number; close: () => void }) {
  const { machine, problem } = useMachine(attempt)
  const box = useRef<HTMLDialogElement>(null)
  // A modal dialog keeps the keyboard on the desktop and the page behind out of reach. It is shown before the desktop
  // measures itself, or the first window has no width to go by.
  useLayoutEffect(() => box.current?.showModal(), [])
  const down = machine?.units.filter((u) => u.active === 'failed').length
  return (
    <dialog ref={box} aria-label="Desktop" className="m-0 h-dvh max-h-none w-screen max-w-none border-0 bg-transparent p-0"
      onCancel={(e) => { e.preventDefault(); close() }}
      // Menus and pop-ups stop their own Escape before it gets here. What has the keyboard to itself gives it back first.
      onKeyDownCapture={(e) => { if (e.key === 'Escape') e.preventDefault() }}
      onKeyDown={(e) => {
        if (e.key !== 'Escape') return
        if ((e.target as HTMLElement).closest('[data-own-keys]')) box.current!.querySelector<HTMLElement>('.os')!.focus()
        else close()
      }}>
      <Shell desk={`linux:${attempt}`} name={machine?.name ?? 'veyra-sim'} note={down ? `${down} failed ${down === 1 ? 'service' : 'services'}` : machine?.system ?? ''}
        apps={linuxApps(attempt, restarts)} first="shell" close={close} {...linuxDesktopLook} network={{ fault: problem && 'Veyra Labs is not answering', open: 'settings' }} />
    </dialog>
  )
}
