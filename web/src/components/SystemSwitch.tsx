import { currentSystem, systems } from '../lib/systems'
import { Menu, menuRow } from './NavMenu'
import { cn } from './ui'

/** Which operating system the pages beside it are about. */
export default function SystemSwitch() {
  return (
    <Menu name="Operating system" label={<><span className="sr-only">Operating system: </span>{currentSystem.name}</>}
      className="flex h-8 items-center gap-1.5 self-center rounded-[3px] border border-rule px-2.5 text-[0.9rem] font-semibold whitespace-nowrap hover:border-ink">
      {(close) => (
        <ul className="py-1" aria-label="Operating systems">
          {systems.map((s) => (
            <li key={s.id}>
              <button type="button" disabled={!s.ready} aria-current={s.id === currentSystem.id || undefined} onClick={close}
                className={cn(menuRow, s.ready ? 'cursor-pointer hover:bg-sunk' : 'opacity-60', s.id === currentSystem.id ? 'border-accent bg-sunk' : 'border-transparent')}>
                <span className="block font-semibold">{s.name}</span>
                <span className="block text-sm text-muted">{s.note}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </Menu>
  )
}
