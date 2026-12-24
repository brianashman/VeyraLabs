// Turns the player all the way round somebody in every pose and mood, and fails when an arm or hand is in the body, the
// desk or the chair:  .\\vl drive "run tools/people-check.mjs"
export default async ({ page }) => {
  await page.goto(new URL(page.url()).origin + '/bench/asset.html')
  await page.waitForFunction(() => window.__elena)
  const { looked, bad } = await page.evaluate(() => window.__elena.check())
  if (Object.keys(bad).length) throw new Error(`Arms where they cannot be, in ${looked} looks: ${JSON.stringify(bad)}`)
  return `${looked} looks, no arm or hand in the body, the desk or the chair`
}
