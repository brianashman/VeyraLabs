import { expect, test } from '@playwright/test'
import { inputOf } from '../src/night/input'

test.use({ launchOptions: { args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] } })

test('one scene, the walker stays put through a terminal, 2D and a reload, and a first click only takes the mouse', async ({ page }) => {
  await page.goto('/night?seed=7')
  await page.getByRole('button', { name: 'No, I will check myself' }).click({ timeout: 3000 }).catch(() => {})
  const show = page.getByRole('button', { name: 'Show the office' })
  const host = page.locator('[data-at]')
  await expect(host.or(show).first()).toBeVisible({ timeout: 30_000 })
  if (await show.isVisible()) await show.click()
  await expect(page.locator('[data-ready=true]')).toBeVisible({ timeout: 60_000 })

  // The middle of the first view looks through glass at the racks. A click there takes the mouse and opens nothing.
  await page.mouse.click(640, 400)
  await expect.poll(() => page.evaluate(() => !!document.pointerLockElement)).toBe(true)
  await expect(page.getByRole('heading', { name: 'Server console' })).toBeHidden()
  // The keys work with the mouse held.
  const music = page.getByRole('group', { name: 'Music' }).getByRole('button', { name: /Music (on|off)/ })
  const was = await music.getAttribute('aria-pressed')
  await page.keyboard.press('m')
  await expect(music).not.toHaveAttribute('aria-pressed', was!)
  await page.evaluate(() => document.exitPointerLock())

  await page.getByLabel('Go to').selectOption('web-01')
  await host.focus()
  await page.keyboard.down('a')
  await page.waitForTimeout(250)
  await page.keyboard.up('a')
  const stood = await host.getAttribute('data-at')
  await page.locator('canvas').evaluate((c) => { c.dataset.first = 'yes' })

  await page.keyboard.press('e')
  await expect(page.getByText('Connected', { exact: true })).toBeVisible()
  await expect(host).toHaveAttribute('data-at', stood!)
  // Typing in a terminal is only typing.
  const set = await music.getAttribute('aria-pressed')
  await page.locator('.xterm-helper-textarea').press('m')
  await expect(music).toHaveAttribute('aria-pressed', set!)
  await page.keyboard.press('Control+.')
  await expect(host).toBeFocused()
  await expect(host).toHaveAttribute('data-at', stood!)
  await expect(page.locator('canvas[data-first=yes]')).toBeAttached()

  await page.getByRole('button', { name: '2D office' }).click()
  await page.getByRole('button', { name: /3D office/ }).click()
  await expect(page.locator('[data-ready=true]')).toBeVisible({ timeout: 60_000 })
  await expect(host).toHaveAttribute('data-at', stood!)

  await page.reload()
  await expect(page.locator('[data-ready=true]')).toBeVisible({ timeout: 60_000 })
  await expect(host).toHaveAttribute('data-at', stood!)
})

test('the lift: call it, step in, go to the building and come back into it', async ({ page }) => {
  await page.goto('/night?seed=7')
  await page.getByRole('button', { name: 'No, I will check myself' }).click({ timeout: 3000 }).catch(() => {})
  const show = page.getByRole('button', { name: 'Show the office' })
  const host = page.locator('[data-at]')
  await expect(host.or(show).first()).toBeVisible({ timeout: 30_000 })
  if (await show.isVisible()) await show.click()
  await expect(page.locator('[data-ready=true]')).toBeVisible({ timeout: 60_000 })
  const at = async () => (await host.getAttribute('data-at'))!.split(',').map(Number)
  const hold = async (key: string, ms: number) => { await page.keyboard.down(key); await page.waitForTimeout(ms); await page.keyboard.up(key) }

  await page.addInitScript(() => sessionStorage.setItem('veyralabs.night.place', JSON.stringify({ seed: 7, x: -5.5, z: 7.4, yaw: Math.PI / 2, pitch: -0.1 })))
  await page.reload()
  await expect(page.locator('[data-ready=true]')).toBeVisible({ timeout: 60_000 })
  await host.focus()

  // Shut doors stop the walker.
  await hold('w', 1200)
  expect((await at())[0]).toBeGreaterThan(-6.45)
  await page.keyboard.press('e')
  await page.waitForTimeout(1600)
  await hold('w', 500)
  expect((await at())[0]).toBeLessThan(-6.75)

  // Face the buttons, on the right, and press one.
  await page.addInitScript(() => sessionStorage.setItem('veyralabs.night.place', JSON.stringify({ seed: 7, x: -7.2, z: 7.25, yaw: 0, pitch: -0.45 })))
  await page.reload()
  await expect(page.locator('[data-ready=true]')).toBeVisible({ timeout: 60_000 })
  await host.focus()
  await page.screenshot({ path: 'test-results/lift-inside.png' })
  await page.keyboard.press('e')
  await expect(page).toHaveURL(/\/building/, { timeout: 15_000 })
  await page.goBack()
  await expect(page.locator('[data-ready=true]')).toBeVisible({ timeout: 60_000 })
  expect((await at())[0]).toBeLessThan(-6.75)
})

