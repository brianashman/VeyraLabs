import { useCallback } from 'react'
import { request } from './api'
import { usePrefs } from './prefs'
import type { Change, Plan, Proposal, Value } from './settings'

/** Makes changes through the server, which checks them, and brings the open pages up to date. */
export function useSettingChanges() {
  const { reload, saved } = usePrefs()

  const apply = useCallback(async (changes: Record<string, Value>, confirmed: boolean) => {
    // A choice still on its way to the server must not land on top of this one.
    await saved()
    await request('/api/settings/apply', 'POST', { changes, confirmed })
    await reload()
  }, [reload, saved])

  const pick = (changes: Change[], value: 'from' | 'to') => Object.fromEntries(changes.map((c) => [c.id, c[value]]))
  const mark = (proposal: Proposal, changes: Change[], state: Proposal['state'][string]): Proposal =>
    ({ ...proposal, state: { ...proposal.state, ...Object.fromEntries(changes.map((c) => [c.id, state])) } })

  /** Makes at once what needs no permission, unless everything is to wait for a yes. */
  const propose = useCallback(async (plan: Plan, waitForAll = false): Promise<Proposal> => {
    const now = waitForAll ? [] : plan.changes.filter((c) => !c.confirm)
    if (now.length) await apply(pick(now, 'to'), false)
    return { ...plan, state: Object.fromEntries(plan.changes.map((c) => [c.id, now.includes(c) ? 'done' : 'waiting'])) }
  }, [apply])

  const confirm = async (proposal: Proposal) => {
    const waiting = proposal.changes.filter((c) => proposal.state[c.id] === 'waiting')
    await apply(pick(waiting, 'to'), true)
    return mark(proposal, waiting, 'done')
  }
  const undo = async (proposal: Proposal) => {
    const done = proposal.changes.filter((c) => proposal.state[c.id] === 'done')
    // Pressing Undo is the yes for going back.
    await apply(pick(done, 'from'), true)
    return mark(proposal, done, 'undone')
  }
  const dismiss = (proposal: Proposal) => mark(proposal, proposal.changes.filter((c) => proposal.state[c.id] === 'waiting'), 'dismissed')

  return { apply, propose, confirm, undo, dismiss }
}
