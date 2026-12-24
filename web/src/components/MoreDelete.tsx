import { MoreHorizontal } from 'lucide-react'
import DeleteProblem from './DeleteProblem'
import { Menu } from './NavMenu'

/** Delete, kept a step away from the button that starts the thing. */
export default function MoreDelete({ title, action }: { title: string; action: () => Promise<void> }) {
  return (
    <Menu name={`More for ${title}`} label={<MoreHorizontal size={18} aria-hidden />} arrow={false} className="p-2 text-muted hover:text-ink">
      {(close) => <div className="p-1" onClick={close}><DeleteProblem title={title} action={action} /></div>}
    </Menu>
  )
}