test('one thing has the input at a time: walking, a terminal or screen, paused', async ({ page }) => {
  test.setTimeout(90_000)
  expect(inputOf({ screen: true, phone: true, locked: true })).toBe('screen')
  expect(inputOf({ screen: false, phone: true, locked: true })).toBe('phone')
  expect(inputOf({ screen: false, locked: true })).toBe('walking')
  expect(inputOf({ screen: false, locked: false })).toBe('paused')

  await page.goto('/night?seed=7')
  await page.getByRole('button', { name: 'No, I will check myself' }).click({ timeout: 3000 }).catch(() => {})
  const show = page.getByRole('button', { name: 'Show the office' })
  const host = page.locator('[data-at]')
  await expect(host.or(show).first()).toBeVisible({ timeout: 30_000 })
  if (await show.isVisible()) await show.click()
  await expect(page.locator('[data-ready=true]')).toBeVisible({ timeout: 60_000 })
  const locked = () => page.evaluate(() => !!document.pointerLockElement)
  const prompt = page.getByText('Click to look around', { exact: true })
  const screen = page.getByRole('heading', { name: 'Server console' })
  const typed = page.locator('.xterm-rows')
  /** Opens what is aimed at, once the office has had a frame to aim. */
  const pick = async () => {
    await expect(page.getByText('Open its terminal', { exact: true })).toBeVisible()
    await page.keyboard.press('e')
  }
  /** Beside the open screen, on the office. */
  const beside = () => page.mouse.click(200, 400)

  await page.getByLabel('Go to').selectOption('web-01')
  await host.focus()
  await expect(prompt).toBeVisible()
  // paused -> walking -> screen
  await beside()
  await expect.poll(locked).toBe(true)
  await expect(prompt).toBeHidden()
  await pick()
  await expect(page.getByText('Connected', { exact: true })).toBeVisible()
  await expect.poll(locked).toBe(false)
  await page.locator('.xterm-helper-textarea').pressSequentially('echo kept')
  await expect(typed).toContainText('echo kept')

  // screen -> walking: the click only closes and takes the mouse, and the session is as it was.
  const stood = await host.getAttribute('data-at')
  await beside()
  await expect(screen).toBeHidden()
  await expect.poll(locked).toBe(true)
  await expect(host).toHaveAttribute('data-at', stood!)
  await pick()
  await expect(typed).toContainText('echo kept')
  await expect(page.locator('.xterm-helper-textarea')).toBeFocused()

  // Keys typed into the terminal do not walk.
  await page.locator('.xterm-helper-textarea').press('s')
  await expect(host).toHaveAttribute('data-at', stood!)

  // screen -> paused with Escape, nothing half open.
  await page.keyboard.press('Escape')
  await expect(screen).toBeHidden()
  await expect(host).toBeFocused()
  await expect(prompt).toBeVisible()

  // Quick repeats end where they should.
  for (let i = 0; i < 4; i++) {
    await page.keyboard.press('e')
    await expect(screen).toBeVisible()
    await beside()
    await expect(screen).toBeHidden()
    await expect.poll(locked).toBe(true)
  }

  // walking -> paused on losing the window, with a held key let go.
  await page.keyboard.down('s')
  await page.evaluate(() => window.dispatchEvent(new Event('blur')))
  await expect.poll(locked).toBe(false)
  const left = await host.getAttribute('data-at')
  await page.waitForTimeout(500)
  await expect(host).toHaveAttribute('data-at', left!)
  await page.keyboard.up('s')
  await expect(prompt).toBeVisible()
})
