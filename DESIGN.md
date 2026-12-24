# Design

How Veyra Labs looks and behaves, and why. Read this before adding or changing a screen.

## Direction: a lab manual

Veyra Labs is a place to study for long stretches, so it reads like a well set technical manual: paper and ink,
ruled lines, headings in the margin and text set for reading. The learning content is the centrepiece, and the
interface around it stays quiet.

It is deliberately not a software-as-a-service dashboard or a chat window. That rules out:

- gradients, glows, frosted glass and decorative shadows
- purple and blue product-page styling
- grids of identical rounded cards and pill shapes
- oversized headings and large empty areas
- emoji used as icons

## Type and colour

| Use | Choice |
| --- | --- |
| Headings, tickets, hints, feedback and the learner's writing | Source Serif 4 |
| Controls and labels | Source Sans 3 |
| Terminal, logs and code | JetBrains Mono |

Hierarchy comes from type, spacing and alignment before colour. Parts of a page are separated by thin rules, not
boxes, and corners are nearly square. A note that needs setting apart gets a rule in its left margin.

There is one accent, pine by default, and it marks what to do next. Green, amber and red mean passed, warning and
failed, and are never the only signal: a tick, a cross or words say the same thing.

The dark theme is the default, with light and sepia alternatives, a choice of accents, higher contrast, and
settings for text size, reading typeface and line spacing.

## Navigation

The switcher beside the name picks the operating system; the tabs after it (Today, Learn, Problems, Progress) are about that
system. Only Linux works so far (`web/src/lib/systems.ts`). Settings belongs to the whole app and sits apart. Pages that
share a tab show each other in a row under the heading, and the arrow beside a tab lists its sections. Tabs and their
menus are in `web/src/lib/menus.ts`: a new area is added there.

The SOC tab is the exception: it works on Windows and network logs whatever system is picked, so it is not filtered
by the switcher. Everything about security work (the alert queue, shift settings, investigations) lives under it.

## Themes

Four light themes (Paper, Chalk, Sepia, Mist) and four dark ones (Night, Midnight, Umber, Black), or one of each
switched by the system setting. They only change surfaces and ink, so accents, the pointer, scroll bars and the
terminal (on Match theme) follow. Body text, status colours and accents keep at least 4.5 to 1 contrast on every
surface. Appearance choices are saved with the app's data (`/api/preferences`); the browser keeps a copy to draw the
first screen.

## Lessons

A lesson reads top to bottom, one idea to a section, then a check and what to fix next. Its models and command
walk-throughs sit in the text where the idea is, and nothing folds. Lessons and their answer keys are written by hand
(`Learning/Content/*.lesson.json`), so they work with no model. The lab partner is the tutor: it is given the lesson on
screen, and a lesson's "explain another way" only fills its message box. Lessons stay open while a problem is being
worked on, like any reference, so they must teach the subject and never a particular exercise's answer.

## Folding, sparingly

Pages are shown open. Something folds only when it is long or rarely wanted, and opening it saves real reading:

- each problem's description on the Problems page, so the list can be scanned by title
- deleted problems at the bottom of the Problems page
- older days in History, and the log of every action in an attempt
- the steps for setting up a VM by hand, a VM's file and host key, and the list of downloaded models
- the evidence behind each investigation answer, and details of finished background work
- a saved hypothesis, which shrinks to one line so the next step stands out

Warnings, errors and whatever the current step needs never fold. A closed heading says what is inside, and what was
opened or closed is remembered in the browser.

A small **?** beside a term explains it. It never holds anything needed to carry on. Text boxes show an example of
what to write; the example must not give away an exercise's answer.

## After the work

A passed machine check is marked quietly: one line in which the server turns from failing to healthy. A finished
investigation or shift shows the attack as a path of joined, numbered steps, and a false alarm says there is none.
Neither is shown before the work is submitted.

Ctrl+K finds any page, problem, question, lesson, project or investigation. New content must be listed by its own
API so it appears there without being added by hand. The terminal keeps Ctrl+K for the shell.

## Motion

All motion is CSS (and one short count-up for a new score). There is no animation library.

Motion shows that something arrived, left or opened. It is short, never makes anyone wait, and is turned off by the
system's reduced-motion setting or the one under Settings, Appearance. Loading words appear only when something is
actually slow. A score counts up once, when it is earned.

## Pointer and scroll bars

The pointer is drawn in the theme's ink and accent: an arrow, and a pen nib over anything clickable. It is a native
cursor image, so it cannot lag. Text boxes and the terminal keep the system text cursor, and the system pointer can
be chosen instead. Scroll bars are square, in the rule colour, with no track.

## Scrolling and shortcuts

