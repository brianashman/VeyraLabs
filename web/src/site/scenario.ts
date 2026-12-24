/** A scenario: how the site is found, what has to be true of it afterwards, and optionally what happens next. */
import type { Site } from './model'

export type Result = { ok: boolean; detail: string }
/** One thing the job asks for, judged from the state of the site and never from what was typed or clicked. */
export type Task = { name: string; check: (site: Site) => Result; safety?: boolean }
export type Scenario = {
  id: string
  title: string
  brief: string
  /** The place as this job finds it: its usual site with the starting changes made. */
  site: () => Site
  tasks: Task[]
  /** What happens after the player is done, as events added to the site. */
  night?: (site: Site) => Site
}

export type Graded = Result & { name: string }
export const grade = (scenario: Scenario, site: Site): Graded[] => scenario.tasks.map((t) => ({ name: t.name, ...t.check(site) }))
