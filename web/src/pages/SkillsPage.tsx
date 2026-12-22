import { Link } from 'react-router'
import { Hint } from '../components/disclosure'
import SectionTabs from '../components/SectionTabs'
import { AiSummary, QuestionCounts } from '../components/SkillSummaries'
import { Loading, Mastery, Page, Section, band } from '../components/ui'
import { skillName, useApi, when, type Dashboard } from '../lib/api'

export default function SkillsPage() {
  const { data, error } = useApi<Dashboard>('/api/dashboard')
  if (!data) return <Loading error={error} />
  return (
    <Page title="Skills" subtitle="Estimates from what you have actually fixed.">
      <SectionTabs set="Progress" />
      <Section title="Your skills" aside={data.skills.length > 0 && <>{data.skills.length} practiced so far<Hint about="the four stages">Early is 0 to 24, Developing 25 to 49, Capable 50 to 74, and Strong 75 and up.</Hint></>}>
        {data.skills.length === 0 && <p className="text-muted">Nothing yet. <Link to="/problems" className="link">Submit a problem</Link> to start your profile.</p>}
        <ul className="divide-y divide-line">
          {data.skills.map((s) => (
            <li key={s.skill} className="py-5 first:pt-0">
              <div className="mb-2 flex flex-wrap items-baseline justify-between gap-x-4">
                <h3 className="font-serif text-lg font-semibold">{skillName(s.skill)}</h3>
                <span className="text-muted"><span className="sr-only">{band(s.proficiency)}, </span><b className="text-ink tabular-nums">{s.proficiency}</b> / 100</span>
              </div>
              <Mastery value={s.proficiency} label={skillName(s.skill)} names />
              <p className="mt-2 text-sm text-muted">
                {s.attempts > 0 ? `${s.resolved} of ${s.attempts} attempts resolved · ${s.hints} hints used` : 'No problems yet'}
                {s.questions > 0 && ` · ${s.questionsRight} of ${s.questions} questions right`}{s.lastPracticed && ` · last ${when(s.lastPracticed)}`}
              </p>
            </li>
          ))}
        </ul>
      </Section>
      <QuestionCounts />
      <AiSummary />
      <Section id="scoring" title="How this is scored">
        <p className="reading">
          Each skill moves toward a ceiling set by the exercise difficulty (25 per level), in proportion to your score, so one easy win
          never reads as mastery. An unresolved attempt takes away 15 percent. Repeating a solved exercise counts for much less. A question answered right the first time adds a little (half as much with a hint), never past Capable, and a wrong one takes a
          little away.
        </p>
      </Section>
    </Page>
  )
}
