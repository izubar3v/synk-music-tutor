import { openDB } from 'idb'
import { type Round, restore } from './round'
import { type Attempt, type Schedule, accepts } from './learning'
import { byId, tracks, topicsFor, type Language } from './content'

export function catalog() {
  return tracks.map((t, i) => ({
    key: t.key ?? 'synth-' + i,
    name: t.name,
    bpm: t.bpm,
    offset: t.grid?.offset,
    method: t.method,
  }))
}
export class MissingTrack extends Error {}
export function blank() {
  return {
    version: 1,
    track: 0,
    lang: 'de' as Language,
    topic: topicsFor('de')[0],
    remembered: { en: '', de: topicsFor('de')[0] },
    refs: catalog(),
    open: tracks.map((_, i) => i),
    history: [] as Attempt[],
    settings: {
      flight: false,
      hard: false,
      volume: 0.55,
      mute: false,
      slow: false,
      offset: 0,
      motion: false,
    },
    mixes: [] as { track: number; score: number; at: number; mask: boolean[]; start?: number }[],
    schedule: {} as Schedule,
    round: null as Round | null,
  }
}
export type Data = ReturnType<typeof blank>
function check(value: unknown): asserts value {
  if (!value) throw Error('Файл повреждён или имеет другую версию')
}
const number = (n: unknown, max = Number.MAX_SAFE_INTEGER) =>
  Number.isInteger(n) && Number(n) >= 0 && Number(n) <= max
