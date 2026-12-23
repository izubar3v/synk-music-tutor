import { test, expect, type Page } from '@playwright/test'
import { execFileSync } from 'node:child_process'
import { writeFileSync, mkdirSync, readFileSync } from 'node:fs'

test('decode four originals and sixteen stems, render intros, middle, change, splice and drop', async ({
  page,
}) => {
  test.setTimeout(120000)
  await page.goto('/')
  await page.locator('.start').waitFor()
  const result = await page.evaluate(async () => {
    const module = (name: string) =>
      import(
        performance.getEntriesByType('resource').find((e) => e.name.includes('/src/' + name + '.ts'))!.name
      )
    const { tracks } = await module('content'),
      { loadRecording } = await module('recordings'),
      { RecordingPlayer } = await module('recordingPlayer'),
      { Band } = await module('music')
    const out = []
    for (let i = 3; i <= 6; i++) {
      const t = tracks[i]
      const original = await loadRecording(t, true)
      const buffers = await loadRecording(t, false)
      if (original.length !== 1 || buffers.length !== 4) throw Error('missing audio')
      for (const [bar, layers] of [
        [0, 0],
        [42, 3],
        ...(i === 5
          ? [
              [59, 5],
              [82, 5],
            ]
          : []),
        [84, 5],
      ]) {
        const sr = 24000,
          duration = bar === 59 ? 6 : 4,
          ctx = new OfflineAudioContext(2, sr * duration, sr)
        const player = new RecordingPlayer(new Band(ctx, i), t.grid, buffers, false)
        player.start(0, bar)
        player.levelsAt(0, layers, [])
        for (let n = 0; n < duration; n += 0.05) player.pump(n)
        const samples = (await ctx.startRendering()).getChannelData(0)
        const rms = Math.sqrt(samples.reduce((s, v) => s + v * v, 0) / samples.length)
        const peak = samples.reduce((m, v) => Math.max(m, Math.abs(v)), 0)
        let pcm = ''
        if (i === 5 || (bar === 0 && (i === 3 || i === 4))) {
          const bytes = new Uint8Array(Int16Array.from(samples, (v) => v * 32767).buffer)
          for (let j = 0; j < bytes.length; j += 8192) pcm += String.fromCharCode(...bytes.slice(j, j + 8192))
        }
        out.push({ i, bar, rms, peak, pcm: btoa(pcm) })
      }
    }
    return out
  })
  mkdirSync('.synk-cache', { recursive: true })
  for (const { i, bar, rms, peak, pcm } of result) {
    console.log(i, bar, 'RMS', rms.toFixed(5), 'peak', peak.toFixed(4))
    expect(rms).toBeGreaterThan(0.0005)
    expect(peak).toBeLessThan(1)
    if (pcm) {
      const name = i === 5 ? 'listen-' + bar : 'intro-' + i
      writeFileSync('.synk-cache/' + name + '.pcm', Buffer.from(pcm, 'base64'))
    }
  }
})

