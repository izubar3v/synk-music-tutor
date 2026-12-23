import type { Band } from './music'
import { atBar, cycle, type Grid } from './tempo'

// Subtract each low-pass from its input so all bands together reconstruct the signal.
// A quiet backing keeps sparse intros audible until their parts are unlocked.
export class RecordingPlayer {
  private inputs: GainNode[]
  private levels: GainNode[]
  private next = 0
  private position = 0
  private previous = ''
  constructor(
    private band: Band,
    private grid: Grid,
    private buffers: AudioBuffer[],
    private preview: boolean,
    private mixStart?: number,
  ) {
    const c = band.ctx
    this.inputs = buffers.map(() => c.createGain())
    this.levels = band.buses.map((bus) => {
      const g = c.createGain()
      g.gain.value = 0
      g.connect(bus)
      return g
    })
    const route = (node: AudioNode, index: number) => node.connect(this.levels[index])
    const split = (node: AudioNode, hz: number, low: number) => {
      const k = Math.exp((-2 * Math.PI * hz) / c.sampleRate)
      const filter = c.createIIRFilter([1 - k], [1, -k])
      const high = c.createGain()
      node.connect(filter)
      node.connect(high)
      const invert = c.createGain()
      invert.gain.value = -1
      filter.connect(invert).connect(high)
      route(filter, low)
      return high
    }
    const [drums, bass, other, voice] = this.inputs
    if (preview) {
      drums.connect(band.buses[0])
      return
    }
    if (buffers.length === 4) {
      route(split(drums, 210, 0), 2)
      route(bass, 1)
      route(split(split(other, 420, 3), 2800, 5), 4)
      route(voice, 5)
    } else {
      let high = split(drums, 80, 1)
      for (const [hz, l] of [
        [230, 0],
        [680, 3],
        [2100, 4],
        [6200, 5],
      ])
        high = split(high, hz, l)
      route(high, 2)
    }
  }
  start(at: number, from: number) {
    this.next = at
    this.position = from
    if (this.preview) this.play(at, 0, this.buffers[0].duration, 0)
  }
  levelsAt(at: number, layers: number, mask: boolean[]) {
    const state = layers + ':' + mask.join()
    if (state === this.previous) return
    this.previous = state
    this.levels.forEach((g, i) => {
      const amount = i <= layers ? (mask[i] === false ? 0 : 1) : mask[0] === false ? 0 : 0.18
      g.gain.setTargetAtTime(amount, at, 0.013)
    })
  }
  private play(at: number, offset: number, length: number, fade: number) {
    const c = this.band.ctx
    this.buffers.forEach((buffer, i) => {
      const source = c.createBufferSource()
      source.buffer = buffer
      const env = c.createGain()
      const tail = Math.max(0, Math.min(fade, buffer.duration - offset - length))
      const end = at + Math.min(length + tail, buffer.duration - offset)
      const ramp = Math.min(fade, (end - at) / 2)
      if (ramp > 0) {
        env.gain.setValueAtTime(0, at)
        env.gain.linearRampToValueAtTime(1, at + ramp)
        env.gain.setValueAtTime(1, end - ramp)
        env.gain.linearRampToValueAtTime(0, end)
      }
      source.connect(env).connect(this.inputs[i])
      if (end > at) source.start(at, offset, end - at)
    })
  }
  pump(now: number) {
    if (this.preview) return
    // Run continuous sources up to a file wrap or the end of the saved eight-bar drop.
    const g = this.grid,
      loop = cycle(g).beats / 4
    while (this.next < now + 0.15) {
      const b = this.position
      const stop = Math.min(
        (Math.floor(b / loop) + 1) * loop,
        this.mixStart === undefined ? Infinity : this.mixStart + 8,
      )
      const seconds = atBar(g, stop) - atBar(g, b)
      const skip = Math.max(0, now - this.next)
      if (skip < seconds)
        this.play(this.next + skip, g.offset + atBar(g, b % loop) + skip, seconds - skip, 0.009)
      this.next += seconds
      this.position = this.mixStart !== undefined && stop === this.mixStart + 8 ? this.mixStart : stop
    }
  }
}
