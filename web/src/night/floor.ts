/**
 * The plan of the building, in metres: x runs left to right, z from the back wall towards the street door.
 * No drawing library here: the 3D scene and the 2D view both read it.
 */
export const FLOOR = { x: 8, back: -5.5, front: 9.5, height: 3.3, partition: 1.35, wing: 5.5, east: 14.4 }

/** A place to look from: `around` 0 is from the front, `down` is the angle from straight above. */
export type View = { target: [number, number, number]; around: number; down: number; distance: number; fov?: number }

export type Room = { id: string; name: string; view: View }

/** The rooms, each seen from inside it. A new room is an entry here, its walls in room.ts and its things. */
export const rooms: Room[] = [
  { id: 'office', name: 'Office', view: { target: [-3.4, 1, -1.8], around: 0.55, down: 1.31, distance: 5.2, fov: 58 } },
  { id: 'servers', name: 'Server room', view: { target: [4.3, 1.05, -1.7], around: 0.12, down: 1.33, distance: 4.7, fov: 56 } },
  { id: 'reception', name: 'Reception', view: { target: [-4.8, 1.05, 7.4], around: 1.5, down: 1.36, distance: 5, fov: 58 } },
  { id: 'closet', name: 'Network closet', view: { target: [2.1, 1.25, 7.55], around: 1.5, down: 1.36, distance: 3.6, fov: 62 } },
]

/** The other places the camera can go. */
export const places: Record<string, View> = {
  overview: { target: [3, -0.5, 2.4], around: 0.55, down: 0.82, distance: 36 },
  desk: { target: [-4.4, 1.05, -3.3], around: 0.36, down: 1.17, distance: 6.2 },
  window: { target: [-4.6, 1.5, -4.2], around: 0.42, down: 1.42, distance: 7.6, fov: 34 },
}
