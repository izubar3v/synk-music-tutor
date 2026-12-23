import { barTime, secondsAt, positionAt, lengthInBars as lengthBars } from './round'
import { tracks } from './content'
import { loadRecording } from './recordings'
import { RecordingPlayer } from './recordingPlayer'

// One bank per track. Samples are rendered locally, with no network or audio files.
type Voice =
  | 'kick'
  | 'sub'
  | 'hat'
  | 'open'
  | 'rim'
  | 'clap'
  | 'stab'
  | 'lead'
  | 'wash'
  | 'tick'
  | 'ride'
  | 'air'
  | 'rush'
  | 'tail'
const tau = 2 * Math.PI
const { exp, sin, tanh, min, max } = Math
function synth(ctx: BaseAudioContext, voice: Voice, track: number) {
  const lengths = {
    kick: 0.46,
    sub: 0.24,
    hat: 0.085,
    open: 0.25,
    rim: 0.21,
    clap: 0.23,
    stab: 0.64,
    lead: 0.5,
    wash: 2,
    tick: 0.07,
    ride: 0.38,
    air: 1.9,
    rush: 0.42,
    tail: 0.395,
  }
  const length = lengths[voice],
    sr = ctx.sampleRate
  const sample = ctx.createBuffer(1, Math.floor(sr * length), sr)
  const out = sample.getChannelData(0)
  let seed = 17,
    low = 0,
    mid = 0
  const root = [46.2493, 55, 43.65][track]
  for (let i = 0; i < out.length; i++) {
    const t = i / sr,
      u = t / length,
      x = t * tau * root
    const noise = (seed = (seed * 16807) % 2147483647) / 1073741824 - 1
    low += 0.06 * (noise - low)
    mid += 0.68 * (noise - mid)
    const high = noise - mid
    let y = 0
    switch (voice) {
      case 'kick': {
        const phase = x + tau * (1.84 * (1 - exp(-t * 62)) + 0.31 * (1 - exp(-t * 630)))
        const body = sin(phase) + 0.17 * sin(phase * 2 + 0.4) + noise * 0.56 * exp(-t * 410)
        if (track === 2) {
          y =
            0.74 * tanh(4.6 * (body + 0.21 * sin(phase * 3 + 2 * exp(-t * 14))) * exp(-t * 6)) * exp(-t * 2.9)
          break
        }
        if (track === 1) {
          y = 0.84 * tanh(1.6 * body) * exp(-t * 5.2)
          break
        }
        y =
          0.83 * tanh(2.15 * body * exp(-t * 6.8)) * exp(-t * 2.7) +
          0.095 * sin(phase * 3 + sin(t * 57)) * exp(-t * 5)
        break
      }
      case 'sub':
        y =
          track === 1
            ? 0.71 * (sin(x) + 0.19 * sin(2 * x)) * exp(-t * 5)
            : track === 2
              ? 0.62 * tanh(3 * sin(x + 0.34 * sin(3 * x))) * exp(-t * 8)
              : 0.72 *
                tanh(
                  1.7 * (sin(x) + 0.34 * sin(x * 2) + 0.18 * sin(x * 3) + 0.12 * sin(x * 5) * exp(-t * 15)),
                ) *
                exp(-t * 6)
        break
      case 'hat':
      case 'open':
      case 'ride': {
        const metal = sin(7811 * tau * t + 3 * sin(4271 * tau * t)) + 0.6 * sin(9351 * tau * t)
        y = (high * 0.72 + metal * 0.064) * exp(-u * (voice === 'open' ? 3.2 : 5.5))
        break
      }
      case 'rim':
        y =
          (0.34 * sin(x * 10.4 + 3.4 * sin(x * 16.5) * exp(-t * 23)) + 0.23 * sin(x * 15.3) + high * 0.39) *
          exp(-t * 24)
        break
      case 'clap':
        y = (mid - low) * 0.66 * (exp(-t * 15) + 0.7 * (t < 0.039 ? exp(-(t % 0.013) * 205) : 0))
        break
      case 'stab':
      case 'lead': {
        const lead = voice === 'lead',
          a = x * (lead ? 8 : 4)
        const saw = (p: number) =>
          sin(p) + 0.48 * sin(p * 2) + 0.28 * sin(p * 3) + 0.18 * sin(p * 4) + 0.12 * sin(p * 6)
        const edge = exp(-t * (lead ? 13 : 22))
        const osc = saw(a * 0.994) + saw(a * 1.006) + 0.76 * saw(a * 1.5) + edge * sin(a * 3 + sin(a * 2) * 3)
        if (track === 1) {
          y =
            0.23 *
            (sin(a + 1.6 * edge * sin(2 * a)) + 0.49 * sin(1.005 * a) + 0.3 * sin(1.5 * a)) *
            exp(-t * (lead ? 6 : 3.6))
          break
        }
        if (track === 2) {
          y = 0.22 * tanh(osc + 1.2 * sin(2 * a + 3 * edge)) * exp(-t * (lead ? 10 : 14))
          break
        }
        y = 0.26 * tanh(osc * (0.48 + edge)) * exp(-t * (lead ? 7 : 5))
        break
      }
      case 'wash':
        y = (low * 0.54 + high * 0.18) * exp(-t * 2.6)
        break
      case 'air':
        y = (low * 0.32 + high * 0.065) * u * u
        break
      case 'rush':
        y = (low * 0.68 + high * 0.19 + sin(x * (3 + 7 * t)) * 0.09) * sin(Math.PI * u) ** 2 * exp(-t * 3)
        break
      case 'tail':
        y =
          0.22 *
          tanh(sin(0.995 * x + sin(t * 43)) + 0.55 * sin(2.01 * x + 1.6) + 0.28 * sin(3 * x + t * 16)) *
          sin(Math.PI * u) ** 2
        break
      case 'tick':
        y = sin(t * tau * 980) * 0.36 * exp(-t * 55)
    }
    out[i] = y * min(1, i / (voice === 'kick' ? 8 : sr * 0.002), (length - t) * 130)
  }
  return sample
}
export type Hit = [layer: number, voice: Voice, note: number, level: number, pan: number, send: number]
export function pattern(track: number, bar: number, s: number, drop: boolean): Hit[] {
  const hits: Hit[] = []
  const hit = (l: number, v: Voice, n = 0, g = 1, p = 0, e = 0) => hits.push([l, v, n, g, p, e])
  const phrase = bar % 8,
    b = s % 4
  const fill = phrase === 7,
    build = bar >= 80 && bar < 84
  const root = [0, 0, 0, 1, 0, 0, -2, -2][phrase]
  const change = Math.floor(bar / 8) % 4
  if (b === 0 && !(bar === 83 && s >= 8)) {
    hit(0, 'kick', 0, bar < 4 ? 0.73 : bar < 8 ? 0.91 : 1.22)
    if (track !== 1) hit(0, 'tail', track === 2 ? 2 : 0, bar < 4 ? 0.38 : 0.77)
  }
  if (bar === 0 && s === 0) hit(0, 'wash', -6, 0.64, 0, 0.33)
  if (bar < 8 && bar % 2 && s === 14) hit(0, 'rim', -16, 0.24, -0.35, 0.55)
  if (bar >= 4 && s === 0 && phrase === 0) hit(0, 'wash', 0, 0.76)
  if ((bar === 83 || (fill && bar > 8)) && s === 0) hit(0, 'air', 0, build ? 1 : 0.42)
  if (build && s % (bar === 83 ? 1 : 2) === 0) hit(0, 'clap', s * 0.18, 0.22 + (bar - 80) * 0.14)
  if (drop) {
    if (s === 4 || s === 12) hit(0, 'clap', 0, 0.97, 0, 0.2)
    if ([3, 10, 14].includes(s)) hit(0, 'rim', -14, 0.61, -0.22, 0.13)
    if (b === 2) hit(0, 'ride', -3, 0.45, 0.22)
    if ((phrase === 3 || fill) && s === 15) hit(0, 'kick', -2, 0.67)
  }
  if (bar === 91 && s >= 12) {
    if (s === 12) hit(0, 'wash', -3, 0.6)
    return hits
  }
  if (bar === 83 && s >= 12) return hits
  if (track === 1) {
    const chord = [0, -2, -5, -4][Math.floor(bar / 2) % 4]
    if (b === 2 || s === 7 || s === 15) hit(1, 'sub', chord, s % 2 ? 0.54 : 0.9)
    if (b === 2 || s === 13) hit(2, 'open', 3, 0.63, 0.24, 0.1)
    if (s === 4 || s === 12) hit(3, 'clap', 2, 0.76, -0.28, 0.32)
    if ([1, 7, 10].includes(s)) hit(3, 'rim', -8, 0.32, 0.38, 0.52)
    if (s === 0 || s === 7 || s === 12)
      for (const d of [0, chord === 0 ? 3 : 4, 7]) hit(4, 'stab', chord + d, 0.48, d === 0 ? -0.44 : 0.3, 0.8)
    const arp = [0, 7, 12, 15, 12, 7, 10, 7, 0, 3, 7, 12, 19, 15, 10, 7]
    if (s % 2 === 0 || fill)
      hit(
        5,
        'lead',
        arp[(Math.floor(s / 2) + 8 * (bar % 2)) % 16] + (change % 2 === 1 ? 12 : 0),
        0.67,
        s % 4 ? -0.5 : 0.5,
        0.84,
      )
    return hits
  }
  if (track === 2) {
    const shift = [0, 0, 1, -2][bar % 4]
    if ((fill || drop || change % 2 === 1) && [3, 11, 14].includes(s)) hit(0, 'kick', 2, 0.72)
    if (b === 2 || s === 5 || s === 15) hit(1, 'sub', shift + (s === 15 ? 12 : 0), 0.78)
    if (b === 2 || s === 1 || s === 7) hit(2, 'hat', -2, 0.94, s === 1 ? -0.3 : 0.3)
    if ([4, 10, 12, 15].includes(s)) hit(3, 'rim', 3, 0.58, -0.2, 0.27)
    if ([1, 4, 7, 9, 13].includes(s)) hit(4, 'stab', shift + (s === 7 || s === 13 ? 7 : 0), 1, 0.25, 0.36)
    const riff = [0, 1, 7, 6, 12, 13, 7, 3]
    if ([0, 2, 5, 8, 11, 14, 15].includes(s))
      hit(5, 'lead', riff[(Math.floor(s / 2) + change) % 8], 0.86, -0.24, 0.39)
    return hits
  }
  if (b === 2 || b === 3 || (b === 1 && change !== 0))
    hit(1, 'sub', root + (fill && s === 15 ? 12 : 0), b === 2 ? 0.86 : 0.44)
  if (b === 2) hit(2, 'open', phrase % 2, 0.74, 0.19)
  if (b === 0 || b === 3) hit(2, 'hat', b * 1.3, b === 0 ? 0.37 : 0.56, -0.27)
  if (s === 4 || s === 12) hit(3, 'clap', -1, 0.83, -0.1, 0.14)
  if ([3, 6, 11, 14].includes(s) || (fill && s % 2 === 1))
    hit(3, 'rim', s === 6 ? 2 : -5, s === 11 ? 0.57 : 0.34, s === 3 ? 0.46 : -0.38, 0.29)
  if ((change % 2 === 0 ? [2, 7, 10] : [1, 6, 9, 14]).includes(s)) {
    hit(4, 'stab', root + (s === 7 ? 12 : 0), 0.74, -0.23, 0.38)
    hit(4, 'stab', root + 3, 0.44, 0.28, 0.46)
  }
  const melody = [0, 12, 7, 8, 7, 3, 1, 0, 0, 7, 12, 15, 12, 8, 7, 3]
  if ([0, 3, 6, 8, 11, 14].includes(s))
    hit(5, 'lead', melody[(phrase % 2) * 8 + Math.floor(s / 2)], 0.86, 0.13, 0.54)
  return hits
}
// Optional replacements, keyed by track and layer (0 = base, 1..5 = unlocks).
// Offset always comes from the same musical bar, including after a mute.
export const stems: Record<number, Partial<Record<number, string>>> = {}
export class Band {
  master: GainNode
  buses: GainNode[] = []
  samples = new Map<Voice, AudioBuffer>()
  files = new Map<number, AudioBuffer>()
  echo: DelayNode
  constructor(
    public ctx: BaseAudioContext,
    public track: number,
  ) {
    const limit = ctx.createDynamicsCompressor()
    limit.threshold.value = -10
    limit.knee.value = 6
    limit.ratio.value = 12
    limit.attack.value = 0.002
    limit.release.value = 0.15
    this.master = ctx.createGain()
    this.master.gain.value = 0.45
    limit.connect(this.master).connect(ctx.destination)
    this.echo = ctx.createDelay()
    this.echo.delayTime.value = (barTime(track) * (track === 2 ? 2 : 3)) / 16
    const filter = ctx.createBiquadFilter()
    filter.frequency.value = 3450
    const repeat = ctx.createGain()
    repeat.gain.value = track === 1 ? 0.56 : 0.39
    this.echo.connect(filter).connect(repeat).connect(this.echo)
    repeat.connect(limit)
    for (let i = 0; i < 6; i++) {
      const g = ctx.createGain()
      g.connect(limit)
      this.buses.push(g)
    }
  }
  async load() {
    const entries = Object.entries(stems[this.track] ?? {})
    const data = await Promise.all(
      entries.map(
        async ([l, url]) =>
          [+l, await this.ctx.decodeAudioData(await (await fetch(url!)).arrayBuffer())] as const,
      ),
    )
    if (data.some(([, b]) => Math.abs(b.duration - barTime(this.track) * lengthBars) > 0.01))
      throw Error('Неверная длина партии')
    this.files = new Map(data)
  }
  play(at: number, h: Hit) {
    const [layer, voice, note, level, pan, send] = h
    if (this.files.has(layer)) return
    const ctx = this.ctx
    if (!this.samples.has(voice)) this.samples.set(voice, synth(ctx, voice, this.track < 3 ? this.track : 0))
    const src = ctx.createBufferSource()
    src.buffer = this.samples.get(voice)!
    src.playbackRate.value = 2 ** (note / 12)
    const gain = ctx.createGain()
    gain.gain.value = level
    const pos = ctx.createStereoPanner()
    pos.pan.value = pan
    src.connect(gain).connect(pos).connect(this.buses[layer])
    if (send) {
      const wet = ctx.createGain()
      wet.gain.value = send
      pos.connect(wet).connect(this.echo)
    }
    src.start(at)
  }
  step(at: number, bar: number, s: number, layers: number, drop: boolean, mask: boolean[], only?: number) {
    if (s % 4 === 0 && bar !== 83) {
      // Quarter-note ducking keeps the transient clear of sustained voices.
      for (const i of [1, 4, 5]) {
        const g = this.buses[i].gain
        g.setValueAtTime(0.45, at)
        g.linearRampToValueAtTime(1, at + barTime(this.track) * 0.0875)
      }
    }
    const allowed = (l: number) => l <= layers && mask[l] !== false && (only === undefined || l === only)
    if (s === 0)
      for (const [l, buffer] of this.files) {
        if (!allowed(l)) continue
        const node = this.ctx.createBufferSource()
        node.buffer = buffer
        node.connect(this.buses[l])
        node.start(at, (bar % lengthBars) * barTime(this.track), barTime(this.track))
      }
    for (const h of pattern(this.track, bar, s, drop)) if (allowed(h[0])) this.play(at, h)
  }
}

