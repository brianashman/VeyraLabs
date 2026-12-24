import * as Dialog from '@radix-ui/react-dialog'
import { Search } from 'lucide-react'
import { useEffect, useState, type KeyboardEvent } from 'react'
import { useNavigate } from 'react-router'
import { request, skillName, type Exercise } from '../lib/api'
import type { InvestigationList } from '../lib/investigation'
import type { LessonList } from '../lib/lessons'
import { offered, sections } from '../lib/menus'
import { usePrefs } from '../lib/prefs'
import { settings } from '../lib/settings'
import { cn } from './ui'

type Entry = { kind: string; title: string; note: string; to: string; words?: string }
type Project = { id: string; title: string; category: string; openAttemptId: string | null }
type QuestionEntry = { id: string; category: string; prompt: string }

// Pages come from the tab menus, so a new area appears here without being listed again.
const pages: Entry[] = [...new Map(sections.flatMap((s) => s.items).map((i) => [i.to, { kind: 'Page', title: i.label, note: i.note, to: i.to }])).values()]

const settingEntries: Entry[] = settings.map((s) => ({ kind: 'Setting', title: s.name, note: s.description, to: `/settings/all?q=${s.id}`, words: s.keywords }))

/** Everything that can be opened, asked for afresh each time so new content is there without any list to keep. */
const sources: (() => Promise<Entry[]>)[] = [
  () => request<Exercise[]>('/api/exercises').then((all) =>
    all.map((e) => ({ kind: 'Problem', title: e.title, note: e.category, to: `/problems?start=${encodeURIComponent(e.id)}` }))),
  () => request<Project[]>('/api/projects').then((all) => all.map((p) => ({
    kind: 'Project', title: p.title, note: p.category, to: p.openAttemptId ? `/attempts/${p.openAttemptId}` : `/projects?start=${encodeURIComponent(p.id)}`,
  }))),
  () => request<LessonList>('/api/lessons').then((all) =>
    all.lessons.map((l) => ({ kind: 'Lesson', title: l.title, note: skillName(l.skill), to: `/learn/${encodeURIComponent(l.id)}` }))),
  () => request<InvestigationList>('/api/investigations').then((all) => all.investigations.map((i) => ({
    kind: 'Investigation', title: i.title, note: i.skills.map(skillName).join(', '),
    to: i.openAttemptId ? `/attempts/${i.openAttemptId}` : `/soc?view=investigations#${i.id}`,
  }))),
  () => request<QuestionEntry[]>('/api/questions/index').then((all) =>
    all.map((q) => ({ kind: 'Question', title: q.prompt, note: skillName(q.category), to: `/problems?view=questions&id=${encodeURIComponent(q.id)}` }))),
]

const MOST = 40

/** Whether two words differ by no more than one letter added, left out, changed or swapped. */
function near(a: string, b: string) {
  let i = 0
  while (i < a.length && a[i] === b[i]) i++
  const rest = (x: number, y: number) => a.slice(i + x) === b.slice(i + y)
  return rest(1, 1) || rest(1, 0) || rest(0, 1) || (a[i] === b[i + 1] && a[i + 1] === b[i] && rest(2, 2))
}

/** A typed word against the start of each word of a title, forgiving one slip in words of five letters or more. */
const roughly = (title: string, word: string) =>
  title.split(/[^\p{L}\p{N}]+/u).some((t) => word.length < 5 ? t.startsWith(word)
    : [-1, 0, 1].some((d) => near(word, t.slice(0, word.length + d))))

/** Entries holding every word typed. A title that starts with them comes first, then one that contains them. */
function matching(entries: Entry[], query: string) {
  const typed = query.trim().toLowerCase()
  if (!typed) return entries.filter((e) => e.kind === 'Page')
  const words = typed.split(/\s+/)
  const rank = (e: Entry) => {
    const title = e.title.toLowerCase()
    return title.startsWith(typed) ? 0 : title.includes(typed) ? 1 : words.every((w) => title.includes(w)) ? 2 : 3
  }
  const all = (e: Entry) => `${e.title} ${e.note} ${e.kind} ${e.words ?? ''}`.toLowerCase()
  const exact = entries.filter((e) => words.every((w) => all(e).includes(w)))
  // Only when nothing has the words as typed is a slip in the spelling forgiven.
  const found = exact.length ? exact : entries.filter((e) => words.every((w) => roughly(all(e), w)))
  return found.sort((a, b) => rank(a) - rank(b)).slice(0, MOST)
}

