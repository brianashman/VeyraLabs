/** The programs on a Linux server's desktop. Each one is its own file; they all work on the attempt's own machine. */
import Terminal from '../../../components/Terminal'
import type { App } from '../../../screens/os/Shell'
import { EditorProgram, FilesProgram } from './FilePrograms'
import { Logs } from './Logs'
import { Monitor } from './Monitor'
import { Services } from './Services'
import { Settings } from './Settings'

export function linuxApps(attempt: string): App[] {
  return [
    { id: 'shell', title: 'Terminal', icon: 'shell', size: [720, 460], dark: true, wide: true, body: <div className="desk-term"><Terminal attemptId={attempt} /></div> },
    { id: 'files', title: 'Files', icon: 'files', size: [760, 480], body: <FilesProgram attempt={attempt} /> },
    { id: 'editor', title: 'Text Editor', icon: 'text', size: [640, 460], body: <EditorProgram attempt={attempt} /> },
    { id: 'monitor', title: 'System Monitor', icon: 'monitor', size: [680, 480], body: <Monitor attempt={attempt} /> },
    { id: 'services', title: 'Services', icon: 'services', size: [760, 500], body: <Services attempt={attempt} /> },
    { id: 'logs', title: 'Logs', icon: 'log', size: [780, 480], body: <Logs attempt={attempt} /> },
    { id: 'settings', title: 'Settings', icon: 'settings', size: [620, 480], body: <Settings attempt={attempt} /> },
  ]
}
