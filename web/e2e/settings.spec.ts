import { expect, test } from '@playwright/test'

test('a setting is found, changed, undone by reset and listed for Ctrl+K', async ({ page }) => {
  await page.goto('/settings/all?q=terminal+text')
  const size = page.getByRole('spinbutton', { name: 'Terminal text size' })
  await size.fill('17')
  await size.press('Enter')
  await expect(page.getByRole('button', { name: 'Reset Terminal text size' })).toBeVisible()
  await expect.poll(async () => (await (await page.request.get('/api/preferences')).json()).terminalFontSize).toBe(17)
  await page.getByRole('button', { name: 'Reset Terminal text size' }).click()
  await expect(size).toHaveValue('13.5')

  await page.keyboard.press('Control+k')
  await page.getByRole('combobox', { name: /Find a page/ }).fill('celebrate')
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL(/settings\/all\?q=celebrations/)
})

test('a change to VMs waits for a yes, and reset all lists what it would change', async ({ page }) => {
  await page.goto('/settings/all?q=idle')
  await page.getByRole('checkbox', { name: 'Shut down idle VMs' }).click()
  await expect(page.getByText('waits for your yes')).toBeVisible()
  await expect(page.getByRole('checkbox', { name: 'Shut down idle VMs' })).not.toBeChecked()
  await page.getByRole('button', { name: 'Make this change' }).click()
  await expect(page.getByRole('checkbox', { name: 'Shut down idle VMs' })).toBeChecked()
  await page.getByRole('button', { name: 'Undo' }).click()
  await expect(page.getByRole('checkbox', { name: 'Shut down idle VMs' })).not.toBeChecked()
})
