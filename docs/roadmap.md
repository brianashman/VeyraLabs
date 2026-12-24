# Veyra Labs roadmap

Written December 24, 2026. The versions are proposals, not promises. Nothing is published before Brian says so.

**Rule for every version:** quality over quantity. One excellent level beats three decent ones. Every level has a clear
first step, and every place has its own look and mood.

## 0.5.0: the five places

One complete release. No new ideas are added to it.

| Feature | State |
| --- | --- |
| Five 3D places: security room, clinic, warehouse, hosting hall, basement | Joined in one copy |
| Consequences: weak spots, intruders, people who react, a report that explains what happened | Done in the security room |
| Shared placement engine and Rapier physics | Done |
| Task always on screen, missed calls can be returned | Done |
| Clear, simple writing in every place | In progress |
| Music on by default | Done |
| 3D settings: mouse, keys, volumes, quality, text size, incident speed, hints | Next |
| Good frame rate and full resolution, also on ordinary laptops | Next |
| 2D office removed as a way to play, its art kept as a live picture on Today | Next |
| Basement and security room brought up to the night office server room's look | Next |
| Better loading bay (lorry, forklift, pallets) and hand tools in the warehouse | Props ready |
| "The lost badge" (security room) and "the morning after" (hosting hall) | Texts ready; move to 0.6.0 if they hold up the release |
| Local AI server setting | Done, joined |
| Brian plays the security jobs and one job in each other place | Before release |
| New tour video, website walkthrough, release notes | Last |

## 0.6.0: people and stories

| Feature | Notes |
| --- | --- |
| Pilot level in the night office server room | A quiet night, one colleague, one complication. Everything below is tried here first |
| Story first | One page before building: what really happened, who knows what, the mood, the one idea it teaches |
| People who act on their own | Goals, a few allowed actions and a schedule. They use the same commands as the player and appear in the same logs. One or two per level |
| Persona for everyone | Job, way of speaking, mood, what they know, what they hide. Useful without AI too |
| People remember | Saved facts such as "restarted DNS without checking the configuration". Successes as well as mistakes |
| AI summary at the end | Turns the app's own record into a short debrief. Never sets the grade |
| Web search for the lab partner | Shown when the AI server offers it, such as Unsloth, with no code tied to one provider. Off by default, with a clear sign when something is sent out. Sources are always linked. Never used for grading, hints or the simulated company, and a searching AI can't run commands in the same step |
| Adding a 3D job as easily as a problem | One recipe, so later levels cost less |
| Weather outside, cheap backdrops | A full outside only in the few levels that go there |

## 0.7.0: more alive

| Feature | Notes |
| --- | --- |
| AI conversations, with a toggle | Off by default. Written lines keep every clue. The AI never gets the solution and can't change the world |
| AI office mail and messages | Background only, made before the level starts. Important messages stay written by hand |
| People talking to each other | Clues are written, small talk may come from the AI |
| "Keep going?" events | The AI picks from tested events and writes the message around them. It never invents one |
| Reconnaissance level | A signed scope, a fictional company, noisy scans get noticed, a report at the end |
| The same company from the inside | Defend against what the reconnaissance found |
| Memory across levels | Several levels at one company, so people know the player |
| Scripting jobs | Bash, PowerShell and Python for real admin work |

## Later, no version yet

- Join the 3D world and Veyra's simulator, so a server is the same server everywhere.
- Generator yard and mains failure night, as one of the rare outdoor levels.
- More places: industrial site, corporate office with identity and cloud, smart home.
- Shareable challenge files and a skill report.

## A separate app

Programming courses, such as three.js, with an editor, live preview and tests on your code. Same base, own name. Start
with one small course after 0.5.0, and grow it only if Brian enjoys using it.

## Rules for anything with AI

1. The simulation decides what happens. The AI only decides how it is told.
2. The game works fully without it.
3. Grades, clues and technical facts never come from the model.
4. Names, addresses and commands are checked against the world, with a written line as the fallback.

## Open questions

- One company to grow with, or a different client each time? Suggested: one company first.
