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
  // Some pages never go quiet once the other tests have left work open, so this wait is a short one.
  await page.waitForLoadState('networkidle', { timeout: 3000 }).catch(() => {})
  const result = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze()
  return result.violations.flatMap((v) => v.nodes.slice(0, 4)
    .map((n) => `${name}: ${v.id} (${v.nodes.length}) ${n.target.join(' ')} ${n.any[0]?.message ?? n.all[0]?.message ?? ''}`))
}

for (const [scheme, width] of [['light', 1280], ['dark', 1280], ['light', 390]] as const)
  test(`no accessibility violations, ${scheme} at ${width}px`, async ({ page }) => {
    test.setTimeout(120_000)
    page.setDefaultTimeout(20_000)
    await page.setViewportSize({ width, height: 800 })
    await page.emulateMedia({ colorScheme: scheme, reducedMotion: 'reduce' })
    const found: string[] = []
    for (const path of pages) {
      await page.goto(path)
      await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible()
      found.push(...await violations(page, path))
    }
    for (const [name, open] of Object.entries(screens)) {
      await open(page)
      found.push(...await violations(page, name))
    }
    expect(found).toEqual([])
  })
