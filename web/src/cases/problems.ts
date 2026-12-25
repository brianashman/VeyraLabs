import { clinic } from './clinic'
import type { Case, Clue, Evidence, SpotName } from './types'

/** The place these problems happen in. */
export const place = clinic

/** What a spot says when a problem has nothing of its own to put there. */
const quiet: Record<SpotName, Clue> = {
  note: { lines: ['Milk is', 'in the fridge.'], title: 'A note', text: ['“Milk is in the fridge.”'], clue: 'The desk note has nothing on this.' },
  screen: { lines: ['Locked'], title: 'A locked screen', text: ['The screen is locked.'], clue: 'The laptop shows nothing.' },
  log: { lines: ['CHANGE LOG', '(no new entries)'], title: 'Change log', text: ['Nothing new has been written.'], clue: 'No change was logged.' },
  printout: { lines: ['Appointments', 'for Tuesday'], title: 'A printout', text: ['A list of appointments.'], clue: 'The printout is not about the server.' },
  bin: { lines: ['(a receipt)'], title: 'The bin', text: ['A sandwich receipt.'], clue: 'Nothing useful in the bin.' },
  board: { lines: ['FIRE EXIT', 'this way'], title: 'The board', text: ['Fire instructions.'], clue: 'The board has nothing on this.' },
  label: { lines: ['\\\\server'], title: 'The file server', text: ['A small tower, on and blinking.'], clue: 'The server is on.' },
  console: { lines: ['Locked'], title: 'The server’s screen', text: ['The screen is locked.'], clue: '' },
  memo: { lines: ['Order more', 'gloves'], title: 'The doctor’s memo', text: ['“Order more gloves.”'], clue: 'The memo is about gloves.' },
}

