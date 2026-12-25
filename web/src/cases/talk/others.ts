/** Who says what in the clinic's other two jobs. */
import type { Character } from '../../places/talk'
import { access, expired, reaches } from '../../site/model'
import type { CaseWorld } from './cannotSave'
import { stockFault } from '../clinicSite'

const morgan = ({ site }: CaseWorld) => site.accounts.jmorgan
const canSignIn = (w: CaseWorld) => !!morgan(w)?.enabled && !expired(w.site, 'jmorgan')
const counts = (w: CaseWorld) => !!morgan(w)?.groups.includes('Inventory Operators')
const admin = (w: CaseWorld, user: string) => !!w.site.accounts[user]?.groups.includes('Administrators')

export const accountTalk: Record<string, Character<CaseWorld>> = {
  ana: {
    name: 'Ana Reyes',
    greet: (w, m) => canSignIn(w) && admin(w, 'jmorgan') ? 'J. is in. With more buttons than I have, apparently.' : canSignIn(w) && counts(w) && !stockFault(w.site) ? 'J. is in and counting. Loudly.' : !m.met ? 'J. Morgan is back, tanned and locked out. Guess who they’re telling about it.' : 'J. is still hovering.',
    topics: [
      { id: 'what', ask: 'What did the screen say?', say: 'It said the account is disabled. But Windows only shows one problem at a time, so there may be more.', mood: 1 },
      { id: 'leave', ask: 'When did the leave start?', say: 'In March. Someone shut the account down for the leave, and changed more than one thing. It’s in the change log.', once: true },
      { id: 'try', ask: 'Can J. try signing in?', say: (w) => !canSignIn(w) ? 'They tried. It still won’t have them.' : counts(w) ? 'In, and the stock system opens. You’ve made a friend.' : 'They’re in! The stock system says they’re not allowed, though.' },
    ],
  },
  okafor: {
    name: 'Dr. Amara Okafor',
    greet: (w, m) => admin(w, 'jmorgan') ? 'Why is the stock keeper an administrator?' : !m.met ? 'Friday is the count. I would like a stock keeper who can keep stock.' : 'Well?',
    topics: [
      { id: 'password', ask: 'Did J. forget the password?', say: 'That was my first guess. Check what the sign-in screen says.', once: true },
      { id: 'admin', ask: 'Shall I just make them an administrator?', say: 'No. They manage the stock. They do not manage the server.', mood: -1, once: true },
      { id: 'needs', ask: 'What do they need to do the job?', say: 'Inventory Operators. It is on the staff board, which I wrote, and nobody reads.', mood: 1 },
    ],
  },
  morgan: {
    name: 'J. Morgan',
    greet: (w) => canSignIn(w) && admin(w, 'jmorgan') ? 'I’m in. There are a lot of buttons here that I don’t want.' : canSignIn(w) ? (counts(w) ? (stockFault(w.site) ? 'I am in, but the stock list will not open. It just sits there.' : 'In. The stock list opens. Thank you.') : 'I can sign in, but the stock list will not have me.') : 'Back one day, and the computer says no.',
    topics: [{ id: 'screen', ask: 'What exactly does it say?', say: 'That my account is disabled. I have not tried anything else; it did not get that far.', once: true }],
  },
  sam: {
    name: 'Sam Lee',
    greet: () => 'J. asked me if I could let them in. I can’t even let myself into the staff room.',
    topics: [{ id: 'saw', ask: 'Heard anything useful?', say: 'Only that there’s more than one thing wrong. J. says there always is.', once: true }],
  },
}

const grace = ({ site }: CaseWorld) => site.accounts.gmbeki
const ready = (w: CaseWorld) => !!grace(w) && reaches(w.site, 'grace', 'server') && access(w.site, 'gmbeki', 'Projects') === 'change'

export const starterTalk: Record<string, Character<CaseWorld>> = {
  ana: {
    name: 'Ana Reyes',
    greet: (w) => ready(w) && admin(w, 'gmbeki') ? 'Grace can save. Grace can do a lot more than that too, I hear.' : ready(w) ? 'Grace is already saving things. Show-off.' : 'Grace starts today. New laptop, no account, lots of enthusiasm.',
    topics: [
      { id: 'needs', ask: 'What does Grace need?', say: 'What I have, minus the sticky notes: Projects, and the printer by my desk. The reception one.', mood: 1 },
      { id: 'printer', ask: 'Which printer, exactly?', say: 'Reception. Not Records. If Grace prints to Records I find patients’ letters in the back room.', once: true },
      { id: 'how', ask: 'How is Grace getting on?', say: (w) => !grace(w) ? 'Can’t log in to anything yet. Is reading the fire notice.' : w.site.devices.grace.drives?.includes('Projects') ? 'Happy. Has found the Projects folder and, sadly, the fish.' : 'Has an account, says Grace, and nothing to click on.' },
    ],
  },
  okafor: {
    name: 'Dr. Amara Okafor',
    greet: (w) => admin(w, 'gmbeki') ? 'My new nurse is an administrator. On their first day. Explain.' : 'A new nurse. Be kind to Grace, and careful with the server.',
    topics: [
      { id: 'password', ask: 'What password should Grace have?', say: 'A strong temporary one that they must change. Not the welcome one. Everyone knows the welcome one.', mood: 1 },
      { id: 'admin', ask: 'Administrator, to save trouble later?', say: 'You are saving trouble the way a match saves on heating.', mood: -1, once: true },
    ],
  },
  sam: {
    name: 'Sam Lee',
    greet: () => 'So I’m not the new one any more. Excellent.',
    topics: [{ id: 'wifi', ask: 'Did you get the Wi-Fi password?', say: 'No. Make sure Grace ends up on the staff network, not the guest one like me.', once: true }],
  },
}

/** Who tells you how it went when you leave a computer after changing something, and what they say. */
export const reports: Record<string, { from: string; say: (world: CaseWorld) => string }> = {
  'win-share-cannot-save': { from: 'Ana', say: (w) => ({ change: access(w.site, 'sam', 'Projects') ? 'Saved. But Sam says Projects opens for them now too. Should it?' : 'Just tried it: saved! The referral is on its way. You’re a marvel.', read: 'Tried again. “You don’t have permission.” Still.', none: 'Um. Now Projects won’t open at all.' })[reaches(w.site, 'ana', 'server') && access(w.site, 'ana', 'Projects') || 'none'] },
  'win-account-blocked': { from: 'Ana', say: (w) => !canSignIn(w) ? 'Sat J. down to try. Still locked out.' : admin(w, 'jmorgan') ? 'J. is in. There are far more buttons on that screen than there should be.' : counts(w) && stockFault(w.site) ? 'J. is in, but the stock list just sits there.' : counts(w) ? 'J. is in and the stock system opens. Lovely.' : 'J. is in! But stock says they’re not allowed.' },
  'new-starter': { from: 'Ana', say: (w) => !grace(w) ? 'Grace still can’t sign in.' : ready(w) && admin(w, 'gmbeki') ? 'Grace can get to Projects. The laptop also lets Grace change nearly everything.' : ready(w) ? 'Grace can get to Projects. Nice work.' : !reaches(w.site, 'grace', 'server') ? 'Grace has an account now, but the laptop isn’t on the network yet.' : 'Grace can sign in, but Projects isn’t there yet.' },
}
