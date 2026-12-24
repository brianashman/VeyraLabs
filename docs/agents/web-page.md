# Add a page, tab or preference

**A page**

1. `web/src/pages/<Name>Page.tsx`. Copy `StoragePage.tsx`. Shared pieces are in `components/ui.tsx`.
2. `web/src/App.tsx`: a `lazy` import and a `<Route>`.
3. `web/src/lib/menus.ts`: an entry under its main tab in `sections`, and its path in `paths`. A tab inside a page goes
   in `tabs`, and the page shows it with `<SectionTabs set="..." />`.

`web/src/mine/` is the owner's own space: leave it alone.

**A setting**

One entry in `web/src/lib/settings.json`: id, group, name, description, type (`toggle`, `number`, `choice`), default and
limits. The All settings page, Ctrl+K, checking, export and the AI all read it. To use it in the web app, add the field
to `Prefs` in `web/src/lib/prefs.tsx` and read it with `usePrefs().prefs`. The server reads it with
`store.PreferenceNumber` and the like. Set `confirm` on anything that reaches VMs or the internet. A setting kept
elsewhere names a `store`, which `Preferences/SettingsService.cs` reads and writes. Keys, addresses, grading, answers
and progress are never entries.

**Test**

```powershell
npm --prefix web run build; npm --prefix web run lint
```

`npm --prefix web run e2e` runs the browser tests headless on port 5182 with an empty data folder.

**Traps**

- Follow `DESIGN.md`: theme tokens, never literal colours; keyboard and screen reader support.
- Call the server with `useApi`, `request` or `post` from `lib/api.ts`.

Something new kept in the browser goes in `web/src/lib/kept.json`, and a new database table in `DataCleaner`, so Delete data
and Export progress reach it. A test fails until it does.
