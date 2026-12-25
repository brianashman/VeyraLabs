/** What the windows of a whole desktop share: the icons, and how to reach the desktop from inside a window. */
import { createContext, useContext, useEffect, useRef, type ReactNode, type MouseEvent } from 'react'
import { keepTab } from '../../lib/keepTab'

/** Line drawings of our own, all on one grid and one weight, so the desktop borrows nobody's. */
const paths = {
  ticket: 'M6 3h9l3 3v15H6zM14 3v4h4M9 11h6M9 14h6M9 17h3',
  folder: 'M3 6h6l2 2h10v11H3z',
  files: 'M3 6h6l2 2h10v11H3zM3 11h18',
  file: 'M6 3h9l3 3v15H6zM14 3v4h4',
  text: 'M6 3h9l3 3v15H6zM14 3v4h4M9 11h6M9 14h6M9 17h4',
  table: 'M6 3h9l3 3v15H6zM14 3v4h4M9 11h6v7H9zM9 14.5h6M12 11v7',
  users: 'M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM3 20c0-3.5 2.7-6 6-6s6 2.5 6 6M16 5a3 3 0 0 1 0 6M17 14c2.4.5 4 2.7 4 6',
  services: 'M4 5h16v5H4zM4 14h16v5H4zM7 7.5h.01M7 16.5h.01M11 7.5h6M11 16.5h6',
  log: 'M4 4h16v16H4zM4 9h16M9 9v11M12 13h5M12 16h5',
  network: 'M9 4h6v5H9zM3 15h6v5H3zM15 15h6v5h-6zM12 9v3M6 15v-3h12v3',
  offline: 'M9 4h6v5H9zM3 15h6v5H3zM12 9v3M6 15v-3h6M15 14l6 6M21 14l-6 6',
  shell: 'M3 5h18v14H3zM7 10l3 2.5L7 15M12 15h5',
  tasks: 'M4 4h16v16H4zM7 14l3-4 3 3 4-6',
  web: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18',
  home: 'M4 11l8-7 8 7M6 10v10h12V10',
  settings: 'M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2',
  mail: 'M3 6h18v12H3zM3 7l9 7 9-7',
  sound: 'M4 10h3l5-4v12l-5-4H4zM16 9a4 4 0 0 1 0 6M18.5 7a7 7 0 0 1 0 10',
  search: 'M10.5 17a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13zM15.5 15.5 20 20',
  // The start button: three ridges, after the wallpaper.
  start: 'M3 17l6-9 4 6 3-4 5 7zM3 20h18',
  back: 'M19 12H5M11 6l-6 6 6 6',
  forward: 'M5 12h14M13 6l6 6-6 6',
  up: 'M12 19V5M6 11l6-6 6 6',
  newFolder: 'M3 6h6l2 2h10v11H3zM12 11v5M9.5 13.5h5',
  newFile: 'M6 3h9l3 3v15H6zM12 11v6M9 14h6',
  minimise: 'M6 17h12',
  maximise: 'M5 5h14v14H5z',
  restore: 'M5 9h10v10H5zM9 9V5h10v10h-4',
  close: 'M6 6l12 12M18 6 6 18',
  leave: 'M14 4h6v16h-6M10 8l-4 4 4 4M6 12h10',
  sectors: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 10a2 2 0 1 0 0 4 2 2 0 0 0 0-4zM12 3v4M18.4 18.4l-4-4',
  cable: 'M4 6h9a3 3 0 0 1 0 6H8a3 3 0 0 0 0 6h7M15 15h5v6h-5zM20 17h2M20 19h2',
  size: 'M3 18 8 6l5 12M4.8 14h6.4M14 18l3.5-8 3.5 8M15.3 15h4.4',
  apps: 'M5 5h5v5H5zM14 5h5v5h-5zM5 14h5v5H5zM14 14h5v5h-5z',
  monitor: 'M3 4h18v13H3zM7 13l3-4 3 3 4-5M9 21h6M12 17v4',
  info: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 11v6M12 7.5h.01',
  power: 'M12 3v9M7 6.5a8 8 0 1 0 10 0',
  moon: 'M20 14.5A8.5 8.5 0 1 1 9.5 4a7 7 0 0 0 10.5 10.5z',
}
export type IconName = keyof typeof paths

export const Icon = ({ name }: { name: IconName }) => (
  <svg className="os-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={paths[name]} /></svg>
)

/** What a file is called and drawn as, by its name. */
export const typeOf = (path: string, folder: boolean): [string, IconName] => folder ? ['Folder', 'folder']
  : /\.txt$/i.test(path) ? ['Text document', 'text'] : /\.csv$/i.test(path) ? ['CSV file', 'table'] : /\.docx$/i.test(path) ? ['Word document', 'file'] : ['File', 'file']

export type MenuItem = { label: string; run: () => void; hint?: string; off?: boolean } | 'line'

export type Desk = {
  /** Brings a window up, opening it if need be. */
  open: (id: string) => void
  /** A menu where the pointer is, or by the thing that has the keyboard. */
  menu: (e: MouseEvent, items: MenuItem[]) => void
}
export const DeskContext = createContext<Desk>({ open: () => {}, menu: () => {} })
export const useDesk = () => useContext(DeskContext)

/** A question a window asks before it goes on. It keeps the keyboard until it is answered. */
export function Dialog({ title, children, cancel }: { title: string; children: ReactNode; cancel: () => void }) {
  const box = useRef<HTMLFormElement>(null)
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null
    box.current?.querySelector<HTMLElement>('input, button')?.focus()
    return () => before?.focus()
  }, [])
  return (
    <div className="os-veil" onPointerDown={(e) => { if (e.target === e.currentTarget) e.preventDefault() }}>
      <form ref={box} role="dialog" aria-label={title} tabIndex={-1} data-own-keys className="os-dialog" onSubmit={(e) => e.preventDefault()}
        onKeyDown={(e) => { keepTab(e); if (e.key === 'Escape') { e.stopPropagation(); cancel() } }}>
        <h3>{title}</h3>
        {children}
      </form>
    </div>
  )
}
