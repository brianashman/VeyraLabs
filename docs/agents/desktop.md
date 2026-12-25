# A desktop app or wallpaper

The two desktops share one shell, `web/src/screens/os/Shell.tsx`. It draws icons, windows, the taskbar and menus; an
app is only what goes inside a window. Read [terminal-and-desktop.md](../terminal-and-desktop.md) for the pieces.

## An app

An app is one entry: `{ id, title, icon, body, size? }` (the `App` type in `Shell.tsx`).

| For | Add it in |
| --- | --- |
| The Linux server's desktop | A file in `web/src/cases/desktop/linux/`, and one line in `apps.tsx` there |
| The clinic's Windows server | The `apps` list in `web/src/cases/ServerDesktop.tsx` |
| Any desktop that lists the shared programs | `web/src/screens/os/apps/index.tsx` |
| A game | A folder in `web/src/games/`, and one line in `games/apps.ts` |

- A new icon is one path in `web/src/screens/os/kit.tsx`, on the same 24 grid as the others.
- An app keeps nothing of its own about the machine. On Linux, read it with `useMachine` (`OnMachine` in `parts.tsx`)
  and change it with `useCommands`, which runs a command as the learner. On Windows, take `site` and `change`.
- A terminal is `dark: true, wide: true`. `offDesktop: true` leaves out the desktop icon.
- A game's rules live apart from its drawing, with tests in `web/tests-games/` (`node --test tests-games/*.test.ts` in `web/`).

## A wallpaper

Wallpapers are drawn in code, so nothing is downloaded.

- **Linux:** add a `Wall` to `web/src/screens/os/linux/paint.ts` and to its `WALLS` list. `paint` draws on a 1600 by
  900 canvas, in light and dark. Use `dice` for anything scattered, so the picture is the same every time.
- **Windows:** add an SVG component to `web/src/cases/desktop/walls.tsx` and to its `WALLS` list. The first is the start.

## Looking at it

`web/desktop.html` shows both desktops without the 3D rooms: `?os=linux` (needs the running app) or `?os=windows`. It
is built into the app only with `DESKTOP_PAGE=1`. The development server serves it as it is.
