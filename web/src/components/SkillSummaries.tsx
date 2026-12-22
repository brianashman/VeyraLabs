import { Loader2 } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'
import { post, skillName, useApi, when } from '../lib/api'
import { useAiReady } from '../lib/models'
import { ModelNeeded } from './ModelPicker'
import { Alert, Button, Section } from './ui'

type Count = { id: string; answered: number; right: number; hinted: number; tried: number; total: number }
type State = { summary: { strengths: string[]; improvements: string[]; at: string } | null; outdated: boolean; hasResults: boolean }

/** How the questions have gone in each topic. Plain counting, no model. */
export function QuestionCounts() {
  const { data, error } = useApi<Count[]>('/api/questions/summary')
  const answered = data?.reduce((n, c) => n + c.answered, 0) ?? 0
  const right = data?.reduce((n, c) => n + c.right, 0) ?? 0
  return (
    <Section id="questions" title="Questions" aside={answered > 0 && `${right} of ${answered} answers right`}>
      <Alert>{error}</Alert>
      {data && answered === 0 && <p className="mb-3 text-muted">None answered yet. <Link to="/problems?view=questions" className="link">Try a few</Link>.</p>}
      {data && (
        <div className="overflow-x-auto">
          <table className="w-full text-sm tabular-nums">
            <thead className="text-muted">
              <tr className="border-b border-ink text-right">
                <th scope="col" className="py-1 pr-3 text-left font-semibold">Topic</th>
                <th scope="col" className="px-2 py-1 font-semibold">Seen</th>
                <th scope="col" className="px-2 py-1 font-semibold">Answers</th>
                <th scope="col" className="px-2 py-1 font-semibold">Right</th>
                <th scope="col" className="py-1 pl-2 font-semibold">With hint</th>
              </tr>
            </thead>
            <tbody>
              {data.map((c) => (
                <tr key={c.id} className="border-b border-line text-right">
                  <th scope="row" className="py-1.5 pr-3 text-left font-normal">{skillName(c.id)}</th>
                  <td className="px-2 py-1.5 whitespace-nowrap">{c.tried} of {c.total}</td>
                  <td className="px-2 py-1.5">{c.answered}</td>
                  <td className="px-2 py-1.5">{c.right}</td>
                  <td className="py-1.5 pl-2">{c.hinted}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Section>
  )
}

/** The loaded model's short reading of the record, written only when asked and kept until asked again. */
export function AiSummary() {
  const { data, error, setData } = useApi<State>('/api/skills/summary')
  const { ready } = useAiReady()
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState('')

  const write = async () => {
    setBusy(true)
    setFailure('')
    try {
      setData(await post<State>('/api/skills/summary'))
    } catch (e) {
      setFailure((e as Error).message)
    }
    setBusy(false)
  }
  const points = (title: string, list: string[]) => list.length > 0 && (
    <>
      <h3 className="font-serif font-semibold">{title}</h3>
      <ul className="reading mb-3 list-disc pl-5">{list.map((line, i) => <li key={i}>{line}</li>)}</ul>
    </>
  )

  return (
    <Section id="summary" title="Strong points and next steps" aside="Written by your AI model">
      {data?.summary && (
        <>
          {points('Strong points', data.summary.strengths)}
          {points('To improve', data.summary.improvements)}
          <p className="mb-3 text-sm text-muted">
            Written {when(data.summary.at)}. A model can misread a record.{data.outdated && ' You have newer results since.'}
          </p>
        </>
      )}
      {data && !data.hasResults && <p className="mb-3 text-muted">Finish a problem or answer a question first.</p>}
      <ModelNeeded />
      <Button className="mt-2" variant="secondary" onClick={() => void write()} disabled={!ready || busy || !data?.hasResults}>
        {busy ? <><Loader2 size={16} className="animate-spin" /> Summing up…</> : data?.summary ? 'Write it again' : 'Sum up my progress'}
      </Button>
      <Alert>{failure || error}</Alert>
    </Section>
  )
}
