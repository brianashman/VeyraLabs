# Add a question

**Start** with `.\vl new question <id> <skill>`, which appends to one file in `src/VeyraLabs.Api/Questions/`: `bank.txt` (Linux and security) or `windows.txt` (Windows
Server). Add under the `# skill` heading it belongs to. No code.

```
= unique-id 2
? The question
+ The right answer
- A wrong one
- Another
- A third
h A hint that does not give it away
e Why the answer is right
```

**Test**: `.\vl check` ([testing.md](testing.md)).

**Traps**

- Difficulty is 1 to 3. Exactly three wrong answers. `e` comes last: it closes the question.
- The hint must not contain the answer's words. No two questions of a skill share an answer.
- A Windows question's id starts `win-`, a Rocky Linux one (`rocky.txt`) `rocky-`.
- A fault name after the number (`access`, `service`, `hosts`, `value`, `program`, `member`, `folder`, `timer`,
  `script`, `owner`, `rival`, `dropin`, `unit`, `firewall`, `sources`; several with commas) hides the question while a
  problem with that fault is open. A `!` after it does the same for investigations.
- Check the fact against the man page or vendor documentation. Do not write it from memory alone.

Once its facts are confirmed, record it: `.\vl checked <id> --version "..." --source <link or how>` (see [testing](testing.md)).
