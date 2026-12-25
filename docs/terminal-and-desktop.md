# Terminal and desktop

The computers in the 3D places and the desktop of a simulated Linux server. Everything here is shared: change it here,
not in a place. To add an app or a wallpaper, see [agents/desktop.md](agents/desktop.md).

| Piece | File | What it is |
|---|---|---|
| Computer in a room | `web/src/screens/Desktop.tsx` | Puts a place's programs on the shared desktop, with the look of the machine's system |
| Shared desktop | `web/src/screens/os/Shell.tsx` | Windows, menus and movements; `os/linux/` is the Linux look |
| Its picture | `web/src/screens/picture.ts` | The same desktop painted for a screen seen across the room |
| Other people's desks | `web/src/screens/desks.ts` | What is on the screens nobody sits down at, by whose desk it is |
| App pieces in a window | `web/src/screens/laptop.css` | Gives `text-ink`, `border-line` and the others the computer's colours |
| Typed console | `web/src/places/Computer.tsx` | A simulated switch, firewall or server prompt |
| Manuals | `web/src/screens/manuals.ts` | What each console command does; drives `man`, Tab and hints |
| Log reader | `web/src/screens/LogView.tsx` | Search, filters, machine names you can follow |
| Real shells | `web/src/components/Terminal.tsx` | The app's own terminal (xterm), reused as it is |

## A new console

1. Write its commands in `manuals.ts`, one line each: `cmd('show fans', 'Lists each fan and its speed.')`.
   Words in `<angle brackets>` are filled in by the learner; Tab offers matching names from the screen.
2. Show it in a window:

```tsx
<Desktop name="Cooling unit" note="Simulated" close={close} programs={[{ id: 'work', title: 'crac-1', dark: true, wide: true,
  body: <Computer book="cooling" prompt="crac-1>" lines={lines} send={send} /> }]} />
```

`send(line)` runs the command in the place's own model and appends the prompt line and what it printed to `lines`.

The machine's system comes from its name and note, or from `system`. When what a computer opens with changes, change its
picture too (`web/src/night/laptops.ts` for the office), so the room and the screen agree. Pass `covered` so the room is not
drawn behind a full screen.

A picture may show only what the player could already know. In the security room that is the video wall's rule
(`web/src/secops/videowall.ts`). Paint a picture again only when something on it has changed.

## Keys

- Console: Tab completes (with nothing typed it moves on), ↑ ↓ history, `man [command]`, `history`, `clear` or Ctrl+L,
  Ctrl+C drops the line, Ctrl+Shift+F finds. Several pasted lines run one after another.
- Window title bar: arrows move, Shift+arrows resize, Enter fills the screen.
- `tabs: true` on a program lets it be opened up to five times, each keeping its own state.

## A whole desktop

Give `Desktop` an `os` key and an `icon` for each program, and it becomes a desktop: icons, windows that overlap and
can be minimised, a menu and a taskbar. How it was left is kept under the key until the page is reloaded.

There are two:

- The clinic's file server in the account job (`web/src/cases/ServerDesktop.tsx`), with the Windows look. Its windows
  read the site and change it through the same functions as the terminal and the room.
- A simulated Linux server (`web/src/cases/desktop/linux/`), opened with **Desktop** beside a problem's terminal. Its
  windows read the attempt's own machine, and change it only by running commands as the learner.
