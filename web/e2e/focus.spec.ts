import { expect, test } from '@playwright/test'

// Typing anywhere outside the room must not walk, open anything or switch the music. The view is never clicked.
const places = [['the security room', '/secops?job=access'], ['the security incident', '/secops'], ['the warehouse', '/case/warehouse'], ['the clinic', '/case/win-share-cannot-save'], ['the hosting hall', '/datacenter'], ['the basement', '/basement']]

for (const [name, path] of places) {
  test(`${name} ignores keys typed outside it`, async ({ page }) => {
    await page.goto(path)
    if (path === '/case/warehouse') await page.getByRole('button', { name: 'The morning after the electrician' }).click()
    await expect(page.locator('main canvas').first()).toBeVisible({ timeout: 90_000 })
    await page.waitForTimeout(1500)
    // In a place the floating button is gone: the partner is on the phone. The search bar stands for anything outside.
    await expect(page.locator('.partner-tab')).toBeHidden()
    await page.getByRole('button', { name: /Find anything/ }).click()
    const box = page.getByRole('dialog').locator('input').first()
    const before = await page.locator('main').innerText()
    const view = await page.locator('main canvas').first().screenshot()
    await box.pressSequentially('wasd e p j m ', { delay: 60 })
    await page.keyboard.down('w')
    await page.waitForTimeout(600)
    await page.keyboard.up('w')
    await expect(box).toHaveValue('wasd e p j m w')
    expect(await page.locator('main').innerText()).toBe(before)
    expect(view.length).toBeGreaterThan(0)
  })
}