function clip(seconds = 9) {
  const buffer = execFileSync(
    'ffmpeg',
    [
      '-v',
      'error',
      '-ss',
      '23',
      '-i',
      'public/local-audio/0.mp3',
      '-t',
      String(seconds),
      '-f',
      'wav',
      '-ar',
      '44100',
      '-ac',
      '2',
      'pipe:1',
    ],
    { maxBuffer: 5e6 },
  )
  return { name: 'Моя запись.wav', mimeType: 'audio/wav', buffer }
}
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
async function upload(page: Page) {
  await page.goto(process.env.SYNK_IMPORT_URL ?? '/')
  await button(page, 'Добавить трек').click()
  await page.getByLabel('Аудиофайл', { exact: true }).setInputFiles(clip())
  await expect(page.getByLabel('Темп, BPM')).toBeVisible()
  await page.getByLabel('Темп, BPM').fill('165')
  await page.getByLabel('Первый удар, мс').fill('25')
}
test('cancel an active HDemucs POST, retry the same file and play after a reload', async ({ page }) => {
  test.setTimeout(120000)
  await upload(page)
  await page.getByText('Разделить локально', { exact: false }).click()
  await button(page, 'С метрономом').click()
  await button(page, 'Стоп').click()
  const started = page.waitForRequest((r) => r.url().endsWith('/__synk_split') && r.method() === 'POST')
  await button(page, 'Сохранить трек').click()
  await started
  await expect(page.getByRole('status')).toContainText('Разделяю')
  await page.waitForTimeout(600)
  await button(page, 'Отменить').click()
  await expect(page.getByLabel('Темп, BPM')).toHaveValue('165')
  await expect(page.getByLabel('Первый удар, мс')).toHaveValue('25')
  const post = page.waitForResponse(
    (r) => r.url().endsWith('/__synk_split') && r.request().method() === 'POST',
    { timeout: 90000 },
  )
  await button(page, 'Сохранить трек').click()
  expect((await post).status()).toBe(200)
  await expect(page.locator('h1')).toHaveText('Моя запись', { timeout: 15000 })
  await page.reload()
  await expect(page.locator('h1')).toHaveText('Моя запись')
  await button(page, 'Треки').click()
  await expect(page.locator('.song')).toHaveCount(8)
  await expect(page.locator('.song').last()).toContainText('HDemucs')
  await page.locator('.song').last().click()
  await button(page, 'Собрать трек').click()
  await expect(page.locator('.overlay')).toHaveCount(0, { timeout: 10000 })
  await expect(page.locator('.meter')).toContainText('165 BPM')
  await expect(page.locator('.mixer')).toContainText('Лид / голос')
  await expect(page.locator('.meter .row span').last()).toContainText('0:01')
})
test('storage quota fails atomically and allows a retry with the same file', async ({ page }) => {
  await upload(page)
  await page.getByText('Быстро · частотные полосы').click()
  const cdp = await page.context().newCDPSession(page)
  const origin = new URL(page.url()).origin
  await cdp.send('Storage.overrideQuotaForOrigin', { origin, quotaSize: 65536 })
  try {
    await button(page, 'Сохранить трек').click()
    await expect(page.getByRole('alert')).toContainText('Недостаточно места')
    const counts = await page.evaluate(async () => {
      const request = indexedDB.open('synk-audio')
      return new Promise<number[]>((resolve, reject) => {
        request.onerror = () => reject(request.error)
        request.onsuccess = () => {
          const db = request.result
          const tx = db.transaction(['music', 'files'])
          const counts = ['music', 'files'].map((name) => tx.objectStore(name).count())
          tx.oncomplete = () => {
            db.close()
            resolve(counts.map((c) => c.result))
          }
          tx.onabort = () => reject(tx.error)
        }
      })
    })
    expect(counts).toEqual([0, 0])
  } finally {
    await cdp.send('Storage.overrideQuotaForOrigin', { origin })
  }
  await button(page, 'Сохранить трек').click()
  await expect(page.locator('h1')).toHaveText('Моя запись')
  await page.reload()
  await expect(page.locator('h1')).toHaveText('Моя запись')
})
test('JSON restores the selected recording, progress and mix across two differently ordered libraries', async ({
  page,
  browser,
}) => {
  const other = await browser.newPage()
  const songs = [
    { ...clip(5), name: 'Alpha.wav' },
    { ...clip(6), name: 'Beta.wav' },
  ]
  async function add(p: Page, index: number) {
    await button(p, 'Добавить трек').click()
    await p.getByLabel('Аудиофайл', { exact: true }).setInputFiles(songs[index])
    await p.getByText('Быстро · частотные полосы').click()
    await button(p, 'Сохранить трек').click()
    await expect(p.locator('h1')).toHaveText(index ? 'Beta' : 'Alpha')
  }
  await page.goto('/')
  await other.goto('/')
  await add(page, 0)
  await add(page, 1)
  await page.evaluate(async () => {
    const { app } = await import(
      performance.getEntriesByType('resource').find((e) => e.name.includes('/src/session.ts'))!.name
    )
    app.data.mixes.push({ track: 7, score: 1, mask: Array(6).fill(true), at: 1 })
    app.data.history.push({
      id: 'alpha',
      kind: 'choice',
      word: 'put-off',
      answer: 'put-off',
      ok: true,
      at: 1,
    })
    app.data.schedule['put-off'] = { step: 1, due: 123456 }
    await app.save(app.data)
  })
  await button(page, 'Настройки').click()
  const download = page.waitForEvent('download')
  await button(page, 'Экспорт JSON').click()
  const buffer = readFileSync(await (await download).path())
  await add(other, 1)
  const restore = async () => {
    await button(other, 'Настройки').click()
    await other
      .locator('input[accept*="json"]')
      .setInputFiles({ name: 'history.json', mimeType: 'application/json', buffer })
  }
  await restore()
  await expect(other.getByRole('alert')).toContainText('Alpha')
  await button(other, 'Закрыть').click()
  await add(other, 0)
  await restore()
  await button(other, 'Заменить данные').click()
  await expect(other.locator('h1')).toHaveText('Beta')
  await other.reload()
  await expect(other.locator('h1')).toHaveText('Beta')
  const restored = await other.evaluate(async () => {
    const { app } = await import(
      performance.getEntriesByType('resource').find((e) => e.name.includes('/src/session.ts'))!.name
    )
    const d = app.data
    return {
      selected: d.track,
      mix: d.mixes[0].track,
      name: d.refs[d.mixes[0].track].name,
      history: d.history,
      schedule: d.schedule,
    }
  })
  const source = JSON.parse(buffer.toString())
  expect(restored).toEqual({
    selected: 7,
    mix: 8,
    name: 'Alpha',
    history: source.history,
    schedule: source.schedule,
  })
  await other.close()
})
test('unavailable model, invalid audio, frequency mode, manual parts and mismatch', async ({ page }) => {
  await page.route('**/__synk_split', (route) => route.fulfill({ status: 503 }))
  await upload(page)
  await expect(page.getByText('Локальная модель недоступна.', { exact: false })).toBeVisible()
  await page.getByText('Загрузить свои партии').click()
  for (const label of ['Ударные', 'Бас', 'Инструменты', 'Вокал'])
    await page.getByLabel(label, { exact: true }).setInputFiles(clip(label === 'Бас' ? 5 : 9))
  await button(page, 'Сохранить трек').click()
  await expect(page.getByRole('alert')).toContainText('Длина')
  await page.getByLabel('Бас', { exact: true }).setInputFiles(clip())
  await button(page, 'Сохранить трек').click()
  await expect(page.locator('h1')).toHaveText('Моя запись')
  await button(page, 'Добавить трек').click()
  await page
    .getByLabel('Аудиофайл')
    .setInputFiles({ name: 'wrong.mp3', mimeType: 'audio/mpeg', buffer: Buffer.from('bad') })
  await expect(page.getByRole('alert')).toContainText('прочитать')
  await page.getByLabel('Аудиофайл').setInputFiles({
    ...clip(),
    name: 'Длинное название нового трека со множеством слов для проверки в библиотеке.wav',
  })
  await button(page, 'Сохранить трек').click()
  await expect(page.locator('h1')).toContainText('Длинное')
  await page.reload()
  await button(page, 'Собрать трек').click()
  await expect(page.locator('.mixer')).toContainText('Тембр')
  await expect(page.locator('.meter .row span').last()).toContainText('0:01')
})
test('cancel a pending start, resume a real recording with silent count-in and no stale player', async ({
  page: p,
}) => {
  await p.goto('/')
  await button(p, 'Треки').click()
  await p.locator('.song').nth(3).click()
  await expect(p.locator('h1')).toHaveText('САМОЛЕТ')
  await p.screenshot({ path: 'docs/screens/song-1440.png' })
  const blocked = p.waitForRequest('**/0.mp3')
  await p.route('**/0.mp3', async (route) => {
    await new Promise((r) => setTimeout(r, 1400))
    await route.continue().catch(() => {})
  })
  await button(p, 'Послушать трек').click()
  await blocked
  await button(p, 'Отмена').click()
  await button(p, 'Следующий трек').click()
  await button(p, 'Собрать трек').click()
  await expect(p.locator('.overlay')).toHaveCount(0, { timeout: 10000 })
  await expect(p.locator('.meter .row span').last()).toContainText('0:01')
  await p.keyboard.press('Escape')
  await expect(p.locator('.panel')).toContainText('Пауза')
  await button(p, 'Продолжить').click()
  await expect(p.locator('.countdown')).toBeVisible()
  const state = await p.evaluate(async () => {
    const { app } = await import(
      performance.getEntriesByType('resource').find((e) => e.name.includes('/src/session.ts'))!.name
    )
    return [app.audio.track, app.audio.recording.next - app.audio.now(), app.audio.recording.buffers.length]
  })
  expect(state[0]).toBe(4)
  expect(state[1]).toBeGreaterThan(1)
  expect(state[2]).toBe(4)
  await expect(p.locator('.countdown')).toHaveCount(0)
  await expect(p.locator('.meter .row span').last()).toContainText('0:02')
})