Pages scroll smoothly with [Lenis](https://github.com/darkroomengineering/lenis), a small library (about 7 KB
compressed) that is downloaded only when smoothing is on and draws frames only while the page moves. The terminal,
logs and other lists inside a page scroll natively, as does everything when motion is reduced. Under Settings,
Appearance, the learner can choose standard scrolling, how long the glide is, and whether a back to top button shows.

Paths, commands, addresses and key fingerprints have a copy button that says when it has copied. Secrets, such as a
saved API key, never do.

## The office at night

One page draws the simulated company as a 3D miniature (`web/src/night/`): everything is boxes and canvas textures made
in code. It stays muted and behaves like a place, not a game screen: the only bright thing is what needs attention.
Amber and green on the real racks are always said in words too. It has a plain list view, used by itself where the browser has no
graphics card, and reduced motion stops the rain, blinking and camera moves. The page and three.js are downloaded only
when someone opens it.

## Libraries

A library has to do something the browser cannot do simply, and its cost is measured before it is added. Sizes are
compressed JavaScript, measured in December 2026.

| Library | Verdict | Why |
|---|---|---|
| Radix (dialog, slot) | Kept | Focus handling and accessibility that are easy to get wrong by hand |
| Lucide | Kept | About 3 KB for the icons used |
| three.js | The office at night only | About 275 KB with the scene, downloaded when that page is opened |
| Lenis | Kept | About 7 KB, loaded only when smooth scrolling is on |
| Motion | Removed | About 65 KB for effects that CSS does as well |
| shadcn/ui | Not added | It is code to copy, and the parts in `ui.tsx` already follow its pattern |
| Aceternity UI | Not added | Decorative effects that this design rules out |
| Sonner | Not added | About 10 KB; results already show where the action was, and background work in Activity |
| cmdk | Not added | About 4 KB more than the dialog; six sections do not need a command palette yet |
| TanStack Virtual | Not added | About 13 KB; the log table shows 100 rows at a time and lays out in about 4 ms |
| xterm search add-on | Kept | Find in the terminal; loaded with the terminal |
| Playwright | Development only | Opens every page and drives the main flows; uses the installed Edge, ships nothing |
| assistant-ui | Lab partner only | About 123 KB for the thread, composer and message actions; downloaded the first time the partner opens, not used by the two existing chats |

The larger pages and the terminal load when first opened. Together with removing Motion this took the JavaScript
needed for Today from 1033 KB to 409 KB (before compression).

## The lab partner

One surface in three shapes: a labelled button floating in the bottom right corner (it takes no layout width; terminals keep their last line above it), a panel docked beside the work, and a window that can be put
anywhere. It changes shape in place. Opening runs a spine up the margin and then unrolls it like a page; between
panel and window it lifts, draws in and lands. Only that one element changes size, with the Web Animations API; the
page under the top bar makes room once, after the movement, so the terminal is never re-measured mid-way. Reduced motion changes shape
at once.

It knows the app by looking up only what a question is about (past attempts through the shared problem search, progress, problems, VMs, activity, settings and the short
guide in `Ai/Guide.md`), and each answer lists what was looked up. Change the guide when the interface changes.

Highlighted text, from the page or the terminal, is offered as **Ask about this**, which only puts it in the message box,
after anything already typed. A tip says so until dismissed (never over an exercise), and the **?** beside the panel's title repeats it.

**Succinct answers** asks for a few sentences, sends less of the conversation, and switches thinking off on models that allow it.

It runs only when asked, and the line under its title says what it is reading, with a switch for each part. While a
problem is open it is not given the root cause, checks or unseen hints. **Ctrl+J** opens it and **Esc** closes it.

## Access

Everything works from the keyboard with a visible focus ring, pages fit a phone without scrolling sideways, and
there is a skip link to the content.

## Where it lives

| What | File |
| --- | --- |
| Colours, type, rules, motion, scroll bars | `web/src/index.css` |
| Buttons, pages, sections, dialogs, meters | `web/src/components/ui.tsx` |
| Folding sections and the **?** hints | `web/src/components/disclosure.tsx` |
| Score count and bringing a result into view | `web/src/components/visuals.tsx` |
| Pointer | `web/src/lib/cursor.ts` |
| Appearance preferences | `web/src/lib/prefs.tsx` |
| Smooth scrolling | `web/src/lib/scroll.ts` |
| Lab partner | `web/src/components/partner/`, `web/src/lib/labContext.ts` |
| Copy button | `web/src/components/CopyButton.tsx` |

## The building

`/building` is everything in the app as one office building at night (`web/src/building/`, data from `Building.cs`).
A floor is a kind of content, a window is one item: lit when done, amber with the blind down when started, dark when
not, always said in words as well. Past about 120 items a floor's window stands for several and fills by share. Opening
a floor shows its own front, a room to each topic. It draws only when something changes. A new kind of content is one
entry in `Building.View`. It has a list view, used by itself where there is no graphics card.
