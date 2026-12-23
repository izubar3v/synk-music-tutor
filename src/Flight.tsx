import { lazy, Suspense, useEffect, useRef } from 'react'
import { app } from './session'
import { count, flyNote, part, type Round } from './round'

const Robot = lazy(() => import('./Robot'))
// The camera travels along +Z. Only the DOM draws gates, so their labels stay aligned.
// Project the segmented tunnel and road into screen space, far to near.
type Pt = [number, number]
export function Flight({ r }: { r: Round }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const canvas = ref.current!,
      g = canvas.getContext('2d')!
    const { sin, cos, exp, min, max, PI } = Math
    let frame = 0,
      last = 0,
      cam = 0,
      roll = 0,
      impact = -10,
      feedback = ''
    const shell = canvas.closest<HTMLElement>('.flight')!
    let drag: { id: number; x: number; lane: number; swiped: boolean } | undefined
    const down = (ev: PointerEvent) => {
      if (
        !ev.isPrimary ||
        ev.button !== 0 ||
        !(ev.target instanceof Element) ||
        ev.target.closest('header,.overlay,form,.panel,input')
      )
        return
      if (r.hard && part(r).options.length) return
      const sector = Math.floor((ev.clientX / innerWidth) * 3)
      if (ev.target.closest('.choices,.steer')) app.steer(sector)
      drag = { id: ev.pointerId, x: ev.clientX, lane: app.lane, swiped: false }
    }
    const move = (ev: PointerEvent) => {
      if (drag?.id !== ev.pointerId) return
      const delta = ev.clientX - drag.x
      if (Math.abs(delta) > 8) drag.swiped = true
      if (drag.swiped) {
        const diff = delta / Math.min(225, innerWidth * 0.24)
        app.steer(drag.lane + diff)
      }
    }
    const up = (ev: PointerEvent) => {
      if (drag?.id === ev.pointerId) {
        if (drag.swiped) app.steer(app.lane)
        else if (ev.target instanceof Element && !ev.target.closest('button'))
          app.steer(Math.floor((ev.clientX / innerWidth) * 3))
        drag = undefined
      }
    }
    const cancel = () => {
      if (drag?.swiped) app.steer(app.lane)
      drag = undefined
    }
    shell.addEventListener('pointerdown', down)
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
    window.addEventListener('pointercancel', cancel)
    const line = (a: Pt, b: Pt, color: string, width = 1) => {
      g.beginPath()
      g.moveTo(...a)
      g.lineTo(...b)
      g.strokeStyle = color
      g.lineWidth = width
      g.stroke()
    }
    const quad = (a: Pt, b: Pt, c: Pt, d: Pt, color: string) => {
      g.beginPath()
      g.moveTo(...a)
      g.lineTo(...b)
      g.lineTo(...c)
      g.lineTo(...d)
      g.fillStyle = color
      g.fill()
    }
    const draw = (ms: number) => {
      frame = requestAnimationFrame(draw)
      if (r.paused && last) return
      const dt = min(0.055, (ms - last) / 1000)
      last = ms
      const w = canvas.clientWidth,
        h = canvas.clientHeight,
        scale = min(1.45, devicePixelRatio)
      if (canvas.width !== Math.round(w * scale) || canvas.height !== Math.round(h * scale)) {
        canvas.width = Math.round(w * scale)
        canvas.height = Math.round(h * scale)
      }
      const compact = w < 730
      const reduced = app.data.settings.motion || matchMedia('(prefers-reduced-motion: reduce)').matches
      const b = app.bar * 4,
        p = part(r),
        e = r.feedback
      if (e && e.id !== feedback) {
        feedback = e.id
        impact = b
      }
      const age = b - impact,
        boost = e?.ok ? exp(-age * 0.68) : 0
      const drop = p.phase === 'drop'
      const progress = reduced
        ? 0
        : b * 8 + (drop ? Math.max(0, b - r.origin * 4) * 4 : 0) + (e?.ok ? 9 * age * exp(-age) : 0)
      const kick = reduced ? 0 : exp(-(b % 1) * 5)
      const note = flyNote(r, app.bar)
      const target = (app.lane - 1) * 4
      cam = reduced ? 0 : (app.lateral() - 1) * 4
      roll += ((reduced ? 0 : (target - cam) * 0.055) - roll) * (1 - exp(-dt * 12))
      const gates = p.options.length > 0 && !r.hard
      const litLane = gates ? app.gateLane : app.lane
      const left = (r.end - 1) * 4 - b
      const rush = gates && !reduced ? exp(-Math.abs(left) * 2.4) : 0
      const focal =
        (compact ? w * 1.04 : w * 0.68) *
        (reduced ? 1 : 1 - 0.17 * boost - 0.019 * kick - (drop ? 0.11 : 0) - 0.08 * rush)
      const cy = h * (compact ? 0.455 : 0.457),
        cx = w * 0.5
      const time = progress * 0.013
      g.setTransform(scale, 0, 0, scale, 0, 0)
      g.fillStyle = '#050311'
      g.fillRect(0, 0, w, h)
      g.translate(cx, cy)
      g.rotate(roll + (reduced ? 0 : 0.029 * sin(time)))
      g.translate(-cx, -cy)
      const project = (x: number, y: number, z: number): Pt => {
        const f = focal / max(z, 0.2)
        const bend = 0.068 * z * (sin(time + z * 0.022) - sin(time))
        return [cx + (x - cam + bend) * f, cy + (y + 0.011 * z * sin(time + z * 0.03)) * f]
      }
      const center = project(0, 0, 120)
      const haze = g.createRadialGradient(...center, 1, ...center, w * 0.48)
      haze.addColorStop(0, '#e1ddff')
      haze.addColorStop(0.045, '#9166ff')
      haze.addColorStop(0.16, '#3f14aa')
      haze.addColorStop(0.51, '#170939')
      haze.addColorStop(1, '#060311')
      g.fillStyle = haze
      g.fillRect(-w, -h, 3 * w, 3 * h)
      const levels = count(r, app.bar)
      const acid = e && !e.ok ? '#ff5368' : '#caff00'
      const light = drop
        ? '#47ffce'
        : ['#a16aff', '#38e9ff', '#ff3e73', '#fb98ff'][(r.track + Math.floor(p.start / 20)) % 4]
      for (let j = 25; j >= 0; j--) {
        const z = j * 5 + 5 - (progress % 5),
          n = j + Math.floor(progress / 5)
        const f = focal / z
        g.globalAlpha = min(1, (26 - j) / 13)
        const ring = (i: number, d: number, radius = 10): Pt => {
          const angle = PI * (i / 10 - 0.5) + 0.19 * sin(d * 0.025 + time * 0.42)
          return project(cos(angle) * radius, sin(angle) * radius * 0.84, d)
        }
        for (let i = 0; i < 20; i++) {
          if (i > 6 && i < 13) continue
          const a = ring(i, z),
            b = ring(i + 1, z),
            c = ring(i + 1, z + 5),
            d = ring(i, z + 5)
          quad(a, b, c, d, (i + n) % 2 ? '#100c20' : '#19142c')
          line(a, d, '#534373', max(0.5, 0.022 * f))
          const stripe = i === 4 || i === 15 || i === 0 || i === 19 || (drop && i % 2 === 0)
          if (stripe || n % 4 === 0) {
            const on = n % 4 === 0
            line(a, b, on ? light : '#3e2a72', max(0.75, f * (on ? 0.115 : 0.035)))
            if (on) line(a, b, '#d7c6ff', max(1, f * 0.026))
            if (stripe && n % 4 !== 1) {
              line(
                ring(i + 0.5, z, 9.96),
                ring(i + 0.5, z + 4, 9.96),
                i === 4 || i === 15 ? acid : '#916aff',
                f * 0.096,
              )
            }
          }
          if ((i === 3 || i === 16) && n % 2 === 1) {
            for (let k = 0; k < 4; k++)
              line(ring(i + 0.1, z + k, 9.8), ring(i + 0.6, z + k, 9.8), light, max(0.8, 0.046 * f))
          }
        }
        const road = (x: number, d = z, y = 2.65) => project(x, y, d)
        quad(road(-8), road(8), road(8, z + 5), road(-8, z + 5), '#080714')
        line(road(-8), road(8), n % 4 === 0 ? light : '#4b3075', max(1, (n % 4 === 0 ? 0.067 : 0.018) * f))
        for (let i = -3; i <= 3; i++) {
          const x = i * 2
          if (i % 2 !== 0) {
            const color = abs3(i) ? acid : light
            line(road(x), road(x, z + 5), '#5622de55', f * 0.39)
            line(road(x), road(x, z + 5), color, max(1, 0.052 * f))
            if (abs3(i)) {
              const hi = 2.36 - 0.1 * kick
              quad(road(x), road(x, z + 5), road(x, z + 5, hi), road(x, z, hi), '#351395')
              line(road(x, z, hi), road(x, z + 5, hi), light, max(1, 0.09 * f))
            }
          } else {
            const hot = i / 2 === litLane - 1
            if (hot)
              quad(
                road(x - 1.91),
                road(x + 1.91),
                road(x + 1.91, z + 5),
                road(x - 1.91, z + 5),
                e?.ok ? '#caff0035' : '#895aff26',
              )
            if (n % 2 === 0 || hot) {
              for (const side of [-1, 1])
                line(
                  road(x + side * 0.77, z + 1),
                  road(x, z + 1.82),
                  hot ? acid : '#6447ae',
                  max(1, 0.13 * f),
                )
            }
          }
        }
      }
      g.globalAlpha = 1
      if (note) {
        const caught = r.notes.includes(note.id)
        const z = 9 + max(0, note.remaining) * 6
        const [x, y] = project((note.lane - 1) * 4, 1.14, z)
        const radius = min(w * 0.065, (1.04 * focal) / z)
        g.save()
        g.translate(x, y)
        g.fillStyle = g.shadowColor = '#caff00'
        g.shadowBlur = 22
        g.font = '800 ' + radius * 1.6 + 'px sans-serif'
        g.textAlign = 'center'
        g.textBaseline = 'middle'
        g.fillText(caught ? '+1' : '♫', 0, 0)
        if (!caught) {
          g.rotate(PI / 4)
          g.strokeStyle = '#caff00'
          g.lineWidth = 2.5
          g.strokeRect(-radius, -radius, 2 * radius, 2 * radius)
        }
        g.restore()
      }
      // Move only the frame and lettering inside the fixed hit areas.
      if (gates) {
        const approach = reduced ? 1 : 1 / (1 + max(0, left) * 0.12)
        const choices = shell.querySelector<HTMLElement>('.choices')
        choices?.style.setProperty('--gate-size', String(approach))
        choices?.style.setProperty('--gate-y', (approach - 1) * min(68, h * 0.078) + 'px')
      }
      if (!reduced) {
        for (let k = 0; k < 105 + levels * 20; k++) {
          const angle = k * 31.7,
            z = 1 + ((((k * 18.31 - progress * 1.65) % 54) + 54) % 54)
          const x = cos(angle) * 6.8,
            y = sin(angle) * 5
          if (y > 2.6) continue
          line(
            project(x, y, z),
            project(x, y, z + 0.62 + boost * 6 + rush * 4 + (drop ? 1.8 : 0)),
            k % 5 ? '#ede7ffb0' : acid,
            1 + boost,
          )
        }
      }
      const glow = g.createRadialGradient(...center, 0, ...center, w * 0.39)
      glow.addColorStop(0, '#a573ff66')
      glow.addColorStop(0.7, '#854aff06')
      glow.addColorStop(1, 'transparent')
      g.fillStyle = glow
      g.fillRect(-w, -h, 3 * w, 3 * h)
    }
    frame = requestAnimationFrame(draw)
    return () => {
      cancelAnimationFrame(frame)
      shell.removeEventListener('pointerdown', down)
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      window.removeEventListener('pointercancel', cancel)
    }
  }, [r])
  return (
    <>
      <canvas aria-hidden className="race" ref={ref} />
      <Suspense fallback={null}>
        <Robot r={r} />
      </Suspense>
    </>
  )
}
function abs3(i: number) {
  return Math.abs(i) === 3
}
