/**
 * The paper notes lying about the hall: which written note is where, and which nights it belongs to.
 * `at` is where the paper is in the room; `turn` is which way it faces (flat on a surface when `flat`).
 */
import texts from './night-texts.json' with { type: 'json' }
import type { Kind } from './night'

export type Paper = { id: string; name: string; at: [number, number, number]; turn: number; flat?: boolean; pages: string[] }

const PAPERS: (Omit<Paper, 'pages'> & { notes: string[] })[] = [
  { id: 'note-desk', name: 'the sticky note on the desk', at: [5.55, 0.775, 4.5], turn: 0.3, flat: true, notes: ['n_01', 'n_13'] },
  { id: 'note-logbook', name: 'the shift logbook', at: [6.6, 0.775, 4.5], turn: -0.15, flat: true, notes: ['n_09', 'n_10', 'n_25'] },
  { id: 'note-panelA', name: 'the label on board A', at: [-12.8, 1.62, -18.55], turn: Math.PI / 2, notes: ['n_03', 'n_16'] },
  { id: 'note-panelB', name: 'the label on board B', at: [-12.8, 1.62, -15.45], turn: Math.PI / 2, notes: ['n_02', 'n_04'] },
  { id: 'note-cage', name: 'the whiteboard on cage 2', at: [5.55, 1.45, -7.389], turn: 0, notes: ['n_05', 'n_14'] },
  { id: 'note-store', name: 'the delivery slip on the store table', at: [8.75, 0.915, -1.5], turn: 0.2, flat: true, notes: ['n_08', 'n_15'] },
  { id: 'note-corridor', name: 'the sign in the service corridor', at: [-9.328, 1.55, -9], turn: Math.PI / 2, notes: ['n_12', 'n_21'] },
  { id: 'note-mail', name: 'the printout by the entrance', at: [-3.2, 1.45, 8.928], turn: Math.PI, notes: ['n_11', 'n_23'] },
]

/** On the overload night the day shift's book tells of the rig instead of a soft cord. */
const RIG = 'Tue 16:40 — Vendor left a test rig on feed B in cage 2 for a load test. Collect Friday. Not collected.'

/** What is under the lifted tile by cage 2, which differs with what is wrong. */
const UNDER: Record<Kind, string> = {
  supply: 'Two orange runs to cage 2, both cool and sound here. Whatever is wrong with feed B is at the server end.',
  overload: 'A second orange lead has been tapped into the cage 2 strip and runs on toward the rear of the cage. It is not on any drawing.',
  label: 'Orange runs sound. Fallen down here: half a packing slip, “1 × PS-550B … for: rack 7”.',
}

export function papers(kind: Kind): Paper[] {
  const under: Paper = { id: 'note-floor', name: 'what is under the lifted tile', at: [2.1, 0.05, -6.9], turn: 0, flat: true, pages: [UNDER[kind]] }
  return [under, ...PAPERS.map(({ notes, ...p }) => ({
    ...p,
    pages: notes.map((id) => id === 'n_09' && kind === 'overload' ? RIG : texts.notes.find((n) => n.id === id)!.text),
  }))]
}
