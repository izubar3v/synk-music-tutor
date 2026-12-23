import { atBar, barAt } from './tempo'
import { byId, tracks } from './content'
import { type Attempt, type Schedule, review, accepts, rhythm, stats } from './learning'
export const thresholds = [1, 3, 6, 9, 12]
export const unlocked = (score: number) => thresholds.filter((t) => t <= score).length
export const barTime = (track: number) => 240 / tracks[track].bpm
export const lengthInBars = 4 + 5 * 8 + 5 * 4 + 5 * 4 + 8
export function secondsAt(track: number, bar: number) {
  const g = tracks[track].grid
  return g ? atBar(g, bar) : bar * barTime(track)
}
export function positionAt(track: number, seconds: number) {
  const g = tracks[track].grid
  return g ? barAt(g, seconds) : seconds / barTime(track)
}
export const duration = (track: number) => secondsAt(track, lengthInBars)
export const previewDuration = (track: number) => tracks[track].grid?.seconds ?? duration(track)
export function beatDelta(track: number, bar: number, offset: number) {
  const start = Math.floor(bar * 4) / 4
  const t = secondsAt(track, start)
  return rhythm((secondsAt(track, bar) - t) * 1000, (secondsAt(track, start + 0.25) - t) * 1000, offset)
}
export const titles = {
  intro: 'Вступление',
  learn: 'Знакомство',
  forward: 'Знакомство',
  reverse: 'Сборка',
  gap: 'Разгон',
  drop: 'Дроп',
}
export type Phase = keyof typeof titles
export type Part = { phase: Phase; start: number; bars: number; word: string; options: string[] }
function shuffle<T>(input: T[]) {
  const a = input.slice()
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}
export function plan(ids: string[]) {
  let start = 0
  const parts: Part[] = []
  function add(phase: Phase, word = '', ask = false) {
    const bars = phase === 'drop' ? 8 : 4
    parts.push({ phase, start, bars, word, options: ask ? shuffle([word, ...byId[word].wrong]) : [] })
    start += bars
  }
  add('intro')
  for (const w of ids) {
    add('learn', w)
    add('forward', w, true)
  }
  for (const w of shuffle(ids)) add('reverse', w, true)
  for (const w of shuffle(ids)) add('gap', w, true)
  add('drop')
  return parts
}
export function createRound(
  ids: string[],
  track: number,
  slow: boolean,
  s: Schedule,
  now: number,
  known: string[],
  hard = false,
) {
  const due = ids.filter((id) => s[id]?.due <= now)
  return {
    ids,
    track,
    slow,
    hard,
    draft: '',
    parts: plan(ids),
    index: 0,
    events: [] as Attempt[],
    known: ids.filter((id) => known.includes(id)),
    mode: (due.length ? 'due' : 'playing') as 'due' | 'playing' | 'final' | 'result',
    notes: [] as number[],
    pending: due,
    feedback: null as Attempt | null,
    end: 4,
    origin: 0,
    paused: false,
    unlockAt: 0,
  }
}
export type Round = ReturnType<typeof createRound>
export const part = (r: Round) => r.parts[r.index]
export const notes = [1, 0, 2, 1, 2, 0, 1, 2, 1, 0, 2, 1]
export function flyNote(r: Round, bar: number) {
  const p = part(r)
  if (p.phase !== 'intro' && p.phase !== 'drop') return
  const idx = Math.floor(bar - r.origin)
  if (idx < 0 || idx >= p.bars) return
  const id = p.phase === 'drop' ? idx + 4 : idx
  return { id, lane: notes[id], remaining: (r.origin + idx + 0.875 - bar) * 4 }
}
export function count(r: Round, bar = Infinity) {
  const score = stats(r.events).score
  return unlocked(score - (r.feedback?.ok && bar < r.unlockAt && r.mode === 'playing' ? 1 : 0))
}
function event(
  r: Round,
  word: string,
  kind: Attempt['kind'],
  answer: string | null,
  ok: boolean,
  at: number,
) {
  const e: Attempt = { id: crypto.randomUUID(), word, kind, answer, ok, at }
  if (r.hard) e.tolerant = true
  r.events.push(e)
  r.feedback = e
  return e
}
export function choose(
  r: Round,
  bar: number,
  answer: string | null,
  offset: number,
  now: number,
  maneuver: number | null = bar,
) {
  const p = part(r)
  if (
    r.paused ||
    r.mode !== 'playing' ||
    r.feedback ||
    !p.options.length ||
    bar < r.origin ||
    (!r.slow && bar >= r.end && answer !== null)
  )
    return
  if (!r.hard && answer !== null && !p.options.includes(answer)) return
  const e = event(
    r,
    p.word,
    r.hard ? 'typed' : 'choice',
    answer,
    r.hard ? accepts(p.word, answer, true) : p.word === answer,
    now,
  )
  r.draft = ''
  if (answer !== null && !r.slow && maneuver !== null) e.rhythm = beatDelta(r.track, maneuver, offset)
  r.end = Math.max(r.end, Math.ceil(bar + 1))
  r.unlockAt = Math.floor(bar) + 1
  return e
}
export function advance(r: Round, bar: number, now: number) {
  if (r.mode !== 'playing' || r.paused || bar < r.end) return false
  const p = part(r)
  if (p.options.length && !r.feedback) {
    if (r.slow) r.end += 4
    else choose(r, r.end, null, 0, now)
  } else if (p.phase === 'drop') {
    r.mode = 'final'
    r.pending = shuffle(r.ids)
    r.feedback = null
  } else {
    r.index++
    r.origin = r.end
    r.end += part(r).bars
    r.feedback = null
  }
  return true
}
export function recall(r: Round, s: Schedule, answer: string | null, now: number) {
  if (r.feedback || !r.pending.length || !['due', 'final'].includes(r.mode)) return
  const w = r.pending[0],
    ok = accepts(w, answer, r.hard)
  const kind =
    r.mode === 'due'
      ? 'delayed'
      : r.events.some((e) => e.word === w && e.kind === 'recall')
        ? 'retry'
        : 'recall'
  if (kind !== 'retry' && !r.events.some((e) => e.word === w && e.kind === 'delayed')) review(s, w, ok, now)
  event(r, w, kind, answer, ok, now)
  if (kind === 'recall' && !ok) {
    if (r.pending.length === 1) {
      const spacer = r.ids.find((id) => id !== w)
      if (spacer) r.pending.push(spacer)
    }
    r.pending.push(w)
  }
}
export function nextRecall(r: Round) {
  if (!r.feedback) return
  r.feedback = null
  r.pending.shift()
  if (!r.pending.length) r.mode = r.mode === 'due' ? 'playing' : 'result'
}
export function restore(r: Round) {
  if (r.mode !== 'playing') return
  r.paused = true
}
export function restartBar(r: Round | null) {
  if (!r || r.mode !== 'playing') return 0
  // On reload replay the pending question (or only its locked feedback).
  return r.feedback ? r.end - 1 : Math.max(r.origin, r.end - part(r).bars)
}
