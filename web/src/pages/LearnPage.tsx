import { Check } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import SectionTabs from '../components/SectionTabs'
import { Button, Difficulty, Loading, Page, Section } from '../components/ui'
import { skillName, useApi } from '../lib/api'
import { askPartner } from '../lib/labContext'
import type { LessonList } from '../lib/lessons'

export default function LearnPage() {
  const { data, error } = useApi<LessonList>('/api/lessons')
  const [wanted, setWanted] = useState('')
  if (!data) return <Loading error={error} />

  const words = wanted.toLowerCase().split(/\s+/).filter(Boolean)
  const shown = data.lessons.filter((l) => {
    const text = `${l.title} ${l.summary} ${skillName(l.skill)}`.toLowerCase()
    return words.every((w) => text.includes(w))
  })
  const skills = [...new Set(shown.map((l) => l.skill))]
  const teach = (event: FormEvent) => {
    event.preventDefault()
    if (wanted.trim()) askPartner(`Teach me ${wanted.trim()}. Take one idea at a time and check I follow before going on.`)
  }

  return (
    <Page title="Learn" subtitle="Short lessons, each ending in a check and something to fix.">
      <SectionTabs set="Learn" />
      {data.next && (
        <Section title="Start here">
          <p className="font-serif text-xl font-semibold"><Link to={`/learn/${data.next.id}`} className="hover:text-accent">{data.next.title}</Link></p>
          <p className="mt-1 text-muted">{data.next.reason}</p>
          <Button asChild className="mt-3"><Link to={`/learn/${data.next.id}`}>Read the lesson</Link></Button>
        </Section>
      )}

      <Section title="Find a topic">
        <form onSubmit={teach} className="flex flex-wrap gap-2">
          <input className="min-w-0 flex-1 basis-60" value={wanted} onChange={(e) => setWanted(e.target.value)} maxLength={200}
            placeholder="For example: permissions, or Terraform" aria-label="What do you want to learn?" />
          <Button type="submit" variant="secondary" disabled={!wanted.trim()}>Ask your lab partner to teach it</Button>
        </form>
        <p className="mt-2 text-sm text-muted">
          Typing narrows the lessons below. For anything they do not cover, the lab partner can teach it with your AI model, which can get facts wrong.
          The request goes in its message box for you to send.
        </p>
      </Section>

      {shown.length === 0 && <p className="py-6 text-muted" role="status">No lesson covers that yet. Ask your lab partner with the button above, or clear the box to see every lesson.</p>}
      {skills.map((skill) => {
        const lessons = shown.filter((l) => l.skill === skill)
        return (
          <Section key={skill} title={skillName(skill)} aside={`${lessons.filter((l) => l.completed).length} of ${lessons.length} completed`}>
            <ul className="divide-y divide-line">
              {lessons.map((l) => (
                <li key={l.id} className="py-4 first:pt-0 last:pb-0">
                  <h3 className="font-serif text-lg leading-snug font-semibold"><Link to={`/learn/${l.id}`} className="link">{l.title}</Link></h3>
                  <p className="mt-1">{l.summary.replaceAll('`', '')}</p>
                  <p className="mt-1 flex flex-wrap items-center gap-x-4 text-sm text-muted">
                    <Difficulty level={l.difficulty} />
                    <span>About {l.minutes} minutes</span>
                    {l.completed && <span className="inline-flex items-center gap-1 font-semibold text-good"><Check size={14} strokeWidth={3} aria-hidden /> Completed</span>}
                    {!l.completed && l.tried && <span className="font-semibold">Check not passed yet</span>}
                  </p>
                </li>
              ))}
            </ul>
          </Section>
        )
      })}
    </Page>
  )
}
