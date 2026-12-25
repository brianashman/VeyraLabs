/** Who rings during "The server that calls out": the two questions the story turns on, and the calls from the texts. */
import { calls, type Said } from './callsOutText'
import type { Call } from './dialogue'

const answer = (text: string, trust: number, followUp?: string): Said => ({ text, trust, followUp })
const own: Call[] = [
  { id: 'b_start', who: 'elena', when: '', delay: 0, text: 'Since Saturday, STO-RDS01, our remote desktop server, has kept contacting an internet domain nobody here recognizes. Somebody outside may be controlling it. People are working on it right now, so find out what is wrong before you cut it off. Start at the video wall.', replies: [answer('I will look first, and warn you before I change anything.', 8), answer('I may have to take it offline.', -4)] },
  { id: 'b_ibrahim', who: 'ibrahim', when: '', delay: 0, text: 'Elena tells me the server is in your hands. I have to work from home tonight. Will you ring me yourself when it is safe to sign in?', replies: [answer('Yes. I will ring you when it is safe.', 6), answer('I cannot promise that.', -4)] },
  { id: 'b_kept', who: 'elena', when: '', delay: 0, text: 'You warned me first, so everyone had time to save. I will not forget that. And there is something you should know. I approved opening remote desktop to the internet myself. It was for the contractor, for two weeks, and nobody ever asked me to close it.', replies: [answer('Thank you. That matters.', 5)] },
  { id: 'b_broke', who: 'elena', when: '', delay: 0, text: 'You said you would warn me before you cut the server off. Half the floor just lost what they were typing. I am coming over.', replies: [answer('You are right, and I am sorry.', 3), answer('There was no time.', -6)] },
  { id: 'b_blame', who: 'elena', when: '', delay: 0, text: 'The partners will ask me whose fault this is, and Marcus looked after that server. Was it Marcus? I want to give them a name.', replies: [answer('Not until I can show it. Somebody from outside did this.', 6), answer('Yes. It looks like Marcus left the door open.', 4), answer('Old shortcuts were left in place by the whole firm. That is not one person.', 10)] },
]

export const beaconCalls: Call[] = [...own, ...calls.map((c) => ({ id: c.id, who: c.who, when: c.trigger, delay: 0, text: c.text, replies: c.replies }))]