const cannotSave: Case = {
  machine: 'share',
  title: 'The clinic that cannot save',
  hints: [
    'Opening works and saving does not, over the network. Which two permission lists apply to a file opened through a share?',
    'The server has a list on the share and another on the folder. The stricter one wins. Compare them for Project Team.',
    'At the server, on the Share Permissions tab, set Project Team to Change. Naming the team is enough. Everyone is not needed.',
    'The same in the server’s PowerShell window: Grant-SmbShareAccess -Name Projects -AccountName "Project Team" -AccessRight Change -Force',
  ],
  messages: [
    { after: 20, from: 'Ana', text: 'Still cannot save. I have a referral that has to go before lunch.' },
    { after: 90, from: 'Sam', text: 'Just so you know, I am only covering today. I should not be able to see Projects.' },
  ],
  brief: 'Tuesday morning. Staff can open files in the Projects share (a shared folder) on the clinic’s Windows server, but they cannot save. Find out why before you change anything on the server. Start at the front desk: read the notes and talk to people.',
  exercise: { id: 'win-share-cannot-save', system: 'windows', name: 'The team can open the share but cannot save' },
  enough: 4,
  clues: {
    console: { lines: ['Server Manager', 'Sit down here'], title: 'The server', text: ['You are signed in as the practice administrator. What you change here stays changed until you put it back.'], clue: '' },
    note: { lines: ['Ana: opens fine,', 'SAVE says no.', 'Since Monday.'], title: 'Front desk note', text: ['“Ana: I can open Projects and read everything, but Save says no. Since Monday.”'], clue: 'Reading works, saving fails, since Monday.' },
    screen: { lines: ['Save As', 'You don’t have permission', 'to save in this location.', '\\\\server\\Projects'], title: 'On the consulting room laptop', text: ['A Save As box is still open:', '“You don’t have permission to save in this location.”', 'The location is \\\\server\\Projects, over the network.'], clue: 'The refusal is a permission error over the network.' },
    log: { lines: ['CHANGE LOG: server', 'Mon 18:10  Tidied share', 'permissions for the audit.', 'Took Everyone off.', 'Added Project Team.', 'Tested: opens fine. T.'], title: 'Server change log', text: ['Monday 18:10. “Tidied share permissions for the audit. Took Everyone off. Added Project Team. Tested: opens fine. T.”', 'He tested opening. He does not say he tried to save.'], clue: 'Share permissions were rewritten on Monday evening. Only opening was tested.' },
    printout: { lines: ['icacls C:\\Shares\\Projects', 'SERVER\\Project Team:(OI)(CI)(M)', 'BUILTIN\\Administrators:(F)', 'NT AUTHORITY\\SYSTEM:(F)'], title: 'Folder permissions (NTFS)', text: ['icacls C:\\Shares\\Projects', 'SERVER\\Project Team:(OI)(CI)(M)', 'M means Modify: the folder itself lets the team change files.'], clue: 'The folder (NTFS) lets Project Team modify.' },
    bin: { lines: ['Get-SmbShareAccess Projects', 'Administrators  Allow  Full', 'Project Team  Allow  Read'], title: 'Share permissions, thrown away', text: ['Get-SmbShareAccess -Name Projects', 'BUILTIN\\Administrators   Allow   Full', 'Project Team   Allow   Read', 'Over the network the share list and the folder list both apply, and the stricter one wins.'], clue: 'The share gives Project Team only Read.' },
    board: { lines: ['PROJECT TEAM', 'ana ✓', '', 'sam: not a member,', 'must not get in'], title: 'Who should be able to save', text: ['Project Team: ana.', 'sam is not a member and must not get in.'], clue: 'ana is in Project Team. sam being refused is correct.' },
    memo: { lines: ['Disk full', 'again,', 'I bet. A.O.'], title: 'The doctor’s memo', text: ['“Bet the server disk is full again. A.O.”', 'A guess. Is there anything that checks it?'], clue: 'Dr. Okafor guesses the disk is full. That is only a guess.' },
    label: { lines: ['\\\\server', 'C: 61% free'], title: 'The file server', text: ['A small tower, on and blinking. The label reads “C: 61% free”.'], clue: 'The disk is not full.' },
  },
  questions: [
    { ask: 'Why is saving refused?', choices: [
      { text: 'The disk is full', why: 'The server label shows plenty of free space.' },
      { text: 'Ana is not in Project Team', why: 'The staff board says Ana is in the team.' },
      { text: 'The folder only allows reading', why: 'The folder printout shows Modify.' },
      { text: 'The share only allows Project Team to read', right: true, why: 'The folder lets the team change files, but the share only lets them read. Over the network, the stricter of the two wins.' },
    ] },
    { ask: 'What is the right repair?', choices: [
      { text: 'Give Everyone full control of the share', why: 'Saving would work, but the share would no longer keep anyone out. Only the folder’s own list would.' },
      { text: 'Grant Project Team Change on the share', right: true, why: 'Grant-SmbShareAccess -Name Projects -AccountName ‘Project Team’ -AccessRight Change' },
      { text: 'Make Ana an administrator', why: 'It would work, but an administrator can change every account and read every file. Ana only needs to save.' },
    ] },
  ],
}

