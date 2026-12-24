/** What the two live incidents in the security room share: talking, the ringing phone and the strip under a console. */
import { useEffect, type RefObject, useState } from 'react'
import { Button } from '../components/ui'
import type { createCaseScene } from '../cases/scene'
import { people, type Reply } from '../world/dialogue'
import type { World } from '../world/engine'
import { asked, secret, trustIn } from '../world/people'
import type { makeRoom } from './room'

/** Where to look when somebody in the room speaks. The others are only voices. */
export const faces: Record<string, [number, number, number]> = { elena: [-4.8, 1.26, 6.72], morgan: [3.2, 1.22, 5.72] }
export const phoneAt: [number, number, number] = [-0.29, 0.87, 1.72]
import { plain, raw } from '../world/plain'

export const clock = (ms: number) => new Date(ms).toISOString().slice(11, 19)

/** The phone's bell and lamp. A call rings three times and then only the lamp goes on blinking. */
export function useRing(ringing: string | false | undefined, room: ReturnType<typeof makeRoom>, scene: RefObject<ReturnType<typeof createCaseScene> | undefined>) {
  useEffect(() => {
    if (!ringing) return
    let lit = false, beats = 0
    const beat = setInterval(() => {
      room.setRinging((lit = !lit))
      if (beats < 17 && beats % 8 === 0 && !document.hidden) scene.current?.did('ring', phoneAt)
      beats++
    }, 450)
    return () => { clearInterval(beat); room.setRinging(false) }
  }, [ringing, room, scene])
}

/** Words at the foot of the view, so whoever says them stays in sight above. */
export function Speech({ name, note, text, children }: { name: string; note?: string; text: string; children: React.ReactNode }) {
  return (
    <section aria-label={`Talking with ${name}`} className="absolute bottom-3 left-1/2 flex max-h-[46%] w-[min(46rem,94%)] -translate-x-1/2 flex-col gap-2 overflow-y-auto border border-line bg-surface/95 p-4" data-lenis-prevent>
      <p className="text-sm"><b className="font-serif text-lg">{name}</b> {note && <span className="text-muted">{note}</span>}</p>
      <p role="status" className="font-serif text-lg">{text}</p>
      <div className="flex flex-wrap gap-2">{children}</div>
    </section>
  )
}

/** Somebody, in person or on the phone: what they say, what to answer, and what else to ask. */
export function Talk({ world, who, words, replies, say, answer, tell, close }: {
  world: World; who: string; words: string; replies?: Reply[]; say: (words: string, replies?: Reply[]) => void; answer: (r: Reply) => void; tell: (fact: string) => void; close: () => void
}) {
  const person = people[who], trust = trustIn(world, who)
  const hidden = secret(world, who)
  const ask = (when: 'askAboutServer' | 'askAboutPast', label: string) => {
    const found = asked(world, who, when)
    return found && <Button size="sm" variant="secondary" onClick={() => say(found.text, found.replies)}>{label}</Button>
  }
  return (
    <Speech name={person.name} note={`${person.role} · trusts you ${trust >= 65 ? 'well' : trust >= 45 ? 'a fair amount' : 'very little'}`} text={words}>
      {replies?.map((r) => <Button key={r.text} size="sm" onClick={() => answer(r)}>{r.text}</Button>)}
      {ask('askAboutServer', 'About the server')}
      {ask('askAboutPast', 'About how it was done before')}
      {hidden && <Button size="sm" variant="secondary" onClick={() => { tell(hidden); say(person.facts[hidden]) }}>Anything you have not told me?</Button>}
      <Button size="sm" variant="secondary" onClick={close}>Leave it there</Button>
    </Speech>
  )
}

/** What is happening while a console is in front: the newest records, the newest word, and how the job stands. */
export function Wire({ world, holding }: { world: World; holding: string }) {
  const [asLogged, setAsLogged] = useState(false)
  const said = [...world.record].reverse().find((e) => e.from || e.harm || e.sign)
  return (
    <section aria-label="Happening now" className="border-t border-line pt-2 text-xs">
      <p className="flex justify-between gap-3 font-semibold"><span>Job: {holding} hold{world.holds.inside ? ' · SOMEONE IS INSIDE' : ''}</span>
        <button type="button" aria-pressed={asLogged} onClick={() => setAsLogged(!asLogged)} className="link cursor-pointer">{asLogged ? 'Show in plain words' : 'Show raw lines'}</button></p>
      <ol className={asLogged ? 'font-mono opacity-80' : 'opacity-90'}>{world.site.events.slice(-6).map((e, i) => <li key={i}><span className="font-mono">{clock(e.time)}</span> {asLogged ? raw(e) : plain(e)}</li>)}</ol>
      {!world.site.events.length && <p className="opacity-80">Nothing on the wire yet.</p>}
      {said && <p role="status" className="text-warn">{said.from ? `${said.from}: ` : ''}{said.text}</p>}
    </section>
  )
}
