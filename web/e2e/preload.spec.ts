import { expect, test } from '@playwright/test'

// The terminal's code is asked for by a page that is itself fetched ahead, so it has to be fetched ahead too:
// otherwise the first problem opened still waits on the loading line.
test('the terminal is fetched before any problem is opened', async ({ page }) => {
  const fetched: string[] = []
  page.on('response', (r) => fetched.push(new URL(r.url()).pathname))
  await page.goto('/')
  await expect.poll(() => fetched.some((path) => /\/assets\/Terminal-[^/]+\.js$/.test(path))).toBe(true)
})
