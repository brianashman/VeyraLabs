import { Check, X } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Link, useParams } from 'react-router'
import CopyButton from '../components/CopyButton'
import { formatted } from '../components/Debrief'
import Demo from '../components/Demos'
import { Alert, Button, Difficulty, Loading, Page, Section, cn } from '../components/ui'
import { post, skillName, useApi } from '../lib/api'
import { askPartner } from '../lib/labContext'
import SourceLink from '../components/SourceLink'
import type { LessonResult, LessonView, WalkStep } from '../lib/lessons'

/** Commands taken one at a time, so there is a moment to guess what each will print. */
function Walk({ steps }: { steps: WalkStep[] }) {
  const [run, setRun] = useState(0)
  return (
    <ol className="mt-4 space-y-4">
      {steps.slice(0, run + 1).map((step, i) => (
        <li key={i} className="appear">
          <div className="flex items-start gap-1 bg-sunk px-3 py-2">
            <code className="block min-w-0 flex-1 overflow-x-auto py-1 font-mono text-sm whitespace-pre">$ {step.command}</code>
            <CopyButton text={step.command} />
          </div>
          {i < run ? (
            <div className="appear">
              {step.output && <pre tabIndex={0} className="overflow-x-auto border-x border-b border-line px-3 py-2 font-mono text-sm">{step.output}</pre>}
              <p className="reading mt-2">{formatted(step.note)}</p>
            </div>
          ) : (
            <Button size="sm" variant="secondary" className="mt-2" onClick={() => setRun(run + 1)}>Show what it prints</Button>
          )}
        </li>
      ))}
    </ol>
  )
}

function KnowledgeCheck({ lesson, again }: { lesson: LessonView; again: () => void }) {
  const [choices, setChoices] = useState<string[]>(() => lesson.checks.map(() => ''))
  const [result, setResult] = useState<LessonResult>()
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState('')
  const passed = !!result && result.right === result.total

  const send = async (event: FormEvent) => {
    event.preventDefault()
    setBusy(true)
    setFailure('')
    try {
      setResult(await post<LessonResult>(`/api/lessons/${lesson.id}/check`, { choices }))
    } catch (e) {
      setFailure((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <form onSubmit={send}>
      {lesson.checks.map((check, i) => {
        const answer = result?.answers[i]
        return (
          <fieldset key={check.id} disabled={busy || !!result} className="mb-6">
            <legend className="reading mb-2 font-semibold">{formatted(check.prompt)}</legend>
            {check.options.map((option) => {
              const right = answer && option === answer.answer
              const missed = answer && !answer.correct && option === choices[i]
              return (
                <label key={option} className={cn('flex cursor-pointer items-start gap-3 border-t border-line py-2', result && 'cursor-default', right && 'text-good', missed && 'text-bad')}>
                  <input type="radio" name={check.id} className="mt-1" checked={choices[i] === option}
                    onChange={() => setChoices(choices.map((c, n) => (n === i ? option : c)))} />
                  <span className="min-w-0 flex-1 font-serif break-words">{formatted(option)}</span>
                  {right && <span className="inline-flex items-center gap-1 text-sm font-semibold"><Check size={16} strokeWidth={3} aria-hidden /> Answer</span>}
                  {missed && <span className="inline-flex items-center gap-1 text-sm font-semibold"><X size={16} strokeWidth={3} aria-hidden /> Yours</span>}
                </label>
              )
            })}
            {answer && <p className={cn('note appear reading mt-2', answer.correct ? '[--note:var(--good)]' : '[--note:var(--warn)]')}>{formatted(answer.why)}</p>}
          </fieldset>
        )
      })}
      <Alert>{failure}</Alert>
      {result ? (
        <div role="status">
          <p className="font-semibold">{passed ? 'Passed. This lesson is complete.' : `${result.right} of ${result.total} right. Get them all to complete the lesson.`}</p>
          {result.before !== result.after && <p className="text-sm text-muted">{skillName(result.skill)}: {result.before} to {result.after}</p>}
          {!passed && <Button type="button" className="mt-3" onClick={again}>Try the check again</Button>}
        </div>
      ) : (
        <>
          <Button type="submit" disabled={busy || choices.some((c) => !c)}>Check my answers</Button>
          {choices.some((c) => !c) && <p className="mt-2 text-sm text-muted">Answer every question to check them.</p>}
        </>
      )}
    </form>
  )
}

function Lesson({ id }: { id: string }) {
  const { data: lesson, error, reload } = useApi<LessonView>(`/api/lessons/${id}`)
  const [go, setGo] = useState(0)
  if (!lesson) return <Loading error={error} />

  return (
    <Page title={lesson.title} subtitle={lesson.summary.replaceAll('`', '')} actions={<Link to="/learn" className="link text-sm">All lessons</Link>}>
      <p className="mb-6 flex flex-wrap items-center gap-x-4 text-sm text-muted">
        <span>{skillName(lesson.skill)}</span>
        <Difficulty level={lesson.difficulty} />
        <span>About {lesson.minutes} minutes</span>
        {lesson.after.length > 0 && <span>Builds on {lesson.after.map((a, i) => <span key={a.id}>{i > 0 && ', '}<Link to={`/learn/${a.id}`} className="link">{a.title}</Link></span>)}</span>}
        {lesson.completed && <span className="inline-flex items-center gap-1 font-semibold text-good"><Check size={14} strokeWidth={3} aria-hidden /> Completed</span>}
      </p>

      {lesson.parts.map((part, i) => (
        <Section key={part.title} title={part.title}>
          <div className="space-y-3">{part.text.map((text) => <p key={text} className="reading">{formatted(text)}</p>)}</div>
          {part.walk && <Walk steps={part.walk} />}
          {part.demo && <Demo name={part.demo} />}
          <Button size="sm" variant="ghost" className="mt-3 px-0" onClick={() => askPartner(`In "${lesson.title}", explain "${part.title}" another way, with an example.`)}>
            Ask to have this explained another way
          </Button>
          {i === lesson.parts.length - 1 && <SourceLink url={lesson.source} />}
        </Section>
      ))}

      <Section title="Check yourself" aside={`Passing first time adds ${lesson.points} points, a later go half`}>
        <KnowledgeCheck key={go} lesson={lesson} again={() => { setGo(go + 1); reload() }} />
      </Section>

      <Section title="Now do it" aside="Where this shows up for real">
        <ul className="divide-y divide-line">
          {lesson.practice.map((p) => (
            <li key={p.id} className="flex flex-wrap items-baseline justify-between gap-x-4 py-2.5 first:pt-0">
              <Link to={p.investigation ? '/soc?view=investigations' : p.project ? '/projects' : `/problems?start=${p.id}`} className="link">{p.title}</Link>
              <span className="text-sm text-muted">{p.investigation ? 'Investigation' : p.project ? 'Project' : 'Problem'}{p.solved && ' · solved'}</span>
            </li>
          ))}
        </ul>
        <p className="mt-3"><Link to={`/problems?view=questions&topic=${lesson.skill}`} className="link">Questions on {skillName(lesson.skill)}</Link></p>
        {lesson.following && (
          <Button asChild variant="secondary" className="mt-4 h-auto max-w-full py-1.5 whitespace-normal"><Link to={`/learn/${lesson.following.id}`}>Next lesson: {lesson.following.title}</Link></Button>
        )}
      </Section>
    </Page>
  )
}

export default function LessonPage() {
  const { id = '' } = useParams()
  // A new lesson starts afresh: nothing run, nothing answered.
  return <Lesson key={id} id={id} />
}
