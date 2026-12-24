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
    <Page title="Skills" subtitle="How much of everything in the program you have done.">
      <SectionTabs set="Progress" />
      <Section title="Your skills" aside={data.skills.length > 0 && <>{data.skills.length} practiced so far<Hint about="the four stages">Early is 0 to 24, Developing 25 to 49, Capable 50 to 74, and Strong 75 and up.</Hint></>}>
        {data.skills.length === 0 && <p className="text-muted">Nothing yet. <Link to="/learn" className="link">Pass a lesson check</Link> or <Link to="/problems" className="link">solve a problem</Link> to start your profile.</p>}
        <div className="mb-6 border-b border-ink pb-5">
          <div className="mb-2 flex items-baseline justify-between gap-x-4">
            <h3 className="font-serif text-lg font-semibold">Everything</h3>
            <span className="text-muted"><span className="sr-only">{band(data.overall)}, </span><b className="text-ink tabular-nums">{data.overall}</b> / 100</span>
          </div>
          <Mastery value={data.overall} label="Everything" names />
        </div>
        <ul className="divide-y divide-line">
          {data.skills.map((s) => (
            <li key={s.skill} className="py-5 first:pt-0">
              <div className="mb-2 flex flex-wrap items-baseline justify-between gap-x-4">
                <h3 className="font-serif text-lg font-semibold">{skillName(s.skill)}</h3>
                <span className="text-muted"><b className="text-ink tabular-nums">{s.proficiency}</b> of a possible {s.ceiling}</span>
              </div>
              <Mastery value={s.proficiency} label={skillName(s.skill)} />
              <p className="mt-2 text-sm text-muted">
                {[
                  s.lessons > 0 && `${s.read} of ${s.lessons} lessons completed`,
                  s.work > 0 && `${s.solved} of ${s.work} problems, projects and investigations solved`,
                  s.bank > 0 && `${s.known} of ${s.bank} questions known`,
                  s.hints > 0 && `${s.hints} ${s.hints === 1 ? 'hint' : 'hints'} used`,
                  s.lastPracticed && `last ${when(s.lastPracticed)}`,
                ].filter(Boolean).join(' · ')}
              </p>
            </li>
          ))}
        </ul>
      </Section>
      <QuestionCounts />
      <AiSummary />
      <Section id="scoring" title="How this is scored">
        <p className="reading mb-3">
          In all there are {data.totals.lessons} lessons, {data.totals.problems} problems, {data.totals.projects} projects, {data.totals.investigations} investigations, the SOC alert queue
          and {data.totals.questions} questions, worth {data.totals.points} points. All of them together make 100, so it fills slowly.
        </p>
        <p className="reading">
          Every score is out of all the points in the program, so a skill can only reach its own share of them. A problem, project or investigation is worth
          five points per difficulty level, scaled by your best score. A lesson is two points for passing its check first time, or one on a
          later go. A question is one point, or half with a hint. Getting a
          question wrong takes its point back, and failing something you had solved halves its points until you solve it again.
          Items you delete stop counting. New problems and projects you publish raise the total, so a score can dip. AI-reworded
          questions count as their originals.
        </p>
      </Section>
    </Page>
  )
}
