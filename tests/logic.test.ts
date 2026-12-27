import { describe, it, expect } from 'vitest'
import { words, themes, byId, tracks } from '../src/content'
import {
  createRound,
  advance,
  choose,
  barTime,
  part,
  count,
  duration,
  restore,
  recall,
  nextRecall,
  flyNote,
} from '../src/round'
import {
  normalize,
  grade,
  queue,
  review,
  stats,
  intervals,
  rhythm,
  matches,
  type Schedule,
} from '../src/learning'
import { blank, parse } from '../src/storage'
import { pattern } from '../src/music'

const ids = words.slice(0, 5).map((w) => w.id)
const round = (slow = false) => createRound(ids, 0, slow, {}, 0, [])
const first = (slow = false) => {
  const r = round(slow)
  advance(r, 4, 0)
  advance(r, 8, 0)
  return r
}
describe('content', () => {
  it('26 complete sets with unique IDs, distinct translations and distractors', () => {
    expect(themes).toHaveLength(26)
    expect(words).toHaveLength(130)
    for (const field of ['id', 'en', 'ru', 'example', 'gap'] as const)
      expect(new Set(words.map((w) => w[field])).size).toBe(words.length)
    for (const t of themes) expect(words.filter((w) => w.topic === t)).toHaveLength(5)
    for (const w of words) {
      expect(w.gap.split('___')).toHaveLength(2)
      expect(w.example.toLowerCase(), w.id).toContain(w.en.toLowerCase())
      expect(w.wrong.every((id) => byId[id].topic === w.topic)).toBe(true)
      if (w.lang === 'de') expect(w.reading).toBeTruthy()
      expect([w.note, w.translation, w.full].every(Boolean)).toBe(true)
      for (const f of ['en', 'ru'] as const)
        expect(new Set([w[f], ...w.wrong.map((id) => byId[id][f])]).size).toBe(3)
    }
  })
  it('normalizes punctuation and spaces but rejects typos', () => {
    expect(normalize('   What’S   UP!? ')).toBe("what's up")
    expect(matches(ids[0], ' RUN   out of.')).toBe(true)
    expect(matches(ids[0], 'run ot of')).toBe(false)
    expect(matches('get-along-with', 'Get ON with!')).toBe(true)
  })
})
describe('Beat Builder', () => {
  it.each([0, 1, 2])('92 bars at track %s', (t) => {
    const r = round()
    expect(r.parts.reduce((n, p) => n + p.bars, 0)).toBe(92)
    expect(duration(t)).toBeCloseTo((92 * 240) / tracks[t].bpm, 8)
    expect(barTime(t) * tracks[t].bpm).toBeCloseTo(240)
    expect(r.parts.filter((p) => p.options.length)).toHaveLength(15)
    expect(pattern(t, 84, 4, true)).not.toEqual(pattern(t, 76, 4, false))
  })
  it('thresholds on both sides of the beat including offset', () => {
    expect([60, 60.001, 120, 120.001].map(grade)).toEqual(['Точно', 'В ритме', 'В ритме', ''])
    for (const d of [0, 60, 60.001, 120, 120.001, 175]) {
      expect(rhythm(375 + d, 375, 0)).toBe(d)
      expect(rhythm(375 - d + 20, 375, 20)).toBe(d)
    }
  })
  it('pause blocks timing and taps, a late answer gets a full bar and locks', () => {
    const r = first()
    r.paused = true
    expect(advance(r, 12, 0)).toBe(false)
    expect(choose(r, 11, ids[0], 0, 1)).toBeUndefined()
    r.paused = false
    choose(r, 11.99, ids[0], 0, 1)
    choose(r, 11.999, ids[0], 0, 1)
    expect(r.end).toBe(13)
    expect(r.events).toHaveLength(1)
    expect(count(r, 11.999)).toBe(0)
    expect(count(r, 12)).toBe(1)
    expect(advance(r, 12.9, 1)).toBe(false)
  })
  it('timeout is not a tap, no-rush loops indefinitely', () => {
    const r = first(),
      s = first(true)
    advance(r, 12, 0)
    advance(s, 12, 0)
    expect(r.events[0].answer).toBeNull()
    expect(r.end).toBe(13)
    expect(s.end).toBe(16)
    expect(s.events).toHaveLength(0)
    choose(s, 13, ids[0], 0, 1)
    expect(stats(s.events).beat).toBe('—')
    expect(stats(r.events).hard).toEqual([ids[0]])
  })
  it.each([0, 1, 3, 6, 9, 12, 15])('score %s, including last question unlock', (target) => {
    const r = round()
    while (r.mode === 'playing') {
      const p = part(r)
      if (p.options.length) {
        const ok = r.events.length >= 15 - target
        choose(r, r.origin + (ok ? 0.12 : 0), ok ? p.word : p.options.find((i) => i !== p.word)!, 0, 0)
      }
      if (p.phase === 'drop')
        expect(count(r, r.origin)).toBe([1, 3, 6, 9, 12].filter((n) => target >= n).length)
      advance(r, r.end, 0)
    }
    expect(r.origin).toBe(84)
    expect(r.events).toHaveLength(15)
    expect(stats(r.events).score).toBe(target)
    expect(stats(r.events).beat).toBe(Math.round(((15 - target) / 15) * 100) + '%')
  })
  it('flight notes are outside answer scoring', () => {
    expect(flyNote(round(), 0.875)).toEqual({ id: 0, lane: 1, remaining: 0 })
    expect(flyNote(first(), 8.875)).toBeUndefined()
  })
})
describe('memory', () => {
  it('uses absolute dates, prevents early advances and caps at 30 days', () => {
    const s: Schedule = {}
    let now = 5000000
    review(s, 'a', false, now)
    expect(s.a.due).toBe(now + 600000)
    for (const step of [1, 2, 3, 4, 5, 5]) {
      now = s.a.due
      review(s, 'a', true, now - 1)
      expect(s.a.due).toBe(now)
      review(s, 'a', true, now)
      expect(s.a).toEqual({ step, due: now + intervals[step] })
    }
    review(s, 'a', false, s.a.due)
    expect(s.a.step).toBe(0)
  })
  it('prioritizes overdue, then new, then closest familiar', () => {
    const s: Schedule = Object.fromEntries(words.map((w, i) => [w.id, { due: i + 10, step: 1 }]))
    delete s[ids[3]]
    s[ids[4]].due = 0
    expect(queue(s, 5)).toEqual([ids[4], ids[3], ids[0], ids[1], ids[2]])
  })
  it('pre-check only once, retry cannot rewrite recall', () => {
    const s: Schedule = { [ids[0]]: { due: 0, step: 3 } }
    const r = createRound(ids, 0, false, s, 5, ids)
    recall(r, s, null, 5)
    nextRecall(r)
    expect(s[ids[0]].due).toBe(600005)
    r.mode = 'final'
    r.pending = [...ids]
    for (const id of ids) {
      recall(r, s, id === ids[1] ? null : byId[id].en, 100)
      nextRecall(r)
    }
    recall(r, s, byId[ids[1]].en, 101)
    nextRecall(r)
    expect(stats(r.events).recall).toBe(4)
    expect(s[ids[0]].due).toBe(600005)
    expect(s[ids[1]].due).toBe(600100)
    expect(s[ids[2]].due).toBe(86400100)
  })
})
describe('persistence', () => {
  it('restores active task and locks completed answer', () => {
    const d = blank()
    d.lang = 'en'
    d.topic = ''
    d.round = first()
    restore(d.round)
    expect(d.round.paused).toBe(true)
    expect(d.round.origin).toBe(8)
    d.round.paused = false
    d.history.push(choose(d.round, 9, ids[0], 0, 1)!)
    const r = parse(JSON.stringify(d)).round!
    restore(r)
    r.paused = false
    expect(choose(r, 11, ids[0], 0, 2)).toBeUndefined()
    advance(r, 12, 3)
    expect(r.index).toBe(3)
  })
  it('rejects invalid versions, ranges, broken references and duplicate events', () => {
    const d = blank()
    d.lang = 'en'
    d.topic = ''
    d.round = first()
    d.history.push(choose(d.round, 9, ids[0], 0, 1)!)
    for (const patch of [
      { version: 2 },
      { schedule: { bogus: { step: 0, due: 0 } } },
      { track: 10 },
      { settings: {} },
      { history: d.history.concat(d.history) },
      { round: { ...d.round, parts: [] } },
    ])
      expect(() => parse(JSON.stringify({ ...d, ...patch }))).toThrow()
  })
})
