/** The file manager of a simulated server. What it shows and does is the server's disk, as its command line sees it too. */
import { useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { full, join, nameOf, parent, samePath, separator } from '../../site/disk'
import { Dialog, Icon, typeOf, useDesk, type IconName, type MenuItem } from '../../screens/os/kit'

/** A place in the list at the side: what it is called, where it is, and its icon. */
export type Place = [string, string, IconName]
const sizeOf = (length: number) => length < 1024 ? `${length} B` : `${(length / 1024).toFixed(1)} KB`

/**
 * The disk Files and the editor work on, wherever it lives. It is read at once and changed in its own time; a string
 * that comes back from a change is why it failed, to be shown. Paths are C:\… or /…, as site/disk.ts reads them.
 */
export type Drive = {
  root: string
  /** The path as the disk spells it, or nothing when there is nothing there. */
  find: (path: string) => string | undefined
  /** `type` is what to call it where its name does not say. */
  entry: (path: string) => { dir: boolean; size: number; type?: string; link?: boolean } | undefined
  /** What a folder holds, as full paths, folders first. */
  children: (folder: string) => string[]
  freeName: (folder: string, name: string, tag?: string) => string
  create: (path: string, dir: boolean) => Promise<string | undefined>
  remove: (path: string) => Promise<string | undefined>
  transfer: (from: string, to: string, move: boolean) => Promise<string | undefined>
  /** `missing` means there is no such file, so saving may make it. Any other error leaves what is there alone. */
  read: (path: string) => Promise<{ text: string } | { error: string; missing?: boolean }>
  write: (path: string, text: string) => Promise<string | undefined>
  /** More columns, after the size. */
  columns?: [string, (path: string) => string][]
  /** Shown under the facts in Properties, and more of a file's menu. */
  properties?: (path: string) => ReactNode
  menu?: (path: string) => MenuItem[]
}

type Ask = { kind: 'delete'; path: string } | { kind: 'note'; title: string; text: string } | { kind: 'properties'; path: string }
/** What has been cut or copied, waiting to be pasted. */
type Held = { path: string; cut: boolean }

export function Files({ drive, at, go, open, places }: {
  drive: Drive
  places: Place[]
  /** The folder shown, and how to show another. It is kept outside, so PowerShell and search can ask for one. */
  at: string; go: (path: string) => void
  /** Opens a file in the program for it. */
  open: (path: string) => void
}) {
  const { menu, open: program } = useDesk()
  const [trail, setTrail] = useState<{ back: string[]; on: string[] }>({ back: [], on: [] })
  const [selected, setSelected] = useState('')
  const [renaming, setRenaming] = useState<{ path: string; name: string }>()
  const [typed, setTyped] = useState<string>()
  const [held, setHeld] = useState<Held>()
  const [ask, setAsk] = useState<Ask>()
  const rows = useRef<HTMLDivElement>(null)
  const root = drive.root
  const here = drive.find(at)
  const list = here === undefined ? [] : drive.children(here)
  const chosen = list.find((p) => p === selected)
  const isDir = (path: string) => !!drive.entry(path)?.dir

  const show = (path: string) => {
    if (path === at) return
    setTrail({ back: [...trail.back, at], on: [] }); setSelected(''); setTyped(undefined); go(path)
  }
  const back = () => { const to = trail.back.at(-1); if (to) { setTrail({ back: trail.back.slice(0, -1), on: [at, ...trail.on] }); setSelected(at); go(to) } }
  const forward = () => { const [to, ...rest] = trail.on; if (to) { setTrail({ back: [...trail.back, at], on: rest }); go(to) } }
  const up = () => { if (at !== root) { show(parent(at)); setSelected(at) } }

  /** Waits for it, then says why not or carries on. */
  const act = async (what: Promise<string | undefined>, then?: () => void) => {
    const error = await what
    if (error) setAsk({ kind: 'note', title: 'That did not work', text: error })
    else then?.()
  }
  const enter = (path: string) => {
    if (isDir(path)) return show(path)
    if (/\.docx$/i.test(path)) return setAsk({ kind: 'note', title: nameOf(path), text: 'No program on this server can open Word documents.' })
    open(path)
    program('editor')
  }
  const startRename = (path: string) => setRenaming({ path, name: nameOf(path) })
  const make = (folder: boolean) => {
    const path = join(at, drive.freeName(at, folder ? 'New folder' : 'New text document.txt', ' '))
    void act(drive.create(path, folder), () => { setSelected(path); startRename(path) })
  }
  const paste = () => {
    if (!held) return
    const same = samePath(parent(held.path), at)
    if (held.cut && same) return setHeld(undefined)
    const to = join(at, held.cut ? nameOf(held.path) : drive.freeName(at, nameOf(held.path)))
    void act(drive.transfer(held.path, to, held.cut), () => { setSelected(to); if (held.cut) setHeld(undefined) })
  }
  const rename = () => {
    if (!renaming) return
    const { path, name } = renaming
    setRenaming(undefined)
    if (!name.trim() || name === nameOf(path)) return
    const to = join(parent(path), name.trim())
    void act(drive.transfer(path, to, true), () => setSelected(to))
  }
  const itemMenu = (path: string): MenuItem[] => [
    { label: 'Open', hint: 'Enter', run: () => enter(path) },
    'line',
    { label: 'Cut', hint: 'Ctrl+X', run: () => setHeld({ path, cut: true }) },
    { label: 'Copy', hint: 'Ctrl+C', run: () => setHeld({ path, cut: false }) },
    { label: 'Rename', hint: 'F2', run: () => startRename(path) },
    { label: 'Delete', hint: 'Del', run: () => setAsk({ kind: 'delete', path }) },
    'line',
    ...(drive.menu?.(path) ?? []),
    { label: 'Properties', run: () => setAsk({ kind: 'properties', path }) },
  ]
  const folderMenu = (): MenuItem[] => [
    { label: 'New folder', run: () => make(true) },
    { label: 'New text document', run: () => make(false) },
    { label: 'Paste', hint: 'Ctrl+V', run: paste, off: !held },
    'line',
    { label: 'Properties', run: () => setAsk({ kind: 'properties', path: at }) },
  ]

  const keys = (e: KeyboardEvent<HTMLElement>) => {
    // A dialog's own boxes and lists keep their keys.
    if ((e.target as HTMLElement).closest('input, [role="dialog"]')) return
    const i = chosen ? list.indexOf(chosen) : -1, ctrl = e.ctrlKey || e.metaKey, letter = e.key.toLowerCase()
    const pick = (n: number) => {
      const next = list[Math.max(0, Math.min(list.length - 1, n))]
      if (!next) return
      setSelected(next)
      e.currentTarget.querySelector<HTMLElement>(`[data-path="${CSS.escape(next)}"]`)?.focus()
    }
    if (e.key === 'ArrowDown') pick(i + 1)
    else if (e.key === 'ArrowUp') pick(i < 0 ? 0 : i - 1)
    else if (e.key === 'Home') pick(0)
    else if (e.key === 'End') pick(list.length - 1)
    else if (e.key === 'Enter' && chosen && (e.target as HTMLElement).dataset.path) enter(chosen)
    else if (e.key === 'Backspace') up()
    else if (e.altKey && e.key === 'ArrowLeft') back()
    else if (e.altKey && e.key === 'ArrowRight') forward()
    else if (e.key === 'F2' && chosen) startRename(chosen)
    else if (e.key === 'Delete' && chosen) setAsk({ kind: 'delete', path: chosen })
    else if (ctrl && letter === 'c' && chosen) setHeld({ path: chosen, cut: false })
    else if (ctrl && letter === 'x' && chosen) setHeld({ path: chosen, cut: true })
    else if (ctrl && letter === 'v') paste()
    else return
    e.preventDefault()
  }
  const tool = (icon: IconName, label: string, run: () => void, off?: boolean) => (
    <button type="button" className="os-tool" aria-label={label} title={label} disabled={off} onClick={run}><Icon name={icon} /></button>
  )

  return (
    <div className="os-files" onKeyDown={keys}>
      <div className="os-toolbar">
        {tool('back', 'Back', back, !trail.back.length)}
        {tool('forward', 'Forward', forward, !trail.on.length)}
        {tool('up', 'Up one folder', up, at === root)}
        {typed === undefined ? (
          <div className="os-path">
            {[root, ...at.slice(root.length).split(separator(at)).filter(Boolean)].map((part, i, all) => (
              <button key={i} type="button" onClick={() => show(all.slice(1, i + 1).reduce(join, root))}>{i ? part : part.replace(/\\$/, '')}</button>
            ))}
            <button type="button" className="os-path-edit" aria-label="Type a path" title="Type a path" onClick={() => setTyped(at)} />
          </div>
        ) : (
          <input className="os-path" aria-label="Path" autoFocus data-own-keys spellCheck={false} value={typed} onChange={(e) => setTyped(e.target.value)} onBlur={() => setTyped(undefined)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') { e.stopPropagation(); setTyped(undefined) }
              if (e.key !== 'Enter') return
              const to = drive.find(full(typed, at))
              if (to !== undefined) { setTyped(undefined); enter(to) } else setAsk({ kind: 'note', title: 'Not found', text: `Can’t find '${typed}'. Check the spelling and try again.` })
            }} />
        )}
        {tool('newFolder', 'New folder', () => make(true))}
        {tool('newFile', 'New text document', () => make(false))}
      </div>
      <div className="os-split">
        <ul className="os-places" aria-label="Places">
          {places.map(([label, path, icon]) => <li key={path}><button type="button" aria-current={samePath(at, path)} onClick={() => show(path)}><Icon name={icon} />{label}</button></li>)}
        </ul>
        <div ref={rows} className="os-rows" tabIndex={list.length ? -1 : 0} aria-label={`Inside ${at}`}
          onContextMenu={(e) => { setSelected(''); menu(e, folderMenu()) }} onPointerDown={(e) => { if (!(e.target as HTMLElement).closest('tr')) setSelected('') }}>
          <table>
            <thead><tr><th scope="col">Name</th><th scope="col">Type</th><th scope="col">Size</th>{drive.columns?.map(([title]) => <th key={title} scope="col">{title}</th>)}</tr></thead>
            <tbody>
              {list.map((path, i) => {
                const e = drive.entry(path), folder = !!e?.dir, [type, icon] = typeOf(path, folder), name = nameOf(path)
                return (
                  <tr key={path} aria-selected={path === chosen} className={held?.cut && held.path === path ? 'os-cut' : undefined}
                    onClick={() => setSelected(path)} onDoubleClick={() => enter(path)} onContextMenu={(event) => { setSelected(path); menu(event, itemMenu(path)) }}>
                    <td>
                      {renaming?.path === path ? (
                        <input aria-label="New name" autoFocus data-own-keys spellCheck={false} value={renaming.name} onChange={(event) => setRenaming({ path, name: event.target.value })}
                          onFocus={(event) => event.target.setSelectionRange(0, !folder && name.lastIndexOf('.') > 0 ? name.lastIndexOf('.') : name.length)} onBlur={(event) => { if (!event.currentTarget.dataset.dropped) rename() }}
                          // Leaving the box keeps the name, and Escape marks it first so that leaving does not.
                          onKeyDown={(event) => { if (event.key === 'Enter') event.currentTarget.blur(); if (event.key === 'Escape') { event.stopPropagation(); event.currentTarget.dataset.dropped = 'yes'; setRenaming(undefined) } }} />
                      ) : (
                        <button type="button" data-path={path} tabIndex={path === (chosen ?? list[0]) || (!chosen && !i) ? 0 : -1} onFocus={() => setSelected(path)}>
                          <span className={folder ? 'os-kind-folder' : 'os-kind-file'}><Icon name={icon} /></span>{name}
                        </button>
                      )}
                    </td>
                    <td>{e?.type ?? type}</td>
                    <td>{folder ? '' : sizeOf(e?.size ?? 0)}</td>
                    {drive.columns?.map(([title, value]) => <td key={title}>{value(path)}</td>)}
                  </tr>
                )
              })}
            </tbody>
          </table>
          {here === undefined && <p>This folder is no longer there.</p>}
          {here !== undefined && !list.length && <p>This folder is empty.</p>}
        </div>
      </div>
      <p className="os-status" role="status">{list.length} {list.length === 1 ? 'item' : 'items'}{chosen ? ` · ${nameOf(chosen)} selected` : ''}{held ? ` · ${nameOf(held.path)} ready to ${held.cut ? 'move' : 'copy'}` : ''}</p>
      {ask?.kind === 'note' && (
        <Dialog title={ask.title} cancel={() => setAsk(undefined)}>
          <p>{ask.text}</p>
          <footer><button type="submit" onClick={() => setAsk(undefined)}>OK</button></footer>
        </Dialog>
      )}
      {ask?.kind === 'delete' && (
        <Dialog title={`Delete ${nameOf(ask.path)}?`} cancel={() => setAsk(undefined)}>
          <p>{drive.entry(ask.path)?.link ? 'Only the link will be deleted. What it points to stays.' : isDir(ask.path) ? 'The folder and everything in it will be deleted for good.' : 'The file will be deleted for good.'} This cannot be undone.</p>
          <footer>
            <button type="button" onClick={() => setAsk(undefined)}>Cancel</button>
            <button type="submit" className="os-primary" onClick={() => { const { path } = ask; setAsk(undefined)
              // The row that had the keyboard is gone, so the list takes it.
              void act(drive.remove(path), () => requestAnimationFrame(() => rows.current?.focus())) }}>Delete</button>
          </footer>
        </Dialog>
      )}
      {ask?.kind === 'properties' && (
        <Dialog title={`${nameOf(ask.path)} properties`} cancel={() => setAsk(undefined)}>
          <dl className="os-facts">
            <dt>Type</dt><dd>{drive.entry(ask.path)?.type ?? typeOf(ask.path, isDir(ask.path))[0]}</dd>
            <dt>Location</dt><dd>{parent(ask.path)}</dd>
          </dl>
          {drive.properties?.(ask.path)}
          <footer><button type="submit" onClick={() => setAsk(undefined)}>Close</button></footer>
        </Dialog>
      )}
    </div>
  )
}
