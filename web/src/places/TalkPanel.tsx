import { useState } from 'react'
import { Button } from '../components/ui'
import { TalkScreen } from './TalkScreen'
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
  return (
    <TalkScreen name={character.name} text={line} leave={leave}>
      {topics.map((t, i) => <Button key={t.id} size="sm" variant={memory.asked.includes(t.id) ? 'ghost' : 'secondary'} onClick={() => ask(i)}>{t.ask}</Button>)}
    </TalkScreen>
  )
}