const cannotSignIn: Case = {
  machine: 'account',
  title: 'Back from leave, locked out',
  hints: [
    'Windows gives one reason at a time. Look at everything that was done when the leave began.',
    'An account can be disabled, expired and missing from a group all at once.',
    'At the server: enable jmorgan, clear the end date and add them to Inventory Operators. Not to Administrators.',
    'The same in the server’s PowerShell window, one line at a time: Enable-LocalUser jmorgan, then Set-LocalUser jmorgan -AccountNeverExpires, then Add-LocalGroupMember -Group "Inventory Operators" -Member jmorgan',
    'If J. gets in and the stock list still hangs, look at Services and the event log on the server.',
  ],
  messages: [
    { after: 20, from: 'J. Morgan', text: 'I am at the sign-in screen. The stock count is Friday.' },
    { after: 90, from: 'Dr. Okafor', text: 'If it is quicker to make them an administrator, please do not.' },
  ],
  brief: 'J. Morgan is back from leave and cannot sign in. J. Morgan also needs to manage stock again, as a member of the group Inventory Operators. There may be more than one thing wrong with the account, so check all of it. Give back only what the job needs. Start with the note at the front desk.',
  exercise: { id: 'win-account-blocked', system: 'windows', name: 'J. Morgan cannot sign in' },
  enough: 4,
  clues: {
    console: { lines: ['Server Manager', 'Sit down here'], title: 'The server', text: ['You are signed in as the practice administrator. What you change here stays changed until you put it back.'], clue: '' },
    note: { lines: ['J. Morgan is back!', 'Cannot sign in.', 'Stock count Friday.'], title: 'Front desk note', text: ['“J. Morgan is back from leave and cannot sign in. Stock count is Friday.”'], clue: 'jmorgan cannot sign in after leave, and has stock work to do.' },
    screen: { lines: ['jmorgan', 'Your account has been', 'disabled.'], title: 'The sign-in screen', text: ['“Your account has been disabled. Please see your system administrator.”', 'Windows shows one reason at a time.'], clue: 'The account is disabled. There may be more behind it.' },
    log: { lines: ['CHANGE LOG: accounts', 'jmorgan on long leave:', 'disabled, end date set,', 'taken out of', 'Inventory Operators.'], title: 'Accounts change log', text: ['“jmorgan on long leave: disabled the account, set an end date, took them out of Inventory Operators.”'], clue: 'Three changes were made when the leave began: disabled, end date, group removed.' },
    printout: { lines: ['Get-LocalUser jmorgan', 'Enabled        : False', 'AccountExpires : (past)'], title: 'Account details', text: ['Get-LocalUser jmorgan | Format-List *', 'Enabled: False', 'AccountExpires: a date that has passed'], clue: 'Disabled and expired are both set. Each blocks a sign-in by itself.' },
    bin: { lines: ['Inventory Operators', 'members:', '(jmorgan is not listed)'], title: 'Group members, thrown away', text: ['Get-LocalGroupMember “Inventory Operators”', 'jmorgan is not on the list.'], clue: 'jmorgan is not in Inventory Operators.' },
    memo: { lines: ['JM forgot', 'password.', 'Reset it. A.O.'], title: 'The doctor’s memo', text: ['“JM has just forgotten the password. Reset it. A.O.”', 'A guess. What does the sign-in screen say?'], clue: 'Dr. Okafor guesses a forgotten password. That is only a guess.' },
    board: { lines: ['ROLES', 'J. Morgan: stock', '(Inventory Operators)', 'Admins: IT only'], title: 'Who does what', text: ['J. Morgan: stock, through Inventory Operators.', 'Administrators: IT only.'], clue: 'The job needs Inventory Operators, not Administrators.' },
  },
  questions: [
    { ask: 'What is stopping J. Morgan?', choices: [
      { text: 'A forgotten password', why: 'The screen says the account is disabled. It says nothing about the password.' },
      { text: 'The account is disabled, and nothing else', why: 'That is one part of it. The account details also show an end date in the past, and jmorgan is no longer in the group.' },
      { text: 'Disabled, expired and out of Inventory Operators', right: true, why: 'All three were done when the leave began.' },
    ] },
    { ask: 'What is the right repair?', choices: [
      { text: 'Enable, remove the expiry, add to Inventory Operators', right: true, why: 'Enable-LocalUser, Set-LocalUser -AccountNeverExpires, Add-LocalGroupMember' },
      { text: 'Add jmorgan to Administrators', why: 'It is far more than stock work needs: an administrator can change every account on the server.' },
      { text: 'Make a second account', why: 'The old account would still be there, blocked and forgotten, and what it did before would not follow to the new one.' },
    ] },
  ],
}

