import { ArrowRight, Award, CheckCircle2, Clock, Flame, Lock } from 'lucide-react'
import { motion } from 'motion/react'
import { Link } from 'react-router'
import GettingStarted from '../components/GettingStarted'
import { Ring } from '../components/visuals'
import { Badge, Button, Card, Loading, Meter, Page, cn } from '../components/ui'
import { skillName, useApi, type Attempt, type Dashboard } from '../lib/api'

export default function DashboardPage() {
  const { data, error } = useApi<Dashboard>('/api/dashboard')
  const { data: attempts } = useApi<Attempt[]>('/api/attempts')
  if (!data) return <Loading error={error} />

  const active = attempts?.find((a) => a.status === 'active')
  const stats = [
    { icon: CheckCircle2, label: 'Problems solved', value: data.resolved },
    { icon: Flame, label: 'Day streak', value: data.streakDays },
    { icon: Clock, label: 'Minutes practiced', value: data.minutesPracticed },
  ]

  return (
    <Page title="Dashboard" subtitle={data.completed === 0 ? 'Welcome. Fix something real to start your profile.' : 'Where you are, and what to work on next.'}>
      <GettingStarted solved={data.resolved > 0} />
      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="flex flex-wrap items-center justify-center gap-x-6 gap-y-3 text-center xl:flex-nowrap xl:justify-start xl:text-left">
          <Ring value={data.xpIntoLevel / data.xpForLevel} label={String(data.level)} caption="level" />
          <div>
            <p className="text-2xl font-bold tabular-nums">{data.xp} XP</p>
            <p className="text-sm text-muted">{data.xpForLevel - data.xpIntoLevel} XP to level {data.level + 1}</p>
          </div>
        </Card>

        <Card className="relative overflow-hidden lg:col-span-2">
          <div className="absolute -top-16 -right-10 h-48 w-48 rounded-full bg-accent/20 blur-3xl" />
          <Badge className="bg-accent/15 text-accent">{active ? 'In progress' : 'Recommended next'}</Badge>
          <h2 className="mt-3 text-2xl font-bold">{active?.title ?? data.next?.title ?? 'No exercises available'}</h2>
          <p className="mt-1 text-muted">{active ? 'Your environment is still set up.' : data.next?.reason}</p>
          <Button asChild size="lg" className="mt-5">
            <Link to={active ? `/attempts/${active.id}` : '/problems'}>
              {active ? 'Resume' : 'Open problems'} <ArrowRight size={18} />
            </Link>
          </Button>
        </Card>

        {stats.map(({ icon: Icon, label, value }, i) => (
          <motion.div key={label} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.05 * i }}>
            <Card className="flex items-center gap-4">
              <span className="grid h-11 w-11 place-items-center rounded-xl bg-accent/15 text-accent"><Icon size={20} /></span>
              <div>
                <p className="text-2xl font-bold tabular-nums">{value}</p>
                <p className="text-sm text-muted">{label}</p>
              </div>
            </Card>
          </motion.div>
        ))}

        <Card className="lg:col-span-2">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="font-bold">Skills</h2>
            <Link to="/skills" className="text-sm text-accent hover:underline">Details</Link>
          </div>
          {data.skills.length === 0 && <p className="text-sm text-muted">Skills appear after your first submitted problem.</p>}
          <ul className="space-y-3">
            {data.skills.slice(0, 5).map((s) => (
              <li key={s.skill}>
                <div className="mb-1 flex justify-between text-sm"><span>{skillName(s.skill)}</span><span className="text-muted tabular-nums">{s.proficiency}</span></div>
                <Meter value={s.proficiency} />
              </li>
            ))}
          </ul>
        </Card>

        <Card>
          <h2 className="mb-4 font-bold">Achievements</h2>
          <ul className="space-y-3">
            {data.achievements.map((a) => (
              <li key={a.id} className={cn('flex items-start gap-3', !a.earned && 'opacity-50')}>
                {a.earned ? <Award size={20} className="mt-0.5 text-warn" /> : <Lock size={20} className="mt-0.5 text-muted" />}
                <div>
                  <p className="text-sm font-semibold">{a.title}<span className="sr-only">{a.earned ? ' (earned)' : ' (locked)'}</span></p>
                  <p className="text-xs text-muted">{a.description}</p>
                </div>
              </li>
            ))}
          </ul>
        </Card>
      </div>
    </Page>
  )
}
