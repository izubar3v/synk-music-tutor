import { byId, words, type Language } from './content'

export const intervals = [10 * 60, 86400, 259200, 604800, 1209600, 2592000].map((t) => t * 1000)
export type Schedule = Record<string, { due: number; step: number }>
export type Attempt = {
  id: string
  word: string
  at: number
  kind: 'typed' | 'choice' | 'recall' | 'delayed' | 'retry'
  answer: string | null
  ok: boolean
  tolerant?: boolean
  rhythm?: number
}
export function normalize(value: string) {
  return value
    .toLowerCase()
    .trim()
    .replace(/[’‘ʼ`]/g, "'")
    .replace(/[.!?,;:…]+$/u, '')
    .trim()
    .replace(/\s+/g, ' ')
}
const germanInput = (s: string) =>
  normalize(s)
    .normalize('NFC')
    .replaceAll('ß', 'ss')
    .replaceAll('ä', 'ae')
    .replaceAll('ö', 'oe')
    .replaceAll('ü', 'ue')
export function matches(id: string, value: string | null) {
  const clean = byId[id].lang === 'de' ? germanInput : normalize
  return value !== null && byId[id].accept.some((x) => clean(x) === clean(value))
}
// Bounded optimal string alignment distance, including one adjacent transposition.
function near(a: string, b: string, limit: number) {
  if (Math.abs(a.length - b.length) > limit) return false
  if (b.startsWith(a) && b.length - a.length > 1) return false
  const rows = [Array.from({ length: b.length + 1 }, (_, i) => i)]
  for (let i = 1; i <= a.length; i++) {
    const row = [i],
      prev = rows[i - 1]
    for (let j = 1; j <= b.length; j++) {
      row[j] = Math.min(row[j - 1] + 1, prev[j] + 1, prev[j - 1] + Number(a[i - 1] !== b[j - 1]))
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1])
        row[j] = Math.min(row[j], rows[i - 2][j - 2] + 1)
    }
    if (Math.min(...row) > limit) return false
    rows.push(row)
  }
  return rows[a.length][b.length] <= limit
}
export function accepts(id: string, answer: string | null, tolerant = false) {
  if (matches(id, answer)) return true
  if (!tolerant || !answer) return false
  const typed = normalize(answer)
  if (!typed || words.some((w) => w.lang === byId[id].lang && w.id !== id && matches(w.id, typed)))
    return false
  return byId[id].accept.some((form) => {
    const target = normalize(form)
    return near(typed, target, target.length >= 12 ? 2 : 1)
  })
}
export function review(s: Schedule, id: string, correct: boolean, now: number) {
  const prev = s[id]
  if (correct && prev && prev.due > now) return
  const step = correct ? Math.min(5, (prev?.step ?? 0) + 1) : 0
  s[id] = { step, due: now + intervals[step] }
}
export function queue(s: Schedule, now: number, topic = '', lang: Language = 'en') {
  const list = words.filter((w) => (topic ? w.topic === topic : w.lang === lang)).map((w) => w.id)
  if (topic) return list
  return list.sort((a, b) => (s[a]?.due ?? now + 0.5) - (s[b]?.due ?? now + 0.5)).slice(0, 5)
}
export const grade = (delta: number) => (delta <= 60 ? 'Точно' : delta <= 120 ? 'В ритме' : '')
export function rhythm(ms: number, beat: number, offset: number) {
  const delta = ms - offset
  return Math.round(Math.abs(delta - Math.round(delta / beat) * beat) * 1000) / 1000
}
export function stats(events: Attempt[]) {
  const choices = events.filter((e) => e.kind === 'choice' || e.kind === 'typed')
  const taps = choices.filter((e) => e.rhythm !== undefined)
  const hard = [...new Set(events.filter((e) => !e.ok).map((e) => e.word))]
  return {
    score: choices.filter((e) => e.ok).length,
    recall: events.filter((e) => e.kind === 'recall' && e.ok).length,
    beat: taps.length
      ? Math.round((taps.filter((e) => e.rhythm! <= 120).length * 100) / taps.length) + '%'
      : '—',
    hard,
  }
}
