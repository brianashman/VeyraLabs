/** The page themes. Their full palettes are in index.css; these are what the settings and the terminal need to know. */
export const themes = {
  light: { name: 'Paper', scheme: 'light', paper: '#f6f5f1', sunk: '#eceae3', ink: '#1b201d' },
  white: { name: 'Chalk', scheme: 'light', paper: '#ffffff', sunk: '#f1f2f0', ink: '#16191a' },
  sepia: { name: 'Sepia', scheme: 'light', paper: '#f0e7d4', sunk: '#e7dcc4', ink: '#2a2216' },
  mist: { name: 'Mist', scheme: 'light', paper: '#edf0f3', sunk: '#e1e6eb', ink: '#17202a' },
  dark: { name: 'Night', scheme: 'dark', paper: '#161815', sunk: '#242822', ink: '#e8e6dd' },
  midnight: { name: 'Midnight', scheme: 'dark', paper: '#10151f', sunk: '#1e2635', ink: '#e2e7f0' },
  umber: { name: 'Umber', scheme: 'dark', paper: '#1b1612', sunk: '#2b231c', ink: '#ede4d6' },
  black: { name: 'Black', scheme: 'dark', paper: '#000000', sunk: '#171717', ink: '#e6e6e6' },
} as const

export type ThemeId = keyof typeof themes
export const themeIds = Object.keys(themes) as ThemeId[]
