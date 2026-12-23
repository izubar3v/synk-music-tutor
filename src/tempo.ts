// Measure attacks in three frequency ranges, then fold their positions over
// candidate periods. Using absolute sample positions avoids cumulative rounding.
export function detectTempo(samples: Float32Array, sr: number) {
  const rate = 200,
    frames = Math.floor((samples.length * rate) / sr)
  if (frames < rate * 4) throw Error('Нужен файл длительностью от 4 секунд')
  const env = new Float32Array(frames),
    kick = new Float32Array(frames)
  const k = 1 - Math.exp((-2 * Math.PI * 140) / sr),
    m = 1 - Math.exp((-2 * Math.PI * 2800) / sr)
  let low = 0,
    mid = 0,
    prev = [0, 0, 0],
    lag = [0, 0, 0],
    peak = 0
  const waveform = Array<number>(220).fill(0)
  for (let frame = 0; frame < frames; frame++) {
    let a = 0,
      b = 0,
      c = 0
    for (
      let i = Math.floor((frame * sr) / rate), stop = Math.floor(((frame + 1) * sr) / rate);
      i < stop;
      i++
    ) {
      const x = samples[i]
      low += (x - low) * k
      mid += (x - mid) * m
      a += low * low
      b += (mid - low) ** 2
      c += (x - mid) ** 2
    }
    const energy = [a, b, c].map((x) => Math.log(1 + (x * 1000) / sr))
    const bin = Math.floor((frame * 220) / frames)
    waveform[bin] = Math.max(waveform[bin], Math.sqrt(a + b + c))
    peak = Math.max(peak, waveform[bin])
    for (let i = 0; i < 3; i++) {
      const delta = Math.max(0, energy[i] - prev[i] * 0.5 - lag[i] * 0.5)
      env[frame] += delta * [1.65, 0.85, 1.3][i]
      if (!i) kick[frame] = delta
    }
    lag = prev
    prev = energy
  }
  if (peak < 0.0005) throw Error('В файле нет слышимого сигнала')
  const taps: { t: number; w: number; b: number }[] = []
  let last = -20
  for (let i = 2; i < frames - 3; i++) {
    const w = env[i]
    if (w <= env[i - 1] || w < env[i + 1] || w < 0.003) continue
    if (i - last < 9 && w < env[last]) continue
    if (i - last < 9) taps.pop()
    taps.push({ t: (i - 0.45) / rate, w: Math.sqrt(w), b: kick[i] })
    last = i
  }
  const maxTap = Math.max(0.001, ...taps.map((t) => t.w)),
    maxKick = Math.max(0.001, ...taps.map((t) => t.b))
  const selected = taps
    .filter((t) => t.w > 0.12 * maxTap)
    .sort((a, b) => b.w - a.w)
    .slice(0, 1600)
  for (const tap of selected) tap.w = tap.w / maxTap + (tap.b / maxKick) * 2
  const bins = new Float32Array(64)
  const score = (bpm: number) => {
    bins.fill(0)
    for (const tap of selected) {
      const f = ((tap.t * bpm) / 60) * 64,
        j = Math.floor(f),
        p = f - j
      bins[j & 63] += (1 - p) * tap.w
      bins[(j + 1) & 63] += p * tap.w
    }
    let best = 0,
      index = 0
    for (let j = 0; j < 64; j++) {
      let v = 0
      for (let q = -4; q <= 4; q++) v += bins[(j + q) & 63] * (5 - Math.abs(q))
      if (v > best) {
        best = v
        index = j
      }
    }
    // Prefer one pulse per quarter to an octave error on sparse material.
    return { bpm, phase: index / 64, score: (best / Math.sqrt(bpm / 125)) * (bpm < 95 ? 0.85 : 1) }
  }
  let best = score(120)
  for (let n = 1400; n <= 4200; n++) {
    const candidate = score(n / 20)
    if (candidate.score > best.score) best = candidate
  }
  const center = best.bpm
  for (let n = -20; n <= 20; n++) {
    const candidate = score(center + n * 0.0025)
    if (candidate.score > best.score) best = candidate
  }
  const bpm = Math.round(best.bpm * 100) / 100
  const confidence = best.score / Math.max(1, selected.reduce((s, x) => s + x.w, 0) * 5)
  const beat = 60 / bpm
  let phase = best.phase * beat
  if (phase > beat - 0.016) phase = 0
  return {
    bpm,
    offset: Math.round(phase * 1000) / 1000,
    confidence: Math.round(confidence * 100),
    wave: waveform.map((v) => Math.round((100 * v) / peak)),
  }
}

