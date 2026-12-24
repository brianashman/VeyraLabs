# Riverside Clinic

A small practice: one waiting room with the front desk, one consulting room, one records room with the file server.

## Who works there
- **Dr. Amara Okafor**, the doctor. Quick to guess, writes the guess on a sticky note.
- **Ana Reyes**, practice administrator. Member of Project Team.
- **Sam Lee**, locum. Has an account, is not in Project Team.
- **Tomas**, the visiting IT person. Came on Monday evening, is not reachable until noon.
- **J. Morgan**, looks after stock (second case).

## Case 1: the clinic that cannot save

**What happened.** On Monday at 18:10 Tomas tidied the permissions on the `Projects` share for an audit. He took
Everyone off and added Project Team, but with Read. The folder underneath already lets the team change files. He
tested that the share opens, not that it saves. On Tuesday morning Ana cannot save a referral letter.

| Clue | Where | What it says | Why it matters |
|---|---|---|---|
| Sticky note | Front desk | Opens fine, Save says no, since Monday | Narrows it: reading works, writing does not |
| Error box | Consulting room laptop | No permission to save in `\\server\Projects` | A permission refusal, over the network |
| Doctor's memo | Consulting room wall | "Disk is full again, I bet" | A wrong theory |
| Server label | On the file server | C: 61% free | Disproves the memo |
| Change log | Records room wall | Tidied share permissions, "tested: opens fine" | Disagrees with the desk note: only opening was tested |
| Folder printout | Records desk | `Project Team:(M)`, Administrators and SYSTEM full | The folder is not the problem |
| Share printout | Records bin | Project Team **Read**, Administrators Full | The share is the problem |
| Staff board | Waiting room | Ana in the team, Sam must not get in | Sets the limit on the fix |

**What proves the cause.** The share list says Read and the folder list says Modify. Over the network both apply and
the stricter one wins.

**The fix.** `Grant-SmbShareAccess -Name Projects -AccountName 'Project Team' -AccessRight Change -Force`. Giving
Everyone full control also saves, and leaves only one list between the data and every account.

## Case 2: back from leave, locked out

**What happened.** When J. Morgan went on long leave, Tomas disabled the account, gave it an end date and took it out
of Inventory Operators. Nobody undid it. The stock count is on Friday.

| Clue | Where | What it says | Why it matters |
|---|---|---|---|
| Sticky note | Front desk | Back, cannot sign in, stock count Friday | What the job needs |
| Sign-in screen | Consulting room laptop | "Your account has been disabled" | Only one of the reasons |
| Doctor's memo | Consulting room wall | "Forgot the password, reset it" | A wrong theory |
| Change log | Records room wall | Disabled, end date set, removed from the group | All three changes |
| Account printout | Records desk | `Enabled: False`, expiry date passed | Two separate blocks |
| Group printout | Records bin | jmorgan not listed | The third |
| Role board | Waiting room | Stock through Inventory Operators, admins are IT only | Not Administrators |

**The fix.** `Enable-LocalUser jmorgan`, `Set-LocalUser jmorgan -AccountNeverExpires`,
`Add-LocalGroupMember -Group 'Inventory Operators' -Member jmorgan`.

## Doing the work by hand

The server's screen (beside the server, records room) and the other computer are simulated; the case says so. The
repair is graded on the state it ends in, so any repair that works passes, and one that opens things up is shown as
working but unsafe.

## A new starter on Monday

Grace Mbeki, a nurse, needs an account (`gmbeki`), a place in Project Team, a strong temporary password she must change,
and a laptop on the staff Wi-Fi with the Projects drive and the Reception printer. Guest Wi-Fi cannot reach the server,
and the Records printer is broken. Page: `/case/new-starter`.
