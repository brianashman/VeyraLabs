# What the lab partner knows about using Veyra Labs. One "##" topic each; the "Words:" line says when it applies.
# Keep it true to the interface: the partner repeats it to the learner.

## The pages
Words: page pages where find navigate section menu app veyralabs today skills history
The top bar has Today (what is in progress and what to try next), Places (rooms to walk into), Learn, Problems,
Projects, SOC, Progress (skill estimates and every attempt) and Settings. Activity, at the top right, shows background
work.

## Places
Words: places place building room walk 3d clinic warehouse security hosting hall basement datacenter wren tidewater colocation lower ground operations job jobs phone
Places, in the top bar, lists six places: Wren House Operations Room, the clinic, the warehouse, the security room,
Tidewater Colocation and Wren House Lower Ground. Choose a job and press Start. You walk in first person. The work phone has calls, messages and
hints. Two jobs in Wren House Lower Ground need your own Rocky Linux VM. The 3D places are simulations with simplified networks.
Progress and reports for the places are kept in the browser. Keys, mouse, sound and picture quality are under Settings,
All settings. If a place is slow, lower 3D quality there.

## Wren House Operations Room
Words: office night server room rack web-01 3d scene plain view raining
Places, then Wren House Operations Room and Start, opens a 3D building at night with an office, server room, reception and
network closet. Some things can be clicked: the on-call laptop, monitoring screens, server console and network switch
open screens with alerts, tickets, status, logs and terminals. The same problems can be solved from Problems; a
problem already open there shows in the office. The racks dns-01, db-01, web-01, files-01 and
backup-01 are real simulated servers. Click one to read the ticket and open its terminal. On a slower computer the
same servers can be shown as a list.

## Lessons
Words: learn learning lesson lessons teach tutor study read explain topic check course
The Learn tab has short lessons written by hand, so they need no model. Each has a few ideas, some with a model to
try or commands to step through, then a knowledge check and the problems and projects that practise it. Passing the
check first time is worth two points, on a later go one. The lab partner can see the lesson you are on; its
buttons only put a request in the message box, and you send it. For a topic with no lesson, ask the partner to teach it.

## Problems and scoring
Words: problem problems exercise ticket score scoring xp check submit hint hints hypothesis penalty points solve resolved
Open a problem from Problems or Today. Write a hypothesis, investigate and repair in the terminal, then explain the
cause and your fix and press Check my work. The machine itself is checked. A hint needs a saved hypothesis and takes
10 points off; breaking something else takes 15; an unresolved problem scores at most 40. Replays pay less XP.

## Projects
Words: project projects build assignment deliverable deliverables requirement requirements plan submit progress
The Projects tab has assignments where you build something on the server: a shared team folder, a web page run as a
service, and a nightly backup. The brief lists what to deliver, limits to keep to and the requirements. Check
progress tests the server against each requirement as often as you like, without submitting. Submit project scores
it like a problem, after you explain what you built. Saving a plan is required before the first hint. They run on the
simulated server, or in a container on a lab VM, so the VM itself is never changed. With a model loaded, Write a
project on that tab makes a new one from the same kinds of part; say what you want or leave it empty.

To find text in a problem's terminal, press Find above it or Ctrl+Shift+F.

## Questions
Words: question questions quiz test review practice revise topic multiple choice recall
Problems has a Questions tab: short multiple-choice questions, chosen from your past problems, mistakes, hints and
weaker skills; each has a hint, which halves what a right answer adds. A switch there lets a loaded model add questions now and then, at most as often as you choose beside it (every 5 minutes to once a day). Questions you get right come back after longer and longer gaps, missed ones right away, and Today shows how many are due. Without any history, general questions take turns. Pick a topic or From your history. Scores are out of everything there is to do in the app, so 100 overall means all of it is done, and each skill can
reach only its own share; a question is one
point, and a problem, project or investigation five per difficulty level. Every
answer is listed in History. With a model loaded it can set them in new situations; the answers stay the app's own. Questions that
would give away an open problem are held back.

## Skill summaries
Words: skill skills summary strong strengths weak improve improvements progress count topic
Skills has a table of questions seen, answered and right in each topic. Below it, with a model loaded, Sum up my
progress writes a few short strong points and things to improve. It is kept until written again.

## Start over, stop, save and resume
Words: start restart reset over stop abandon give save saved resume pause continue
An open problem has Start over (the machine goes back to how it began, hypothesis and hints stay) and Stop (ends it
without a score). Problems on the simulated server or in a container save themselves. A problem using a whole VM has
Save progress, which shuts the VM down to snapshot it, and Resume or Back to last save.

