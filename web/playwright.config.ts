import { defineConfig, devices } from '@playwright/test'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'

// Set VEYRALABS_UI_PORT when another copy is running its own browser tests.
const port = Number(process.env.VEYRALABS_UI_PORT ?? 5182)
// Each run has its own empty data folder, so the tests never see or change real history. The config is read again in
// each worker, so the folder is made once and passed on.
process.env.E2E_DATA ??= mkdtempSync(join(tmpdir(), 'veyralabs-e2e-'))

export default defineConfig({
  testDir: './e2e',
  // One server with one database, so tests take turns and run in the order written.
  workers: 1,
  reporter: 'list',
  use: {
    baseURL: `http://localhost:${port}`,
    // Windows already has Edge, so nothing needs downloading. Elsewhere: npx playwright install chromium.
    ...devices['Desktop Chrome'],
    channel: process.platform === 'win32' ? 'msedge' : undefined,
    // The 3D places draw next to nothing: these tests read what happens, not how it looks (src/places/thrifty.ts).
    // The "high quality" tests in e2e/people.spec.ts draw them as a user would, as must any test that reads pixels.
    storageState: { cookies: [], origins: [{ origin: `http://localhost:${port}`, localStorage: [{ name: 'veyralabs.thrifty', value: '1' }, { name: 'veyralabs.places.anyway', value: '1' }] }] },
  },
  webServer: {
    // The pages are built to their own folder, so a copy of Veyra Labs that is running keeps the ones it has.
    // E2E_BUILT: vl has built both once and is running several of these side by side (tools/lib/suite.mjs).
    command: `${process.env.E2E_BUILT ? 'dotnet run --no-build' : 'npx vite build --outDir .e2e/wwwroot --emptyOutDir --logLevel warn && dotnet run'} --project ../src/VeyraLabs.Api --no-launch-profile -- --urls=http://localhost:${port} --webroot=${resolve(import.meta.dirname, '.e2e/wwwroot')}`,
    url: `http://localhost:${port}/api/exercises`,
    env: { VEYRALABS_DATA: process.env.E2E_DATA },
    timeout: 180_000,
    reuseExistingServer: false,
  },
})
