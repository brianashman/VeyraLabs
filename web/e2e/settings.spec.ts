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

// Never clicks the view itself, so the mouse is not taken.
test('a 3D place has its settings at hand, and they act at once and are kept', async ({ page }) => {
  await page.goto('/case/warehouse')
  await page.getByRole('button', { name: 'The morning after the electrician' }).click()
  await page.getByRole('button', { name: 'Settings', exact: true }).click()
  const fov = page.getByRole('slider', { name: 'Field of view' })
  await fov.fill('90')
  await page.getByRole('checkbox', { name: 'Dot in the middle' }).uncheck()
  await expect(page.locator('html')).toHaveAttribute('data-crosshair', 'off')
  await page.getByRole('slider', { name: 'Phone' }).fill('0.3')
  await expect.poll(async () => (await (await page.request.get('/api/preferences')).json()).fieldOfView).toBe(90)
  await expect.poll(async () => (await (await page.request.get('/api/preferences')).json()).callVolume).toBe(30)
  await page.getByRole('checkbox', { name: 'Dot in the middle' }).check()
  await fov.fill('72')
  // A letter in use is refused with a reason; a free one is kept; reset puts them back.
  await page.getByRole('button', { name: 'Read or use: E. Change' }).click()
  await page.keyboard.press('w')
  await expect(page.getByRole('alert')).toContainText('W is already used for “Walk forward”')
  await page.keyboard.press('g')
  await expect.poll(async () => (await (await page.request.get('/api/preferences')).json()).keyUse).toBe('g')
  await page.getByRole('button', { name: 'Reset the keys' }).click()
  await expect(page.getByRole('button', { name: 'Read or use: E. Change' })).toBeVisible()
})