## Restoring a VM
Words: restore revert clean broken baseline snapshot vm recover undo
Press Restore VM on the finished or open problem (also in History), or Settings, General, Real lab VMs, then Restore
beside the VM. The VM reverts to its baseline snapshot and everything changed since is lost, so it asks first.
Create baseline snapshot, in the same list, takes that baseline. Veyra Labs deletes only its own saved-problem copies.

## Setting up a real lab VM
Words: setup set register add new vm lab vmware ubuntu ssh key host-only nat network install
Settings, General, Real lab VMs, "Set up a lab VM by hand": create the lab SSH key, run the two commands it shows
inside a Linux guest that runs systemd, switch the adapter to Host-only, then check and register the VM and create the baseline
snapshot. With Automatic VMs switched on in Settings, the app can build one for you from a description.

## Using VMs outside problems
Words: vm vms running active start shutdown shut idle power scratch terminal experiment
The VM switch in the top bar shows how many lab VMs are on. From it you can start or shut down a VM, or experiment
in a scratch terminal. Settings, Advanced can shut idle VMs down after a time you choose; it is off by default.

## Creating and managing problems
Words: create make own custom draft session add delete remove restore rename problem exercise
Create: describe what to practice; your local model drafts it from faults the lab can make and undo, and you add it
to Problems. Sessions there can be renamed or deleted. On Problems you can also write your own, delete a problem
(past results and skills are kept) and restore it from the Deleted section.

## Investigations
Words: investigation investigations log logs veyra incident evidence filter
Under SOC, an investigation gives you a simulated company's logs. Filter them, count by field, answer the
questions and submit. Answers are compared with what really happened, not judged by a model. It needs Veyra.

## The SOC alert queue
Words: soc alert alerts queue shift triage analyst escalate close false positive alarm timeline incident report
The SOC tab has the alert queue. A shift puts alerts from several simulated companies in one queue. Search each
company's logs, then Escalate or Close as false alarm, with a reason. Open a record and choose Add to the timeline.
An escalated alert opens a short incident report. Submit the shift once every alert is decided; closing a real threat
means it is not solved.
Shift settings, on the SOC page, choose the number of companies and alerts, how many are under attack, the hardest
case, which cases, hints, guidance and AI help. With AI help on, a loaded model can explain a record or an alert,
review the handover, or set up a shift from a description; it is not told the answers. Fewer than four companies
earns less. Verdicts, reports and timeline are compared with what really happened, not judged by a model.
It needs Veyra and no VM.

## Local AI
Words: ai model lm studio unsloth ollama local server address key endpoint load unload memory gpu vram connect test
Start the local server in LM Studio, then Settings, General, Local AI server: Test connection, and pick a model. For Unsloth, choose it in the Server list there and paste its key, which starts with sk-unsloth-. For Ollama and other servers that speak the OpenAI format, choose Other and give their address, and their key if they ask for one. Each choice keeps its own address and key. Find servers on this computer looks on the usual ports. Models and memory
lists downloaded models with Load and Unload. The model never decides your score.

## Appearance and accessibility
Words: theme colour color dark light appearance font text size cursor pointer scroll scrolling motion animation contrast reading
Settings, All settings: every setting in one place, with search, reset for one or all, and export and import. You can ask for a change there, or here in one line such as "make the terminal text bigger": the app shows what changes, with Undo, and changes to VMs or update checks wait for a yes. Ctrl+K also finds settings.
Settings, Appearance: theme, accent, contrast, text size, reading typeface and line spacing, the exercise screen
layout, terminal colours, font, cursor and history, pointer, scrolling and reduced motion. Choices apply at once.

## Data and reset
Words: data backup stored privacy reset delete wipe clear history where folder
Everything is kept on this computer. Settings, Advanced shows where your data is and has the reset options. Export progress there saves finished work to a file; Import progress adds such a file back without changing what is already here.

## The lab partner
Words: partner helper assistant panel window dock float shortcut explain stuck
"What’s on my screen?" in the lab partner sends it the words visible in the app, and in the Operations Room a picture too if the model reads pictures. It is sent only when asked, shown under the question, and not kept.

Ctrl+J or the Lab partner button at the bottom right opens the lab partner; Esc closes it. It can be docked or dragged out as a window.
Select text and choose Ask about this to put it in the message box, then type a question or just send it. There is also I'm stuck. The line under its title shows what it reads, with switches.
Tick Succinct answers for shorter answers that use fewer tokens.
It can recall past attempts, such as "what was the problem I did yesterday?".
While a problem is open it is not given the answer.
