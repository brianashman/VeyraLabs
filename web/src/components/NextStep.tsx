import { Link } from 'react-router'
import { useApi, type Dashboard, type Exercise, type PathStep } from '../lib/api'
import { Button, Difficulty } from './ui'

export const stepLink = (step: PathStep) =>
  step.kind === 'lesson' ? `/learn/${step.id}` : step.kind === 'review' ? '/problems?view=questions' : `/problems?start=${step.id}`
export const stepAction = (step: PathStep) => step.kind === 'lesson' ? 'Read the lesson' : step.kind === 'review' ? 'Answer them' : 'Take this ticket'

/** Under a result: the one thing to do next, so a finished problem is never a dead end. */
export default function NextStepAfter({ current }: { current: string }) {
  const { data } = useApi<Dashboard>('/api/dashboard')
  const step = data?.path?.step
  // The problem just worked on has its own buttons to run it again.
  if (!step || (step.kind === 'problem' && step.id === current)) return null
  return (
    <section aria-label="Next step" className="note mt-6 [--note:var(--accent)]">
      <p className="label text-accent">Next step</p>
      <p className="mt-1 font-serif text-lg leading-snug font-semibold">{step.title}</p>
      <p className="mb-2 text-sm text-muted">{step.why}</p>
      <Button asChild size="sm"><Link to={stepLink(step)}>{stepAction(step)}</Link></Button>
    </section>
  )
}

export function StepDetails({ exercise }: { exercise: Exercise }) {
  return (
    <p className="mt-2 flex flex-wrap items-center gap-x-4 text-sm text-muted">
      <span>{exercise.category}</span><Difficulty level={exercise.difficulty} /><span>About {exercise.estimatedMinutes} minutes</span>
    </p>
  )
}
