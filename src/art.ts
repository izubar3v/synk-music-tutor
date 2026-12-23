// Software-rendered toroidal surface. Cache the shaded mesh as a sprite so
// drawing the beat never needs a GPU or a full-screen fragment shader.
const { sin, cos, abs, pow, max, min, exp, PI, floor } = Math
const TAU = 2 * PI
function canvas(size: number) {
  const c = document.createElement('canvas')
  c.width = c.height = size
  return c
}
function rng() {
  let seed = 873
  return () => (seed = (seed * 16807) % 2147483647) / 2147483647
}
function surface(u: number, v: number) {
  const twist = 3 * u + 0.32 * sin(4 * u)
  const w = v + twist
  const tube =
    0.235 +
    0.027 * sin(u * 3 + 0.4) +
    0.019 * sin(2 * w + 0.8 * sin(3 * u)) +
    0.009 * cos(5 * w) +
    0.003 * cos(9 * w)
  const r = 0.743 + tube * cos(v) + 0.026 * sin(3 * u - 0.8)
  const x = r * cos(u),
    y = r * sin(u),
    z = tube * sin(v) + 0.047 * cos(u * 3)
  const a = -0.75,
    b = 0.56
  const X = x * cos(a) + z * sin(a),
    Z = z * cos(a) - x * sin(a)
  return [X * cos(b) - y * sin(b), X * sin(b) + y * cos(b), Z]
}
function chrome(size: number) {
  const c = canvas(size),
    ctx = c.getContext('2d')!
  const im = ctx.createImageData(size, size),
    buf = im.data
  const depth = new Float32Array(size * size).fill(-10)
  const rand = rng()
  const N = 560,
    M = 230
  function vertex(i: number, j: number) {
    const u = (i * TAU) / N,
      v = (j * TAU) / M
    const [x, y, z] = surface(u, v)
    const a = surface(u + 0.0002, v),
      b = surface(u, v + 0.0002)
    const ax = a[0] - x,
      ay = a[1] - y,
      az = a[2] - z,
      bx = b[0] - x,
      by = b[1] - y,
      bz = b[2] - z
    const l = ay * bz - az * by,
      m = az * bx - ax * bz,
      n = ax * by - ay * bx
    const d = 1 / Math.sqrt(l * l + m * m + n * n)
    return [
      size * (0.5 + x * 0.465),
      size * (0.5 + y * 0.465),
      z,
      l * d,
      m * d,
      n * d,
      u,
      v + 3 * u + 0.32 * sin(4 * u),
    ]
  }
  function tri(a: number[], b: number[], c: number[]) {
    const x = b[0] - a[0],
      y = b[1] - a[1],
      xx = c[0] - a[0],
      yy = c[1] - a[1],
      det = x * yy - y * xx
    if (det <= 0) return
    const left = max(0, floor(min(a[0], b[0], c[0]))),
      right = min(size - 1, max(a[0], b[0], c[0]))
    const top = max(0, floor(min(a[1], b[1], c[1]))),
      bot = min(size - 1, max(a[1], b[1], c[1]))
    for (let j = top; j <= bot; j++)
      for (let i = left; i <= right; i++) {
        const h = i - a[0],
          k = j - a[1]
        const q = (h * yy - k * xx) / det,
          t = (k * x - h * y) / det,
          p = 1 - q - t
        if (q < -0.00001 || t < -0.00001 || p < -0.00001) continue
        const index = j * size + i,
          z = p * a[2] + q * b[2] + t * c[2]
        if (z < depth[index]) continue
        depth[index] = z
        const nx = p * a[3] + q * b[3] + t * c[3],
          ny = p * a[4] + q * b[4] + t * c[4],
          nz = p * a[5] + q * b[5] + t * c[5]
        const u = p * a[6] + q * b[6] + t * c[6],
          v = p * a[7] + q * b[7] + t * c[7]
        const rx = 2 * nz * nx,
          ry = 2 * nz * ny,
          rz = 2 * nz * nz - 1
        const sy = ry + 0.32 * rx + 0.28 * sin(u * 3 + rz * 2) - 0.08
        const stripe = abs(sy)
        const light = abs(rx - 0.49 * rz + 0.12)
        const steel =
          (sy < 0 ? 105 * pow(max(0, 1 - stripe), 2) : 8) +
          185 * exp(-stripe * 26) +
          200 * exp(-abs(sy + 0.54) * 18) +
          180 * exp(-abs(sy - 0.34) * 44) +
          210 * exp(-light * 17) +
          60 * exp(-abs(rz + 0.72) * 16) +
          125 * exp(-nz * 13)
        const violet =
          exp(-abs(ry - 0.56 * rz + 0.41 * rx - 0.64) * 6) * 270 +
          exp(-abs(rz + 0.92) * 10) * 165 +
          max(0, ry) * 30
        const line = abs(sin(v + 0.35))
        const accent = exp(-line * 28) * 215 + exp(-abs(line - 0.083) * 140) * 185
        const reflection = exp(-abs(ry + 0.56 * rz - 0.7) * 26) * max(0, -rx) * 153
        const acid = accent + reflection
        const grain = (rand() - 0.5) * 12 + 3 * sin(v * 180)
        const base = 5 + grain + steel
        const ix = index * 4
        buf[ix] = base * 0.94 + violet * 0.45 + acid * 0.76
        buf[ix + 1] = base * 0.97 + violet * 0.18 + acid
        buf[ix + 2] = (base * 1.07 + violet * 1.23 + 9) * (1 - min(1, acid / 240))
        buf[ix + 3] = 255
      }
  }
  let row = Array.from({ length: M + 1 }, (_, j) => vertex(0, j))
  for (let i = 1; i <= N; i++) {
    const next = Array.from({ length: M + 1 }, (_, j) => vertex(i, j))
    for (let j = 0; j < M; j++) {
      tri(row[j], next[j], row[j + 1])
      tri(next[j], next[j + 1], row[j + 1])
    }
    row = next
  }
  ctx.putImageData(im, 0, 0)
  return c
}
function tunnel(size: number) {
  const c = canvas(size),
    ctx = c.getContext('2d')!,
    rand = rng()
  ctx.translate(size / 2, size / 2)
  ctx.scale(size / 2000, size / 2000)
  ctx.globalCompositeOperation = 'lighter'
  for (let i = 0; i < 115; i++) {
    const f = i / 115,
      r = 28 + 900 * f * f
    const x = (r - 285) * 0.22,
      y = (r - 285) * 0.05
    const a = sin(i * 0.086) * 0.75 + i * 0.012
    ctx.save()
    ctx.translate(x, y)
    ctx.rotate(a)
    ctx.scale(1, 0.83)
    for (let k = 0; k < 11; k++) {
      const start = rand() * TAU,
        width = 0.01 + rand() ** 3 * 0.96
      const power = (0.06 + rand() ** 6 * 0.84) * min(1, r / 155) * min(1, 430 / r)
      const color = k % 5 === 1 ? '184,138,255' : '105,43,255'
      ctx.beginPath()
      ctx.arc(0, 0, r, start, start + width)
      ctx.lineWidth = 0.25 + rand() ** 4 * r * 0.014
      ctx.strokeStyle = 'rgba(' + color + ',' + power + ')'
      ctx.stroke()
      ctx.lineWidth = r * 0.038
      ctx.strokeStyle = 'rgba(100,29,255,' + power * 0.094 + ')'
      ctx.stroke()
    }
    ctx.restore()
  }
  for (let i = 0; i < 17000; i++) {
    const a = rand() * TAU,
      d = 60 + rand() ** 1.25 * 810,
      stretch = rand() ** 5
    const x = cos(a) * d - 30,
      y = sin(a) * d
    const l = 2 + stretch * d * 0.64
    const k = rand() ** 5 * min(1, d / 350)
    ctx.beginPath()
    ctx.moveTo(x, y)
    ctx.lineTo(x + l * (cos(a) + 0.21), y + l * sin(a))
    ctx.strokeStyle =
      'rgba(' + (i % 33 === 0 ? '201,254,45' : i % 4 ? '126,56,255' : '202,175,255') + ',' + k * 0.53 + ')'
    ctx.lineWidth = 0.3 + rand() ** 6 * 1.9
    ctx.stroke()
  }
  return c
}
let cached: HTMLCanvasElement[] = []
export function artwork(small: boolean) {
  if (!cached.length) cached = [tunnel(small ? 1100 : 1900), chrome(small ? 600 : 1150)]
  return cached
}