/** Ctrl+K, or the chosen key: type a few letters and press Enter to open any page, problem, question, lesson, project or investigation. */
export default function CommandPalette() {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [entries, setEntries] = useState<Entry[]>([...pages, ...settingEntries])
  const [at, setAt] = useState(0)
  const navigate = useNavigate()
  const { system, findShortcut } = usePrefs().prefs
  const label = findShortcut === 'off' ? '' : findShortcut.toUpperCase()

  useEffect(() => {
    const press = (event: globalThis.KeyboardEvent) => {
      if (event.key.toLowerCase() !== findShortcut || !(event.ctrlKey || event.metaKey) || event.altKey || event.shiftKey) return
      // In the terminal Ctrl+K belongs to the shell, and another open window or a VM task must be finished first.
      if ((event.target as Element | null)?.closest?.('.xterm')) return
      if (!open && document.body.hasAttribute('data-scroll-locked')) return
      event.preventDefault()
      setOpen(!open)
    }
    window.addEventListener('keydown', press)
    return () => window.removeEventListener('keydown', press)
  }, [open, findShortcut])

  useEffect(() => {
    if (!open) return
    setQuery('')
    setAt(0)
    let current = true
    // One list failing (no Veyra, say) leaves the others.
    void Promise.all(sources.map((load) => load().catch(() => [] as Entry[]))).then((lists) => current && setEntries([...pages, ...lists.flat(), ...settingEntries]))
    return () => { current = false }
  }, [open])

  const found = matching(entries.filter((e) => offered(e.to, system)), query)
  const chosen = Math.min(at, Math.max(0, found.length - 1))
  useEffect(() => {
    if (open) document.getElementById(`palette-${chosen}`)?.scrollIntoView({ block: 'nearest' })
  }, [open, chosen])

  const go = (entry: Entry) => {
    setOpen(false)
    navigate(entry.to)
  }
  const keys = (event: KeyboardEvent) => {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      if (found.length) setAt((chosen + (event.key === 'ArrowDown' ? 1 : found.length - 1)) % found.length)
    } else if (event.key === 'Enter' && found[chosen]) {
      event.preventDefault()
      go(found[chosen])
    }
  }

  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Trigger className="-m-1 flex cursor-pointer items-center gap-2 p-1 text-sm font-semibold text-muted hover:text-ink" aria-label={label ? `Find anything (Ctrl+${label})` : 'Find anything'}>
        <Search size={16} aria-hidden />
        {label && <kbd className="hidden border border-line px-1.5 font-mono text-xs font-normal 2xl:inline">Ctrl {label}</kbd>}
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="dialog-overlay fixed inset-0 z-40 bg-black/45" />
        <Dialog.Content aria-describedby={undefined}
          className="dialog-panel fixed top-[12vh] left-1/2 z-40 flex max-h-[70vh] w-[calc(100vw-2rem)] max-w-xl -translate-x-1/2 flex-col border border-rule border-t-3 border-t-accent bg-surface">
          <Dialog.Title className="sr-only">Find anything</Dialog.Title>
          <div className="border-b border-line p-3">
            <input role="combobox" aria-label="Find a page, problem, question, lesson, project or investigation" aria-expanded aria-controls="palette-list"
              aria-activedescendant={found.length ? `palette-${chosen}` : undefined} autoComplete="off" spellCheck={false}
              placeholder="Find a problem, lesson, question, page…" value={query} onKeyDown={keys}
              onChange={(e) => { setQuery(e.target.value); setAt(0) }} />
          </div>
          <ul id="palette-list" role="listbox" aria-label="Results" className="min-h-0 overflow-y-auto" data-lenis-prevent>
            {found.map((entry, i) => (
              <li key={entry.to} id={`palette-${i}`} role="option" aria-selected={i === chosen} onClick={() => go(entry)} onMouseMove={() => setAt(i)}
                className={cn('grid cursor-pointer grid-cols-[minmax(0,1fr)_auto] items-baseline gap-x-3 border-b border-l-3 border-b-line px-3 py-2',
                  i === chosen ? 'border-l-accent bg-sunk' : 'border-l-transparent')}>
                <span className="truncate font-serif font-semibold">{entry.title}</span>
                <span className="text-xs text-muted">{entry.kind}</span>
                {entry.note && <span className="col-span-2 truncate text-sm text-muted">{entry.note}</span>}
              </li>
            ))}
          </ul>
          {found.length === 0 && <p className="px-3 py-3 text-muted" aria-hidden>Nothing matches.</p>}
          {/* Always in the dialog, so that a screen reader hears it change. */}
          <p className="sr-only" role="status">{found.length === 0 ? 'Nothing matches.' : query.trim() ? `${found.length} result${found.length === 1 ? '' : 's'}` : ''}</p>
          <p className="border-t border-line px-3 py-1.5 text-xs text-muted">
            {query.trim() ? 'Arrows to move, Enter to open, Esc to close.' : 'Type to search everything. Arrows to move, Enter to open.'}
          </p>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
