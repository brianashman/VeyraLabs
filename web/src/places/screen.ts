import { useEffect } from 'react'

/**
 * While a computer, terminal, notebook or phone is open, no deadline runs, and nothing that races one. Calls, messages
 * and other people go on. Each place says when it has a screen open; its clock asks `screen.up`.
 */
export const screen = { up: false }

export function useScreen(up: boolean) {
  useEffect(() => {
    screen.up = up
    return () => { screen.up = false }
  }, [up])
}

/** For a world with no countdown: the one step that would end the job badly waits until the screen is closed. */
export const unlessOver = <T>(was: T, next: T, over: (world: T) => boolean) => screen.up && over(next) && !over(was) ? was : next
