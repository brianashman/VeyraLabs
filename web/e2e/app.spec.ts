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

for (const [path, title] of [['/', 'Today'], ['/learn', 'Learn'], ['/rooms', 'Rooms'], ['/problems', 'Problems'], ['/problems?view=questions', 'Problems'], ['/projects', 'Projects'],
  ['/skills', 'Skills'], ['/history', 'History'], ['/create', 'Create'], ['/sandbox', ''], ['/soc', 'SOC'], ['/settings', 'Settings'],
  ['/settings/appearance', ''], ['/settings/advanced', '']]) {
  test(`${path} opens`, async ({ page }) => {
    await page.goto(path)
    await expect(title ? heading(page, title) : page.getByRole('heading', { level: 1 })).toBeVisible()
  })
}

test('a lesson: step through it, try the model, pass the check', async ({ page }) => {
  await page.goto('/learn')
  await page.getByRole('link', { name: 'Read the lesson' }).click()
  await expect(heading(page, 'Reading file permissions')).toBeVisible()

  await page.getByRole('button', { name: 'Show what it prints' }).click()
  await expect(page.getByText('-rw-r----- 1 maria editors')).toBeVisible()
  await page.getByRole('combobox', { name: 'The person asking' }).selectOption('2')
  await expect(page.getByText(/Only the\s+everyone else\s+set counts/)).toBeVisible()

  for (const answer of ['Read it', 'No, only the owner set applies to Sam', '640', 'Read the file as that account with sudo -u']) {
    await page.getByRole('radio', { name: answer, exact: true }).check()
  }
  await page.getByRole('button', { name: 'Check my answers' }).click()
  await expect(page.getByText('Passed. This lesson is complete.')).toBeVisible()

  await page.getByRole('button', { name: 'Ask to have this explained another way' }).first().click()
  await expect(page.getByRole('textbox', { name: 'Ask your lab partner' })).toHaveValue(/explain "Three questions, asked three times" another way/)
  await page.goto('/learn')
  await expect(page.getByText('Completed', { exact: true })).toBeVisible()
})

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
  await page.getByRole('link', { name: 'Go over your review questions' }).click()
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

test('a SOC shift: work an alert, build a timeline and hand over', async ({ page }) => {
  test.setTimeout(120_000)
  await page.goto('/soc')
  await page.getByRole('button', { name: 'Start a shift' }).click()
  await page.waitForURL(/\/attempts\//)
  const queue = page.getByRole('region', { name: 'Worksheet' })
  await expect(queue.getByRole('heading', { name: /Alert queue \d+ of \d+ open/ })).toBeVisible()

  // Open a record the first alert is about and put it on the timeline.
  const logs = page.getByRole('region', { name: 'Logs' })
  await logs.locator('tbody button').first().click()
  await logs.getByRole('button', { name: 'Add to the timeline' }).click()
  await queue.getByRole('textbox', { name: /Note on the record/ }).fill('First sign of it')

  // Decide every alert. The first is escalated, so it gets a report.
  const rows = queue.locator('li button.grid')
  const count = await rows.count()
  for (let i = 0; i < count; i++) {
    await rows.nth(i).click()
    await queue.getByRole('button', { name: i === 0 ? 'Escalate' : 'Close as false alarm' }).click()
  }
  await rows.nth(0).click()
  await queue.getByRole('textbox', { name: 'Account they used' }).fill('someone')

  // What was saved is still there after leaving.
  await page.waitForTimeout(1200)
  await page.reload()
  await expect(queue.getByRole('textbox', { name: /Note on the record/ })).toHaveValue('First sign of it')
  await expect(queue.getByRole('heading', { name: 'Alert queue All decided' })).toBeVisible()

  await queue.getByRole('textbox', { name: 'Hand over the shift' }).fill('One alert escalated, the others closed as harmless.')
  await queue.getByRole('button', { name: 'Submit the shift' }).click()
  await expect(queue.getByRole('heading', { name: 'Against the record' })).toBeVisible()
})

test('a room lists its tasks and leads to the next one', async ({ page }) => {
  await page.goto('/rooms')
  await page.getByRole('link', { name: 'Open the room' }).click()
  await page.getByRole('link', { name: 'Do this next' }).click()
  await expect(page).not.toHaveURL(/\/rooms/)
})

test('an old 2D office address opens places and jobs', async ({ page }) => {
  await page.goto('/night?view=2d')
  await expect(page).toHaveURL(/\/places$/)
  await expect(heading(page, 'Places')).toBeVisible()
})

test('a saved 2D choice opens places and jobs', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('veyralabs.problem.where', '2d'))
  await page.goto('/problems')
  await expect(page).toHaveURL(/\/places$/)
  await expect(heading(page, 'Places')).toBeVisible()
})

test('a saved 2D office view opens places and jobs', async ({ page }) => {
  await page.addInitScript(() => {
    const saved = JSON.parse(localStorage.getItem('veyralabs.prefs') ?? '{}')
    localStorage.setItem('veyralabs.prefs', JSON.stringify({ ...saved, nightView: 'flat' }))
    localStorage.setItem('veyralabs.prefs.unsaved', JSON.stringify({ nightView: 'flat' }))
  })
  await page.goto('/night')
  await expect(page).toHaveURL(/\/places$/)
  await expect(heading(page, 'Places')).toBeVisible()
  // Sent once: the old choice does not keep the 3D office out of reach.
  await page.goto('/night?view=3d')
  await expect(page).toHaveURL(/\/night$/)
  await expect(page.locator('[data-ready=true]')).toBeVisible({ timeout: 60_000 })
})

test('Today has an accessible office picture that opens places', async ({ page }) => {
  await page.goto('/')
  const places = page.getByRole('link', { name: 'Go to places and jobs' })
  await expect(places).toBeVisible()
  await expect(places).toHaveAttribute('aria-describedby', 'today-office-description')
  await places.click()
  await expect(page).toHaveURL(/\/places$/)
})

test('an open problem lights its Today rack and opens from there', async ({ page }) => {
  await page.goto('/problems?start=backup-not-running')
  await page.getByRole('button', { name: 'Start exercise' }).click()
  await page.waitForURL(/\/attempts\//)
  const attempt = page.url().split('/').pop()!
  await page.goto('/')
  const rack = page.getByRole('link', { name: /Resume .* at backup-01/ })
  await expect(rack).toBeVisible()
  await rack.click()
  await expect(page).toHaveURL(new RegExp(`/attempts/${attempt}$`))
})
