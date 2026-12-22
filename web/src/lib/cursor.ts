/**
 * The pointer, drawn in the theme's own ink and accent: an arrow, and a pen nib over anything that can be pressed.
 * These are cursor images the browser draws itself, so they never lag behind the mouse.
 */
const image = (shapes: string, x: number, y: number, fallback: string) =>
  `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="28" height="28" viewBox="0 0 32 32">${shapes}</svg>`)}") ${x} ${y}, ${fallback}`

export function applyCursor(root: HTMLElement, own: boolean) {
  root.dataset.cursor = own ? 'lab' : 'system'
  if (!own) return
  const style = getComputedStyle(root)
  const colour = (name: string) => style.getPropertyValue(name).trim()
  const [ink, paper, accent] = [colour('--ink'), colour('--surface'), colour('--accent')]
  const outline = `stroke="${paper}" stroke-width="1.8" stroke-linejoin="round"`
  root.style.setProperty('--cursor-arrow', image(
    `<path d="M4 3V24.5L9.8 19.2L13.4 27.4L17.8 25.5L14.2 17.4H22Z" fill="${ink}" ${outline}/>`, 4, 3, 'default'))
  root.style.setProperty('--cursor-nib', image(
    `<path d="M3 3L18.5 8.5L23 17L17 23L8.5 18.5ZM18.5 24.5L24.5 18.5L29.5 23.5L23.5 29.5Z" fill="${accent}" ${outline}/>`
    + `<path d="M4.5 4.5L13 13" stroke="${paper}" stroke-width="1.4"/><circle cx="14" cy="14" r="2.1" fill="${paper}"/>`, 3, 3, 'pointer'))
}
