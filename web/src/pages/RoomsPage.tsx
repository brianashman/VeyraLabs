import { Check } from 'lucide-react'
import { Link, useParams } from 'react-router'
import SectionTabs from '../components/SectionTabs'
import { Button, Loading, Page, Section } from '../components/ui'
import { skillName, useApi } from '../lib/api'
import { roomName, type Room, type RoomTask } from '../lib/rooms'

const verbs = { lesson: 'Read', problem: 'Fix', project: 'Build', investigation: 'Investigate', questions: 'Answer' }

const taskLink = (task: RoomTask) =>
  task.kind === 'lesson' ? `/learn/${task.id}`
    : task.kind === 'problem' ? `/problems?start=${task.id}`
      : task.kind === 'project' ? '/projects'
        : task.kind === 'investigation' ? '/soc?view=investigations'
          : `/problems?view=questions&topic=${task.id}`

const taskName = (task: RoomTask) =>
  task.kind === 'questions' ? `${task.target} questions on ${skillName(task.id)} (${task.count} right so far)` : task.title

const Progress = ({ room }: { room: Room }) => (
  <span className={room.done === room.tasks.length ? 'inline-flex items-center gap-1 font-semibold text-good' : ''}>
    {room.done === room.tasks.length && <Check size={14} strokeWidth={3} aria-hidden />}
    {room.done} of {room.tasks.length} tasks done
  </span>
)

export default function RoomsPage() {
  const { id } = useParams()
  const { data, error } = useApi<Room[]>('/api/rooms')
  if (!data) return <Loading error={error} />

  const room = data.find((r) => r.id === id)
  if (room) return <RoomView room={room} />

  const next = data.find((r) => r.why)
  return (
    <Page title="Rooms" subtitle="One topic at a time: read it, fix something with it, then answer questions on it.">
      <SectionTabs set="Learn" />
      {id && <p className="py-4 text-muted" role="status">There is no room of that name for this system.</p>}
      {next && (
        <Section title="Start here">
          <p className="font-serif text-xl font-semibold"><Link to={`/rooms/${next.id}`} className="hover:text-accent">{roomName(next)}</Link></p>
          <p className="mt-1 text-muted">{next.why}</p>
          <Button asChild className="mt-3"><Link to={`/rooms/${next.id}`}>Open the room</Link></Button>
        </Section>
      )}
      <Section title="All rooms">
        <ul className="divide-y divide-line">
          {[...data].sort((a, b) => roomName(a).localeCompare(roomName(b))).map((r) => (
            <li key={r.id} className="py-4 first:pt-0 last:pb-0">
              <h3 className="font-serif text-lg leading-snug font-semibold"><Link to={`/rooms/${r.id}`} className="link">{roomName(r)}</Link></h3>
              <p className="mt-1 flex flex-wrap items-center gap-x-4 text-sm text-muted"><Progress room={r} /><span>About {r.minutes} minutes of reading</span></p>
            </li>
          ))}
        </ul>
      </Section>
    </Page>
  )
}

function RoomView({ room }: { room: Room }) {
  const next = room.tasks.findIndex((t) => !t.done)
  return (
    <Page title={roomName(room)} subtitle={next < 0 ? 'You have done everything in this room.' : 'Work down the list. You can come back at any time.'}
      actions={<Link to="/rooms" className="link text-sm">All rooms</Link>}>
      <p className="text-sm text-muted"><Progress room={room} /></p>
      <Section title="Tasks">
        <ol className="divide-y divide-line">
          {room.tasks.map((task, i) => (
            <li key={`${task.kind}-${task.id}`} className="flex flex-wrap items-center gap-x-4 gap-y-1 py-3">
              <span className="w-6 text-muted tabular-nums">{task.done ? <><Check size={16} strokeWidth={3} className="text-good" aria-hidden /><span className="sr-only">Done</span></> : i + 1}</span>
              <span className="min-w-0 flex-1 basis-60">{verbs[task.kind]}: <Link to={taskLink(task)} className="link">{taskName(task)}</Link></span>
              {i === next && <Button asChild className="max-sm:ml-9"><Link to={taskLink(task)}>Do this next</Link></Button>}
            </li>
          ))}
        </ol>
        <p className="mt-4 text-sm text-muted">
          Stuck on a problem? Its page can walk you through it with your AI model. Want more practice?{' '}
          <Link to={`/ask?wish=${encodeURIComponent(`Something about ${skillName(room.skill).toLowerCase()}`)}`} className="link">Ask for a lab</Link>.
        </p>
      </Section>
    </Page>
  )
}
