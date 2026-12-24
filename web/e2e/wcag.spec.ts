// Pages and working screens are checked against the WCAG 2.1 A and AA rules a program can decide, in both themes.
// Its name sorts last on purpose: the files share one database, and the others expect to start from an empty one.
import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'

const pages = ['/', '/learn', '/learn/file-permissions', '/rooms', '/problems', '/problems?view=questions', '/ask', '/projects',
  '/skills', '/history', '/create', '/soc', '/building', '/case/win-share-cannot-save', '/places', '/settings', '/settings/appearance', '/settings/advanced', '/settings/storage', '/settings/all']

// Screens that only appear after doing something. The tests share one database, so a shift is started once.
let shift = ''
const screens: Record<string, (page: Page) => Promise<void>> = {
  'the search box': async (page) => {
    await page.goto('/')
    await page.getByRole('button', { name: /Find anything/ }).click()
    await page.getByRole('combobox', { name: /Find a page/ }).fill('dns')
  },
  'an answered question': async (page) => {
    await page.goto('/problems?view=questions')
    await page.getByRole('radio').first().check()
    await page.getByRole('button', { name: 'Check answer' }).click()
    await expect(page.getByText(/^(Right|Not quite)\.$/)).toBeVisible()
  },
  'a problem being worked on': async (page) => {
    await page.goto('/problems?start=backup-not-running')
    await page.getByRole('button', { name: 'Start exercise' }).click()
    await expect(page.getByText('Connected', { exact: true })).toBeVisible()
  },
  'a SOC shift': async (page) => {
    if (shift) await page.goto(shift)
    else {
      await page.goto('/soc')
      await page.getByRole('button', { name: 'Start a shift' }).click()
      await page.waitForURL(/\/attempts\//)
      shift = page.url()
    }
    await page.getByRole('region', { name: 'Logs' }).locator('tbody button').first().click()
  },
}

async function violations(page: Page, name: string) {
  // Lets the page's own data arrive. A page that keeps asking for something is checked after three seconds.
  await page.waitForLoadState('networkidle', { timeout: 3000 }).catch(() => {})
  const result = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze()
  return result.violations.flatMap((v) => v.nodes.slice(0, 4)
    .map((n) => `${name}: ${v.id} (${v.nodes.length}) ${n.target.join(' ')} ${n.any[0]?.message ?? n.all[0]?.message ?? ''}`))
}

// The three looks are checked side by side, since each is mostly waiting for pages. What needs something done first is
// done one look at a time, so two never start the same work at once.
test('no accessibility violations, light and dark at 1280px and light at 390px', async ({ browser, baseURL, request }) => {
  test.setTimeout(240_000)
  // Every page asks which models there are. With none listening that takes two seconds or more and requests queue
  // behind each other, so the page never went quiet. Ask once and give every page that same answer.
  const models = await (await request.get('/api/ai/models')).text()
  const looks = await Promise.all(([['light', 1280], ['dark', 1280], ['light', 390]] as const).map(async ([scheme, width]) => {
    const context = await browser.newContext({ baseURL, viewport: { width, height: 800 }, colorScheme: scheme, reducedMotion: 'reduce' })
    const page = await context.newPage()
    page.setDefaultTimeout(20_000)
    await page.route('**/api/ai/models', (route) => route.fulfill({ contentType: 'application/json', body: models }))
    return { page, label: `${scheme} ${width}px` }
  }))
  const found: string[] = []
  await Promise.all(looks.map(async ({ page, label }) => {
    for (const path of pages) {
      await page.goto(path)
      // Three looks load at once, on a computer that may be busy with other copies: allow for a slow 3D page.
      await expect(page.getByRole('heading', { level: 1 }).first(), `${label} ${path}`).toBeVisible({ timeout: 30_000 })
      found.push(...await violations(page, `${label} ${path}`))
    }
  }))
  for (const { page, label } of looks) {
    for (const [name, open] of Object.entries(screens)) {
      await open(page)
      found.push(...await violations(page, `${label} ${name}`))
    }
    await page.context().close()
  }
  expect(found.sort()).toEqual([])
})
