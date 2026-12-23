import { openDB } from 'idb'
import { tracks, type Track } from './content'
import type { Grid } from './tempo'

const db = () =>
  openDB('synk-audio', 1, {
    upgrade(db) {
      db.createObjectStore('music', { autoIncrement: true })
      db.createObjectStore('files')
    },
  })
export async function registerFiles() {
  // Browsers without Ogg Opus support can play the MP3 through the frequency bands.
  if (!new Audio().canPlayType('audio/ogg; codecs="opus"')) {
    for (const t of tracks) if (t.key?.startsWith('local-')) t.split = false
  }
  const items: Track[] = await (await db()).getAll('music')
  for (const t of items) if (!tracks.some((item) => item.key === t.key)) tracks.push(t)
}
export async function saveSong(track: Track, files: Blob[], signal: AbortSignal) {
  const database = await db()
  signal.throwIfAborted()
  const tx = database.transaction(['music', 'files'], 'readwrite')
  const abort = () => tx.abort()
  signal.addEventListener('abort', abort, { once: true })
  try {
    await Promise.all([
      tx.objectStore('music').put(track, track.key!),
      tx.objectStore('files').put(files, track.key!),
      tx.done,
    ])
  } finally {
    signal.removeEventListener('abort', abort)
  }
  const existing = tracks.findIndex((t) => t.key === track.key)
  if (existing >= 0) {
    tracks[existing] = track
    cache = undefined
    return existing
  }
  tracks.push(track)
  return tracks.length - 1
}
export function localAI() {
  return ['127.0.0.1', 'localhost'].includes(location.hostname)
}
const decoder = () => new OfflineAudioContext(2, 1, 44100)
async function decode(file: Blob, ctx: OfflineAudioContext) {
  if (file.size > 120e6) throw Error('Файл больше 120 МБ')
  try {
    const buffer = await ctx.decodeAudioData(await file.arrayBuffer())
    if (buffer.numberOfChannels > 2) throw Error()
    return buffer
  } catch {
    throw Error('Не удалось прочитать аудио. Выбери моно или стерео в формате MP3, WAV или Ogg.')
  }
}
export async function fingerprint(file: Blob) {
  const hash = await crypto.subtle.digest('SHA-256', await file.arrayBuffer())
  return Array.from(new Uint8Array(hash), (n) => n.toString(16).padStart(2, '0')).join('')
}
export async function inspect(file: File, signal: AbortSignal, analyzing: () => void) {
  const buffer = await decode(file, decoder())
  signal.throwIfAborted()
  if (buffer.duration < 4 || buffer.duration > 480) throw Error('Выбери фрагмент от 4 секунд до 8 минут')
  analyzing()
  const worker = new Worker(new URL('./analyze.worker.ts', import.meta.url), { type: 'module' })
  const mono = buffer.getChannelData(0).slice()
  if (buffer.numberOfChannels > 1) {
    const right = buffer.getChannelData(1)
    for (let i = 0; i < mono.length; i++) mono[i] = (mono[i] + right[i]) * 0.5
  }
  const grid = await new Promise<Grid>((resolve, reject) => {
    const abort = () => {
      worker.terminate()
      reject(signal.reason)
    }
    signal.addEventListener('abort', abort, { once: true })
    const done = () => {
      worker.terminate()
      signal.removeEventListener('abort', abort)
    }
    worker.onmessage = (e) => {
      done()
      e.data.error ? reject(Error(e.data.error)) : resolve(e.data)
    }
    worker.onerror = () => {
      done()
      reject(Error('Не удалось определить BPM'))
    }
    worker.postMessage(mono, [mono.buffer])
  })
  signal.throwIfAborted()
  return { grid, buffer, hash: await fingerprint(file) }
}
export async function separate(buffer: AudioBuffer, signal: AbortSignal) {
  if (!localAI()) throw Error('Разделение доступно на этом компьютере через localhost')
  const l = buffer.getChannelData(0),
    r = buffer.numberOfChannels > 1 ? buffer.getChannelData(1) : l
  const stereo = new Float32Array(2 * l.length)
  for (let i = 0; i < l.length; i++) {
    stereo[i * 2] = l[i]
    stereo[i * 2 + 1] = r[i]
  }
  const response = await fetch('/__synk_split', {
    method: 'POST',
    headers: { 'Content-Type': 'application/octet-stream' },
    body: new Blob([stereo.buffer], { type: 'application/octet-stream' }),
    signal,
    redirect: 'error',
  })
  if (!response.ok)
    throw Error(response.status === 409 ? 'Разделение уже запущено' : 'Локальная модель недоступна')
  const bytes = await response.arrayBuffer(),
    view = new DataView(bytes)
  let pos = 0
  const files = Array.from({ length: 4 }, () => {
    const length = view.getUint32(pos, true)
    pos += 4
    if (pos + length > bytes.byteLength || length < 32 || view.getUint32(pos) !== 0x4f676753)
      throw Error('Не удалось прочитать партии')
    const blob = new Blob([bytes.slice(pos, pos + length)], { type: 'audio/ogg' })
    pos += length
    return blob
  })
  return files
}
export async function validateParts(files: Blob[], seconds: number, signal: AbortSignal) {
  const ctx = decoder()
  if (files.length !== 4) throw Error('Выбери четыре партии')
  for (const file of files) {
    signal.throwIfAborted()
    const b = await decode(file, ctx)
    if (Math.abs(b.duration - seconds) > 0.04)
      throw Error('Длина каждой партии должна совпадать с оригиналом (±40 мс)')
  }
}

let cache: { key: string; buffers: AudioBuffer[] } | undefined
export async function loadRecording(track: Track, preview = false, signal?: AbortSignal) {
  const id = track.key!
  const key = id + (preview ? ':preview' : '')
  if (cache?.key === key) return cache.buffers
  cache = undefined
  const ctx = decoder()
  const local = id.startsWith('local-')
  const files: Blob[] | undefined = local ? undefined : await (await db()).get('files', id)
  if (!local && !files) throw Error('Добавь этот трек заново на устройстве')
  const buffers: AudioBuffer[] = []
  // Decode one file at a time to limit peak memory for long songs.
  for (const n of preview || !track.split ? [-1] : [0, 1, 2, 3]) {
    signal?.throwIfAborted()
    let file = files?.[n + 1]
    if (local) {
      const path = 'local-audio/' + id.slice(6) + (n === -1 ? '.mp3' : '-' + n + '.ogg')
      const response = await fetch(import.meta.env.BASE_URL + path, { signal })
      if (response.ok) file = await response.blob()
    }
    if (!file) throw Error('Файл трека не найден')
    const b = await decode(file, ctx)
    if (Math.abs(b.duration - track.grid!.seconds) > 0.05) throw Error('Длина записи не совпадает с сеткой')
    buffers.push(b)
  }
  signal?.throwIfAborted()
  cache = { key, buffers }
  return buffers
}
export function partNames(index: number) {
  const t = tracks[index]
  if (!t.grid) return ['Бочка', 'Бас', 'Хэты', 'Перкуссия', 'Синт', 'Мелодия']
  return t.split
    ? ['Основа', 'Бас', 'Хэты', 'Аккорды', 'Верха', 'Лид / голос']
    : ['Основа', 'Саб', 'Верх', 'Середина', 'Тембр', 'Детали']
}
export function method(t: Track) {
  return !t.grid ? 'Синтез' : t.method === 'manual' ? 'Свои партии' : t.split ? 'HDemucs' : 'Частотные полосы'
}
