import type { ITheme } from '@xterm/xterm'
import { createContext } from 'react'

/** The text sizes a computer offers, and the one it starts at. */
export const sizes = [0.9, 1, 1.15, 1.3, 1.5]
export const START = 1.15

/** How much larger or smaller than usual the computer's text is, for terminals, which size their own letters. */
export const TextScale = createContext(1)

/** The colours a shell takes from the computer it is on, unless the player chose their own in Settings. */
export const MachineColours = createContext<ITheme | undefined>(undefined)
