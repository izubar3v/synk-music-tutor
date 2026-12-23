import { test, expect, type Page } from '@playwright/test'
import { words } from '../src/content'

const shot = async (p: Page, name: string) => {
  await p.waitForTimeout(420)
  await p.screenshot({
    path: 'docs/screens/' + name + '-' + p.viewportSize()!.width + '.png',
    fullPage: true,
  })
}
// Jump only the transport origin in this test page. No test clock in the app.
async function jump(p: Page, bars: number) {
  await p.evaluate(async (bars) => {
    const { app: a } = await import(
      performance.getEntriesByType('resource').find((e) => e.name.includes('/src/session.ts'))!.name
    )
    if (!a.round || a.round.paused) throw Error('not playing')
    const { secondsAt } = await import(
      performance.getEntriesByType('resource').find((e) => e.name.includes('/src/round.ts'))!.name
    )
    if (!a.audio.active) throw Error('audio not ready')
    a.audio.startAt = a.audio.now() - secondsAt(a.round.track, bars)
  }, bars)
  await p.waitForTimeout(150)
}
test('all voices render signal in isolated offline buses', async ({ page }) => {
  await page.goto('/')
  await page.locator('.start').waitFor()
  const data = await page.evaluate(async () => {
    const { Band } = await import(
      performance.getEntriesByType('resource').find((e) => e.name.includes('/src/music.ts'))!.name
    )
    const out = []
    for (let track = 0; track < 3; track++)
      for (let layer = 0; layer <= 5; layer++) {
        const ctx = new OfflineAudioContext(2, 2 * 44100, 44100)
        const music = new Band(ctx, track)
        for (let s = 0; s < 16; s++)
          music.step((s * 240) / [160, 145, 180][track] / 16, 84, s, 5, true, [], layer)
        const buffer = (await ctx.startRendering()).getChannelData(0)
        out.push(Math.sqrt(buffer.reduce((t, v) => t + v * v, 0) / buffer.length))
      }
    return out
  })
  console.log(
    '18 RMS',
    data.map((v) => v.toFixed(3)),
  )
  for (const rms of data) {
    expect(rms).toBeGreaterThan(0.001)
    expect(rms).toBeLessThan(0.5)
  }
})
for (const [width, height] of [
  [360, 800],
  [390, 844],
  [1440, 900],
]) {
  test('flight full round + 2D ' + width, async ({ browser }) => {
    const touch = width < 730
    const p = await browser.newPage({ viewport: { width, height }, hasTouch: touch, isMobile: touch })
    const errors: Error[] = []
    p.on('pageerror', (e) => errors.push(e))
    await p.goto('http://127.0.0.1:5173/')
    await p.getByText('Собрать трек').waitFor()
    await shot(p, 'home')
    await p.getByText('3D · Полёт').click()
    await p.getByText('Собрать трек').click()
    await p.locator('.race').waitFor()
    await p.locator('.uploading').waitFor({ state: 'hidden' })
    await jump(p, 0.88)
    await jump(p, 4.2)
    await expect(p.locator('.playfield')).toContainText('исчерпать')
    for (let i = 0; i < 15; i++) {
      const start = i < 5 ? 8 + i * 8 : 44 + (i - 5) * 4
      await jump(p, start + 0.37)
      const buttons = p.locator('.choices button:enabled')
      await buttons.first().waitFor()
      if (!i) await shot(p, 'flight')
      const text = await p.locator('.playfield h2').innerText()
      const w = words.find((w) => [w.en, w.ru, w.gap].includes(text))!
      const idx = (await buttons.allTextContents()).findIndex((s) => s.endsWith(i < 5 ? w.ru : w.en))
      expect(idx).toBeGreaterThanOrEqual(0)
      if (i === 0) {
        if (touch) await buttons.nth((idx + 1) % 3).tap()
        else await p.keyboard.press(idx === 2 ? 'ArrowLeft' : 'ArrowRight')
        await expect(p.locator('.feedback strong')).toHaveCount(0)
      }
      if (touch) await buttons.nth(idx).tap()
      else await p.keyboard.press(['KeyA', 'KeyS', 'KeyD'][idx])
      await expect(buttons.nth(idx)).toHaveAttribute('aria-current', 'true')
      await expect(p.locator('.feedback strong')).toHaveCount(0)
      if (i === 1 && !touch) {
        await jump(p, start + 1.8)
        await shot(p, 'approach')
      }
      await jump(p, start + 3.03)
      await expect(p.locator('.feedback strong')).toHaveText('Верно')
      await p.keyboard.press('KeyS')
      expect(
        await p.evaluate(async () => {
          const { app } = await import(
            performance.getEntriesByType('resource').find((e) => e.name.includes('/src/session.ts'))!.name
          )
          return app.round.events.length
        }),
      ).toBe(i + 1)
      if (i === 2) await shot(p, 'boost')
      if (i < 4) await jump(p, start + 4.15)
    }
    await jump(p, 84.25)
    await expect(p.locator('.gamebar')).toContainText('Дроп')
    await jump(p, 92.01)
    for (let i = 0; i < 6; i++) {
      const prompt = await p.locator('.recall h2').innerText()
      const input = p.getByRole('textbox')
      if (i === 0) await p.getByText('Не помню').click()
      else {
        if (i === 1 && touch) {
          await input.tap()
          await p.setViewportSize({ width, height: 460 })
          await input.scrollIntoViewIfNeeded()
          await expect(input).toBeInViewport()
          await p.setViewportSize({ width, height })
        }
        await input.fill(words.find((w) => w.ru === prompt)!.en)
        await input.press('Enter')
      }
      await p.locator('.review').waitFor()
      await p.locator('.recall .primary').click()
    }
    await expect(p.locator('.stats')).toContainText('4/5')
    await expect(p.locator('.stats')).toContainText('15/15')
    await shot(p, 'result')
    await p.getByText('Послушать микс').click()
    await p.getByRole('switch', { name: 'Бас' }).click()
    await p.getByText('Завершить прослушивание').click()
    await p.getByText('Та же пятёрка · 2D').click()
    await jump(p, 4.3)
    await expect(p.locator('.playfield')).not.toContainText('исчерпать')
    await jump(p, 8.35)
    await shot(p, 'game')
    await p.reload()
    await p.getByText('Продолжить').click()
    await p.locator('.countdown').waitFor({ state: 'hidden' })
    await expect(p.locator('.playfield')).toContainText('run out of')
    await p.keyboard.press('KeyS')
    await expect(p.locator('.feedback strong')).toBeVisible()
    await p.reload()
    await expect(p.locator('.feedback strong')).toHaveCount(1)
    await p.getByText('Продолжить').click()
    await expect(p.locator('.playfield')).toContainText('put off')
    expect(errors).toEqual([])
    await p.close()
  })
}
test('switch tracks, slow loop, pause, dictionary, JSON and unavailable audio', async ({ page: p }) => {
  await p.goto('/')
  const btn = (name: string) => p.getByRole('button', { name, exact: true })
  await btn('Следующий трек').click()
  await expect(p.locator('h1')).toHaveText('AFTERIMAGE')
  await btn('Следующий трек').click()
  await expect(p.locator('h1')).toHaveText('REDLINE')
  await btn('Словарь').click()
  await p.getByRole('searchbox').fill('let down')
  await expect(p.locator('details')).toHaveCount(1)
  await btn('Закрыть').click()
  await btn('Настройки').click()
  await p.getByRole('switch', { name: 'Без спешки' }).click()
  await btn('Тестовый ритм').click()
  await btn('Остановить ритм').click()
  const download = p.waitForEvent('download')
  await btn('Экспорт JSON').click()
  const file = await (await download).path()
  await p.locator('input[type=file]').setInputFiles(file)
  await expect(btn('Заменить данные')).toBeVisible()
  await btn('Заменить данные').click()
  await btn('Собрать трек').click()
  await jump(p, 12.05)
  await p.locator('.choices button:enabled').first().waitFor()
  await p.evaluate(() => window.dispatchEvent(new Event('pagehide')))
  await expect(p.locator('.panel h2')).toHaveText('Пауза')
  await btn('Продолжить').click()
  await p.locator('.countdown').waitFor({ state: 'hidden' })
  await p.keyboard.press('Digit1')
  await expect(p.locator('.feedback strong')).toBeVisible()
  await btn('Выйти').click()
  await btn('Выйти на главную').click()
  await p.evaluate(() => Object.defineProperty(window, 'AudioContext', { value: undefined }))
  await btn('Собрать трек').click()
  await btn('Играть без звука').click()
  await btn('Продолжить').click()
  await expect(p.locator('.countdown')).toHaveCount(0)
  await jump(p, 4.2)
  await expect(p.locator('.playfield')).toContainText('run out of')
})
test('scheduled review comes before hints and survives reload', async ({ page: p }) => {
  await p.goto('/')
  await p.getByText('Собрать трек').waitFor()
  await p.evaluate(async () => {
    const { app: a } = await import(
      performance.getEntriesByType('resource').find((e) => e.name.includes('/src/session.ts'))!.name
    )
    a.data.schedule['figure-out'] = { step: 2, due: Date.now() - 1 }
  })
  await p.getByText('Собрать трек').click()
  await expect(p.locator('.recall')).toContainText('Плановое повторение')
  await expect(p.locator('.recall')).not.toContainText('figure out')
  await p.getByText('Не помню').click()
  await expect(p.locator('.review h3')).toHaveText('figure out')
  await p.reload()
  await expect(p.locator('.review h3')).toHaveText('figure out')
  await p.locator('.recall .primary').click()
  await expect(p.locator('.gamebar')).toContainText('Вступление')
  await jump(p, 4.2)
  await expect(p.locator('.playfield h2')).toHaveText('figure out')
})
