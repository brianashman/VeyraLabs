/** Who says what in "The clinic that cannot save". Ana has the symptom, Dr. Okafor the history, Sam the other side. */
import type { Character } from '../../places/talk'
import type { Site } from '../../site/model'
import { access, reaches } from '../../site/model'
import type { Evidence } from '../types'

export type CaseWorld = { site: Site; read: Evidence['id'][] }

const anaCan = ({ site }: CaseWorld) => reaches(site, 'ana', 'server') ? access(site, 'ana', 'Projects') : undefined
const samCan = ({ site }: CaseWorld) => access(site, 'sam', 'Projects')

export const cannotSaveTalk: Record<string, Character<CaseWorld>> = {
  ana: {
    name: 'Ana Reyes',
    greet: (w, m) => anaCan(w) === 'change' ? 'It saved. I could kiss the server. I won’t.'
      : !m.met ? 'Oh good, you’re IT. My referral and I have been staring at each other since eight.'
      : m.mood < 0 ? 'You again. Still no.' : 'Any luck?',
    topics: [
      { id: 'what', ask: 'What happens when you save?', say: 'It opens fine. I type, I press save, and it tells me I don’t have permission. As if I’m a stranger.', mood: 1 },
      { id: 'when', ask: 'When did it start?', say: 'Monday. It was perfect on Friday. Whoever “tidied up” on Monday night owes me a coffee.', once: true },
      { id: 'try', ask: 'Try saving now, please.', say: (w) => ({ change: 'Saving… saved! First time since Monday. You’re staying for lunch.', read: 'Saving… “You don’t have permission.” Same as before.', none: 'Now it won’t even open. That’s… the opposite of better.' })[anaCan(w) ?? 'none'] },
      { id: 'again', ask: 'Did you try turning it off and on?', say: 'Twice. The laptop, not the server. I’m not touching the server, it hums at me.', mood: -1, once: true },
      { id: 'who', ask: 'Who else uses Projects?', say: 'Only the project team. Not the locums. Dr. Okafor is very firm about that.', once: true },
    ],
  },
  okafor: {
    name: 'Dr. Amara Okafor',
    greet: (w, m) => anaCan(w) === 'change' ? 'Ana has stopped sighing, so I assume you have succeeded.'
      : !m.met ? 'I have a patient at ten. Ask quickly.' : m.mood < 0 ? 'Still here?' : 'Yes?',
    topics: [
      { id: 'disk', ask: 'Do you think the disk is full?', say: (w) => w.read.includes('label') ? 'The label says sixty-one percent free? Then I was wrong. It happens. Once a year.' : 'It was full last spring. Look at the server before you take my word.' },
      { id: 'who-t', ask: 'Who is “T” in the change log?', say: 'Tom, who does our audit. He tightens things at six o’clock and goes home. He tests that they open. Just that.', when: (w) => w.read.includes('log'), mood: 1 },
      { id: 'rule', ask: 'Who should be able to save there?', say: 'The project team, and nobody else. If Sam can read it when you leave, I will be having words. With you.', once: true },
      { id: 'everyone', ask: 'Can I just give Everyone full control?', say: 'You may also leave the records on the bus. No.', mood: -1, once: true },
      { id: 'done', ask: 'It’s fixed. Want to check?', say: (w) => samCan(w) ? 'Sam can open it. That is not fixed, that is a different problem.' : anaCan(w) === 'change' ? 'Ana saves, Sam cannot peek. That is exactly what I asked for. Well done.' : 'Ana still cannot save. Come back when she can.' },
    ],
  },
  sam: {
    name: 'Sam Lee',
    greet: (w, m) => samCan(w) ? 'Er, I can see a Projects folder now. Should I?' : !m.met ? 'Don’t mind me, I’m only covering today.' : 'Still only covering.',
    topics: [
      { id: 'see', ask: 'Can you open Projects?', say: (w) => samCan(w) === 'change' ? 'Open it, edit it, probably delete it. I haven’t. Please take it back.' : samCan(w) === 'read' ? 'Yes, I can read everything. I’m fairly sure I’m not meant to.' : 'No. “You don’t have permission.” Which I think is the point.' },
      { id: 'saw', ask: 'Seen anything odd?', say: 'There’s a screwed-up page in the records room bin. Someone printed the share permissions and thought better of it.', once: true, mood: 1 },
      { id: 'day', ask: 'How’s your first day?', say: 'I’ve found the coffee and the fish. Nobody’s told me the Wi-Fi password. Strong start.', once: true, mood: 1 },
    ],
  },
}

/** For the clinic's other jobs: a word, until they have their own. */
export const passingTalk: Record<string, Character<CaseWorld>> = Object.fromEntries(Object.entries({
  ana: ['Ana Reyes', 'Busy morning. The phone has not stopped.'],
  okafor: ['Dr. Amara Okafor', 'I have a patient at ten. The server is all yours.'],
  sam: ['Sam Lee', 'Don’t mind me, I’m only covering.'],
}).map(([id, [name, line]]) => [id, { name, greet: () => line, topics: [] }]))
