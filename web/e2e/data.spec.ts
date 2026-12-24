import { readFileSync } from 'node:fs'
import { expect, test } from '@playwright/test'

const stored = () => Object.keys(localStorage).filter((k) => k.startsWith('veyralabs.reports') || k.startsWith('veyralabs.progress.'))

test('what the 3D places saved is exported, imported and deleted', async ({ page }) => {
  await page.goto('/settings/advanced')
  await page.evaluate(() => {
    localStorage.setItem('veyralabs.progress.new-starter', 'done')
    localStorage.setItem('veyralabs.reports', '[]')
  })

  const download = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Export progress' }).click()
  const file = await (await download).path()
  expect(JSON.parse(readFileSync(file, 'utf8')).places['veyralabs.progress.new-starter']).toBe('done')

  await page.reload()
  await page.getByRole('checkbox', { name: /3D places and office/ }).check()
  await page.getByRole('button', { name: /Delete selected/ }).click()
  await expect(page.getByRole('dialog')).toContainText('saved reports')
  await page.getByLabel('Type this to confirm:').fill('delete my data')
  const reloaded = page.waitForEvent('load')
  await page.getByRole('button', { name: 'Delete permanently' }).click()
  await reloaded
  expect(await page.evaluate(stored)).toEqual([])

  await page.getByLabel('Progress file to import').setInputFiles(file)
  await expect(page.getByRole('status').filter({ hasText: '3D places' })).toBeVisible()
  expect(await page.evaluate(() => localStorage.getItem('veyralabs.progress.new-starter'))).toBe('done')
})
