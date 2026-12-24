// The main paths a new learner takes, start to finish. app.spec.ts covers pages opening, lessons, questions, the
// terminal's search and a SOC shift.
import { expect, test, type Page } from '@playwright/test'

let errors: string[] = []
test.beforeEach(async ({ page, request }) => {
  errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  // Never the real model server: nothing listens here.
  await request.put('/api/ai/settings', {
    data: { endpoint: 'http://127.0.0.1:9/v1', model: '', temperature: 0.2, maxTokens: 2000, timeoutSeconds: 30 },
  })
})
test.afterEach(() => expect(errors).toEqual([]))

async function type(page: Page, line: string) {
  await page.locator('.xterm-helper-textarea').pressSequentially(line + '\n')
}

test('first start: Today offers a first problem', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { name: /Getting started/ })).toBeVisible()
  await page.getByRole('link', { name: /Solve your first problem/ }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Problems' })).toBeVisible()
})

test('a problem: hypothesis, hint, fix in the terminal, check, and it counts', async ({ page }) => {
  await page.goto('/problems?start=backup-not-running')
  await page.getByRole('button', { name: 'Start exercise' }).click()
  await page.waitForURL(/\/attempts\//)
  await expect(page.getByText('Connected', { exact: true })).toBeVisible()

  const hint = page.getByRole('button', { name: 'Get a hint' })
  await expect(hint).toBeDisabled()
  await page.getByRole('textbox', { name: /hypothesis/i }).fill('I think the backup timer is stopped and not enabled.')
  await page.getByRole('button', { name: 'Save hypothesis' }).click()
  await hint.click()
  await expect(page.getByText('Hint 1.')).toBeVisible()

  await type(page, 'sudo systemctl enable --now veyra-backup.timer')
  await page.locator('#explanation').fill('The timer was disabled and stopped; I enabled it and started it.')
  await page.getByRole('button', { name: 'Check my work' }).click()
  await expect(page.getByRole('heading', { name: 'Resolved', exact: true })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'What was wrong' })).toBeVisible()

  await page.goto('/history')
  await expect(page.getByRole('main').getByText(/backup/i).filter({ visible: true }).first()).toBeVisible()
})

test('an investigation: hypothesis, a hint and a submitted answer', async ({ page }) => {
  test.setTimeout(90_000)
  await page.goto('/soc')
  await page.getByRole('link', { name: /Investigations/ }).or(page.getByRole('tab', { name: /Investigations/ })).first().click()
  await page.getByRole('button', { name: 'Investigate' }).first().click()
  await page.waitForURL(/\/attempts\//)
  await page.getByRole('textbox', { name: /hypothesis/i }).fill('Someone guessed a password and then signed in.')
  await page.getByRole('button', { name: 'Save hypothesis' }).click()
  await page.getByRole('button', { name: 'Hint', exact: true }).first().click()
  await expect(page.getByRole('button', { name: /Another hint/ }).or(page.locator('p.note')).first()).toBeVisible()
  await page.locator('#explanation').fill('I could not tell yet; this is an automated check of the page.')
  await page.getByRole('button', { name: 'Submit my conclusions' }).click()
  await expect(page.getByRole('button', { name: 'Submit my conclusions' })).toBeHidden({ timeout: 30_000 })
})

test('writing turned off: nothing typed, and no empty explanation afterwards', async ({ page }) => {
  test.setTimeout(90_000)
  await page.goto('/soc')
  await page.getByRole('link', { name: /Investigations/ }).or(page.getByRole('tab', { name: /Investigations/ })).first().click()
  const choice = page.getByRole('checkbox', { name: /Require a written/ })
  await choice.uncheck()
  await page.getByRole('button', { name: 'Investigate' }).first().click()
  await page.waitForURL(/\/attempts\//)
  await page.getByRole('button', { name: 'Submit my conclusions' }).click()
  await expect(page.getByRole('heading', { name: 'What happened' })).toBeVisible({ timeout: 30_000 })
  await expect(page.getByRole('heading', { name: 'Your explanation' })).toBeHidden()

  // The other tests expect it to be asked for.
  await page.goto('/soc')
  await page.getByRole('link', { name: /Investigations/ }).or(page.getByRole('tab', { name: /Investigations/ })).first().click()
  await choice.check()
})

test('a full shift timeline says so, instead of dropping what is added', async ({ page, request }) => {
  const shift = await (await request.post('/api/soc/shifts', { data: { seed: 7, options: { companies: 1 } } })).json()
  const url = `/api/soc/shifts/${shift.id}`
  const company = (await (await request.get(url)).json()).cases[0]
  const logs = await (await request.get(`${url}/cases/${company.id}/logs`)).json()
  const timeline = logs.events.slice(0, 40).map((e: { id: string }) => ({ record: e.id, note: '' }))
  expect(timeline).toHaveLength(40)
  await request.put(url, { data: { decisions: {}, work: { [company.id]: { timeline, address: '', account: '', host: '' } } } })

  await page.goto(`/attempts/${shift.id}`)
  // The log search starts on this alert's records, which are not among the first forty.
  const logsRegion = page.getByRole('region', { name: 'Logs' })
  await logsRegion.locator('tbody button').first().click()
  await expect(logsRegion.getByText(/This timeline is full/)).toBeVisible()
  await expect(logsRegion.getByRole('button', { name: 'Add to the timeline' })).toHaveCount(0)

  // The other tests start their own shift.
  await request.post(`/api/attempts/${shift.id}/abandon`, { data: {} })
})

test('a project: start it and see what is left to build', async ({ page }) => {
  await page.goto('/projects')
  await page.getByRole('button', { name: 'Start project' }).first().click()
  await page.getByRole('dialog').getByRole('button', { name: 'Start project' }).click()
  await page.waitForURL(/\/attempts\//)
  await expect(page.getByText('Connected', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Check progress' }).click()
  await expect(page.getByText(/0 of \d+ met|[0-9]+ of \d+ met when last checked/)).toBeVisible()
})

test('settings: a chosen theme survives a reload', async ({ page }) => {
  await page.goto('/settings/appearance')
  // The radio itself is hidden from sight: its label is what gets clicked.
  await page.getByRole('group', { name: 'Text size' }).first().getByText('Large', { exact: true }).click()
  await page.waitForTimeout(800)
  await page.reload()
  await expect(page.getByRole('group', { name: 'Text size' }).first().getByRole('radio', { name: 'Large', exact: true })).toBeChecked()
})

test('the people behind a ticket can be asked, by button and in words', async ({ page }) => {
  await page.goto('/problems?start=backup-not-running')
  await page.getByRole('button', { name: 'Start exercise' }).click()
  await page.waitForURL(/\/attempts\//)
  await page.getByText('Ask the people behind the ticket').click()
  await page.getByRole('button', { name: 'How urgent is it?' }).click()
  await expect(page.getByText(/Today, please/)).toBeVisible()
  await page.getByRole('textbox', { name: 'Ask Tomas Berg' }).fill('Did you change anything on it?')
  await page.getByRole('textbox', { name: 'Ask Tomas Berg' }).press('Enter')
  await expect(page.getByText(/changed anything on the server myself/)).toBeVisible()
  await page.screenshot({ path: '.e2e/people.png' })
})