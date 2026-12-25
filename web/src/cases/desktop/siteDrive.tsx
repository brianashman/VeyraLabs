/** The disk of a server that lives in the site, as Files and the editor use it. */
import type { ReactNode } from 'react'
import { children, create, entry, find, freeName, isFolder, remove, rootOf, ROOT, samePath, transfer, write, type Change } from '../../site/disk'
import type { Site } from '../../site/model'
import type { Drive } from './Files'

export function siteDrive(site: Site, change: (next: Site) => void, permissions: (path: string) => ReactNode): Drive {
  const served = site.devices.server.services?.LanmanServer.state === 'running'
  const shared = (path: string) => Object.values(site.shares).find((s) => s.path && samePath(path, s.path))
  /** Does it, or says why not. */
  const act = async (what: Change) => {
    if ('error' in what) return what.error
    change(what.site)
  }
  return {
    root: rootOf(ROOT),
    find: (path) => find(site, 'server', path),
    entry: (path) => {
      const e = entry(site, 'server', path)
      if (!e) return
      if (!isFolder(e)) return { dir: false, size: e.text.length }
      return { dir: true, size: 0, type: shared(path) ? (served ? 'Shared folder' : 'Folder, share not served') : undefined }
    },
    children: (folder) => children(site, 'server', folder),
    freeName: (folder, name, tag) => freeName(site, 'server', folder, name, tag),
    create: (path, dir) => act(create(site, 'server', path, dir ? { dir: true } : { text: '' })),
    remove: (path) => act(remove(site, 'server', path)),
    transfer: (from, to, move) => act(transfer(site, 'server', from, to, move)),
    read: async (path) => {
      const e = entry(site, 'server', path)
      return e && !isFolder(e) ? { text: e.text } : { error: 'This file is no longer on the disk. Save to make it again.', missing: !e }
    },
    write: (path, text) => act(write(site, 'server', path, text)),
    properties: (path) => {
      const share = shared(path)
      return share && <><dl className="os-facts"><dt>Shared as</dt><dd>\\server\{share.name}</dd></dl>{permissions(path)}</>
    },
  }
}
