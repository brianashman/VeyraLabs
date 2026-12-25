import { defineConfig } from '@playwright/test'

// The simulated world on its own: no browser and no server, so many seeds take seconds.
export default defineConfig({ testDir: './world-tests', reporter: 'list', fullyParallel: true })
