import { expect, test } from '@playwright/test'

test('the lab partner: a failed "Answer again" keeps the earlier answer', async ({ page }) => {
  await page.route('**/api/ai/models', (route) => route.fulfill({ json: { managed: false, local: true, models: [], problem: '', selected: '', current: 'test', ready: true, reason: '', loading: '' } }))
  let asked = 0
  await page.route('**/api/helper/chat', (route) => asked++
    ? route.fulfill({ status: 500, json: { error: 'The model stopped.' } })
    : route.fulfill({ contentType: 'text/plain', body: 'The first answer.' }))
  await page.goto('/')
  await page.getByRole('button', { name: /lab partner/i }).first().click()
  const box = page.getByRole('textbox', { name: 'Ask your lab partner' })
  await box.fill('What is a service?')
  await box.press('Enter')
  await expect(page.getByText('The first answer.')).toBeVisible()
  await page.getByRole('button', { name: 'Answer again' }).click()
  await expect(page.getByText('The model stopped.')).toBeVisible()
  await expect(page.getByText('The first answer.')).toBeVisible()
  await expect(box).toHaveValue('')
})
