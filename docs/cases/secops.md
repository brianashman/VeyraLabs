# The night the server started calling out

Stonebridge Accounting Group, a twelve-person firm with a small security operations room. You are called in on
Monday 9 March 2026, after a week in which `STO-RDS01`, the remote desktop server, started asking for a name nobody
knows. The logs are Veyra's `the-whole-break-in` with seed 4242, so they are the same every visit, and Veyra's own
answer key grades you. Times in the logs are UTC. The office is six hours behind (Central time).

## Who works there

| Who | What matters |
|---|---|
| IT administrator (`it.admin`, computer 10.20.10.100) | Checked the slow server on Tuesday afternoon |
| Ibrahim Lindqvist, accountant | Works from home on some days, from 192.0.2.61 |
| Office manager | Thinks the IT administrator did it |
| Contractor (gone) | Forwarded the remote desktop port to the internet months ago and left it open |

## What happened

1. **Tuesday and Wednesday nights.** An outsider at 198.51.100.189 tried common passwords on many accounts through the
   forwarded port.
2. **Wednesday 21:58.** One of them worked: `it.admin`. The session closed within seconds.
3. **Saturday 02:58.** The same account signed in from a second address, 198.51.100.226, looked around
   (`whoami /all` and more) and at 03:01 installed a service, `WinHealthSvc`.
4. **From then on** the server asks for `updates.winhealth-status.example` every ten minutes or so.

## The evidence in the room

| Where | What it says | What it is for |
|---|---|---|
| Video wall | The unknown name, asked again and again, starting Saturday | The starting thread |
| Analyst console | All the logs; records are pinned from here | The proof |
| Help desk slip, front desk | Tuesday 14:50: "remote desktop server is crawling" | Why the administrator ran commands |
| Sticky note, IT desk | Looked on Tuesday after three, from this desk | The daytime commands are the administrator's |
| Address label, IT computer | This computer is 10.20.10.100 | Tells the administrator's sessions from the others |
| Firewall tag, rack room | Port 3389 forwarded to 10.20.1.15, "remove after" | The way in |
| Contractor's work order, rack room | Forwarding set up last July, no end date | Why it was still open |
| Home working form, manager's desk | Ibrahim, home connection 192.0.2.61 | **Clears** an outside address |
| Door badge printout, by the entrance | The administrator left at 17:32 Wednesday; nobody came in on Saturday | Who was not there |
| Password notice, break corner | Eight characters, changed each season | Why guessing works |
| Manager's whiteboard | "IT did it? IT’s account, IT’s commands, same week" | **Misleading** theory to disprove |

## What proves the path

The firewall records connections from 198.51.100.189 to the server's port 3389, hundreds of failed sign-ins from that
address follow, then a success. Later a sign-in from 198.51.100.226, discovery commands in that session, the service
install, and the DNS requests. The administrator's Tuesday commands come from 10.20.10.100, while the badge log has
them in the building. Saturday's come from outside, with the building empty.

## The correct conclusion

A password spray from 198.51.100.189 got `it.admin`. The break-in session came from 198.51.100.226, the overnight
commands are the hostile ones, the service is `WinHealthSvc` and the name is `updates.winhealth-status.example`.
The administrator's account was used; the administrator did not do it.

## In the room

The **evidence board** shows what you pinned, each labelled with what it shows. The **report desk** asks Veyra's six
questions; after submitting you get the score, the board check and the attack path.

## Second incident: the box in the loading bay
Chosen from the first screen. It is Kestrel Freight's (the warehouse next door) and everything in it is simulated, on
the shared site model (`docs/site-model.md`). The room's tools stay; the papers, screens and starting state change.

- Jo Park, shift lead, lost badge B-014 on Friday. Jo works 07:00 to 16:00.
- Monday 19:01 and 19:05 that badge opens the bay door and the network closet. The bay camera sees a grey hooded
  jacket carry a small box to the closet and come back without it. The closet door camera has nothing from 19:00 to
  19:15, but it does that every evening for a firmware update, which the log shows for Sunday too.
- The box is on switch port 5: it looks at the stock server, guesses the scanner password, leaves a script that calls
  an outside name.
- To finish: revoke the badge and give Jo a new one, shut or secure the spare ports and save, end the session, stop and
  remove the script, reset the password, block the address, and write a rule that allows for Mo's mistyped PIN.
