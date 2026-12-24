import { random } from './kit'

/** What the night outside is like. Each visit gets one; `?seed=` in the address gives the same one again. */
export type Night = {
  id: string
  /** Finishes the sentence about the office in the corner of the screen. */
  weather: string
  moon: number
  moonPower: number
  skyLight: number
  ground: number
  fog: number
  /** Falling things: how much of them, how fast, how long each streak is (0 is a flake), and their colour. */
  fall: { amount: number; speed: number; length: number; colour: [number, number, number] }
  lightning: boolean
}

export const nights: Night[] = [
  { id: 'rain', weather: 'It is raining.', moon: 0x93afe8, moonPower: 2.3, skyLight: 0x7890c4, ground: 0x3d2c20, fog: 0x090e17, fall: { amount: 0.7, speed: 11, length: 0.42, colour: [0.55, 0.68, 0.86] }, lightning: false },
  { id: 'storm', weather: 'A storm is passing.', moon: 0x8496c8, moonPower: 1.7, skyLight: 0x6a7aa8, ground: 0x33261f, fog: 0x080b12, fall: { amount: 1, speed: 15, length: 0.6, colour: [0.55, 0.66, 0.85] }, lightning: true },
  { id: 'clear', weather: 'The sky is clear.', moon: 0xbcd0ff, moonPower: 3.1, skyLight: 0x8298d0, ground: 0x42301f, fog: 0x0a1020, fall: { amount: 0, speed: 0, length: 0, colour: [1, 1, 1] }, lightning: false },
  { id: 'snow', weather: 'It is snowing.', moon: 0xc2d2f2, moonPower: 2.4, skyLight: 0x9aaad0, ground: 0x4a4650, fog: 0x121826, fall: { amount: 0.8, speed: 1.3, length: 0, colour: [0.92, 0.95, 1] }, lightning: false },
  { id: 'dusk', weather: 'The last light is going.', moon: 0xf0a878, moonPower: 2, skyLight: 0x9088b8, ground: 0x4a3020, fog: 0x1a1420, fall: { amount: 0, speed: 0, length: 0, colour: [1, 1, 1] }, lightning: false },
  { id: 'drizzle', weather: 'A thin rain is falling.', moon: 0x9ab8c8, moonPower: 2.1, skyLight: 0x7898ac, ground: 0x38301f, fog: 0x0c141a, fall: { amount: 0.35, speed: 7, length: 0.2, colour: [0.6, 0.74, 0.8] }, lightning: false },
  { id: 'downpour', weather: 'It is pouring.', moon: 0x8aa6d8, moonPower: 1.9, skyLight: 0x6c86b4, ground: 0x35291f, fog: 0x0a101a, fall: { amount: 1, speed: 13, length: 0.75, colour: [0.6, 0.72, 0.9] }, lightning: false },
  { id: 'flurry', weather: 'A few flakes are falling.', moon: 0xb4c6ee, moonPower: 2.6, skyLight: 0x8a9ac4, ground: 0x443a34, fog: 0x0e1422, fall: { amount: 0.25, speed: 0.9, length: 0, colour: [0.9, 0.93, 1] }, lightning: false },
  { id: 'blizzard', weather: 'A blizzard is blowing.', moon: 0xc8d4ee, moonPower: 2, skyLight: 0xa4b0cc, ground: 0x524e58, fog: 0x1a2030, fall: { amount: 1, speed: 3.2, length: 0, colour: [0.94, 0.96, 1] }, lightning: false },
  { id: 'amber', weather: 'The city glow is warm tonight.', moon: 0xe8b890, moonPower: 2.1, skyLight: 0x8a7a98, ground: 0x54361c, fog: 0x181216, fall: { amount: 0, speed: 0, length: 0, colour: [1, 1, 1] }, lightning: false },
  { id: 'frost', weather: 'It is cold and very still.', moon: 0xcfe4ff, moonPower: 3.4, skyLight: 0x86a8d8, ground: 0x34323a, fog: 0x0a1424, fall: { amount: 0, speed: 0, length: 0, colour: [1, 1, 1] }, lightning: false },
  { id: 'dry-storm', weather: 'Lightning, but no rain yet.', moon: 0x9a92c8, moonPower: 1.8, skyLight: 0x74689c, ground: 0x362a2a, fog: 0x110e1a, fall: { amount: 0, speed: 0, length: 0, colour: [1, 1, 1] }, lightning: true },
]

export function seedOf(search: string, before?: number) {
  const given = Number(new URLSearchParams(search).get('seed'))
  return Number.isInteger(given) && given > 0 ? given : before ?? 1 + Math.floor(Math.random() * 999999)
}

export const nightOf = (seed: number) => nights[Math.floor(random(seed ^ 0x51f3)() * nights.length)]
