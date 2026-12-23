import { describe, it, expect } from 'vitest'
import { tracks, words } from '../src/content'
import { atBar, barAt, cycle, analyzeSong } from '../src/tempo'
import {
  secondsAt,
  positionAt,
  beatDelta,
  createRound,
  advance,
  choose,
  recall,
  nextRecall,
  count,
} from '../src/round'
import { accepts, stats } from '../src/learning'
import { parse, blank, MissingTrack } from '../src/storage'

const ids = words.slice(0, 5).map((w) => w.id)
describe('recordings', () => {
  it.each([3, 4, 5, 6])('inverse clock at all boundaries, pause, change and repeated track %i', (i) => {
    const g = tracks[i].grid!,
      loop = cycle(g)
    expect(loop.seconds + g.offset).toBeLessThanOrEqual(g.seconds)
    for (const bar of [
      -1,
      -0.025,
      0,
      8.48,
      60.49999,
      60.5,
      60.50001,
      loop.beats / 4 - 0.0001,
      loop.beats / 4,
      loop.beats / 4 + 0.0001,
      92,
      204.125,
    ]) {
      const sec = secondsAt(i, bar)
      expect(positionAt(i, sec)).toBeCloseTo(bar, 8)
      expect(barAt(g, atBar(g, bar))).toBeCloseTo(bar, 8)
      const start = 75 - secondsAt(i, bar - 1)
      const countIn = sec - secondsAt(i, bar - 1)
      expect(positionAt(i, 75 + countIn - start)).toBeCloseTo(bar, 8)
    }
    expect(beatDelta(i, 61.25, 0)).toEqual(0)
    expect(beatDelta(i, positionAt(i, secondsAt(i, 61.25) + 0.097), 20)).toBeCloseTo(77, 2)
  })
  it('keeps phase across change and whole-bar wrap', () => {
    const g = tracks[5].grid!
    expect(atBar(g, 60.5)).toBeCloseTo(g.change!.at)
    expect(atBar(g, 61) - atBar(g, 60.5)).toBeCloseTo(120 / 148)
    expect(cycle(g).beats / 4).toBeLessThan(92)
    expect(atBar(g, 92) - cycle(g).seconds).toBeCloseTo(atBar(g, 92 - cycle(g).beats / 4))
  })
  it('detects clicks and rejects silence', () => {
    const sr = 16000,
      samples = new Float32Array(sr * 18)
    expect(() => analyzeSong(samples, sr)).toThrow()
    for (let i = sr * 0.125; i < samples.length; i += sr * 0.5)
      for (let j = 0; j < 800; j++) samples[i + j] = Math.sin(j * 0.04) * Math.exp(-j / 200)
    const g = analyzeSong(samples, sr)
    expect(g.bpm).toBeCloseTo(120, 1)
    expect(g.offset).toBeCloseTo(0.125, 1)
    expect(g.wave).toHaveLength(220)
  })
})
describe('HARD MODE', () => {
  it('one typo, transposition, longer phrase, aliases, no unrelated answers', () => {
    for (const a of ['run ut of', 'run oat of', 'run outt of', 'run otu of']) {
      expect(accepts(ids[0], a, true)).toBe(true)
      expect(accepts(ids[0], a)).toBe(false)
    }
    for (const a of [null, '', '   ', 'run', 'run out', 'run ot og', 'put off'])
      expect(accepts(ids[0], a, true)).toBe(false)
    expect(accepts('look-forward-to', 'lok froward to', true)).toBe(true)
    expect(accepts('get-along-with', 'get on with!', true)).toBe(true)
  })
  it('scoring, unlock, timed answer, due, final & retry remain independent', () => {
    const d = blank()
    d.schedule[ids[0]] = { due: 0, step: 2 }
    const r = (d.round = createRound(ids, 0, false, d.schedule, 1, ids, true))
    recall(r, d.schedule, 'run otu of', 1)
    nextRecall(r)
    advance(r, 4, 1)
    advance(r, 8, 1)
    choose(r, 11, 'run outt of', 0, 2, null)
    expect(count(r, 12)).toBe(1)
    expect(stats(r.events)).toMatchObject({ beat: '—', score: 1, recall: 0 })
    d.history = r.events.slice()
    expect(parse(JSON.stringify(d)).round?.feedback?.kind).toBe('typed')
    r.mode = 'final'
    r.pending = [...ids]
    r.feedback = null
    const previous = d.schedule[ids[0]]
    for (const w of words.slice(0, 5)) {
      recall(r, d.schedule, w.id === ids[1] ? null : w.en, 3)
      nextRecall(r)
    }
    recall(r, d.schedule, 'put of', 5)
    expect(d.schedule[ids[0]]).toEqual(previous)
    expect(d.schedule[ids[1]].step).toBe(0)
    expect(stats(r.events).recall).toBe(4)
  })
})
describe('migration', () => {
  it('retains the active task, attempts and schedule from three tracks', () => {
    const d = blank()
    d.round = createRound(ids, 0, false, {}, 1, [])
    advance(d.round, 4, 1)
    advance(d.round, 8, 1)
    d.history.push(choose(d.round, 9, ids[0], 0, 2)!)
    d.schedule[ids[0]] = { step: 2, due: 100 }
    const old = JSON.parse(JSON.stringify(d))
    delete old.refs
    delete old.settings.hard
    delete old.round.hard
    delete old.round.draft
    old.open = [0, 1, 2]
    const migrated = parse(JSON.stringify(old))
    expect(migrated.open).toHaveLength(7)
    expect(migrated.history).toEqual(d.history)
    expect(migrated.schedule).toEqual(d.schedule)
    expect(migrated.round).toEqual(d.round)
  })
  it('resolves by stable keys or asks for the missing recording', () => {
    const d = blank()
    d.track = 4
    d.mixes.push({ track: 3, score: 7, mask: Array(6).fill(true), at: 1 })
    ;[d.refs[3], d.refs[4]] = [d.refs[4], d.refs[3]]
    const reordered = parse(JSON.stringify(d))
    expect(reordered.track).toBe(3)
    expect(reordered.mixes[0].track).toBe(4)
    d.refs[3].key = 'missing'
    expect(() => parse(JSON.stringify(d))).toThrow(MissingTrack)
  })
})
