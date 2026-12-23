import { test, expect, type Page } from '@playwright/test'
import { words } from '../src/content'

const btn = (p: Page, name: string) => p.getByRole('button', { name, exact: true })
async function jump(p: Page, bar: number) {
  await p.locator('.uploading,.countdown').waitFor({ state: 'hidden' })
  await p.evaluate(async (bar) => {
    const mod = (id: string) =>
      import(
        performance.getEntriesByType('resource').find((e) => e.name.includes('/src/' + id + '.ts'))!.name
      )
    const { app } = await mod('session'),
      { secondsAt } = await mod('round')
    if (!app.audio.active) throw Error('Audio unavailable')
    app.audio.startAt = app.audio.now() - secondsAt(app.audio.track, bar)
  }, bar)
  await p.waitForTimeout(140)
}
async function snap(p: Page, name: string) {
  await p.waitForTimeout(380)
  await p.screenshot({ path: 'docs/screens/' + name + '.png', fullPage: true })
}
test('a late turn across two lanes scores the actual crossing even if the frame is skipped', async ({
  page,
}) => {
  await page.goto('/')
  await btn(page, '3D · Полёт').click()
  await btn(page, 'Собрать трек').click()
  await jump(page, 8.2)
  await page.keyboard.press('Digit1')
  const expected = await page.evaluate(async () => {
    const { app } = await import(
      performance.getEntriesByType('resource').find((e) => e.name.includes('/src/session.ts'))!.name
    )
    const r = app.round
    // At 160 BPM, 0.04 bars = 60 ms. The camera has reached the middle lane
    // at the gate and would have reached the right lane on the next frame.
    let b = r.end - 1.04
    app.audio.position = () => b
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Digit3' }))
    await Promise.resolve() // Flush the React update without allowing a frame.
    const highlighted = document.querySelector('.choices [aria-current="true"]')?.textContent
    b = r.end - 0.85
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Digit1' }))
    return {
      answer: r.parts[r.index].options[1],
      highlighted,
      center: document.querySelectorAll('.choices button')[1].textContent,
    }
  })
  expect(expected.highlighted).toBe(expected.center)
  await expect(page.locator('.feedback strong')).toBeVisible()
  const state = await page.evaluate(async () => {
    const { app } = await import(
      performance.getEntriesByType('resource').find((e) => e.name.includes('/src/session.ts'))!.name
    )
    return { lane: app.lane, history: app.data.history }
  })
  expect(state.lane).toBe(1)
  expect(state.history).toMatchObject([{ answer: expected.answer }])
})
test('switching from 2D after beat twelve replays only the unanswered question', async ({ page }) => {
  await page.goto('/')
  await btn(page, 'Собрать трек').click()
  await jump(page, 8.2)
  await page.keyboard.press('Digit1')
  await jump(page, 12.2)
  await jump(page, 16.2)
  const options = await page.locator('.choices button').allTextContents()
  await jump(page, 19.05)
  await page.keyboard.press('Escape')
  await btn(page, '3D · Полёт').click()
  await btn(page, 'Продолжить').click()
  await expect(page.locator('.countdown')).toHaveCount(0)
  await expect(page.locator('output')).toHaveText(/До ворот · 1[012]/)
  await expect(page.locator('.choices button:enabled')).toHaveText(options)
  await page.keyboard.press('Digit3')
  await jump(page, 19.1)
  await expect(page.locator('.feedback strong')).toBeVisible()
  const { actual, expected } = await page.evaluate(async () => {
    const { app } = await import(
      performance.getEntriesByType('resource').find((e) => e.name.includes('/src/session.ts'))!.name
    )
    return {
      actual: app.data.history.map((e: { answer: string }) => e.answer),
      expected: [app.round.parts[2].options[0], app.round.parts[4].options[2]],
    }
  })
  expect(actual).toEqual(expected)
})
test('HARD ignores the last letter and Enter after the deadline before the next frame', async ({ page }) => {
  await page.goto('/')
  await btn(page, 'HARD MODE').click()
  await btn(page, 'Собрать трек').click()
  await jump(page, 8.2)
  await page.getByRole('textbox').fill('run out ')
  await page.evaluate(async () => {
    const { app } = await import(
      performance.getEntriesByType('resource').find((e) => e.name.includes('/src/session.ts'))!.name
    )
    app.audio.position = () => 11.001
    const input = document.querySelector<HTMLInputElement>('.hard-entry input')!
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, 'run out o')
    input.dispatchEvent(new InputEvent('input', { bubbles: true, data: 'o' }))
    input.form!.requestSubmit()
  })
  await expect(page.locator('.feedback strong')).toHaveText('Ошибка')
  await page.reload()
  await expect(page.locator('.panel')).toContainText('Пауза')
  expect(
    await page.evaluate(async () => {
      const { app } = await import(
        performance.getEntriesByType('resource').find((e) => e.name.includes('/src/session.ts'))!.name
      )
      return app.data.history
    }),
  ).toMatchObject([{ answer: 'run out', ok: false }])
})
test('long prompts clear the robot and steering keeps all touch targets fixed', async ({ browser }) => {
  const page = await browser.newPage({
    isMobile: true,
    hasTouch: true,
    viewport: { width: 360, height: 640 },
  })
  await page.goto('/')
  await btn(page, '3D · Полёт').tap()
  await btn(page, 'Собрать трек').tap()
  await page.locator('.robot[data-pose]').waitFor()
  await jump(page, 4.1)
  // Stress the layout with long examples and distractors from different topics.
  await page.evaluate(async () => {
    const { app } = await import(
      performance.getEntriesByType('resource').find((e) => e.name.includes('/src/session.ts'))!.name
    )
    const r = app.round
    app.audio.position = () => app.bar
    r.parts[1].word = 'phase-out'
    r.parts[16].word = 'go-ahead-with'
    r.parts[16].options = ['go-ahead-with', 'spread-the-word', 'look-forward-to']
    app.update()
  })
  await expect(page.locator('.example')).toContainText('пластиковых')
  await snap(page, 'learn-360')
  const check = () =>
    page.evaluate(() => {
      const box = (s: string) => document.querySelector(s)!.getBoundingClientRect()
      const robot = box('.robot'),
        prompt = box('.playfield')
      return {
        clear: robot.top >= prompt.bottom || robot.left >= prompt.right,
        room: !document.querySelector('.choices') || prompt.bottom < box('.choices').top,
      }
    })
  expect(await check()).toEqual({ clear: true, room: true })
  for (const [width, height] of [
    [320, 568],
    [844, 390],
    [568, 320],
  ]) {
    await page.setViewportSize({ width, height })
    await page.evaluate(async () => {
      const { app } = await import(
        performance.getEntriesByType('resource').find((e) => e.name.includes('/src/session.ts'))!.name
      )
      const r = app.round
      r.index = 16
      app.bar = r.origin = 64
      r.end = 68
      app.resetSteering()
      app.update()
    })
    const buttons = page.locator('.choices button')
    await buttons.first().tap()
    await expect(buttons.first()).toHaveAttribute('aria-current', 'true')
    const boxes = () => buttons.evaluateAll((els) => els.map((el) => el.getBoundingClientRect().toJSON()))
    const before = await boxes()
    await page.evaluate(async () => {
      const { app } = await import(
        performance.getEntriesByType('resource').find((e) => e.name.includes('/src/session.ts'))!.name
      )
      app.bar = 66.78
    })
    await buttons.last().tap()
    await expect(buttons.last()).toHaveAttribute('aria-current', 'true')
    await snap(page, 'turn-' + width)
    expect(await check()).toEqual({ clear: true, room: true })
    expect(await boxes()).toEqual(before)
    if (height === 320) {
      await page.evaluate(async () => {
        const { app } = await import(
          performance.getEntriesByType('resource').find((e) => e.name.includes('/src/session.ts'))!.name
        )
        app.bar = 67.1
      })
      await expect(page.locator('.feedback span')).toBeInViewport({ ratio: 1 })
      await expect(page.locator('.feedback')).toBeInViewport({ ratio: 1 })
      await snap(page, 'feedback-568')
    }
  }
  await page.close()
})
test('hard typing with shortcuts, pause, auto-submit, blank, retry, saved round and all phases', async ({
  browser,
}) => {
  const p = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })
  await p.goto('/')
  await btn(p, 'HARD MODE').tap()
  await btn(p, 'Собрать трек').tap()
  await jump(p, 4.2)
  await expect(p.locator('.playfield')).toContainText('run out of')
  await jump(p, 8.1)
  const input = p.getByRole('textbox')
  await expect(input).toBeFocused()
  await expect(p.locator('.game')).not.toContainText('run out of')
  await input.pressSequentially('as d')
  await expect(p.locator('.feedback strong')).toHaveCount(0)
  await input.fill('run otu of')
  await p.keyboard.press('Escape')
  await p.reload()
  await btn(p, 'Продолжить').tap()
  await expect(input).toBeFocused()
  await expect(input).toHaveValue('run otu of')
  await p.setViewportSize({ width: 390, height: 420 })
  await expect(input).toBeInViewport()
  await snap(p, 'hard-keyboard-390')
  await p.setViewportSize({ width: 390, height: 844 })
  await snap(p, 'hard-390')
  await jump(p, 11.02)
  await expect(p.locator('.feedback')).toContainText('Верно · опечатка')
  await expect(p.locator('.feedback')).toContainText('run out of')
  await jump(p, 12.25)
  for (let i = 1; i < 15; i++) {
    const start = i < 5 ? 8 + i * 8 : 44 + (i - 5) * 4
    await jump(p, start + 0.15)
    await expect(input).toBeFocused()
    const cue = await p.locator('.playfield h2').innerText()
    const answer = words.find((w) => [w.ru, w.gap].includes(cue))!.en
    if (i === 1) {
      await jump(p, start + 3.03)
      await expect(p.locator('.feedback strong')).toHaveText('Пропуск')
    } else {
      await input.fill(answer)
      if (i === 2) await btn(p, 'Ответить').tap()
      else await input.press('Enter')
      await expect(p.locator('.feedback strong')).toHaveText('Верно')
    }
    if (i < 4) await jump(p, start + 4.1)
  }
  await jump(p, 84.25)
  await jump(p, 92.01)
  for (let n = 0; n < 6; n++) {
    const cue = await p.locator('.recall h2').innerText()
    if (!n) await btn(p, 'Не помню').tap()
    else {
      await input.fill(words.find((w) => w.ru === cue)!.en + 'x')
      await input.press('Enter')
      await expect(p.locator('.review')).toContainText('Верно')
    }
    await p.locator('.recall .primary').tap()
  }
  await p.reload()
  await expect(p.locator('.stats')).toContainText('14/15')
  await expect(p.locator('.stats')).toContainText('4/5')
  await p.close()
})
test('swipe, reduced motion, gate with no maneuver, landscape layout and slow mode', async ({ browser }) => {
  const p = await browser.newPage({
    viewport: { width: 844, height: 390 },
    isMobile: true,
    hasTouch: true,
    reducedMotion: 'reduce',
  })
  await p.goto('/')
  await btn(p, '3D · Полёт').tap()
  await snap(p, 'landscape-home')
  await btn(p, 'Собрать трек').tap()
  await jump(p, 8.1)
  await p.locator('.choices').waitFor()
  const robot = p.locator('.robot')
  await expect(robot).toHaveAttribute('data-pose', '0.125')
  await snap(p, 'landscape-flight')
  await jump(p, 11.1)
  await expect(p.locator('.feedback strong')).toHaveCount(1)
  await expect(p.locator('.feedback b')).toHaveCount(0)
  await jump(p, 12.3)
  await jump(p, 16.3)
  const cdp = await p.context().newCDPSession(p)
  for (const [index, x] of [420, 470, 510, 550].entries())
    await cdp.send('Input.dispatchTouchEvent', {
      type: index ? 'touchMove' : 'touchStart',
      touchPoints: [{ x, y: 200 }],
    })
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  await expect(p.locator('.choices button').nth(2)).toHaveAttribute('aria-current', 'true')
  await expect(p.locator('.feedback strong')).toHaveCount(0)
  await jump(p, 19.1)
  await expect(p.locator('.feedback strong')).toHaveCount(1)
  // Allow Chrome's post-swipe click suppression interval to expire.
  await p.waitForTimeout(450)
  await btn(p, 'Выйти').tap()
  await expect(p.locator('.panel')).toBeVisible({ timeout: 2000 })
  await btn(p, 'Выйти на главную').tap()
  await btn(p, 'Настройки').tap()
  await p.getByRole('switch', { name: 'Без спешки' }).tap()
  await btn(p, 'Закрыть').tap()
  await btn(p, 'Собрать трек').tap()
  await jump(p, 8.05)
  await jump(p, 12.2)
  await expect(p.locator('.feedback strong')).toHaveCount(0)
  await p.locator('.choices button').nth(1).tap()
  await jump(p, 15.2)
  await expect(p.locator('.feedback strong')).toHaveCount(1)
  await p.close()
})
test('legacy IndexedDB history on startup and no WebGL fallback', async ({ page: p }) => {
  await p.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext
    HTMLCanvasElement.prototype.getContext = function (
      this: HTMLCanvasElement,
      id: string,
      ...args: unknown[]
    ) {
      if (id === 'webgl2') return null
      return Reflect.apply(original, this, [id, ...args])
    } as typeof original
  })
  await p.goto('/')
  await p.locator('h1').waitFor()
  await p.evaluate(async () => {
    const { app } = await import(
      performance.getEntriesByType('resource').find((e) => e.name.includes('/src/session.ts'))!.name
    )
    const old = structuredClone(app.data)
    old.open = [0, 1, 2]
    old.track = 2
    delete old.refs
    delete old.settings.hard
    old.history = [{ id: 'legacy', kind: 'choice', word: 'put-off', answer: 'put-off', ok: true, at: 1 }]
    await app.save(old)
  })
  await p.reload()
  await expect(p.locator('h1')).toHaveText('REDLINE')
  await expect(p.locator('.warning')).toHaveCount(0)
  await btn(p, '3D · Полёт').click()
  await btn(p, 'Собрать трек').click()
  await jump(p, 8.2)
  await p.keyboard.press('ArrowLeft')
  await jump(p, 11.1)
  await expect(p.locator('.feedback strong')).toHaveCount(1)
})
test('HARD with unlimited time keeps typed draft until submission', async ({ page: p }) => {
  await p.goto('/')
  await btn(p, 'Настройки').click()
  await p.getByRole('switch', { name: 'Без спешки' }).click()
  await btn(p, 'Закрыть').click()
  await btn(p, 'HARD MODE').click()
  await btn(p, '3D · Полёт').click()
  await btn(p, 'Собрать трек').click()
  await jump(p, 8.3)
  await p.getByRole('textbox').fill('run otu of')
  await jump(p, 12.4)
  await expect(p.locator('output')).toHaveText('Без таймера')
  await snap(p, 'hard-flight')
  await p.keyboard.press('Enter')
  await expect(p.locator('.feedback strong')).toContainText('Верно')
})
