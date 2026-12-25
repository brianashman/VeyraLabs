/**
 * Everything in the building that answers a click, apart from the racks. A thing either opens a device's screen or
 * does something in the room. The scene outlines it on hover; its effect is in wings.ts or scene.ts.
 */
export type DeviceId = 'laptop' | 'monitor' | 'console' | 'switch'

export type Thing = {
  id: string
  name: string
  tip: string
  /** The middle of the box that answers the pointer, and its size. */
  at: [number, number, number]
  size: [number, number, number]
  opens?: DeviceId
}

export const things: Thing[] = [
  { id: 'laptop', name: 'On-call laptop', tip: 'Read the tickets and alerts', at: [-1.65, 0.93, 2.6], size: [0.55, 0.35, 0.45], opens: 'laptop' },
  { id: 'monitor', name: 'Monitoring screens', tip: 'See what is down', at: [-4.7, 1.15, -3.93], size: [1.75, 0.62, 0.3], opens: 'monitor' },
  { id: 'console', name: 'Server console', tip: 'Status, services, logs and a terminal', at: [6.35, 1.05, 1.1], size: [0.8, 0.6, 0.65], opens: 'console' },
  { id: 'switch', name: 'Network switch', tip: 'Which ports are answering', at: [1.72, 1.45, 7.7], size: [0.55, 1.1, 1.35], opens: 'switch' },
  { id: 'desk-lamp', name: 'Desk lamp', tip: 'Switch it', at: [-5.57, 1.0, -3.85], size: [0.35, 0.45, 0.4] },
  { id: 'floor-lamp', name: 'Floor lamp', tip: 'Switch it', at: [-7.45, 1.62, 5.0], size: [0.45, 0.45, 0.45] },
  { id: 'coffee', name: 'Coffee machine', tip: 'Make one', at: [-7.55, 1.18, 0.25], size: [0.45, 0.55, 0.45] },
  { id: 'printer', name: 'Printer', tip: 'Print a page', at: [0.65, 0.55, 4.6], size: [0.6, 1.05, 0.85] },
  { id: 'cooling', name: 'Cooling unit', tip: 'Boost the fan', at: [7.55, 1.1, -3.6], size: [0.8, 2.1, 1.7] },
  { id: 'cat', name: 'The office cat', tip: 'Say hello', at: [-7.2, 0.66, 4.72], size: [0.55, 0.4, 0.55] },
  { id: 'lift', name: 'Lift', tip: 'Call it', at: [-6.6, 1.15, 7.4], size: [0.2, 2.2, 2.0] },
  { id: 'lift-floors', name: 'Floor buttons', tip: 'Go down to the lower ground', at: [-7.2, 1.22, 6.46], size: [0.34, 0.6, 0.08] },
  { id: 'vending', name: 'Vending machine', tip: 'Get a can', at: [0.2, 0.98, 5.95], size: [0.95, 1.95, 0.7] },
  { id: 'aquarium', name: 'Aquarium', tip: 'Feed the fish', at: [-5.6, 1.1, 9.1], size: [1.5, 0.75, 0.55] },
  { id: 'whiteboard', name: 'Whiteboard', tip: 'Next note', at: [-3.2, 1.77, -5.42], size: [2.52, 1.38, 0.08] },
  { id: 'cooler', name: 'Water cooler', tip: 'Pour a cup', at: [0.85, 0.72, -2.75], size: [0.42, 1.45, 0.45] },
  { id: 'bookshelf', name: 'Bookshelf', tip: 'Pull out a book', at: [-7.72, 1.1, -4.6], size: [0.45, 2.2, 1.5] },
  { id: 'bell', name: 'Reception bell', tip: 'Press it', at: [-2.54, 1.17, 8.45], size: [0.18, 0.16, 0.18] },
  { id: 'clock', name: 'Wall clock', tip: 'Watch the seconds', at: [-3.2, 2.9, -5.42], size: [0.5, 0.5, 0.1] },
  { id: 'phone', name: 'Desk phone', tip: 'Pick it up', at: [-1.76, 0.85, -3.61], size: [0.25, 0.18, 0.28] },
  { id: 'bin', name: 'Waste bin', tip: 'Throw one in', at: [-3.55, 0.25, -3.1], size: [0.36, 0.5, 0.36] },
  { id: 'breaker', name: 'Lighting panel', tip: 'Switch the ceiling lights', at: [1.95, 1.45, 5.62], size: [0.5, 0.7, 0.22] },
]
