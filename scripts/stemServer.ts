import type { Connect, Plugin } from 'vite'
import { existsSync } from 'node:fs'
import { spawn } from 'node:child_process'
import { resolve } from 'node:path'

const python = resolve('.synk-env', process.platform === 'win32' ? 'Scripts/python.exe' : 'bin/python')
let active: { stopping: boolean; done: Promise<void> } | undefined
const handler: Connect.NextHandleFunction = async (req, res) => {
  const fail = (status: number) => {
    res.statusCode = status
    res.end()
  }
  const host = req.headers.host ?? ''
  if (
    !/^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host) ||
    !['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.socket.remoteAddress ?? '')
  )
    return fail(403)
  if (!existsSync(python) || !existsSync('.synk-models/hdemucs_high_trained.pt')) return fail(503)
  if (req.method === 'GET') return fail(204)
  if (
    req.method !== 'POST' ||
    req.headers.origin !== 'http://' + host ||
    req.headers['content-type'] !== 'application/octet-stream'
  )
    return fail(403)
  const size = Number(req.headers['content-length'])
  if (!Number.isSafeInteger(size) || size > 480 * 44100 * 8 || size < 4 * 44100 * 8 || size % 8)
    return fail(413)
  if (active?.stopping) await active.done
  if (res.destroyed) return
  if (active) return fail(409)
  let release!: () => void
  const job = { stopping: false, done: new Promise<void>((resolve) => (release = resolve)) }
  active = job
  const proc = spawn(python, ['scripts/separate.py'], {
    windowsHide: true,
    stdio: ['pipe', 'pipe', 'inherit'],
  })
  const chunks: Buffer[] = []
  proc.stdout.on('data', (chunk) => chunks.push(chunk))
  proc.stdin.on('error', () => {})
  proc.on('error', () => fail(503))
  proc.on('close', (code) => {
    active = undefined
    release()
    if (res.destroyed || res.writableEnded) return
    if (code !== 0) return fail(500)
    res.setHeader('content-type', 'application/octet-stream')
    res.setHeader('cache-control', 'no-store')
    res.end(Buffer.concat(chunks))
  })
  res.on('close', () => {
    if (active !== job || proc.exitCode !== null || !proc.pid) return
    job.stopping = true
    req.unpipe(proc.stdin)
    proc.stdin.destroy()
    // On Windows the venv launcher owns a second Python process with the
    // model and inherited pipes. Stop only this request's worker tree.
    if (process.platform === 'win32') {
      const stop = spawn('taskkill.exe', ['/pid', String(proc.pid), '/t', '/f'], {
        windowsHide: true,
        stdio: 'ignore',
      })
      stop.on('error', () => proc.kill())
    } else proc.kill()
  })
  req.pipe(proc.stdin)
}
export const localStems: Plugin = {
  name: 'synk-local-audio',
  configureServer({ middlewares }) {
    middlewares.use('/__synk_split', handler)
  },
  configurePreviewServer({ middlewares }) {
    middlewares.use('/__synk_split', handler)
  },
}