test('saved mix repeats the exact last eight bars even across a wrap and honors mutes', async ({ page }) => {
  await page.goto('/')
  await page.locator('.start').waitFor()
  const data = await page.evaluate(async () => {
    const module = (name: string) =>
      import(
        performance.getEntriesByType('resource').find((e) => e.name.includes('/src/' + name + '.ts'))!.name
      )
    const { RecordingPlayer } = await module('recordingPlayer'),
      { Band } = await module('music')
    const ctx = new OfflineAudioContext(1, 44100 * 27, 44100)
    const b = ctx.createBuffer(1, 44100 * 16, 44100)
    const x = b.getChannelData(0)
    for (let i = 0; i < x.length; i++)
      x[i] = Math.sin((i * 2 * Math.PI * 180) / 44100) * (0.1 + (i / 44100) * 0.01)
    const player = new RecordingPlayer(
      new Band(ctx, 5),
      { seconds: 16, offset: 0.06, bpm: 160 },
      [b],
      false,
      88,
    )
    player.start(0, 88)
    player.levelsAt(0, 5, [])
    player.levelsAt(23, 5, Array(6).fill(false))
    for (let t = 0; t < 27; t += 0.05) player.pump(t)
    const buffer = (await ctx.startRendering()).getChannelData(0)
    const energy = (start: number) =>
      buffer.slice(start * 44100, (start + 0.4) * 44100).reduce((s, x) => s + x * x, 0)
    return [energy(1), energy(13), energy(5), energy(17), energy(26)]
  })
  expect(data[0]).toBeGreaterThan(1)
  expect(data[0]).toBeCloseTo(data[1], 1)
  expect(data[2]).toBeCloseTo(data[3], 1)
  expect(data[4]).toBeLessThan(1e-6)
})
