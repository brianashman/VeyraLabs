# Add a page, tab or preference

**A page**

1. `web/src/pages/<Name>Page.tsx`. Copy `StoragePage.tsx`. Shared pieces are in `components/ui.tsx`.
2. `web/src/App.tsx`: a `lazy` import and a `<Route>`.
3. `web/src/lib/menus.ts`: an entry under its main tab in `sections`, and its path in `paths`. A tab inside a page goes
   in `tabs`, and the page shows it with `<SectionTabs set="..." />`.

`web/src/mine/` is the owner's own space: leave it alone.

**A saved preference** (appearance and the like)

`web/src/lib/prefs.tsx`: a field in `Prefs` and its value in `defaults`. The server stores the whole object as it is,
so no C# is needed. Read it with `usePrefs().prefs`. A setting the server acts on is an API address: [api.md](api.md).

**Test**

```powershell
npm --prefix web run build; npm --prefix web run lint
```

`npm --prefix web run e2e` runs the browser tests headless on port 5182 with an empty data folder.

**Traps**

- Follow `DESIGN.md`: theme tokens, never literal colours; keyboard and screen reader support.
- Call the server with `useApi`, `request` or `post` from `lib/api.ts`.
