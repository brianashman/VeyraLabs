/**
 * What the player chose for the Linux desktop: wallpaper and dark windows. Kept the way the other desktop keeps its own
 * (../personal.ts), and read by the wallpaper and the panel, which change together.
 */
import { store, useStored } from '../personal'

const KEY = 'veyralabs.desktop.linux'
export type Choice = { wall?: string; dark?: boolean }

export const choose = (to: Choice) => store<Choice>(KEY, to)

/** `darkFirst` is how a computer starts until the player chooses. */
export function useChoice(darkFirst?: boolean) {
  const kept = useStored<Choice>(KEY)
  return { wall: kept.wall ?? 'ridges', dark: kept.dark ?? !!darkFirst }
}
