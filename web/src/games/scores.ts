/** Where a game keeps its best scores. The desktop may hand a game another place; this one is the browser. */
export type Scores = { read: (key: string) => number | undefined; write: (key: string, value: number) => void }

export const browserScores: Scores = {
  read: (key) => {
    const value = Number(localStorage.getItem(`veyralabs.games.${key}`) ?? NaN)
    return Number.isFinite(value) ? value : undefined
  },
  write: (key, value) => localStorage.setItem(`veyralabs.games.${key}`, String(value)),
}
