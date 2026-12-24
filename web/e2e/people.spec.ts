import { expect, test } from '@playwright/test'

// People in the 3D places are never still for long. Nothing here clicks the view, so the mouse is not taken.
const places = [['the security room', '/secops?job=access'], ['the security incident', '/secops'], ['the warehouse', '/case/warehouse'], ['the clinic', '/case/win-share-cannot-save']]

for (const [name, path] of places) {
  for (const quality of ['low', 'high']) {
    test.describe(() => {
    // The other tests draw next to nothing (playwright.config.ts); on high this one draws as a user would see it.
    if (quality === 'high') test.use({ storageState: { cookies: [], origins: [] } })
    test(`people move in ${name} on ${quality} quality`, async ({ page }) => {
      await page.request.put('/api/preferences', { data: { nightQuality: quality } })
      await page.goto(path)
      // The warehouse asks which morning it is first.
      if (path === '/case/warehouse') await page.getByRole('button', { name: 'The morning after the electrician' }).click()
      /** Each person's joints now, from whichever view the page has. */
      const joints = () => page.evaluate(() => {
        const views = [...document.querySelectorAll('div'), window as unknown as { __warehouse?: unknown }].map((e) => ((e as { __warehouse?: unknown }).__warehouse ?? e) as { people?: () => number[][] })
        return views.find((v) => typeof v.people === 'function')?.people!() ?? []
      })
      await expect.poll(async () => (await joints()).length, { timeout: 90_000 }).toBeGreaterThan(0)
      const before = await joints()
      await expect.poll(async () => {
        const now = await joints()
        // Everybody, not just somebody: a joint that has turned a degree or so.
        return now.every((person, i) => person.some((v, j) => Math.abs(v - before[i][j]) > 0.01))
      }, { timeout: 30_000 }).toBe(true)
    })
    })
  }
}
