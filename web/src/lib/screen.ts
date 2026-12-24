// What the lab partner is shown when the learner asks about their screen. Only Veyra Labs' own page is ever read, only
// when asked, and nothing is kept. The terminal is read through labContext, so it is left out here.

const MOST = 4000

/** The words visible in the page or an open dialog right now. Text in boxes and scrolled out of sight is not read. */
export function screenText() {
  const lines: string[] = []
  let last: Element | null = null
  // Something that covers the whole window, such as a full screen terminal in the office, is all that is on screen.
  const cover = document.querySelector('main .fixed.inset-0')
  for (const root of cover ? [cover] : document.querySelectorAll('main, [role="dialog"]')) {
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const text = node.textContent?.replace(/\s+/g, ' ').trim()
      const element = node.parentElement
      if (!text || !element || element.closest('.xterm, textarea, option, .partner, .sr-only, [aria-hidden="true"]')) continue
      if (!element.checkVisibility({ visibilityProperty: true, opacityProperty: true })) continue
      const box = element.getBoundingClientRect()
      if (box.bottom <= 0 || box.right <= 0 || box.top >= innerHeight || box.left >= innerWidth) continue
      // Pieces of one element stay on one line.
      if (element === last) lines[lines.length - 1] += ` ${text}`
      else lines.push(text)
      last = element
    }
  }
  return lines.join('\n').slice(0, MOST)
}

/** Whether the page holds a drawn view, such as the night office, that words alone do not describe. */
export const hasPicture = () => !!drawnView()

function drawnView() {
  const canvas = document.querySelector<HTMLCanvasElement>('main canvas:not(.xterm canvas)')
  if (!canvas) return null
  const box = canvas.getBoundingClientRect()
  return document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2) === canvas ? canvas : null
}

/** A small picture of that view, or nothing if it cannot be read. */
export async function screenPicture(): Promise<string> {
  const source = drawnView()
  if (!source?.width || !source.height) return ''
  const scale = Math.min(1, 1024 / source.width)
  const copy = document.createElement('canvas')
  copy.width = Math.round(source.width * scale)
  copy.height = Math.round(source.height * scale)
  const paper = copy.getContext('2d', { willReadFrequently: true })!
  // A 3D view can only be read in the frame it was drawn in, and not every frame is drawn.
  for (let tries = 0; tries < 30; tries++) {
    await new Promise(requestAnimationFrame)
    paper.clearRect(0, 0, copy.width, copy.height)
    paper.drawImage(source, 0, 0, copy.width, copy.height)
    // An unreadable frame comes back as one flat colour.
    const row = paper.getImageData(0, copy.height >> 1, copy.width, 1).data
    if (row.some((value, i) => value !== row[i % 4])) return copy.toDataURL('image/jpeg', 0.8)
  }
  return ''
}

/** Whether a typed line asks about what is on the screen. */
export const asksAboutScreen = (text: string) => text.length <= 200 && !text.includes('\n')
  && /\b(what('?s| is| do you see)\b.*\b(on (my|the|this) screen|am i looking at)|what am i looking at|(look at|describe|read|explain) (my|the|this) screen|what do you see)\b/i.test(text)
