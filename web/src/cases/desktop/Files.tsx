/** The file manager of the clinic's server. What it shows and does is the server's disk, as PowerShell sees it too. */
import { useState, type KeyboardEvent } from 'react'
import { children, create, entry, find, freeName, full, isFolder, join, nameOf, parent, remove, ROOT, transfer, type Change } from '../../site/disk'
import type { Site } from '../../site/model'
import { Dialog, Icon, typeOf, useDesk, type IconName, type MenuItem } from '../../screens/os/kit'

const PLACES: [string, string, IconName][] = [
  ['This server (C:)', ROOT, 'services'],
  ['Desktop', 'C:\\Users\\practiceadmin\\Desktop', 'folder'],
  ['Documents', 'C:\\Users\\practiceadmin\\Documents', 'folder'],
  ['Shares', 'C:\\Shares', 'folder'],
]
const sizeOf = (length: number) => length < 1024 ? `${length} B` : `${(length / 1024).toFixed(1)} KB`

type Ask = { kind: 'delete'; path: string } | { kind: 'note'; title: string; text: string } | { kind: 'properties'; path: string }
/** What has been cut or copied, waiting to be pasted. */
type Held = { path: string; cut: boolean }

export function Files({ site, change, at, go, open, permissions }: {
  site: Site; change: (next: Site) => void
  /** The folder shown, and how to show another. It is kept outside, so PowerShell and search can ask for one. */
  at: string; go: (path: string) => void
  /** Opens a file in the program for it. */
  open: (path: string) => void
  /** The permissions of a shared folder, where it has any. */
  permissions: (path: string) => React.ReactNode
}) {
  const { menu, open: program } = useDesk()
  const [trail, setTrail] = useState<{ back: string[]; on: string[] }>({ back: [], on: [] })
  const [selected, setSelected] = useState('')
  const [renaming, setRenaming] = useState<{ path: string; name: string }>()
  const [typed, setTyped] = useState<string>()
  const [held, setHeld] = useState<Held>()
  const [ask, setAsk] = useState<Ask>()
  const here = find(site, 'server', at)
  const list = here === undefined ? [] : children(site, 'server', here)
  const chosen = list.find((p) => p === selected)
  const served = site.devices.server.services?.LanmanServer.state === 'running'
  const shared = (path: string) => Object.values(site.shares).find((s) => s.path?.toLowerCase() === path.toLowerCase())

  const show = (path: string) => {
    if (path === at) return
    setTrail({ back: [...trail.back, at], on: [] }); setSelected(''); setTyped(undefined); go(path)
  }
  const back = () => { const to = trail.back.at(-1); if (to) { setTrail({ back: trail.back.slice(0, -1), on: [at, ...trail.on] }); setSelected(at); go(to) } }
  const forward = () => { const [to, ...rest] = trail.on; if (to) { setTrail({ back: [...trail.back, at], on: rest }); go(to) } }
  const up = () => { if (at !== ROOT) { show(parent(at)); setSelected(at) } }

  /** Does it, or says why not. */
  const act = (what: Change, then?: () => void) => {
    if ('error' in what) return setAsk({ kind: 'note', title: 'That did not work', text: what.error })
    change(what.site)
    then?.()
  }
  const enter = (path: string) => {
    if (isFolder(entry(site, 'server', path))) return show(path)
    if (/\.docx$/i.test(path)) return setAsk({ kind: 'note', title: nameOf(path), text: 'No program on this server can open Word documents.' })
    open(path)
    program('editor')
  }
  const make = (folder: boolean) => {
    const name = freeName(site, 'server', at, folder ? 'New folder' : 'New text document.txt', ' ')
    const path = join(at, name)
    act(create(site, 'server', path, folder ? { dir: true } : { text: '' }), () => { setSelected(path); setRenaming({ path, name }) })
  }
  const paste = () => {
    if (!held) return
    const same = parent(held.path).toLowerCase() === at.toLowerCase()
    if (held.cut && same) return setHeld(undefined)
    const to = join(at, held.cut ? nameOf(held.path) : freeName(site, 'server', at, nameOf(held.path)))
    act(transfer(site, 'server', held.path, to, held.cut), () => { setSelected(to); if (held.cut) setHeld(undefined) })
  }
  const rename = () => {
    if (!renaming) return
    const { path, name } = renaming
    setRenaming(undefined)
    if (!name.trim() || name === nameOf(path)) return
    const to = join(parent(path), name.trim())
    act(transfer(site, 'server', path, to, true), () => setSelected(to))
  }
  const itemMenu = (path: string): MenuItem[] => [
    { label: 'Open', hint: 'Enter', run: () => enter(path) },
    'line',
    { label: 'Cut', hint: 'Ctrl+X', run: () => setHeld({ path, cut: true }) },
    { label: 'Copy', hint: 'Ctrl+C', run: () => setHeld({ path, cut: false }) },
    { label: 'Rename', hint: 'F2', run: () => setRenaming({ path, name: nameOf(path) }) },
    { label: 'Delete', hint: 'Del', run: () => setAsk({ kind: 'delete', path }) },
    'line',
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
    if ((e.target as HTMLElement).tagName === 'INPUT') return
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
    else if (e.key === 'F2' && chosen) setRenaming({ path: chosen, name: nameOf(chosen) })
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
        {tool('up', 'Up one folder', up, at === ROOT)}
        {typed === undefined ? (
          <div className="os-path">
            {at.split('\\').filter(Boolean).map((part, i, all) => (
              <button key={i} type="button" onClick={() => show(i ? all.slice(0, i + 1).join('\\') : ROOT)}>{part}</button>
            ))}
            <button type="button" className="os-path-edit" aria-label="Type a path" title="Type a path" onClick={() => setTyped(at)} />
          </div>
        ) : (
          <input className="os-path" aria-label="Path" autoFocus data-own-keys spellCheck={false} value={typed} onChange={(e) => setTyped(e.target.value)} onBlur={() => setTyped(undefined)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') { e.stopPropagation(); setTyped(undefined) }
              if (e.key !== 'Enter') return
              const to = find(site, 'server', full(typed, at))
              if (to !== undefined) { setTyped(undefined); enter(to) } else setAsk({ kind: 'note', title: 'Not found', text: `Windows can’t find '${typed}'. Check the spelling and try again.` })
            }} />
        )}
        {tool('newFolder', 'New folder', () => make(true))}
        {tool('newFile', 'New text document', () => make(false))}
      </div>
      <div className="os-split">
        <ul className="os-places" aria-label="Places">
          {PLACES.map(([label, path, icon]) => <li key={path}><button type="button" aria-current={at.toLowerCase() === path.toLowerCase()} onClick={() => show(path)}><Icon name={icon} />{label}</button></li>)}
        </ul>
        <div className="os-rows" tabIndex={list.length ? -1 : 0} aria-label={`Inside ${at}`}
          onContextMenu={(e) => { setSelected(''); menu(e, folderMenu()) }} onPointerDown={(e) => { if (!(e.target as HTMLElement).closest('tr')) setSelected('') }}>
          <table>
            <thead><tr><th scope="col">Name</th><th scope="col">Type</th><th scope="col">Size</th></tr></thead>
            <tbody>
              {list.map((path, i) => {
                const e = entry(site, 'server', path)!, folder = isFolder(e), [type, icon] = typeOf(path, folder), name = nameOf(path), share = shared(path)
                return (
                  <tr key={path} aria-selected={path === chosen} className={held?.cut && held.path === path ? 'os-cut' : undefined}
                    onClick={() => setSelected(path)} onDoubleClick={() => enter(path)} onContextMenu={(event) => { setSelected(path); menu(event, itemMenu(path)) }}>
                    <td>
                      {renaming?.path === path ? (
                        <input aria-label="New name" autoFocus data-own-keys spellCheck={false} value={renaming.name} onChange={(event) => setRenaming({ path, name: event.target.value })}
                          onFocus={(event) => event.target.setSelectionRange(0, !folder && name.lastIndexOf('.') > 0 ? name.lastIndexOf('.') : name.length)} onBlur={rename}
                          onKeyDown={(event) => { if (event.key === 'Enter') rename(); if (event.key === 'Escape') { event.stopPropagation(); setRenaming(undefined) } }} />
                      ) : (
                        <button type="button" data-path={path} tabIndex={path === (chosen ?? list[0]) || (!chosen && !i) ? 0 : -1} onFocus={() => setSelected(path)}>
                          <span className={folder ? 'os-kind-folder' : 'os-kind-file'}><Icon name={icon} /></span>{name}
                        </button>
                      )}
                    </td>
                    <td>{share ? (served ? 'Shared folder' : 'Folder, share not served') : type}</td>
                    <td>{folder ? '' : sizeOf(e.text.length)}</td>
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
          <p>{isFolder(entry(site, 'server', ask.path)) ? 'The folder and everything in it will be deleted for good.' : 'The file will be deleted for good.'} This server has no Recycle Bin.</p>
          <footer>
            <button type="button" onClick={() => setAsk(undefined)}>Cancel</button>
            <button type="submit" className="os-primary" onClick={() => { const { path } = ask; setAsk(undefined); act(remove(site, 'server', path)) }}>Delete</button>
          </footer>
        </Dialog>
      )}
      {ask?.kind === 'properties' && (
        <Dialog title={`${nameOf(ask.path)} properties`} cancel={() => setAsk(undefined)}>
          <dl className="os-facts">
            <dt>Type</dt><dd>{typeOf(ask.path, isFolder(entry(site, 'server', ask.path)))[0]}</dd>
            <dt>Location</dt><dd>{ask.path === ROOT ? ROOT : parent(ask.path)}</dd>
            {shared(ask.path) && <><dt>Shared as</dt><dd>\\server\{shared(ask.path)!.name}</dd></>}
          </dl>
          {permissions(ask.path)}
          <footer><button type="submit" onClick={() => setAsk(undefined)}>Close</button></footer>
        </Dialog>
      )}
    </div>
  )
}
