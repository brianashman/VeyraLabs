import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'
import { inputOf } from '../src/night/input'

test.use({ launchOptions: { args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] } })

// A stand-in for capturing the mouse. The real thing takes hold of the pointer of whoever's computer this is, even from
// a browser with no window.
test.beforeEach(({ page }) => page.addInitScript(() => {
  let holder: Element | null = null
  const change = (next: Element | null) => {
    if (next === holder) return
    holder = next
    setTimeout(() => document.dispatchEvent(new Event('pointerlockchange')))
  }
  Object.defineProperty(Document.prototype, 'pointerLockElement', { configurable: true, get: () => holder })
  Document.prototype.exitPointerLock = () => change(null)
  Element.prototype.requestPointerLock = function (this: Element) { change(this); return Promise.resolve() }
}))

/** Rooms and servers to go to are in the menu, under Places. */
async function goTo(page: Page, where: string) {
  if (!await page.getByRole('dialog', { name: 'Menu' }).isVisible()) await page.getByRole('button', { name: /^Menu/ }).click()
  await page.getByRole('button', { name: 'Places', exact: true }).click()
  await page.getByLabel('Go to').selectOption(where)
}

test('one scene, the walker stays put through a terminal and a reload, and a first click only takes the mouse', async ({ page }) => {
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
  await expect(page.getByRole('region', { name: 'Server console' })).toBeHidden()
  // The keys work with the mouse held.
  await page.keyboard.press('m')
  await expect(page.getByRole('status').filter({ hasText: /^Music (on|off)$/ })).toBeVisible()
  await page.evaluate(() => document.exitPointerLock())
  // Letting go of the mouse brings the menu up a moment later.
  await expect(page.getByRole('dialog', { name: 'Menu' })).toBeVisible()

  await goTo(page, 'web-01')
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
  const music = () => page.evaluate(() => JSON.parse(localStorage.getItem('veyralabs.night.sound')!).music as boolean)
  const set = await music()
  await page.locator('.xterm-helper-textarea').press('m')
  expect(await music()).toBe(set)
  await page.keyboard.press('Control+.')
  await expect(host).toBeFocused()
  await expect(host).toHaveAttribute('data-at', stood!)
  await expect(page.locator('canvas[data-first=yes]')).toBeAttached()

  await page.reload()
  await expect(page.locator('[data-ready=true]')).toBeVisible({ timeout: 60_000 })
  await expect(host).toHaveAttribute('data-at', stood!)
})

test('the lift: call it, step in, go down to the basement and come back into it', async ({ page }) => {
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
  await expect(page).toHaveURL(/\/basement/, { timeout: 15_000 })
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
  const screen = page.getByRole('region', { name: 'Server console' })
  const typed = page.locator('.xterm-rows')
  /** Opens what is aimed at, once the office has had a frame to aim. */
  const pick = async () => {
    await expect(page.getByText('Open its terminal', { exact: true })).toBeVisible()
    await page.keyboard.press('e')
  }
  /** A click on the office, with no screen open. */
  const beside = () => page.mouse.click(200, 400)
  /** Steps back from the open screen, then clicks the office. */
  const away = async () => { await screen.getByRole('button', { name: /Step back/ }).click(); await expect(screen).toBeHidden(); await beside() }

  await goTo(page, 'web-01')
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

  // screen -> walking: step back, then a click takes the mouse, and the session is as it was.
  const stood = await host.getAttribute('data-at')
  await away()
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
    await away()
    await expect(screen).toBeHidden()
    await expect.poll(locked).toBe(true)
  }

  // walking -> paused on losing the window, with a held key let go.
  // The page must have seen the mouse taken first: no one can leave the window faster than that.
  await expect(prompt).toBeHidden()
  await page.keyboard.down('s')
  await page.evaluate(() => window.dispatchEvent(new Event('blur')))
  await expect.poll(locked).toBe(false)
  const left = await host.getAttribute('data-at')
  await page.waitForTimeout(500)
  await expect(host).toHaveAttribute('data-at', left!)
  await page.keyboard.up('s')
  await expect(page.getByRole('dialog', { name: 'Menu' })).toBeVisible()
})

