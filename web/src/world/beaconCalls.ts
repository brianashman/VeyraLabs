/** Who rings during "The server that calls out": the two questions the story turns on, and the calls from the texts. */
import { calls, type Said } from './callsOutText'
import type { Call } from './dialogue'

const answer = (text: string, trust: number, followUp?: string): Said => ({ text, trust, followUp })
const own: Call[] = [
  { id: 'b_start', who: 'elena', when: '', delay: 0, text: 'The video wall says our remote desktop server keeps asking for a name nobody knows. It has done since Saturday. People are working on it now, so please find out before you break anything.', replies: [answer('I will look first and warn you before I change anything.', 8), answer('I may have to take it offline.', -4)] },
  { id: 'b_blame', who: 'elena', when: '', delay: 0, text: 'The partners will ask me who did this, and Marcus looked after that server. Was it Marcus? I want to give them a name.', replies: [answer('Not until I can show it. Somebody from outside did this.', 6), answer('Yes. It looks like Marcus left the door open.', 4), answer('Old shortcuts were left in place by the whole firm. That is not one person.', 10)] },
]

export const beaconCalls: Call[] = [...own, ...calls.map((c) => ({ id: c.id, who: c.who, when: c.trigger, delay: 0, text: c.text, replies: c.replies }))]
