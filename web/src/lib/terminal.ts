import type { ITheme } from '@xterm/xterm'
import type { Prefs } from './prefs'
import { themes, type ThemeId } from './themes'

/** Terminal colour schemes. The light one restates the ANSI colours so prompts stay legible on paper. */
type Scheme = { name: string; bar: string; theme: ITheme & { background: string; foreground: string } }

export const terminalSchemes: Record<Exclude<Prefs['terminalColours'], 'theme'>, Scheme> = {
  dark: {
    name: 'Dark',
    bar: 'border-white/10 text-[#a7ac9f]',
    theme: { background: '#10120e', foreground: '#e3e2d8', cursor: '#d9d5c3', selectionBackground: '#3f4a3a', scrollbarSliderBackground: '#6d746555', scrollbarSliderHoverBackground: '#6d746599', scrollbarSliderActiveBackground: '#6d7465cc' },
  },
  light: {
    name: 'Light',
    bar: 'border-black/15 text-[#4d524a]',
    theme: {
      background: '#fbfaf5', foreground: '#1d211c', cursor: '#1d211c', cursorAccent: '#fbfaf5', selectionBackground: '#cfd8c4',
      scrollbarSliderBackground: '#8f8a7b55', scrollbarSliderHoverBackground: '#8f8a7b99', scrollbarSliderActiveBackground: '#8f8a7bcc',
      black: '#1d211c', red: '#9c2f1d', green: '#2a6a22', yellow: '#755200', blue: '#1f4f91', magenta: '#7a3672', cyan: '#12616a', white: '#5c615a',
      brightBlack: '#62675e', brightRed: '#b23a22', brightGreen: '#2f7527', brightYellow: '#805a00', brightBlue: '#275fad', brightMagenta: '#8c4184', brightCyan: '#176e78', brightWhite: '#1d211c',
    },
  },
  contrast: {
    name: 'High contrast',
    bar: 'border-white/30 text-white',
    theme: { background: '#000000', foreground: '#ffffff', cursor: '#ffd75f', cursorAccent: '#000000', selectionBackground: '#4a4a4a', scrollbarSliderBackground: '#ffffff55', scrollbarSliderHoverBackground: '#ffffff99', scrollbarSliderActiveBackground: '#ffffffcc' },
  },
}

/** The colours to use. "Match theme" takes the page's paper and ink, with the light or dark ANSI colours. */
export function terminalScheme(choice: Prefs['terminalColours'], id: ThemeId): Scheme {
  if (choice !== 'theme') return terminalSchemes[choice] ?? terminalSchemes.dark
  const page = themes[id]
  const base = terminalSchemes[page.scheme]
  // Dark themes take the page's own black; light ones the slightly darker tint, so the terminal still reads as a panel.
  const background = page.scheme === 'dark' ? page.paper : page.sunk
  return { name: 'Match theme', bar: base.bar, theme: { ...base.theme, background, foreground: page.ink, cursor: page.ink, cursorAccent: background } }
}
