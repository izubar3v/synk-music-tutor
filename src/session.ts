import { Transport } from './music'
import { type Data, blank, read, MissingTrack, catalog } from './storage'
import {
  type Round,
  advance,
  flyNote,
  secondsAt,
  previewDuration,
  choose,
  count,
  createRound,
  lengthInBars,
  nextRecall,
  part,
  recall,
  restore,
  restartBar,
  unlocked,
} from './round'
import { queue, stats } from './learning'
import { registerFiles } from './recordings'
import { tracks, type Language } from './content'
import { platform } from './platform'

export class Session {
  data = blank()
  audio = new Transport()
  temporary = false
  loaded = false
  modal:
    | ''
    | 'settings'
    | 'dictionary'
    | 'topics'
    | 'exit'
    | 'errors'
    | 'mix'
    | 'silent'
    | 'library'
    | 'tracks'
    | 'upload' = ''
  version = 0
  listeners = new Set<() => void>()
  subscribe = (fn: () => void) => {
    this.listeners.add(fn)
    return () => {
      this.listeners.delete(fn)
    }
  }
  snapshot = () => this.version
  save?: (d: Data) => Promise<unknown>
  resumeAt = 0
  bar = 0
  countIn = 0
  preview = false
  mixIndex = 0
  audioError = ''
  storageError = ''
  lane = 1
  private target = 1
  private fromLane = 1
  private changedAt = -100
  private intent: number | null = null
  private maneuver: number | null = null
  // Exponential steering in transport time. Evaluate at the crossing even after a skipped frame.
  lateral(bar = this.bar) {
    const t = Math.max(0, secondsAt(this.data.track, bar) - this.changedAt)
    return this.target + (this.fromLane - this.target) * Math.exp(-t * 14)
  }
  // Highlight the lane reachable by the deadline, including during a last-beat turn.
  get gateLane() {
    const r = this.round
    return r && !r.feedback ? Math.round(this.lateral(r.end - 1)) : this.lane
  }
  resetSteering() {
    this.fromLane = this.target = this.lane = 1
    this.intent = this.maneuver = null
    this.changedAt = -100
  }
  steer(index: number) {
    const r = this.round
    if (
      !r ||
      !this.audio.active ||
      r.mode !== 'playing' ||
      r.paused ||
      this.modal ||
      this.countIn ||
      r.feedback ||
      !this.data.settings.flight
    )
      return
    const question = !!part(r).options.length
    const b = this.audio.position()
    if (question && (r.hard || b >= r.end - 1)) return
    const target = Math.min(2, Math.max(0, index))
    if (question) this.intent = b
    if (target !== this.target) {
      const previous = this.gateLane
      this.fromLane = this.lateral(b)
      this.target = target
      this.changedAt = secondsAt(r.track, b)
      if (this.lane !== Math.round(target)) {
        this.lane = Math.round(target)
        if (question) this.maneuver = b
        this.update()
      } else if (question && previous !== this.gateLane) this.update()
    }
  }
  pulse = -100
  get round() {
    return this.data.round
  }
  constructor() {
    this.audio.interrupted = () => {
      this.pause()
      this.stop()
      if (!document.hidden) this.modal = 'silent'
      this.update()
    }
    this.audio.cue = (i, instant) => {
      if (this.preview) return { bar: i, layers: 5, drop: i >= 84, end: i >= lengthInBars }
      if (this.modal === 'mix') return { bar: 84 + (i % 8), layers: this.mixLayers(), drop: true }
      const r = this.round
      if (!r || instant < this.resumeAt) return { bar: -1, layers: 0, drop: false }
      const p = part(r)
      const next = i >= r.end && (!p.options.length || !!r.feedback)
      const planned = next ? p.start + p.bars : p.start + ((i - r.origin) % p.bars)
      return { bar: planned, layers: count(r, i), drop: planned >= 84, end: planned >= lengthInBars }
    }
  }
  async init() {
    try {
      await registerFiles().catch(() => {})
      const store = await read()
      this.data = store.data
      this.save = store.save
    } catch (error) {
      if (error instanceof MissingTrack) this.storageError = error.message
      this.temporary = true
    }
    this.bar = this.resumeAt = restartBar(this.round)
    this.loaded = true
    platform.background(() => {
      this.pause()
      this.stop()
      if (this.modal === 'mix') this.modal = ''
      this.update()
    })
    this.update()
    requestAnimationFrame(this.frame)
  }
  update = (write = false) => {
    if (write) {
      Object.assign(this.audio, { volume: this.data.settings.volume, mute: this.data.settings.mute })
      this.audio.gain()
      this.save?.(this.data).catch(() => {
        this.temporary = true
        this.update()
      })
    }
    this.version++
    this.listeners.forEach((fn) => fn())
  }
  startAudio(track: number, from = 0, test = false) {
    const { volume, mute } = this.data.settings
    Object.assign(this.audio, { volume, mute })
    this.audioError = ''
    const mix = this.modal === 'mix' ? this.data.mixes[this.mixIndex] : undefined
    const first = mix && tracks[track].grid ? (mix.start ?? 84) : undefined
    void this.audio
      .start(track, first ?? from, test, this.preview, first ?? (this.countIn ? this.resumeAt : from), first)
      .then(() => this.update())
      .catch((error) => {
        this.audioError = error instanceof Error ? error.message : ''
        this.modal = 'silent'
        this.preview = false
        if (this.round?.mode === 'playing') {
          this.round.paused = true
          this.countIn = 0
        }
        this.update()
      })
  }
  stop() {
    this.audio.stop()
    this.preview = false
    this.pulse = -100
  }
  open(m: Session['modal']) {
    if (this.round?.mode === 'playing') this.pause()
    this.stop()
    this.modal = m
    this.update()
  }
  togglePreview() {
    if (this.preview) this.stop()
    else {
      this.preview = true
      this.audio.mask = []
      this.startAudio(this.data.track)
    }
    this.update()
  }
  select(index: number) {
    this.open('')
    this.data.track = index
    this.data.refs = catalog()
    this.data.open = tracks.map((_, i) => i)
    this.update(true)
  }
  track(dir: number, n: number) {
    const play = this.preview
    this.stop()
    this.data.track = (this.data.track + dir + n) % n
    if (play) this.togglePreview()
    this.update(true)
  }
  selectPack(lang: Language, topic: string) {
    const d = this.data
    d.remembered[d.lang] = d.topic
    d.lang = lang
    d.topic = topic
    if (this.round) this.begin()
    else {
      this.modal = ''
      this.update(true)
    }
  }
  begin(ids?: string[]) {
    this.stop()
    this.modal = ''
    const d = this.data,
      now = platform.now()
    d.round = createRound(
      ids ?? queue(d.schedule, now, d.topic, d.lang),
      d.track,
      d.settings.slow,
      d.schedule,
      now,
      d.history.map((e) => e.word),
      d.settings.hard,
    )
    this.resetSteering()
    this.bar = this.resumeAt = 0
    this.countIn = 0
    this.audio.mask = []
    if (d.round.mode === 'playing') this.startAudio(d.track)
    this.update(true)
  }
  pause() {
    const r = this.round
    if (!r || r.mode !== 'playing' || r.paused) return
    this.resumeAt = this.bar = this.audio.active ? Math.max(this.resumeAt, this.audio.position()) : this.bar
    // A pause can arrive between the audio deadline and the next animation frame.
    this.resolveGate(r, this.bar)
    this.stop()
    r.paused = true
    this.countIn = 0
    this.update(true)
  }
  resume() {
    const r = this.round!
    // 2D still accepts answers in the fourth bar. If the player switched to
    // flight there, replay the open question instead of scoring a past gate.
    if (
      this.data.settings.flight &&
      !r.hard &&
      !r.feedback &&
      part(r).options.length &&
      this.resumeAt >= r.end - 1
    ) {
      this.resumeAt = this.bar = restartBar(r)
      this.resetSteering()
    }
    r.paused = false
    this.modal = ''
    this.audio.mask = []
    this.countIn = 4
    this.startAudio(r.track, this.resumeAt - 1)
    this.update(true)
  }
  home() {
    this.stop()
    this.modal = ''
    this.data.round = null
    this.bar = 0
    this.countIn = 0
    this.update(true)
  }
  replace(d: Data) {
    this.stop()
    this.modal = ''
    this.data = d
    if (d.round) restore(d.round)
    this.resetSteering()
    this.bar = this.resumeAt = restartBar(d.round)
    this.update(true)
  }
  answer(index: number) {
    if (this.data.settings.flight) return this.steer(index)
    const r = this.round
    if (!r || r.hard || this.modal || this.countIn || !this.audio.active) return
    this.commit(this.audio.position(), part(r).options[index])
  }
  submitDraft() {
    const r = this.round
    if (!r?.hard || !r.draft.trim() || this.countIn || this.modal || !this.audio.active) return
    const b = this.audio.position()
    if (!r.slow && b >= r.end - 1) return
    this.commit(b, r.draft.trim())
  }
  private commit(b: number, value: string | null, maneuver: number | null = b) {
    const r = this.round!
    const e = choose(r, b, value, this.data.settings.offset, platform.now(), maneuver)
    if (!e) return
    this.data.history.push(e)
    if (e.ok) this.pulse = b
    if (this.data.settings.flight) {
      this.audio.band?.play(this.audio.now(), [0, 'rush', e.ok ? 3 : -8, 0.9, (this.lane - 1) * 0.52, 0.23])
      if (e.ok) this.audio.band?.play(this.audio.now(), [0, 'lead', 12, 0.46, 0, 0.35])
    }
    this.update(true)
  }
  type(value: string | null) {
    const r = this.round!
    if (r.feedback) return
    recall(r, this.data.schedule, value, platform.now())
    this.data.history.push(r.events.at(-1)!)
    this.update(true)
  }
  next() {
    const r = this.round!
    nextRecall(r)
    if (r.mode === 'playing') this.startAudio(r.track)
    this.update(true)
  }
  mixLayers() {
    const mix = this.data.mixes[this.mixIndex]
    return mix ? unlocked(mix.score) : 0
  }
  mix(i = 0) {
    this.stop()
    this.modal = 'mix'
    this.mixIndex = i
    const m = this.data.mixes[i]
    this.audio.mask = m.mask
    this.startAudio(m.track)
    this.update()
  }
  private resolveGate(r: Round, b: number) {
    const gate = r.end - 1
    if (!part(r).options.length || r.feedback || b < gate) return
    if (r.hard) {
      if (!r.slow) this.commit(gate, r.draft.trim() || null, null)
    } else if (this.data.settings.flight) {
      if (r.slow && this.intent === null) {
        r.end += 4
        this.update(true)
        return
      }
      const lane = this.gateLane
      // Start settling from the actual crossing, not from the previous steering input.
      this.fromLane = this.lateral(gate)
      this.changedAt = secondsAt(r.track, gate)
      this.lane = this.target = lane
      this.commit(gate, part(r).options[lane], this.maneuver)
    }
  }
  frame = () => {
    requestAnimationFrame(this.frame)
    if (!this.audio.active) return
    const b = this.audio.position()
    if (this.preview && this.audio.elapsed() >= previewDuration(this.audio.track)) {
      this.stop()
      this.update()
      return
    }
    const r = this.round
    if (!r || r.mode !== 'playing' || r.paused) return
    this.bar = Math.max(b, this.resumeAt)
    const n = Math.max(0, Math.min(4, Math.ceil((this.resumeAt - b) * 4)))
    if (this.countIn !== n && this.countIn > 0) {
      this.countIn = n
      this.update()
    }
    if (b < this.resumeAt) return
    this.resolveGate(r, b)
    if (part(r).phase === 'drop' && r.end - b < 1.5 && this.audio.band) {
      this.audio.band.master.gain.setTargetAtTime(
        0,
        this.audio.now(),
        (secondsAt(r.track, r.end) - secondsAt(r.track, r.end - 1)) * 0.37,
      )
    }
    const note = this.data.settings.flight && flyNote(r, b)
    if (
      note &&
      note.remaining <= 0 &&
      note.remaining > -0.32 &&
      Math.round(this.lateral()) === note.lane &&
      !r.notes.includes(note.id)
    ) {
      r.notes.push(note.id)
      this.audio.band?.play(this.audio.now(), [
        0,
        'lead',
        [12, 15, 19][note.lane],
        0.66,
        (this.lane - 1) * 0.5,
        0.4,
      ])
      this.update(true)
    }
    const index = r.index
    if (advance(r, b, platform.now())) {
      if (index !== r.index) {
        const x = this.lateral()
        this.resetSteering()
        this.fromLane = x
        this.changedAt = secondsAt(r.track, b)
      }
      if (r.feedback?.answer === null) this.data.history.push(r.feedback)
      if (this.round?.mode === 'final') {
        this.stop()
        this.data.mixes.unshift({
          track: r.track,
          start: r.origin,
          score: stats(r.events).score,
          at: platform.now(),
          mask: Array(6).fill(true),
        })
      }
      this.update(true)
    } else if (r.feedback?.ok && b >= r.unlockAt && this.pulse !== -100) {
      this.pulse = -100
      this.update()
    }
  }
}
export const app = new Session()
