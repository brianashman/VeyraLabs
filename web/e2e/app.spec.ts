import { expect, test, type Page } from '@playwright/test'

// Never the real model server: nothing listens here.
test.beforeAll(async ({ request }) => {
  const saved = await request.put('/api/ai/settings', {
    data: { endpoint: 'http://127.0.0.1:9/v1', model: '', temperature: 0.2, maxTokens: 2000, timeoutSeconds: 30 },
  })
  expect(saved.status(), await saved.text()).toBeLessThan(300)
})

/** Errors thrown by the page itself. A refused request is the server's answer, not a broken screen. */
let errors: string[] = []
test.beforeEach(({ page }) => {
  errors = []
  page.on('pageerror', (e) => errors.push(e.message))
})
test.afterEach(() => expect(errors).toEqual([]))

const heading = (page: Page, name: string) => page.getByRole('heading', { level: 1, name })

for (const [path, title] of [['/', 'Today'], ['/problems', 'Problems'], ['/problems?view=questions', 'Problems'], ['/projects', 'Projects'],
  ['/skills', 'Skills'], ['/history', 'History'], ['/create', 'Create'], ['/sandbox', ''], ['/settings', 'Settings'],
  ['/settings/appearance', ''], ['/settings/advanced', '']]) {
  test(`${path} opens`, async ({ page }) => {
    await page.goto(path)
    await expect(title ? heading(page, title) : page.getByRole('heading', { level: 1 })).toBeVisible()
  })
}

test('a missed question is due, on the question page and on Today', async ({ page }) => {
  await page.goto('/problems?view=questions')
  await page.getByRole('radio').first().waitFor()
  // The answers are shuffled, so answer until one is wrong.
  for (;;) {
    await page.getByRole('radio').first().check()
    await page.getByRole('button', { name: 'Check answer' }).click()
    const verdict = page.getByText(/^(Right|Not quite)\.$/)
    await expect(verdict).toBeVisible()
    if ((await verdict.innerText()) === 'Not quite.') break
    await page.getByRole('button', { name: 'Next question' }).click()
  }
  await page.goto('/')
  await page.getByRole('link', { name: /questions? to review/ }).click()
  await expect(page.getByText('You missed this last time.')).toBeVisible()
})

test('a simulated problem: find text in the terminal', async ({ page }) => {
  await page.goto('/problems?start=backup-not-running')
  await page.getByRole('button', { name: 'Start exercise' }).click()
  await page.waitForURL(/\/attempts\//)
  await expect(page.getByText('Connected', { exact: true })).toBeVisible()

  await page.locator('.xterm-helper-textarea').press('Control+Shift+F')
  const find = page.getByRole('textbox', { name: 'Find in the terminal' })
  await expect(find).toBeFocused()
  await find.fill('zebra-not-here')
  await expect(page.getByRole('search').getByText('No match')).toBeVisible()
  await find.press('Escape')
  await expect(find).toBeHidden()

  await page.locator('.xterm-helper-textarea').pressSequentially('echo zebra-here\n')
  await page.getByRole('button', { name: 'Find', exact: true }).click()
  await find.fill('zebra-here')
  // xterm draws a found match as a selection.
  await expect(page.locator('.xterm-selection div').first()).toBeAttached()
  await expect(page.getByRole('search').getByText('No match')).toBeHidden()
})
