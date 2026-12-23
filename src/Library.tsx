import { useEffect, useRef, useState } from 'react'
import { Check, Plus, Upload, Play, Square, AudioLines } from 'lucide-react'
import { app } from './session'
import { tracks, type Track } from './content'
import { atBar, type Grid } from './tempo'
import { inspect, localAI, method, saveSong, separate, validateParts, fingerprint } from './recordings'

export function Library() {
  return (
    <>
      <button className="secondary wide add" onClick={() => app.open('upload')}>
        <Plus />
        Добавить трек
      </button>
      {tracks.map((t, i) => (
        <button className="listitem song" key={t.key ?? i} onClick={() => app.select(i)}>
          <span>
            {t.name}
            <small>
              {t.genre} · {method(t)}
            </small>
          </span>
          <small>
            {t.bpm}
            {t.grid?.change ? ' → ' + t.grid.change.bpm : ''} BPM {app.data.track === i && <Check />}
          </small>
        </button>
      ))}
    </>
  )
}
type Song = Awaited<ReturnType<typeof inspect>> & { file: File }
const names = ['Ударные', 'Бас', 'Инструменты', 'Вокал']
function previewGrid(buffer: AudioBuffer, grid: Grid, done: () => void) {
  const ctx = new AudioContext({ latencyHint: 'interactive' })
  void ctx.resume()
  const track = ctx.createBufferSource(),
    gain = ctx.createGain(),
    start = ctx.currentTime + 0.05
  track.buffer = buffer
  gain.gain.value = app.data.settings.mute ? 0 : app.data.settings.volume
  track.connect(gain).connect(ctx.destination)
  const duration = Math.min(16, buffer.duration)
  track.start(start, 0, duration)
  for (let i = 0; ; i++) {
    const at = grid.offset + atBar(grid, i / 4)
    if (at >= duration) break
    const tick = ctx.createOscillator(),
      amp = ctx.createGain()
    tick.frequency.value = i % 4 ? 1200 : 1700
    amp.gain.setValueAtTime(0.42, start + at)
    amp.gain.exponentialRampToValueAtTime(0.001, start + at + 0.055)
    tick.connect(amp).connect(gain)
    tick.start(start + at)
    tick.stop(start + at + 0.06)
  }
  const stop = () => {
    track.onended = null
    void ctx.close()
  }
  track.onended = () => {
    stop()
    done()
  }
  return stop
}
export function UploadSong() {
  const [song, setSong] = useState<Song>(),
    [stage, setStage] = useState(''),
    [error, setError] = useState('')
  const [ai, setAI] = useState(false),
    [mode, setMode] = useState<NonNullable<Track['method']>>('bands')
  const [manual, setManual] = useState<(File | undefined)[]>([])
  const [bpm, setBpm] = useState(''),
    [offset, setOffset] = useState('')
  const [listening, setListening] = useState(false)
  const cancel = useRef<AbortController | null>(null),
    stop = useRef<(() => void) | null>(null)
  const quiet = () => {
    stop.current?.()
    stop.current = null
    setListening(false)
  }
  useEffect(() => {
    const request = new AbortController()
    if (localAI())
      void fetch('/__synk_split', { signal: request.signal, redirect: 'error' })
        .then((res) => {
          if (res.status === 204) {
            setAI(true)
            setMode('ai')
          }
        })
        .catch(() => {})
    document.addEventListener('visibilitychange', quiet)
    return () => {
      request.abort()
      cancel.current?.abort()
      stop.current?.()
      document.removeEventListener('visibilitychange', quiet)
    }
  }, [])
  const run = async (fn: (signal: AbortSignal) => Promise<void>) => {
    quiet()
    setError('')
    const request = (cancel.current = new AbortController())
    try {
      await fn(request.signal)
    } catch (err) {
      if (request.signal.aborted) return
      setError(
        err instanceof DOMException && err.name === 'QuotaExceededError'
          ? 'Недостаточно места в браузере. Освободи место и повтори.'
          : err instanceof Error
            ? err.message
            : 'Не удалось сохранить файл',
      )
    } finally {
      if (!request.signal.aborted) setStage('')
    }
  }
  const read = (file: File) =>
    run(async (signal) => {
      setSong(undefined)
      setManual([])
      setStage('Читаю аудио…')
      const info = await inspect(file, signal, () => setStage('Определяю темп и первый удар…'))
      signal.throwIfAborted()
      setSong({ ...info, file })
      setBpm(String(info.grid.bpm))
      setOffset(String(Math.round(info.grid.offset * 1000)))
    })
  const base = song?.grid
  const grid = base && {
    ...base,
    bpm: +bpm,
    offset: +offset / 1000,
    change: +bpm === base.bpm ? base.change : undefined,
  }
  const valid =
    !!grid &&
    +bpm >= 50 &&
    +bpm <= 300 &&
    offset !== '' &&
    +offset >= 0 &&
    +offset <= 2000 &&
    grid.offset + 240 / grid.bpm <= grid.seconds
  const save = () =>
    run(async (signal) => {
      if (!song || !grid || !valid) return
      const { file, buffer, hash } = song
      let parts: Blob[] = []
      if (mode === 'ai') {
        setStage('Разделяю на этом компьютере…')
        parts = await separate(buffer, signal)
      } else if (mode === 'manual') parts = manual.filter((f): f is File => !!f)
      if (mode !== 'bands') {
        setStage('Проверяю партии…')
        await validateParts(parts, grid.seconds, signal)
      }
      setStage('Сохраняю в библиотеку…')
      const keys = [hash, mode, grid.bpm, grid.offset]
      if (mode === 'manual')
        for (const part of parts) {
          signal.throwIfAborted()
          keys.push(await fingerprint(part))
        }
      const t: Track = {
        name:
          file.name
            .replace(/\.[^.]*$/, '')
            .trim()
            .slice(0, 100) || 'Мой трек',
        genre: 'Моя музыка',
        key: 'file-' + keys.join('-'),
        grid,
        bpm: grid.bpm,
        split: mode !== 'bands',
        method: mode,
      }
      const index = await saveSong(t, [file, ...parts], signal)
      if (!signal.aborted) {
        if (app.storageError) location.reload()
        else app.select(index)
      }
    })
  if (stage)
    return (
      <div className="uploading">
        <p role="status">
          <AudioLines />
          {stage}
        </p>
        <button
          className="plain"
          onClick={() => {
            cancel.current?.abort()
            setStage('')
          }}
        >
          Отменить
        </button>
      </div>
    )
  return (
    <div className="upload-form">
      <label className="secondary pick">
        <Upload />
        {song ? song.file.name : 'Выбрать аудиофайл'}
        <input
          type="file"
          aria-label="Аудиофайл"
          accept="audio/*,.ogg,.wav,.mp3,.m4a"
          onChange={(ev) => {
            const file = ev.target.files?.[0]
            ev.target.value = ''
            if (file) void read(file)
          }}
        />
      </label>
      <small>От 4 секунд до 8 минут · до 120 МБ. Файлы останутся на этом устройстве.</small>
      {song && grid && (
        <>
          <div className="params">
            <label>
              Темп, BPM
              <input
                type="number"
                min="50"
                max="300"
                step=".01"
                value={bpm}
                onChange={(e) => {
                  quiet()
                  setBpm(e.target.value)
                }}
              />
            </label>
            <label>
              Первый удар, мс
              <input
                type="number"
                min="0"
                max="2000"
                value={offset}
                onChange={(e) => {
                  quiet()
                  setOffset(e.target.value)
                }}
              />
            </label>
          </div>
          <div className="adjust">
            <button
              disabled={+bpm < 100}
              onClick={() => {
                quiet()
                setBpm(String(+bpm / 2))
              }}
            >
              ÷ 2
            </button>
            <button
              disabled={+bpm > 150}
              onClick={() => {
                quiet()
                setBpm(String(+bpm * 2))
              }}
            >
              × 2
            </button>
            <button
              disabled={!valid || app.data.settings.mute || !app.data.settings.volume}
              onClick={() => {
                if (listening) return quiet()
                try {
                  stop.current = previewGrid(song.buffer, grid, () => setListening(false))
                  setListening(true)
                } catch {
                  setError('Звук недоступен')
                }
              }}
            >
              {listening ? (
                <>
                  <Square />
                  Стоп
                </>
              ) : (
                <>
                  <Play />С метрономом
                </>
              )}
            </button>
          </div>
          <small>
            {!valid
              ? 'Нужны 50–300 BPM, сдвиг 0–2000 мс и хотя бы один полный такт.'
              : grid.change
                ? 'Смена на ' + grid.change.bpm + ' BPM. Изменение темпа задаст постоянную сетку.'
                : 'Проверь, совпадают ли щелчки с музыкой. При необходимости поправь сетку.'}
          </small>
          <h4>Как собрать партии</h4>
          {!ai && <small>Локальная модель недоступна. Выбери один из двух способов ниже.</small>}
          {([...(ai ? ['ai' as const] : []), 'bands', 'manual'] as const).map((m) => (
            <button
              key={m}
              className="listitem"
              aria-pressed={mode === m}
              onClick={() => {
                setMode(m)
                setError('')
              }}
            >
              {m === 'ai'
                ? 'Разделить локально · HDemucs'
                : m === 'manual'
                  ? 'Загрузить свои партии'
                  : 'Быстро · частотные полосы'}
              {m === mode && <Check />}
            </button>
          ))}
          {mode === 'manual' ? (
            <>
              <small>Четыре файла с общей начальной точкой и длиной оригинала.</small>
              {names.map((label, i) => (
                <label key={label} className="stem-file">
                  {label}
                  <span>
                    {manual[i]?.name ?? 'Выбрать файл'}
                    <input
                      type="file"
                      accept="audio/*"
                      aria-label={label}
                      onChange={(ev) => {
                        const next = manual.slice()
                        next[i] = ev.target.files?.[0]
                        setManual(next)
                      }}
                    />
                  </span>
                </label>
              ))}
            </>
          ) : (
            <small>
              {mode === 'ai'
                ? 'Модель выделит ударные, бас, инструменты и голос. В игре они образуют шесть слоёв.'
                : 'Эквалайзер разделит запись на шесть диапазонов по частоте. Инструменты останутся вместе.'}
            </small>
          )}
        </>
      )}
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      {song && (
        <button
          className="primary"
          disabled={!valid || (mode === 'manual' && manual.filter(Boolean).length !== 4)}
          onClick={save}
        >
          Сохранить трек
        </button>
      )}
    </div>
  )
}
