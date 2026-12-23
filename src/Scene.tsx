import { useEffect, useRef } from 'react'
import { artwork } from './art'
import { app } from './session'
import { count } from './round'

export function Scene({ reduced, track }: { reduced: boolean; track: number }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const canvas = ref.current!,
      ctx = canvas.getContext('2d')!
    const weak = navigator.hardwareConcurrency <= 4
    const [bg, torus] = artwork(weak)
    const metal = document.createElement('canvas')
    metal.width = metal.height = torus.width
    const paint = metal.getContext('2d')!
    let tint = -1
    let frame = 0,
      t0 = -1,
      px = 0,
      py = 0,
      dx = 0,
      dy = 0
    const move = (e: PointerEvent) => {
      dx = e.clientX / innerWidth - 0.5
      dy = e.clientY / innerHeight - 0.5
    }
    const tick = (ms: number) => {
      frame = requestAnimationFrame(tick)
      if (document.hidden || ms - t0 < (weak ? 40 : 23)) return
      const size = Math.round(canvas.clientWidth * Math.min(devicePixelRatio, weak ? 1 : 1.55))
      if (!size || (reduced && canvas.width === size && t0 >= 0)) return
      if (size !== canvas.width) canvas.width = canvas.height = size
      t0 = ms
      const time = reduced ? 0 : ms * 0.001
      const a = app.audio,
        b = a.active ? Math.max(0, a.position()) : 0
      const beat = !a.active || reduced ? 0 : Math.exp(-((b * 4) % 1) * 5)
      const correct = b >= app.pulse ? Math.exp(-(b - app.pulse) * 5) : 0
      const active = app.round ? count(app.round, app.bar) : 0
      px += (dx - px) * 0.055
      py += (dy - py) * 0.055
      ctx.setTransform(size / 1000, 0, 0, size / 1000, size / 2, size / 2)
      ctx.clearRect(-510, -510, 1020, 1020)
      ctx.save()
      ctx.rotate(time * 0.021 + track * 0.44)
      const z = 990 + 10 * Math.sin(time * 0.49) + beat * 5
      ctx.drawImage(bg, -z / 2, -z / 2, z, z)
      ctx.restore()
      for (let i = 0; i < 190; i++) {
        const t = (i * 0.618 + time * 0.075) % 1,
          angle = i * 144
        const radius = 60 + 460 * t * t
        ctx.fillStyle = i % 8 ? 'rgba(216,192,255,' + 0.71 * Math.sin(t * 3.14) + ')' : '#caff00'
        ctx.beginPath()
        ctx.arc(radius * Math.cos(angle), radius * Math.sin(angle), 0.25 + t * 0.8, 0, 7)
        ctx.fill()
      }
      ctx.save()
      ctx.translate(px * 14, py * 13 + Math.sin(time * 1.1) * 4)
      ctx.rotate([0, 0.79, -0.56, 0.52, -0.85][track % 5] + Math.sin(time * 0.53) * 0.054 + px * 0.065)
      ctx.scale(1 + py * 0.07, 1)
      const scale = 570 * (1 + correct * 0.088 - beat * 0.037 + Math.sin(time * 1.4) * 0.009)
      if (active && tint !== active) {
        tint = active
        paint.globalCompositeOperation = 'copy'
        paint.drawImage(torus, 0, 0)
        paint.globalCompositeOperation = 'source-atop'
        const g = paint.createLinearGradient(0, 0, metal.width, metal.height * 0.6)
        g.addColorStop(0, 'rgba(189,255,15,' + active * 0.045 + ')')
        g.addColorStop(0.52, 'transparent')
        g.addColorStop(1, 'rgba(148,68,255,' + active * 0.057 + ')')
        paint.fillStyle = g
        paint.fillRect(0, 0, metal.width, metal.height)
      }
      ctx.drawImage(active ? metal : torus, -scale / 2, -scale / 2, scale, scale)
      ctx.restore()
    }
    window.addEventListener('pointermove', move)
    tick(0)
    return () => {
      cancelAnimationFrame(frame)
      window.removeEventListener('pointermove', move)
    }
  }, [reduced, track])
  return (
    <div className={'scene track' + (track % 3)}>
      <canvas ref={ref} />
    </div>
  )
}