export type Grid = {
  bpm: number
  offset: number
  seconds: number
  wave: number[]
  confidence: number
  change?: { beat: number; bpm: number; at: number }
}
export function analyzeSong(samples: Float32Array, sr: number): Grid {
  const seconds = samples.length / sr
  const grid: Grid = { seconds, ...detectTempo(samples, sr) }
  const snap = (bpm: number) => (Math.abs(bpm - Math.round(bpm)) <= 0.025 ? Math.round(bpm) : bpm)
  grid.bpm = snap(grid.bpm)
  if (seconds < 40) return grid
  // Only introduce a second tempo if two consecutive windows support it.
  const windows: { bpm: number; start: number }[] = []
  for (let start = 0; start + 12 <= seconds; start += 10) {
    try {
      const { bpm, confidence } = detectTempo(samples.subarray(sr * start, sr * (start + 12)), sr)
      if (confidence >= 12) windows.push({ bpm, start })
    } catch {
      /* silence */
    }
  }
  const pairs = windows.filter(
    (w, i) =>
      i + 1 < windows.length &&
      Math.abs(windows[i + 1].bpm - w.bpm) < 1.2 &&
      windows[i + 1].start - w.start <= 20,
  )
  const first = pairs[0]
  if (!first) return grid
  const second = pairs.find(
    (w) =>
      w.start > first.start &&
      Math.abs(w.bpm - first.bpm) > 4 &&
      Math.abs(w.bpm - first.bpm) < 0.32 * first.bpm,
  )
  if (!second) return grid
  const last = pairs.filter((w) => w.start < second.start && Math.abs(w.bpm - first.bpm) < 1.5).at(-1)!
  const crossing = Math.min(seconds - 10, (last.start + second.start) / 2 + 9)
  const a = detectTempo(samples.subarray(0, Math.floor(sr * crossing)), sr)
  const begin = Math.floor(second.start * sr)
  const b = detectTempo(samples.subarray(begin), sr)
  if (Math.abs(a.bpm - first.bpm) > 2 || Math.abs(b.bpm - second.bpm) > 2) return grid
  grid.bpm = snap(a.bpm)
  grid.offset = a.offset
  const middle = Math.round(((crossing - grid.offset) * grid.bpm) / 60)
  const bpm = snap(b.bpm),
    ref = second.start + b.offset - grid.offset
  let error = Infinity
  for (let beat = middle - 7; beat <= middle + 7; beat++) {
    const ideal = (beat * 60) / grid.bpm
    const at = ref + (Math.round(((ideal - ref) * bpm) / 60) * 60) / bpm
    const diff = Math.abs(ideal - at) + 0.002 * Math.abs(beat - middle)
    if (diff < error) {
      grid.change = { beat, bpm, at }
      error = diff
    }
  }
  return grid
}
function naturalTime(g: Grid, beat: number) {
  const c = g.change
  return c && beat > c.beat ? c.at + ((beat - c.beat) * 60) / c.bpm : beat * (c ? c.at / c.beat : 60 / g.bpm)
}
function naturalBeat(g: Grid, time: number) {
  const c = g.change
  return c && time > c.at ? c.beat + ((time - c.at) * c.bpm) / 60 : time * (c ? c.beat / c.at : g.bpm / 60)
}
export function cycle(g: Grid) {
  const beats = Math.max(4, Math.floor(naturalBeat(g, g.seconds - g.offset) / 4) * 4)
  return { beats, seconds: naturalTime(g, beats) }
}
export function atBar(g: Grid, bar: number) {
  if (bar < 0) return (bar * 240) / g.bpm
  const loop = cycle(g)
  return Math.floor((bar * 4) / loop.beats) * loop.seconds + naturalTime(g, (bar * 4) % loop.beats)
}
export function barAt(g: Grid, seconds: number) {
  if (seconds < 0) return (seconds * g.bpm) / 240
  const loop = cycle(g)
  return (Math.floor(seconds / loop.seconds) * loop.beats + naturalBeat(g, seconds % loop.seconds)) / 4
}
