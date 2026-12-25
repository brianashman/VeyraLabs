/**
 * What the people in the job write to the server's desktop: an answerable message when somebody there would have
 * something to say, and how it went for them after a change. It needs no room, so it works wherever the desktop is.
 */
import { useEffect, useRef, type Dispatch, type RefObject, type SetStateAction } from 'react'
import type { Message } from '../../places/Inbox'
import { heard, pending, stranger, type PeopleState } from '../../places/talk'
import type { Site } from '../../site/model'
import { moments } from '../talk/moments'
import { accountTalk, type reports } from '../talk/others'
import type { SpotName } from '../types'

export function useDeskPeople({ on, site, found, report, reported, people, setPeople, setMessages }: {
  /** Whether somebody is sitting at the desktop. */
  on: boolean
  site: Site | undefined
  found: SpotName[]
  report: (typeof reports)[string] | undefined
  /** The last report that was said, so it is not said twice. */
  reported: RefObject<string>
  people: PeopleState
  setPeople: Dispatch<SetStateAction<PeopleState>>
  setMessages: Dispatch<SetStateAction<Message[]>>
}) {
  useEffect(() => {
    if (!on || !site) return
    const due = window.setTimeout(() => {
      for (const [id, list] of Object.entries(moments.account)) {
        const moment = pending({ ...accountTalk[id], moments: list }, { site, read: found, waiting: 0 }, people[id] ?? stranger)
        if (!moment) continue
        const from = id === 'ana' ? 'Ana' : id === 'okafor' ? 'Dr. Okafor' : accountTalk[id].name
        const message: Message = { from, text: moment.say }
        message.replies = moment.replies.map(([ask, answer, mood]) => ({ text: ask, pick: () => {
          setMessages((had) => [...had.map((m) => m === message ? { from, text: m.text } : m), { from, text: ask, mine: true }, { from, text: answer }])
          setPeople((all) => ({ ...all, [id]: heard(moment, all[id] ?? stranger, mood) }))
        } }))
        setMessages((had) => [...had, message])
        setPeople((all) => ({ ...all, [id]: heard(moment, all[id] ?? stranger) }))
        return
      }
    }, 4000)
    return () => window.clearTimeout(due)
  }, [on, site, found, people, setPeople, setMessages])

  // A report on what changed, once things have been still long enough for a repair in several steps to be finished.
  const told = useRef(site)
  useEffect(() => {
    if (!on || !report || !site || site === told.current) return
    const due = window.setTimeout(() => {
      told.current = site
      const text = report.say({ site, read: [] })
      if (text === reported.current) return
      reported.current = text
      setMessages((had) => [...had, { from: report.from, text }])
    }, 7000)
    return () => window.clearTimeout(due)
  }, [on, site, report, reported, setMessages])
}
