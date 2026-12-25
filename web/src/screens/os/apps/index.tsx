/** Programs any computer's desktop can have: `[...itsOwnApps, ...sharedApps(desk)]`. */
import type { App } from '../Shell'
import { Music } from './Music'
import { Notes } from './Notes'
import { PatchPanel } from './PatchPanel'

/** `desk` names the computer, so each keeps its own notes. */
export const sharedApps = (desk: string): App[] => [
  { id: 'notes', title: 'Notes', icon: 'text', size: [620, 440], body: <Notes desk={desk} /> },
  { id: 'music', title: 'Music', icon: 'sound', size: [360, 500], body: <Music /> },
  { id: 'game', title: 'Patch Panel', icon: 'network', size: [440, 520], body: <PatchPanel /> },
]