const word = (w: string) => typeof w === 'string' && Object.hasOwn(byId, w)
export function parse(text: string): Data {
  const d: Data = JSON.parse(text)
  check(d?.version === 1 && number(d.track))
  // Before the language switch all v1 saves contained English sessions.
  d.lang ??= 'en'
  d.remembered ??= blank().remembered
  check(d.lang === 'en' || d.lang === 'de')
  check([...topicsFor(d.lang), ''].includes(d.topic))
  for (const lang of ['en', 'de'] as const) check([...topicsFor(lang), ''].includes(d.remembered[lang]))
  const s = d.settings
  s.hard ??= false
  check(typeof s.hard === 'boolean')
  s.flight ??= false
  check(typeof s.flight === 'boolean')
  check(
    s &&
      Number.isFinite(s.volume) &&
      s.volume >= 0 &&
      s.volume <= 1 &&
      typeof s.mute === 'boolean' &&
      typeof s.motion === 'boolean' &&
      typeof s.slow === 'boolean' &&
      number(Math.abs(s.offset), 300) &&
      typeof s.offset === 'number',
  )
  check(Array.isArray(d.open) && d.open.every((n, i) => n === i))
  const refs = d.refs,
    current = catalog()
  if (refs === undefined) check([1, 3, 7].includes(d.open.length))
  else
    check(
      Array.isArray(refs) &&
        refs.length === d.open.length &&
        refs.length > 0 &&
        refs.every((t) => typeof t.key === 'string'),
    )
  function resolve(index: number) {
    if (!refs) {
      check(number(index, 6))
      return index
    }
    check(number(index, refs.length - 1))
    const ref = refs[index]
    const slot = current.findIndex((item) => item.key === ref.key)
    if (slot < 0)
      throw new MissingTrack(
        'Сначала добавь исходный файл «' +
          String(ref.name).slice(0, 100) +
          '» (' +
          ref.bpm +
          ' BPM, ' +
          Math.round((ref.offset ?? 0) * 1000) +
          ' мс, ' +
          (ref.method === 'manual' ? 'свои партии' : ref.method === 'ai' ? 'HDemucs' : 'частотные полосы') +
          '), затем повтори импорт истории.',
      )
    return slot
  }
  const oldTrack = d.track
  d.track = resolve(d.track)
  d.open = blank().open
  d.refs = current
  check(d.schedule && typeof d.schedule === 'object' && !Array.isArray(d.schedule))
  for (const [w, e] of Object.entries(d.schedule)) check(word(w) && number(e.step, 5) && number(e.due, 8e15))
  check(
    Array.isArray(d.mixes) &&
      d.mixes.every(
        (m) =>
          number(m.track) &&
          (m.start === undefined || number(m.start, 1e7)) &&
          number(m.score, 15) &&
          number(m.at) &&
          Array.isArray(m.mask) &&
          m.mask.length === 6 &&
          m.mask.every((b) => typeof b === 'boolean'),
      ),
  )
  for (const mix of d.mixes) mix.track = resolve(mix.track)
  const ids = new Map<string, Attempt>()
  check(Array.isArray(d.history))
  for (const e of d.history) {
    check(
      typeof e.id === 'string' &&
        e.id.length &&
        !ids.has(e.id) &&
        word(e.word) &&
        number(e.at) &&
        ['choice', 'typed', 'delayed', 'recall', 'retry'].includes(e.kind) &&
        typeof e.ok === 'boolean' &&
        (e.answer === null || typeof e.answer === 'string') &&
        (e.rhythm === undefined || (Number.isFinite(e.rhythm) && e.rhythm >= 0)),
    )
    check(e.tolerant === undefined || typeof e.tolerant === 'boolean')
    if (e.kind === 'choice') {
      check(e.answer === null || (word(e.answer) && byId[e.answer].topic === byId[e.word].topic))
      check(e.ok === (e.word === e.answer))
    } else check(e.ok === accepts(e.word, e.answer, e.tolerant))
    ids.set(e.id, e)
  }
  const r = d.round
  if (r !== null) {
    r.hard ??= false
    r.draft ??= ''
    check(typeof r.hard === 'boolean' && typeof r.draft === 'string' && r.draft.length <= 128)
    r.notes ??= []
    check(
      Array.isArray(r.notes) &&
        r.notes.every((n) => number(n, 11)) &&
        new Set(r.notes).size === r.notes.length,
    )
    check(
      r.track === oldTrack &&
        Array.isArray(r.ids) &&
        r.ids.length === 5 &&
        r.ids.every((id) => word(id) && byId[id].lang === d.lang) &&
        new Set(r.ids).size === 5,
    )
    r.track = d.track
    check(
      ['due', 'playing', 'final', 'result'].includes(r.mode) &&
        typeof r.paused === 'boolean' &&
        typeof r.slow === 'boolean',
    )
    check(number(r.index, 21) && number(r.origin) && number(r.end) && r.end > r.origin && number(r.unlockAt))
    for (const list of [r.known, r.pending])
      check(Array.isArray(list) && list.every((w) => r.ids.includes(w)))
    check(Array.isArray(r.parts) && r.parts.length === 22)
    r.parts.forEach((p, i) => {
      const phase =
        i === 0
          ? 'intro'
          : i < 11
            ? i % 2
              ? 'learn'
              : 'forward'
            : i < 16
              ? 'reverse'
              : i < 21
                ? 'gap'
                : 'drop'
      check(
        p.start === 4 * i && p.bars === (i === 21 ? 8 : 4) && phase === p.phase && Array.isArray(p.options),
      )
      if (i > 0 && i < 21) check(r.ids.includes(p.word))
      if (['forward', 'reverse', 'gap'].includes(phase))
        check(
          p.options.length === 3 &&
            p.options.every(word) &&
            new Set(p.options).size === 3 &&
            p.options.includes(p.word),
        )
      else check(!p.options.length)
    })
    check(
      Array.isArray(r.events) &&
        r.events.every(
          (e) => r.ids.includes(e.word) && JSON.stringify(ids.get(e.id)) === JSON.stringify(e),
        ) &&
        new Set(r.events.map((e) => e.id)).size === r.events.length,
    )
    if (r.feedback !== null) check(JSON.stringify(r.feedback) === JSON.stringify(r.events.at(-1)))
    if (r.mode === 'due' || r.mode === 'final') check(r.pending.length > 0 && r.pending.length <= 10)
    if (r.mode === 'result')
      check(d.mixes.length && r.ids.every((id) => d.schedule[id]) && !r.pending.length && !r.feedback)
    if (r.mode === 'playing' && r.feedback)
      check(r.parts[r.index].word === r.feedback.word && r.feedback.kind === (r.hard ? 'typed' : 'choice'))
    if (r.mode === 'final') check(d.mixes.length && r.index === 21)
  }
  return d
}
const database = () =>
  openDB('synk', 1, {
    upgrade(db) {
      db.createObjectStore('local')
    },
  })
export async function read() {
  const db = await database()
  const value = await db.get('local', 'v1')
  // Bridge immediate reloads until the IndexedDB transaction commits.
  const key = 'synk:pending:v1'
  let pending: string | null = null
  try {
    pending = sessionStorage.getItem(key)
  } catch {
    /* optional journal */
  }
  const data = pending ? parse(pending) : value ? parse(JSON.stringify(value)) : blank()
  if (data.round) restore(data.round)
  const save = async (d: Data) => {
    const snapshot = JSON.stringify(d)
    try {
      sessionStorage.setItem(key, snapshot)
    } catch {
      /* IndexedDB remains the primary store */
    }
    await db.put('local', d, 'v1')
    try {
      if (sessionStorage.getItem(key) === snapshot) sessionStorage.removeItem(key)
    } catch {
      /* optional journal */
    }
  }
  if (pending) await save(data)
  return { data, save }
}