export type Cue = { bar: number; layers: number; drop: boolean; end?: boolean }
export class Transport {
  ctx?: AudioContext
  band?: Band
  loading = false
  request?: AbortController
  recording?: RecordingPlayer
  startAt = 0
  active = false
  silent = false
  timer = 0
  step = 0
  track = 0
  mask: boolean[] = []
  volume = 0.55
  mute = false
  test = false
  interrupted = () => {}
  cue: (bar: number, instant: number) => Cue = (bar) => ({ bar, layers: 0, drop: false })
  now() {
    return this.ctx?.currentTime ?? performance.now() / 1000
  }
  elapsed() {
    return this.active ? this.now() - this.startAt : 0
  }
  position() {
    return positionAt(this.track, this.elapsed())
  }
  gain() {
    const b = this.band
    if (b) b.master.gain.setTargetAtTime(this.mute ? 0 : this.volume * 0.74, b.ctx.currentTime, 0.018)
  }
  async start(
    track: number,
    from: number,
    test = false,
    preview = false,
    musicFrom = from,
    mixStart?: number,
  ) {
    this.stop()
    const request = (this.request = new AbortController())
    const g = tracks[track].grid
    this.track = track
    this.test = test
    this.loading = true
    try {
      if (!this.silent) {
        const c = new AudioContext({ latencyHint: 'interactive' })
        this.ctx = c
        const resumed = c.resume()
        c.onstatechange = () => {
          if (this.ctx === c && this.active && c.state !== 'running') this.interrupted()
        }
        const band = (this.band = new Band(c, track))
        band.master.gain.value = 0
        this.gain()
        if (g && !test) {
          const [, buffers] = await Promise.all([
            resumed,
            loadRecording(tracks[track], preview, request.signal),
          ])
          if (request.signal.aborted) return
          this.recording = new RecordingPlayer(band, g, buffers, preview, mixStart)
        } else {
          if (!g) void band.load().catch(() => console.warn('Используется синтез'))
          await resumed
        }
      }
      if (request.signal.aborted) return
      this.startAt = this.now() + 0.055 - secondsAt(track, from)
      this.step = Math.ceil(from * 16 - 0.00001)
      this.loading = false
      this.active = true
      if (this.recording) {
        const at = this.startAt + secondsAt(track, musicFrom)
        this.recording.start(at, musicFrom)
        this.recording.levelsAt(at, this.cue(Math.floor(musicFrom), musicFrom).layers, this.mask)
      }
      this.pump()
      this.timer = window.setInterval(() => this.pump(), 24)
    } catch (err) {
      if (request.signal.aborted) return
      this.stop()
      throw err
    }
  }
  pump() {
    const now = this.now()
    this.recording?.pump(now)
    this.step = max(this.step, Math.ceil(positionAt(this.track, now - this.startAt - 0.045) * 16))
    while (this.startAt + secondsAt(this.track, this.step / 16) < now + 0.115) {
      const t = this.startAt + secondsAt(this.track, this.step / 16)
      const s = ((this.step % 16) + 16) % 16
      const cue = this.cue(Math.floor(this.step / 16), this.step / 16)
      if (this.test || cue.bar < 0) {
        if (s % 4 === 0) this.band?.play(t, [0, 'tick', s === 0 ? 5 : 0, 0.83, 0, 0])
      } else if (!cue.end) {
        if (this.recording) this.recording.levelsAt(t, cue.layers, this.mask)
        else this.band?.step(t, cue.bar, s, cue.layers, cue.drop, this.mask)
      }
      this.step++
    }
  }
  stop() {
    this.request?.abort()
    this.request = undefined
    this.loading = false
    this.recording = undefined
    this.active = false
    window.clearInterval(this.timer)
    const ctx = this.ctx
    if (ctx) {
      ctx.onstatechange = null
      const g = this.band?.master.gain
      g?.cancelScheduledValues(ctx.currentTime)
      g?.setTargetAtTime(0, ctx.currentTime, 0.012)
      window.setTimeout(() => void ctx.close().catch(() => {}), 85)
    }
    this.band = undefined
    this.ctx = undefined
  }
}
