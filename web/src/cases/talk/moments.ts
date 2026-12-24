/**
 * What people in the clinic come out with when something is true. Each is said once. Every condition is read from the
 * site, so nobody is pleased about a repair that leaves something open.
 */
import type { Memory, Moment } from '../../places/talk'
import { access, expired } from '../../site/model'
import { jobs, verdict, type JobId } from '../clinicSite'
import type { CaseWorld } from './cannotSave'

type When = (world: CaseWorld, memory: Memory) => boolean

const fixedAs = (job: JobId): When => ({ site }) => verdict(job, site) === 'fixed'
const queue = (people: number): When => (w) => (w.waiting ?? 0) >= people

const samCan: When = ({ site }) => !!access(site, 'sam', 'Projects')
const everyone: When = (w, m) => samCan(w, m) && !!(w.site.shares.Projects.access.Everyone ?? w.site.shares.Projects.folder?.Everyone)
const inTeam = ({ site }: CaseWorld) => site.accounts.sam.groups.includes('Project Team')
const intruder: When = (w, m) => samCan(w, m) && !everyone(w, m) && !inTeam(w)
const wideOpen: When = (w, m) => everyone(w, m) && access(w.site, 'sam', 'Projects') === 'change'
const samEdits: When = (w, m) => !everyone(w, m) && access(w.site, 'sam', 'Projects') === 'change'
const samReads: When = (w, m) => !everyone(w, m) && access(w.site, 'sam', 'Projects') === 'read'
const stuck: When = ({ site }) => access(site, 'ana', 'Projects') !== 'change'
const stillStuck: When = (w, m) => m.met && stuck(w, m)
const guessing: When = (w, m) => m.met && stuck(w, m) && !w.read.includes('label')

const morgan = ({ site }: CaseWorld) => site.accounts.jmorgan
const canSignIn = (w: CaseWorld) => morgan(w).enabled && !expired(w.site, 'jmorgan')
const madeAdmin: When = (w) => morgan(w).groups.includes('Administrators')
const newPassword: When = (w) => morgan(w).password !== jobs.account.site().accounts.jmorgan.password && !canSignIn(w)
const disabled: When = (w, m) => m.met && !morgan(w).enabled
const noStock: When = (w, m) => canSignIn(w) && !morgan(w).groups.includes('Inventory Operators') && !madeAdmin(w, m)

