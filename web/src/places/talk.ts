/**
 * Talking. A character is a short data file: a greeting that follows their mood and the state of things, a few topics
 * to pick from, and lines they come out with on their own. What they remember is one small plain object, so it can
 * move into the shared world later. Nothing here needs an AI model.
 */
export type Memory = { met: boolean; asked: string[]; mood: number }
export type PeopleState = Record<string, Memory>
export const stranger: Memory = { met: false, asked: [], mood: 0 }

export type Topic<World> = {
  id: string
  /** What the player says. */
  ask: string
  say: string | ((world: World, memory: Memory) => string)
  /** Only offered when this holds. */
  when?: (world: World, memory: Memory) => boolean
  /** Added to their mood the first time: patient and helpful above zero, short-tempered below. */
  mood?: number
  /** Gone once asked. Otherwise it can be asked again, which matters when the answer follows the state. */
  once?: boolean
}

export type Character<World> = {
  name: string
  greet: (world: World, memory: Memory) => string
  topics: Topic<World>[]
}

/** At most four, the ones not yet asked first. */
export function offered<World>(character: Character<World>, world: World, memory: Memory) {
  return character.topics
    .filter((t) => (!t.when || t.when(world, memory)) && !(t.once && memory.asked.includes(t.id)))
    .sort((a, b) => Number(memory.asked.includes(a.id)) - Number(memory.asked.includes(b.id)))
    .slice(0, 4)
}

/** What they answer, and what they remember afterwards. */
export function answer<World>(topic: Topic<World>, world: World, memory: Memory): { line: string; memory: Memory } {
  const first = !memory.asked.includes(topic.id)
  return {
    line: typeof topic.say === 'string' ? topic.say : topic.say(world, memory),
    memory: { met: true, asked: first ? [...memory.asked, topic.id] : memory.asked, mood: Math.max(-2, Math.min(2, memory.mood + (first ? topic.mood ?? 0 : 0))) },
  }
}
