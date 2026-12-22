import { motion } from 'motion/react'
import { Card, Loading, Meter, Page } from '../components/ui'
import { skillName, useApi, when, type Dashboard } from '../lib/api'

const band = (p: number) => (p >= 75 ? 'Strong' : p >= 50 ? 'Capable' : p >= 25 ? 'Developing' : 'Early')

export default function SkillsPage() {
  const { data, error } = useApi<Dashboard>('/api/dashboard')
  if (!data) return <Loading error={error} />
  return (
    <Page title="Skills" subtitle="Estimates from what you have actually fixed.">
      <Card className="mb-6 text-sm text-muted">
        <b className="text-ink">How this is scored.</b> Each skill moves toward a ceiling set by the exercise difficulty (25 per level),
        in proportion to your score, so one easy win never reads as mastery. An unresolved attempt takes away 15 percent.
        Repeating a solved exercise counts for much less.
      </Card>
      {data.skills.length === 0 && <p className="text-muted">Nothing yet. Submit a problem to start your profile.</p>}
      <div className="grid gap-4 md:grid-cols-2">
        {data.skills.map((s, i) => (
          <motion.div key={s.skill} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.05 }}>
            <Card>
              <div className="flex items-baseline justify-between">
                <h2 className="font-bold">{skillName(s.skill)}</h2>
                <span className="text-sm text-muted">{band(s.proficiency)} · <b className="text-ink tabular-nums">{s.proficiency}</b>/100</span>
              </div>
              <Meter value={s.proficiency} className="mt-3 h-3" />
              <p className="mt-3 text-xs text-muted">
                {s.resolved} of {s.attempts} attempts resolved · {s.hints} hints used{s.lastPracticed && ` · last ${when(s.lastPracticed)}`}
              </p>
            </Card>
          </motion.div>
        ))}
      </div>
    </Page>
  )
}
