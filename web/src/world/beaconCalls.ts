/** Who rings during "The server that calls out", and what can be said back. */
import { people, type Call } from './dialogue'

people.marcus.facts.f_marcus_apex = 'Marcus made the apex.support account for the contractor and nobody had it switched off. He would not trust the Sunday backup without looking through it.'

const answer = (text: string, trust: number, fact?: string) => ({ text, trust, fact })

export const beaconCalls: Call[] = [
  { id: 'b_start', who: 'elena', when: '', delay: 0, text: 'The video wall says our remote desktop server keeps asking for a name nobody knows. It has done since Saturday. People are working on it now, so please find out before you break anything.', replies: [answer('I will look first and warn you before I change anything.', 8), answer('I may have to take it offline.', -4)] },
  { id: 'b_morgan', who: 'morgan', when: '', delay: 0, text: 'Elena says it is about the server. For what it is worth, it was slow on Friday, and there was a man from the old IT firm in last week.', replies: [answer('That helps. Come and tell me if you remember more.', 8), answer('Probably unrelated.', -6)] },
  { id: 'b_marcus', who: 'marcus', when: '', delay: 0, text: 'I hear you are poking at my server. It ran fine for three years. What do you think is wrong with it?', replies: [answer('I do not know yet. What did you open for the contractor?', 8), answer('Something you left open, probably.', -15)] },
  { id: 'b_blame', who: 'elena', when: '', delay: 0, text: 'The partners will ask me who did this, and Marcus looked after that server. Was it Marcus? I want to give them a name.', replies: [answer('Not until I can show it. Somebody from outside did this.', 6), answer('Yes. It looks like Marcus left the door open.', 4), answer('Marcus opened it for a contractor, and nobody was asked to close it. That is on the firm, not one person.', 10)] },
  { id: 'b_devon', who: 'devon', when: '', delay: 0, text: 'ApexNet here. Marcus says you are looking at remote access. Our support account should not be in use any more. Is it?', replies: [answer('It signed in on Saturday. Was that you?', 8), answer('I cannot discuss it with you.', -10)] },
  { id: 'b_quiet', who: 'elena', when: '', delay: 0, text: 'The server has stopped answering and everyone has stopped working. Is that you? How long?', replies: [answer('Yes, I cut it off on purpose. I will ring you when it is safe.', 8), answer('No idea how long.', -8)] },
  { id: 'b_confess', who: 'marcus', when: '', delay: 0, text: 'You did not hang me out to dry. All right. I made the apex.support account for the contractor and never had it switched off. And look through the Sunday backup before you trust it.', replies: [answer('Thank you. That helps.', 8), answer('You should have said on Monday.', -8)] },
  { id: 'b_sour', who: 'marcus', when: '', delay: 0, text: 'So it was me, was it? Elena tells me you said so. Find the rest yourself.', replies: [answer('I said what it looked like. Help me get it right.', 10), answer('Fine.', -5)] },
]
