import { test, expect } from '@playwright/test'
import { words } from '../src/content'
import { duration } from '../src/round'
for (const track of [0, 5])
  test('full ' + (track ? 'UROBOROS flight' : 'NIGHT SHIFT') + ' with real audio clock', async ({ page }) => {
    test.setTimeout(200000)
    const errors: Error[] = []
    page.on('pageerror', (e) => errors.push(e))
    await page.goto(process.env.SYNK_URL ?? 'http://127.0.0.1:5173/')
    if (track) {
      await page.getByText('Треки', { exact: true }).click()
      await page.locator('.song').filter({ hasText: 'UROBOROS' }).click()
      await page.getByText('3D · Полёт').click()
    }
    await page.getByText('Собрать трек').click()
    await page.locator('.uploading').waitFor({ state: 'hidden' })
    const start = Date.now()
    for (let n = 0; n < 15; n++) {
      const buttons = page.locator('.choices button:enabled')
      await buttons.first().waitFor({ timeout: 18000 })
      if (track === 5 && (n === 8 || n === 10))
        await expect(page.locator('.meter em')).toHaveText(n === 8 ? '176 BPM' : '148 BPM')
      const prompt = await page.locator('.playfield h2').innerText()
      const w = words.find((w) => [w.en, w.ru, w.gap].includes(prompt))!
      const labels = await buttons.allTextContents()
      const index = labels.findIndex((l) => l.endsWith(n < 5 ? w.ru : w.en))
      console.log((Date.now() - start) / 1000, prompt, index)
      if (n === 0) await page.screenshot({ path: '.tmpgame' + track + '.png' })
      await page.keyboard.press('Digit' + (index + 1))
      await expect(page.locator('.feedback strong')).toHaveText('Верно', { timeout: 7500 })
    }
    await page.locator('.recall').waitFor({ timeout: 23000 })
    const runtime = (Date.now() - start) / 1000
    console.log('real duration', runtime)
    expect(runtime).toBeGreaterThan(duration(track) - 1.5)
    expect(runtime).toBeLessThan(duration(track) + 6)
    for (let n = 0; n < 5; n++) {
      const prompt = await page.locator('.recall h2').innerText()
      await page.getByRole('textbox').fill(words.find((w) => w.ru === prompt)!.en)
      await page.keyboard.press('Enter')
      await page.locator('.recall .primary').click()
    }
    await expect(page.locator('.stats')).toContainText('15/15')
    await expect(page.locator('.stats')).toContainText('5/5')
    await page.screenshot({ path: '.tmpresult' + track + '.png' })
    expect(errors).toEqual([])
  })