const shareFixed = fixedAs('share')
const share: Record<string, Moment<CaseWorld>[]> = {
  ana: [
    { id: 't051', when: everyone, say: 'Please don’t leave the folder open to everyone. I’d rather wait five more minutes.', replies: [
      ['I’m taking that entry off now.', 'Thank you. Those are patient letters.', 1],
      ['It can stay like that until lunch.', 'Then I have to tell Dr. Okafor. Sorry.', -1],
      ['I’ll give only the project team access.', 'Good. That’s all we need.', 1],
    ] },
    { id: 't054', when: intruder, say: 'Sam says Projects opens on that laptop. Sam isn’t on the project team.', replies: [
      ['I’m closing that now.', 'Thank you. Please check it afterwards.', 1],
      ['Sam is trustworthy. Don’t worry.', 'I like Sam too. The rule is still the rule.', -1],
      ['It’s good that Sam told us.', 'It is. Now please fix it.', 1],
    ] },
    { id: 'c001', when: stillStuck, say: 'I still can’t save the referral letter. The courier comes soon.', replies: [
      ['Keep the letter open. I’m working on it.', 'Okay. I won’t close it.', 1],
      ['Write it on paper for now.', 'All right. I’ll find a pad.', -1],
      ['Try again a bit later.', 'Tell me when to try.', 1],
    ] },
    { id: 't099', when: shareFixed, say: 'It’s working, and only the right people can get in. I can get on now.', replies: [
      ['Your description helped a lot.', 'I’m glad. I only told you what I saw.', 1],
      ['Good luck with the rest of the day.', 'Thanks. I have some catching up to do.', 1],
      ['Check the change log if it happens again.', 'I will. It is on the wall.', 1],
    ] },
    { id: 't078', when: queue(3), say: 'Three people are waiting at my desk. I’m still smiling, just about.', replies: [
      ['Thank you for keeping them calm.', 'I’ll manage for a bit longer.', 1],
      ['They can wait.', 'They have been waiting. Please hurry.', -1],
      ['I won’t interrupt you unless I have to.', 'That helps. Thank you.', 1],
    ] },
  ],
  okafor: [
    { id: 't055', when: intruder, say: 'Sam got into Projects? Only the project team should get in. It says so on the staff board.', replies: [
      ['I’ll put that right now.', 'Good. Tell me when Sam is shut out.', 1],
      ['It’s harmless for one day.', 'No. Those are my patients’ letters.', -1],
      ['I’ll fix it and then test it.', 'Do. I want to know it, not hope it.', 1],
    ] },
    { id: 't098', when: shareFixed, say: 'It all works, and nothing extra was left open. Thank you.', replies: [
      ['I’m glad it’s sorted.', 'So am I. Come in for coffee one day.', 1],
      ['That went better than I expected.', 'I won’t tell anyone you said that.', 1],
      ['I hope the waiting room clears quickly.', 'It will. Ana is good at that.', 1],
    ] },
    { id: 'c002', when: guessing, say: 'I think the disk is full. Shall I delete some old photos?', replies: [
      ['Don’t delete anything yet. I’ll check the space.', 'All right. I’ll leave them.', 1],
      ['Good idea. Go ahead.', 'Are you sure? We can’t get them back.', -1],
      ['Wait. I want to find the real cause first.', 'Fine. Tell me what you find.', 1],
    ] },
    { id: 't077', when: queue(2), say: 'Patients are waiting. Tell me honestly how long this will take.', replies: [
      ['Not long. I’m fixing one setting now.', 'Good. Thank you.', 1],
      ['I have no idea yet.', 'Then find out what you can and tell me.', -1],
      ['Can you write on paper for ten minutes?', 'Yes. We’ll do that for now.', 1],
    ] },
  ],
  sam: [
    { id: 'c005', when: wideOpen, say: 'Projects has just opened on the laptop, and I can change things. Is that right?', replies: [
      ['No. Please close it. I’m fixing it.', 'Closed. Thank you.', 1],
      ['Ignore it for now.', 'Okay, but it doesn’t feel right.', -1],
      ['Thank you for telling me.', 'I thought I’d better ask.', 1],
    ] },
    { id: 't057', when: samEdits, say: 'I don’t want to change a referral letter by mistake.', replies: [
      ['You won’t be able to. I’m fixing it.', 'Thank you. That’s a relief.', 1],
      ['Just be careful where you click.', 'I’d rather the computer stopped me.', -1],
      ['I’ll tell you when to try again.', 'Okay. I’ll wait here.', 1],
    ] },
    { id: 't053', when: samReads, say: 'I clicked on Projects and it opened. I closed it again straight away.', replies: [
      ['Thanks for telling me right away.', 'I thought you should know.', 1],
      ['Don’t mention that to Ana.', 'No. I’m not hiding it.', -1],
      ['I’ll fix who can open it now.', 'Good. I’d feel better if it stopped me.', 1],
    ] },
    { id: 't101', when: shareFixed, say: 'Everyone is typing again, and I can’t see anything I shouldn’t.', replies: [
      ['You were a big help today.', 'Thanks. I tried to stay out of trouble.', 1],
      ['It helped that you spoke up.', 'It seemed better than keeping quiet.', 1],
      ['See you next shift.', 'See you.', 1],
    ] },
    { id: 't079', when: queue(1), say: 'Shall I tell the people waiting what is going on?', replies: [
      ['Yes, please. That helps a lot.', 'Okay. I’ll go round now.', 1],
      ['No. Just stay quiet.', 'Okay. I’ll tidy the leaflets.', -1],
      ['Say we’re fixing a computer problem.', 'Short and true. I’ll do that.', 1],
    ] },
  ],
}

