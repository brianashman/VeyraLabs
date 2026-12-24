import { Check, X } from 'lucide-react'
import type { Attempt } from '../lib/api'
import AttackPath from './AttackPath'
import { BoardResult, useBoardCheck, type Pin } from './EvidenceBoard'
import { stamp, type Option } from '../lib/investigation'
import { ExplanationReview, TutorChat } from './Debrief'
import { Fold } from './disclosure'
import SkillsLearned from './SkillsLearned'
import { Alert, cn } from './ui'
import { Score, reveal } from './visuals'

/** The result of work on logs: the score, each answer against the record, and what really happened. */
export default function CaseDebrief({ attempt, fresh, onChanged, reload, board }:
  { attempt: Attempt; fresh: boolean; onChanged: (next: Attempt) => void; reload: () => void; board?: { pins: Pin[]; stages: Option[] } }) {
  const { check, error } = useBoardCheck(attempt.id, attempt.debrief ? board?.pins : undefined)
  const card = attempt.debrief?.card
  if (!attempt.debrief || !card) return null
  return (
    <>
      <div ref={fresh ? reveal : undefined} className="appear mt-6 flex items-end justify-between gap-4">
        <div>
          <h2 className={cn('font-serif text-xl font-semibold', card.resolved ? 'text-good' : 'text-warn')}>{card.resolved ? 'Solved' : 'Not solved yet'}</h2>
          <p className="text-muted">{card.xp > 0 ? `+${card.xp} XP` : 'No XP this time. It will be worth another try.'}</p>
        </div>
        <Score value={card.score} fresh={fresh} />
      </div>
      <dl className="mt-3 text-sm">
        {card.breakdown.map((b) => (
          <div key={b.label} className="flex justify-between gap-3 py-0.5"><dt className="text-muted">{b.label}</dt><dd className="tabular-nums">{b.points > 0 ? '+' : ''}{b.points}</dd></div>
        ))}
      </dl>

      <h3 className="label mt-6 border-b border-line pb-1">Against the record</h3>
      <ol>
        {attempt.debrief.questions?.map((r, i) => (
          <li key={r.id} className="flex gap-2.5 border-b border-line py-2">
            {r.correct ? <Check size={18} strokeWidth={3} aria-label="Right" className="mt-0.5 shrink-0 text-good" /> : <X size={18} strokeWidth={3} aria-label="Wrong" className="mt-0.5 shrink-0 text-bad" />}
            <div className="min-w-0 break-words">
              <p>{i + 1}. {r.prompt}</p>
              <p className="text-sm text-muted">You: {r.given || 'no answer'}</p>
              {!r.correct && <p className="text-sm">The record: <b>{r.answer}</b></p>}
              {(r.explanation || r.evidence.length > 0) && (
                <Fold id={`investigation.${attempt.id}.${r.id}`} title="Why, and the evidence" titleClassName="text-sm">
                  {r.explanation && <p className="text-sm">{r.explanation}</p>}
                  {r.evidence.map((e) => <p key={e.id} className="font-mono text-xs text-muted">{stamp(e.time)} {e.host}: {e.summary}</p>)}
                </Fold>
              )}
            </div>
          </li>
        ))}
      </ol>

      {error && <Alert>{error}</Alert>}
      {board && check && <BoardResult check={check} {...board} />}
      <h3 className="mt-7 font-serif text-lg font-semibold">What happened</h3>
      <p className="reading mt-1 whitespace-pre-line">{attempt.debrief.rootCause}</p>
      <AttackPath attemptId={attempt.id} fresh={fresh} found={check?.found} />
      {attempt.explanation && (
        <>
          <h3 className="mt-6 font-serif text-lg font-semibold">Your explanation</h3>
          <blockquote className="reading mt-1 border-l-3 border-line pl-4 whitespace-pre-wrap text-muted">{attempt.explanation}</blockquote>
        </>
      )}
      <SkillsLearned attempt={attempt} />
      {attempt.explanation && <ExplanationReview attempt={attempt} onReviewed={(review) => onChanged({ ...attempt, review })} />}
      <TutorChat attempt={attempt} onAnswered={reload} />
    </>
  )
}
