import { describe, expect, it } from 'vitest'
import { byId, stepTopic, topicsFor } from '../src/content'
import { matches, queue } from '../src/learning'
import { blank, parse } from '../src/storage'
import { createRound, plan } from '../src/round'

describe('German starter sets', () => {
  it('switches among six complete sets, skipping the automatic mix', () => {
    const sets = topicsFor('de')
    expect(sets.length).toBe(6)
    expect(stepTopic('de', '', 1)).toBe(sets[0])
    expect(stepTopic('de', sets[0], -1)).toBe(sets.at(-1))
    expect(stepTopic('de', sets.at(-1)!, 1)).toBe(sets[0])
    for (const topic of sets) {
      const ids = queue({}, 0, topic, 'de')
      expect(ids).toHaveLength(5)
      const questions = plan(ids).filter((p) => p.options.length)
      expect(questions).toHaveLength(15)
      for (const q of questions) expect(q.options.every((id) => ids.includes(id))).toBe(true)
    }
  })
  it('keeps scheduled reviews separate', () => {
    const schedule = { 'de:vier': { step: 1, due: 3 }, 'start-over': { step: 2, due: 1 } }
    for (const lang of ['en', 'de'] as const) {
      const ids = queue(schedule, 5, '', lang)
      expect(ids[0]).toBe(lang === 'en' ? 'start-over' : 'de:vier')
      expect(ids.every((id) => byId[id].lang === lang)).toBe(true)
    }
  })
  it('accepts German keyboard alternatives and punctuation', () => {
    expect(matches('de:Ich-heiße', 'ich heisse!')).toBe(true)
    expect(matches('de:Tschüs', 'Tschuess')).toBe(true)
    expect(matches('de:fünf', 'fuenf')).toBe(true)
    expect(matches('de:fünf', 'vier')).toBe(false)
  })
  it('imports English v1 sessions and restores an active German round', () => {
    const d = blank()
    const { lang, remembered, ...old } = d
    old.topic = ''
    old.round = createRound(queue({}, 0), 0, false, {}, 0, [])
    const legacy = parse(JSON.stringify(old))
    expect(legacy.lang).toBe('en')
    expect(legacy.round?.ids).toEqual(old.round.ids)
    d.round = createRound(queue({}, 0, d.topic, lang), 0, false, {}, 0, [])
    expect(parse(JSON.stringify(d))).toEqual(d)
    expect(() => parse(JSON.stringify({ ...d, topic: topicsFor('en')[0] }))).toThrow()
  })
})
