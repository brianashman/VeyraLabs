# Browser demo

Three of the app's problems, playable on the website. `VeyraLabs.Demo` compiles Veyra's simulated server
(`Veyra.Labs`) together with the app's own problem files, checks and scoring to WebAssembly. The page around it
is in the website: `src/components/labs/LabsDemo.astro` and `src/scripts/demo.ts`.

```powershell
pwsh demo/build.ps1
```

This builds it, plays every listed fix of the three problems under Node, and copies the files to
`../vylera.github.io/public/demo` (change with `-Site`). The website's deploy has no .NET, so those files are
committed there. Run it again after changing the simulator, one of the three problems or the scoring.
