import { expect, test } from '@playwright/test'

// Coming in, or coming back to a job that was started before, begins in the room. A computer is walked up to.
test('a started job on a hosting server opens in the hall and says where to walk', async ({ page, request }) => {
  expect((await request.post('/api/attempts', { data: { exerciseId: 'process-runaway' } })).ok()).toBe(true)
  await page.goto('/datacenter?job=process-runaway')
  await expect(page.locator('.room-host[data-drawn=true]')).toBeAttached({ timeout: 90_000 })
  await expect(page.getByText('Walk to app-01')).toBeVisible()
  await expect(page.getByRole('region', { name: 'app-01' })).toHaveCount(0)
})
