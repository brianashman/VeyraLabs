# Veyra Labs roadmap

The versions are proposals, not promises.

**Rule for every version:** quality over quantity. One excellent level beats three decent ones. Every level has a clear
first step, and every place has its own look and mood.

## 0.5.0: the 3D places

No new ideas are added to it. It holds:

- Five 3D places: security room, clinic, warehouse, hosting hall and basement, plus the night office.
- Consequences in the security room: weak spots, intruders, people who react, and a report that explains what happened.
- Two desktops: a Linux one on simulated servers and a Windows one on the clinic's file server.
- A shared placement engine and Rapier physics.
- 3D settings for mouse, keys, volumes, quality, incident speed and hints.
- The whole app drawn as a building.
- A choice of local AI server.
- The flat office is no longer a way to play. Its art is the live picture on Today.

Before release: clear writing in every place, a good frame rate on ordinary laptops, a play-through of the jobs, the
tour video and the release notes.

## 0.6.0: scripting and Last Hop

| Feature | Notes |
| --- | --- |
| Scripting jobs | Bash, PowerShell and Python for real admin work |
| Last Hop | A game about defending a network's cables |

## 0.7.0: people and stories

| Feature | Notes |
| --- | --- |
| Pilot level in the night office server room | A quiet night, one colleague, one complication. Everything below is tried here first |
| Story first | One page before building: what really happened, who knows what, the mood, the one idea it teaches |
| People who act on their own | Goals, a few allowed actions and a schedule. They use the same commands as the player and appear in the same logs. One or two per level |
| Persona for everyone | Job, way of speaking, mood, what they know, what they hide. Useful without AI too |
| People remember | Saved facts such as "restarted DNS without checking the configuration". Successes as well as mistakes |
| AI summary at the end | Turns the app's own record into a short debrief. Never sets the grade |
| AI conversations, with a toggle | Off by default. Written lines keep every clue. The AI never gets the solution and can't change the world |
| AI office mail and messages | Background only, made before the level starts. Important messages stay written by hand |
| People talking to each other | Clues are written, small talk may come from the AI |
| "Keep going?" events | The AI picks from tested events and writes the message around them. It never invents one |
| Web search for the lab partner | Shown when the AI server offers it, with no code tied to one provider. Off by default, with a clear sign when something is sent out. Sources are always linked. Never used for grading, hints or the simulated company, and a searching AI can't run commands in the same step |
| Adding a 3D job as easily as a problem | One recipe, so later levels cost less |

## Later, no version yet

- A reconnaissance level with a signed scope and a fictional company, then defending the same company from the inside.
- Memory across levels, so people at one company know the player.
- Join the 3D world and Veyra's simulator, so a server is the same server everywhere.
- Weather outside, and a generator yard for a mains failure night.
- More places: industrial site, corporate office with identity and cloud, smart home.
- Shareable challenge files and a skill report.

## Rules for anything with AI

1. The simulation decides what happens. The AI only decides how it is told.
2. The game works fully without it.
3. Grades, clues and technical facts never come from the model.
4. Names, addresses and commands are checked against the world, with a written line as the fallback.
