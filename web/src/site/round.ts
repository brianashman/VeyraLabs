/**
 * The night round: things read by walking to them and looking, written down on the desk's sheet before handover.
 * One list, so a reading can be added here and placed in items.ts without touching the screens.
 */
export type Reading = { id: string; ask: string; where: string; shows: string; answer: string }

export const ROUND: Reading[] = [
  { id: 'ups1', ask: 'UPS 1 load, %', where: 'power room', shows: 'UPS 1 panel: LOAD 37 %, ON MAINS', answer: '37' },
  { id: 'ups2', ask: 'UPS 2 load, %', where: 'power room', shows: 'UPS 2 panel: LOAD 62 %, ON MAINS', answer: '62' },
  { id: 'cell', ask: 'Swollen battery: shelf from the floor, then place from the left', where: 'battery rack', shows: 'Shelf 3 from the floor, third cell from the left: the case is bulging and brown.', answer: '33' },
  { id: 'supply', ask: 'Part number of the supply now in shop-02', where: 'cage 2', shows: '', answer: '' },
  { id: 'drive', ask: 'Serial of the drive in the returns bin', where: 'store', shows: '', answer: '' },
]

const tidy = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '')
/** How many of the sheet's readings match what the room shows. The last two depend on what was done. */
export function marks(written: Record<string, string>, supply: string, drive: string | undefined) {
  const right = (r: Reading) => {
    const want = r.id === 'supply' ? supply : r.id === 'drive' ? drive ?? 'none' : r.answer
    return !!written[r.id] && tidy(written[r.id]) === tidy(want)
  }
  return { right: ROUND.filter(right).length, of: ROUND.length, filled: ROUND.filter((r) => written[r.id]?.trim()).length }
}