const accountFixed = fixedAs('account')
const account: Record<string, Moment<CaseWorld>[]> = {
  ana: [
    { id: 't059', when: madeAdmin, say: 'Why is J. Morgan an administrator now? The staff board says stock only.', replies: [
      ['My mistake. I’m fixing it.', 'Thank you for saying so.', 1],
      ['It was the fastest way to get J. in.', 'It also lets J. change everybody’s account.', -1],
      ['I’ll use the stock group instead.', 'That’s much better.', 1],
    ] },
    { id: 't099', when: accountFixed, say: 'It’s working, and only the right people can get in. I can get on now.', replies: [
      ['Your description helped a lot.', 'I’m glad. I only told you what I saw.', 1],
      ['Good luck with the rest of the day.', 'Thanks. I have some catching up to do.', 1],
      ['Check the change log if it happens again.', 'I will. It is on the wall.', 1],
    ] },
    { id: 't066', when: newPassword, say: 'Now J. Morgan has a new password to remember, and still can’t sign in.', replies: [
      ['I’m checking the account settings now.', 'Thank you. J. has waited long enough.', 1],
      ['It was worth a try, wasn’t it?', 'The message on the screen didn’t mention the password.', -1],
      ['I’ll check every box on the account.', 'Good. Then we won’t have to do it twice.', 1],
    ] },
    { id: 't078', when: queue(3), say: 'Three people are waiting at my desk. I’m still smiling, just about.', replies: [
      ['Thank you for keeping them calm.', 'I’ll manage for a bit longer.', 1],
      ['They can wait.', 'They have been waiting. Please hurry.', -1],
      ['I won’t interrupt you unless I have to.', 'That helps. Thank you.', 1],
    ] },
  ],
  okafor: [
    { id: 't060', when: madeAdmin, say: 'I like J. Morgan very much. But nobody needs to be an administrator to count stock.', replies: [
      ['Agreed. I’ll remove it.', 'Good. Leave admin rights to IT.', 1],
      ['Nothing bad will happen.', 'People usually say that just before it does.', -1],
      ['J. only needs Inventory Operators.', 'Then give J. that and nothing more.', 1],
    ] },
    { id: 't098', when: accountFixed, say: 'It all works, and nothing extra was left open. Thank you.', replies: [
      ['I’m glad it’s sorted.', 'So am I. Come in for coffee one day.', 1],
      ['That went better than I expected.', 'I won’t tell anyone you said that.', 1],
      ['I hope the waiting room clears quickly.', 'It will. Ana is good at that.', 1],
    ] },
    { id: 't065', when: newPassword, say: 'So you gave J. a new password, and nothing changed?', replies: [
      ['Right. I’ll find what is really blocking it.', 'Good. Start with what the screen says.', 1],
      ['At least the password is fresh now.', 'A fresh password doesn’t help if J. can’t sign in.', -1],
      ['I guessed wrong. I’ll look again.', 'Fine. Just look before you change things.', 1],
    ] },
    { id: 't077', when: queue(2), say: 'Patients are waiting. Tell me honestly how long this will take.', replies: [
      ['Not long. I’m fixing one setting now.', 'Good. Thank you.', 1],
      ['I have no idea yet.', 'Then find out what you can and tell me.', -1],
      ['Can you write on paper for ten minutes?', 'Yes. We’ll do that for now.', 1],
    ] },
  ],
  morgan: [
    { id: 't058', when: madeAdmin, say: 'Why can I see the admin tools now? I only need to count the stock.', replies: [
      ['I’m taking the admin rights off now.', 'Thank you. I don’t want to break anything.', 1],
      ['Keep them. It’s easier.', 'Easier until I delete something important.', -1],
      ['I’ll put you in Inventory Operators instead.', 'Yes, please. Just what I need for stock.', 1],
    ] },
    { id: 't100', when: accountFixed, say: 'I’m in, I can do the stock, and I’m not an administrator. I owe you a biscuit.', replies: [
      ['Happy to help you catch up.', 'Thank you. I have plenty to count.', 1],
      ['I will take that biscuit.', 'It’s yours.', 1],
      ['Welcome back from leave.', 'Thank you. It feels better now.', 1],
    ] },
    { id: 't064', when: newPassword, say: 'I typed the new password. It still won’t let me in.', replies: [
      ['Sorry. I should have read the message first.', 'That’s all right. Read it now.', 1],
      ['Try typing it more slowly.', 'I typed it fine. The computer still says no.', -1],
      ['I’ll check whether the account is off or expired.', 'Yes, please. It’s something else.', 1],
    ] },
    { id: 'c003', when: disabled, say: 'I still can’t sign in. It says my account is disabled, and I have empty trays to fill.', replies: [
      ['I’m checking your account now.', 'Thank you.', 1],
      ['I’ll reset your password again.', 'It doesn’t say the password is wrong.', -1],
      ['Can you count on paper for a bit?', 'Yes. I’ll start on the boxes.', 1],
    ] },
    { id: 'c008', when: noStock, say: 'I’m signed in, but I still can’t do anything with the stock.', replies: [
      ['I’ll check which groups you are in.', 'Thank you. That sounds right.', 1],
      ['Try restarting the laptop.', 'I did. It made no difference.', -1],
      ['I’ll fix that without making you an admin.', 'Good. I only want the stock.', 1],
    ] },
    { id: 't081', when: queue(1), say: 'Help the patients first. I can wait a few minutes with my stock count.', replies: [
      ['Thank you. I’ll be quick.', 'It’s fine. The count is not until Friday.', 1],
      ['Please wait over there.', 'All right. I’ll sit down.', -1],
      ['I’ll come straight back to you.', 'Thanks. I’ll have the stock list ready.', 1],
    ] },
  ],
  sam: [
    { id: 't063', when: madeAdmin, say: 'J. Morgan got admin rights? Do I get them too? I’m joking. Please don’t.', replies: [
      ['No. I’m taking them off J. as well.', 'Good. I wouldn’t know what to do with them.', 1],
      ['Maybe, if you ask nicely.', 'No, thank you.', -1],
      ['People only get what their job needs.', 'That sounds right.', 1],
    ] },
    { id: 't101', when: accountFixed, say: 'Everyone is typing again, and I can’t see anything I shouldn’t.', replies: [
      ['You were a big help today.', 'Thanks. I tried to stay out of trouble.', 1],
      ['It helped that you spoke up.', 'It seemed better than keeping quiet.', 1],
      ['See you next shift.', 'See you.', 1],
    ] },
    { id: 't069', when: newPassword, say: 'I heard J. groan from here. The new password didn’t work, did it?', replies: [
      ['No. I’m reading the message properly now.', 'Good luck.', 1],
      ['Please don’t tell anyone.', 'I won’t bring it up.', -1],
      ['Not yet, but I’m close.', 'I hope so. J. looks tired.', 1],
    ] },
    { id: 't079', when: queue(1), say: 'Shall I tell the people waiting what is going on?', replies: [
      ['Yes, please. That helps a lot.', 'Okay. I’ll go round now.', 1],
      ['No. Just stay quiet.', 'Okay. I’ll tidy the leaflets.', -1],
      ['Say we’re fixing a computer problem.', 'Short and true. I’ll do that.', 1],
    ] },
  ],
}

