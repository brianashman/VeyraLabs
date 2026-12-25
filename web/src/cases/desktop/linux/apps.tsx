/** The programs on a Linux server's desktop. Each one is its own file; they all work on the attempt's own machine. */
import { games } from '../../../games/apps'
import { sharedApps } from '../../../screens/os/apps'
import type { App } from '../../../screens/os/Shell'
import { EditorProgram, FilesProgram } from './FilePrograms'
import { Logs } from './Logs'
import { Monitor } from './Monitor'
import { Services } from './Services'
import { Settings } from './Settings'
import { Terminals } from './Terminals'

export function linuxApps(attempt: string, restarts: number): App[] {
  const kept = `${attempt}#${restarts}`
  return [
    { id: 'shell', title: 'Terminal', icon: 'shell', size: [720, 460], dark: true, wide: true, body: <Terminals attempt={attempt} /> },
    { id: 'files', title: 'Files', icon: 'files', size: [880, 500], body: <FilesProgram attempt={attempt} kept={kept} /> },
    { id: 'editor', title: 'Text editor', icon: 'text', size: [640, 460], body: <EditorProgram attempt={attempt} kept={kept} /> },
    { id: 'monitor', title: 'System monitor', icon: 'monitor', size: [680, 480], body: <Monitor attempt={attempt} /> },
    { id: 'services', title: 'Services', icon: 'services', size: [760, 500], body: <Services attempt={attempt} /> },
    { id: 'logs', title: 'Logs', icon: 'log', size: [780, 480], body: <Logs attempt={attempt} /> },
    { id: 'settings', title: 'Settings', icon: 'settings', size: [620, 480], body: <Settings attempt={attempt} /> },
    ...sharedApps(`linux:${attempt}`),
    ...games(`linux:${attempt}`),
  ]
}
