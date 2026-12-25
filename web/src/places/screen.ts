import { useEffect } from 'react'

/**
 * While a computer, terminal, notebook or phone is open, no deadline runs, and nothing that races one. Calls, messages
 * and other people go on. In the security jobs the intruder goes on too, and only the ending waits. Each place says when it has a screen open; its clock asks `screen.up`.
 */
export const screen = { up: false }

export function useScreen(up: boolean) {
  useEffect(() => {
    screen.up = up
    return () => { screen.up = false }
  }, [up])
}