const starterFixed = fixedAs('starter')
const starter: Record<string, Moment<CaseWorld>[]> = {
  ana: [
    { id: 't099', when: starterFixed, say: 'It’s working, and only the right people can get in. I can get on now.', replies: [
      ['Your description helped a lot.', 'I’m glad. I only told you what I saw.', 1],
      ['Good luck with the rest of the day.', 'Thanks. I have some catching up to do.', 1],
      ['Check the change log if it happens again.', 'I will. It is on the wall.', 1],
    ] },
    { id: 't078', when: queue(3), say: 'Three people are waiting at my desk. I’m still smiling, just about.', replies: [
      ['Thank you for keeping them calm.', 'I’ll manage for a bit longer.', 1],
      ['They can wait.', 'They have been waiting. Please hurry.', -1],
      ['I won’t interrupt you unless I have to.', 'That helps. Thank you.', 1],
    ] },
  ],
  okafor: [
    { id: 't098', when: starterFixed, say: 'It all works, and nothing extra was left open. Thank you.', replies: [
      ['I’m glad it’s sorted.', 'So am I. Come in for coffee one day.', 1],
      ['That went better than I expected.', 'I won’t tell anyone you said that.', 1],
      ['I hope the waiting room clears quickly.', 'It will. Ana is good at that.', 1],
    ] },
    { id: 't077', when: queue(2), say: 'Patients are waiting. Tell me honestly how long this will take.', replies: [
      ['Not long. I’m fixing one setting now.', 'Good. Thank you.', 1],
      ['I have no idea yet.', 'Then find out what you can and tell me.', -1],
      ['Can you write on paper for ten minutes?', 'Yes. We’ll do that for now.', 1],
    ] },
  ],
  sam: [
    { id: 't101', when: starterFixed, say: 'Everyone is typing again, and I can’t see anything I shouldn’t.', replies: [
      ['You were a big help today.', 'Thanks. I tried to stay out of trouble.', 1],
      ['It helped that you spoke up.', 'It seemed better than keeping quiet.', 1],
      ['See you next shift.', 'See you.', 1],
    ] },
    { id: 't079', when: queue(1), say: 'Shall I tell the people waiting what is going on?', replies: [
      ['Yes, please. That helps a lot.', 'Okay. I’ll go round now.', 1],
      ['No. Just stay quiet.', 'Okay. I’ll tidy the leaflets.', -1],
      ['Say we’re fixing a computer problem.', 'Short and true. I’ll do that.', 1],
    ] },
  ],
}

export const moments: Record<JobId, Record<string, Moment<CaseWorld>[]>> = { share, account, starter }
