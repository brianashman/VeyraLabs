import { useEffect, useState } from 'react'
import { answer, offered, stranger, type Character, type Memory } from './talk'

/** A short exchange at the foot of the view. 1 to 4 picks what to say; Escape walks away. */
export function Talk<World>({ character, world, memory = stranger, remember, close }: {
  character: Character<World>; world: World; memory?: Memory; remember: (memory: Memory) => void; close: () => void
}) {
  const [line, setLine] = useState(() => character.greet(world, memory))
  const topics = offered(character, world, memory)
  const ask = (i: number) => {
    const topic = topics[i]
    if (!topic) return
    const got = answer(topic, world, memory)
    setLine(got.line)
    remember(got.memory)
  }
  // Having said hello is remembered when the talk ends, so the greeting does not change under the reader.
  const leave = () => { if (!memory.met) remember({ ...memory, met: true }); close() }
  useEffect(() => {
    const press = (e: KeyboardEvent) => {
      if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return
      if (/^[1-4]$/.test(e.key)) ask(Number(e.key) - 1)
      else if (e.key === 'Escape') { e.stopImmediatePropagation(); leave() }
    }
    window.addEventListener('keydown', press, true)
    return () => window.removeEventListener('keydown', press, true)
  })
  return (
    <section aria-label={`Talking with ${character.name}`} className="absolute bottom-4 left-1/2 flex w-[min(36rem,92%)] -translate-x-1/2 flex-col gap-2 border border-line bg-surface/95 p-4">
      <h2 className="text-xs font-semibold tracking-wide text-accent uppercase">{character.name}</h2>
      <p role="status" className="font-serif text-lg">{line}</p>
      <div className="flex flex-col items-start gap-1 text-sm">
        {topics.map((t, i) => <button key={t.id} type="button" onClick={() => ask(i)} className={`cursor-pointer text-left hover:text-accent ${memory.asked.includes(t.id) ? 'text-muted' : ''}`}><kbd>{i + 1}</kbd> {t.ask}</button>)}
        <button type="button" onClick={leave} className="cursor-pointer text-left text-muted hover:text-accent"><kbd>Esc</kbd> Leave it there</button>
      </div>
    </section>
  )
}
