import { skillName, type Attempt } from '../lib/api'
import { Mastery } from './ui'

/** What an attempt practised and how far each skill moved. Shown only once it has been checked. */
export default function SkillsLearned({ attempt }: { attempt: Attempt }) {
  const debrief = attempt.debrief
  if (!debrief) return null
  return (
    <section aria-labelledby="skills-learned">
      <h3 id="skills-learned" className="mt-6 font-serif text-lg font-semibold">
        {debrief.card.resolved ? 'Skills learned' : 'Skills practised'}
      </h3>
      <ul className="mt-1 divide-y divide-line">
        {debrief.skills.map((skill) => {
          const change = attempt.skillChanges.find((c) => c.skill === skill)
          return (
            <li key={skill} className="py-2.5">
              <div className="mb-1.5 flex flex-wrap items-baseline justify-between gap-x-4">
                <b>{skillName(skill)}</b>
                {change && (
                  <span className="text-sm text-muted tabular-nums">
                    {change.before === change.after ? `Nothing added this time. You are at ${change.after} of 100.`
                      : change.after > change.before ? `This added ${Math.round((change.after - change.before) * 10) / 10}. You are now at ${change.after} of 100.`
                        : `Down from ${change.before} to ${change.after} of 100.`}
                  </span>
                )}
              </div>
              {change && <Mastery value={change.after} label={skillName(skill)} />}
            </li>
          )
        })}
      </ul>
      {attempt.countedUnder && <p className="mt-1 text-sm text-muted">These count under {attempt.countedUnder}. Choose it at the top of the page to see them in Progress.</p>}
      <p className="label mt-4">You practised how to</p>
      <ul className="mt-1 list-disc pl-5">{debrief.learningObjectives.map((o) => <li key={o}>{o}</li>)}</ul>
      {!!debrief.approaches?.length && (
        <>
          <p className="label mt-4">Ways to fix it</p>
          <ul className="reading mt-1 list-disc pl-5">{debrief.approaches.map((w) => <li key={w.how}>{w.how} <span className="text-muted">{w.when}</span></li>)}</ul>
        </>
      )}
      {!!debrief.takeaways?.length && (
        <>
          <p className="label mt-4">Worth remembering</p>
          <ul className="reading mt-1 list-disc pl-5">{debrief.takeaways.map((t) => <li key={t}>{t}</li>)}</ul>
        </>
      )}
    </section>
  )
}
