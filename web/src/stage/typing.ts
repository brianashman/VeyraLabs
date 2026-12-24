/**
 * Somebody typing is one arrangement, not four things placed apart: from the desk's edge and the way the person
 * faces come the chair they sit on, the keyboard in front of them, and where their two hands go.
 */
export type V = [number, number, number]

export type Workstation = {
  /** Where the person is, and the way they face: 0 is toward +z. */
  person: [number, number]
  /** Their chair, drawn back a little so that its arms stop short of the desk. */
  chair: [number, number]
  yaw: number
  /** The middle of the keyboard, on the surface it lies on. */
  keyboard: V
  /** Left and right, at the height of the keys. */
  hands: [V, V]
}

/** From the edge of the desk to the middle of the person, and on to the middle of the keyboard. */
const BACK = 0.2, IN = 0.14
/** The keys' height above the surface. */
const KEYS = 0.026

/** `edge` is the point of the desk's edge in front of the person, `top` the height of the surface the keys lie on. */
export function workstation(edge: [number, number], top: number, yaw: number): Workstation {
  const ahead = [Math.sin(yaw), Math.cos(yaw)], across = [Math.cos(yaw), -Math.sin(yaw)]
  const keyboard: V = [edge[0] + ahead[0] * IN, top, edge[1] + ahead[1] * IN]
  const hand = (s: number): V => [keyboard[0] + across[0] * s * 0.09 - ahead[0] * 0.02, top + KEYS, keyboard[2] + across[1] * s * 0.09 - ahead[1] * 0.02]
  const person: [number, number] = [edge[0] - ahead[0] * BACK, edge[1] - ahead[1] * BACK]
  return { person, chair: [person[0] - ahead[0] * 0.085, person[1] - ahead[1] * 0.085], yaw, keyboard, hands: [hand(-1), hand(1)] }
}