/** Ordinary work for the practice: nothing is broken, something has to be set up. */
const newStarter: Case = {
  id: 'new-starter',
  hints: [
    'Work down the checklist: an account, the right group, then the laptop.',
    'At the server, create gmbeki with a strong temporary password and add Project Team.',
    'The account in the server’s PowerShell window, one line at a time: New-LocalUser gmbeki -Password (Read-Host -AsSecureString), then net user gmbeki /logonpasswordchg:yes, then Add-LocalGroupMember -Group "Project Team" -Member gmbeki',
    'On the laptop: the staff network, then map the Projects drive and add the reception printer.',
  ],
  messages: [{ after: 25, from: 'Ana', text: 'Grace is here, with a chair and a coffee. Grace cannot start work until the laptop is ready.' }],
  machine: 'starter',
  title: 'A new starter on Monday',
  brief: 'Grace Mbeki, a nurse, starts on Monday. Create a user account for her on the server, and make her new laptop reach the team’s shared files and the printer. Start with the form at the front desk.',
  enough: 0,
  clues: {
    console: { lines: ['Server Manager', 'New user'], title: 'The server', text: ['You are signed in as the practice administrator.'], clue: '' },
    note: { lines: ['NEW STARTER', 'Grace Mbeki', 'nurse, Monday', 'Projects + printing'], title: 'New starter form', text: ['Grace Mbeki, nurse. Starts Monday.', 'User name: first initial and surname.', 'She needs the Projects folder and printing at the front desk.', 'Temporary password, changed at first sign-in. A.O.'], clue: 'gmbeki needs Projects and the front desk printer, with a temporary password she must change.' },
    screen: { lines: ['Welcome', 'New laptop', 'Not set up'], title: 'Grace’s new laptop', text: ['Out of the box, on the consulting room desk.'], clue: 'The new laptop is in the consulting room.' },
    board: { lines: ['PROJECT TEAM', 'ana ✓', 'grace from Mon', '', 'sam: not a member'], title: 'Staff board', text: ['Project Team: ana, and Grace from Monday.'], clue: 'Grace belongs in Project Team.' },
    printout: { lines: ['WI-FI', 'Clinic-Staff: ours', 'Clinic-Guest:', 'patients only'], title: 'Wi-Fi card', text: ['Clinic-Staff is for practice computers.', 'Clinic-Guest is for patients and cannot reach the server.'], clue: 'Practice computers belong on Clinic-Staff.' },
    log: { lines: ['CHANGE LOG: server', 'Printers shared:', 'Reception (front desk)', 'Records: broken,', 'do not use. T.'], title: 'Server change log', text: ['“Printers shared: Reception, at the front desk. Records is broken, do not use. T.”'], clue: 'Use the Reception printer.' },
  },
  questions: [],
}

export const cases: Record<string, Case> = { 'win-share-cannot-save': cannotSave, 'win-account-blocked': cannotSignIn, 'new-starter': newStarter }

/**
 * A problem that has no clues of its own: its ticket is left on the desk, nothing gives the answer away, and the
 * notebook goes straight to the real machine. The ticket's placeholders are only filled when an attempt starts.
 */
export const fromTicket = (exercise: { id: string; title: string; ticket: string }): Case => {
  const ticket = exercise.ticket.replace(/\{\w+\}/g, 'A colleague')
  return {
    title: exercise.title,
    brief: 'There is a ticket (a written request for help) at the front desk. Read it, look around for clues, then fix the problem at the server.',
    exercise: { id: exercise.id, system: 'windows', name: exercise.title },
    enough: 1,
    hints: [
      'Where to look: the ticket on the front desk. It says what fails, and what must stay as it is.',
      'This one is fixed on a real machine. Open the notebook (Tab) and start it there. Its own hints wait beside its terminal.',
    ],
    clues: { note: { lines: ['TICKET', exercise.title], title: 'The ticket', text: [ticket], clue: ticket } },
    questions: [],
  }
}

/** Every spot in the place, filled for one problem. */
export const evidenceOf = (story: Case): Evidence[] =>
  (Object.keys(place.spots) as SpotName[]).filter((id) => id !== 'console' || story.machine).map((id) => ({ id, ...place.spots[id], ...(story.clues[id] ?? quiet[id]) }))