test('the phone takes the input from walking and from paused, and gives it back without moving the view', async ({ page }) => {
  await page.goto('/night?seed=7')
  await page.getByRole('button', { name: 'No, I will check myself' }).click({ timeout: 3000 }).catch(() => {})
  const show = page.getByRole('button', { name: 'Show the office' })
  const host = page.locator('[data-at]')
  await expect(host.or(show).first()).toBeVisible({ timeout: 30_000 })
  if (await show.isVisible()) await show.click()
  await expect(page.locator('[data-ready=true]')).toBeVisible({ timeout: 60_000 })
  const locked = () => page.evaluate(() => !!document.pointerLockElement)
  const up = page.locator('.phone-up')
  const prompt = page.getByText('Click to look around', { exact: true })
  const press = (key: string) => page.keyboard.press(key)

  const start = await host.getAttribute('data-at')
  await goTo(page, 'web-01')
  // The jump shows on the next drawn frame, so wait for it before remembering the place.
  await expect(host).not.toHaveAttribute('data-at', start!)
  await host.focus()
  await page.mouse.click(200, 400)
  await expect.poll(locked).toBe(true)

  // walking: the phone's keys do nothing.
  const stood = await host.getAttribute('data-at')
  for (const key of ['h', 'c', 'n', '2']) await press(key)
  await expect(up).toHaveCount(0)

  // walking -> phone -> walking, by P and by Escape.
  for (const away of ['p', 'Escape']) {
    await press('p')
    await expect(up).toHaveCount(1)
    await expect.poll(locked).toBe(false)
    await expect(prompt).toBeHidden()
    for (const key of ['s', 'w', 'e']) await press(key)
    await expect(host).toHaveAttribute('data-at', stood!)
    await expect(page.getByRole('region', { name: 'Server console' })).toBeHidden()
    await press(away)
    await expect(up).toHaveCount(0)
    await expect.poll(locked).toBe(true)
    await expect(host).toHaveAttribute('data-at', stood!)
  }

  // Fast repeats end where they should: an even number walking, an odd number on the phone.
  for (let i = 0; i < 8; i++) await press('p')
  await expect(up).toHaveCount(0)
  await expect.poll(locked).toBe(true)
  for (let i = 0; i < 5; i++) await press('p')
  await expect(up).toHaveCount(1)
  await expect.poll(locked).toBe(false)

  // phone -> walking with a click beside it.
  await page.mouse.click(200, 400)
  await expect(up).toHaveCount(0)
  await expect.poll(locked).toBe(true)

  // walking -> screen: no phone over a terminal, and P does not raise it there.
  await page.waitForTimeout(300)
  await press('e')
  await expect(page.getByText('Connected', { exact: true })).toBeVisible()
  await press('p')
  await expect(up).toHaveCount(0)

  // screen -> paused -> phone -> paused: the mouse was not held, so it is not taken.
  await page.getByRole('button', { name: /Step back/ }).click()
  await expect(prompt).toBeVisible()
  await host.focus()
  await press('p')
  await expect(up).toHaveCount(1)
  await press('p')
  await expect(up).toHaveCount(0)
  await expect(prompt).toBeVisible()
  expect(await locked()).toBe(false)

  // losing the window with the phone up leaves it up, and the mouse free.
  await page.mouse.click(200, 400)
  await expect.poll(locked).toBe(true)
  await press('p')
  await page.evaluate(() => window.dispatchEvent(new Event('blur')))
  await expect(up).toHaveCount(1)
  await press('p')
  await expect(up).toHaveCount(0)
})

test('a mouse the browser would not give back is not taken by the phone later', async ({ page }) => {
  await page.goto('/night?seed=7')
  await page.getByRole('button', { name: 'No, I will check myself' }).click({ timeout: 3000 }).catch(() => {})
  const show = page.getByRole('button', { name: 'Show the office' })
  const host = page.locator('[data-at]')
  await expect(host.or(show).first()).toBeVisible({ timeout: 30_000 })
  if (await show.isVisible()) await show.click()
  await expect(page.locator('[data-ready=true]')).toBeVisible({ timeout: 60_000 })
  const locked = () => page.evaluate(() => !!document.pointerLockElement)
  const up = page.locator('.phone-up')
  const phone = async (shown: number) => {
    await page.keyboard.press('p')
    await expect(up).toHaveCount(shown)
  }

  await goTo(page, 'web-01')
  await host.focus()
  await page.mouse.click(200, 400)
  await expect.poll(locked).toBe(true)

  await phone(1)
  await expect.poll(locked).toBe(false)
  // The browser refuses the mouse once, as it does for a moment after Escape.
  await page.evaluate(() => {
    const real = Element.prototype.requestPointerLock
    Element.prototype.requestPointerLock = function () {
      Element.prototype.requestPointerLock = real
      return Promise.reject(new Error('refused'))
    }
  })
  await phone(0)

  await phone(1)
  await phone(0)
  // Long enough for a capture asked for by mistake to arrive.
  await page.waitForTimeout(500)
  await expect(page.getByText(/Click to look around|did not give up the mouse/)).toBeVisible()
  expect(await locked()).toBe(false)
})
