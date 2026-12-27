import { useEffect, useRef, useState, type ReactNode } from 'react'
import {
  Check,
  ChevronRight,
  Download,
  Headphones,
  ListMusic,
  Play,
  RotateCcw,
  Settings2,
  Upload,
  X,
  VolumeX,
  Volume2,
  Search,
} from 'lucide-react'
import { app as a } from './session'
import { Button, Volume, date, Mode, Languages } from './main'
import { byId, packs, tracks, words } from './content'
import { stats, queue } from './learning'
import { Library, UploadSong } from './Library'
import { partNames, method } from './recordings'
import { secondsAt } from './round'
import { type Data, parse, MissingTrack } from './storage'
import { platform } from './platform'

function Toggle({
  value,
  action,
  children,
}: {
  value: boolean
  action: (b: boolean) => void
  children: ReactNode
}) {
  return (
    <button
      className="toggle"
      role="switch"
      aria-checked={value}
      onClick={() => {
        action(!value)
        a.update(true)
      }}
    >
      {children}
      <i />
    </button>
  )
}
function Settings() {
  const s = a.data.settings
  const [data, setData] = useState<Data>(),
    [error, setError] = useState('')
  const upload = useRef<HTMLInputElement>(null)
  const beat = useRef<HTMLSpanElement>(null)
  const [tap, setTap] = useState<number>()
  const testTap = () => {
    const pos = a.audio.position()
    const delta = 1000 * (secondsAt(a.data.track, pos) - secondsAt(a.data.track, Math.round(pos * 4) / 4))
    setTap(Math.round(delta))
    s.offset = Math.max(-300, Math.min(300, Math.round(delta / 5) * 5))
    a.update(true)
  }
  useEffect(() => {
    let frame = 0
    const tick = () => {
      if (beat.current)
        beat.current.style.opacity = String(0.16 + 0.84 * Math.exp(-((a.audio.position() * 4 + 10) % 1) * 4))
      frame = requestAnimationFrame(tick)
    }
    if (a.audio.active) tick()
    return () => cancelAnimationFrame(frame)
  }, [a.audio.active])
  if (data)
    return (
      <>
        <h3>Заменить прогресс?</h3>
        <p>
          В файле {data.history.length} попыток, {Object.keys(data.schedule).length} выражений в расписании и{' '}
          {data.mixes.length} миксов. {data.round ? 'Есть сохранённый раунд.' : ''}
        </p>
        <small>Текущая история, настройки и сохранённый раунд будут заменены.</small>
        <button className="primary" onClick={() => a.replace(data)}>
          Заменить данные
        </button>
        <button className="plain" onClick={() => setData(undefined)}>
          Отмена
        </button>
      </>
    )
  return (
    <>
      <div className="row">
        Громкость
        <Volume />
      </div>
      <Toggle value={s.slow} action={(b) => (s.slow = b)}>
        Без спешки
      </Toggle>
      <small>Ожидать ответа сколько нужно. Бонус ритма отключится со следующего раунда.</small>
      <Toggle value={s.motion} action={(b) => (s.motion = b)}>
        Уменьшить движение
      </Toggle>
      <Toggle
        value={a.audio.silent}
        action={(b) => {
          a.stop()
          a.audio.silent = b
        }}
      >
        Без аудио на этом устройстве
      </Toggle>
      <h4>Задержка · {s.offset} мс</h4>
      <small>Если нажимаешь позже удара, сдвинь ползунок вправо. Для ранних нажатий — влево.</small>
      <div className="row offset">
        <input
          aria-label="Задержка"
          type="range"
          min="-300"
          max="300"
          step="5"
          value={s.offset}
          onChange={(ev) => {
            s.offset = +ev.target.value
            a.update(true)
          }}
        />
        <Button
          label="Сбросить задержку"
          action={() => {
            s.offset = 0
            a.update(true)
          }}
        >
          <RotateCcw />
        </Button>
      </div>
      <button
        className="secondary wide"
        disabled={a.audio.silent}
        onClick={() => {
          if (a.audio.active) a.stop()
          else a.startAudio(a.data.track, 0, true)
          a.update()
        }}
      >
        {a.audio.active ? (
          <>
            <span className="light" ref={beat} />
            Остановить ритм
          </>
        ) : (
          <>
            <Play />
            Тестовый ритм
          </>
        )}
      </button>
      {a.audio.active && (
        <button
          className="secondary wide"
          onPointerDown={testTap}
          onClick={(e) => {
            if (e.detail === 0) testTap()
          }}
        >
          Нажми в ритм {tap !== undefined ? ' · ' + tap + ' мс' : ''}
        </button>
      )}
      <h4>{method(tracks[a.data.track])}</h4>
      <small>{partNames(a.data.track).join(' · ')}</small>
      <h4>Прогресс на этом устройстве</h4>
      <small>JSON содержит историю и ссылки на треки. Аудиофайлы хранятся отдельно.</small>
      <div className="actions">
        <button className="secondary" onClick={() => platform.download(JSON.stringify(a.data, null, 2))}>
          <Download />
          Экспорт JSON
        </button>
        <button className="secondary" onClick={() => upload.current?.click()}>
          <Upload />
          Импорт JSON
        </button>
      </div>
      <input
        hidden
        ref={upload}
        type="file"
        accept=".json,application/json"
        onChange={async (ev) => {
          const file = ev.target.files?.[0]
          ev.target.value = ''
          if (!file) return
          try {
            setData(parse(await file.text()))
            setError('')
          } catch (err) {
            setError(err instanceof MissingTrack ? err.message : 'Файл повреждён или имеет другую версию')
          }
        }}
      />
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
    </>
  )
}
function Topics() {
  const d = a.data,
    now = platform.now()
  const [lang, setLang] = useState(d.lang)
  const next = queue(d.schedule, now, '', lang)
  const nearest = Math.min(
    ...Object.entries(d.schedule)
      .filter(([id]) => byId[id].lang === lang)
      .map(([, e]) => e.due),
  )
  const selected = (topic: string) => d.lang === lang && d.topic === topic
  return (
    <>
      <div className="pack-filter">
        <Languages value={lang} choose={setLang} />
        <strong>{lang === 'de' ? 'Немецкий · A1' : 'Английский'}</strong>
      </div>
      {a.round && a.round.mode !== 'result' && (
        <p>Выбор набора начнёт новый раунд. История ответов сохранится.</p>
      )}
      <button className="listitem" onClick={() => a.selectPack(lang, '')}>
        <div>
          Мой микс<small>Сначала повторение, затем новые слова</small>
        </div>
        {selected('') && <Check />}
      </button>
      {nearest > now && isFinite(nearest) && <small>Ближайшее повторение · {date(nearest)}</small>}
      {next.some((id) => d.schedule[id]?.due <= now) && (
        <small className="lime">Есть слова для повторения</small>
      )}
      {!a.round && d.mixes.length > 0 && (
        <button className="secondary wide" onClick={() => a.open('library')}>
          <ListMusic />
          Мои записи · {d.mixes.length}
        </button>
      )}
      <h4>Наборы по 5 слов</h4>
      {packs
        .filter((pack) => pack.lang === lang)
        .map(({ topic, items, level }) => (
          <button
            key={topic}
            className="listitem pack-row"
            aria-pressed={selected(topic)}
            onClick={() => a.selectPack(lang, topic)}
          >
            <div>
              {topic}
              <small>{items.map((w) => w.en).join(' · ')}</small>
            </div>
            <small>
              {level} {selected(topic) ? <Check /> : <ChevronRight />}
            </small>
          </button>
        ))}
    </>
  )
}
function Dictionary() {
  const [query, set] = useState('')
  const [lang, setLang] = useState(a.data.lang)
  const pool = words.filter((w) => w.lang === lang)
  const now = platform.now()
  const list = pool
    .filter((w) => [w.en, w.ru, w.topic].join(' ').toLowerCase().includes(query.trim().toLowerCase()))
    .sort((aWord, bWord) => Number(bWord.topic === a.data.topic) - Number(aWord.topic === a.data.topic))
  return (
    <>
      <div className="pack-filter">
        <Languages
          value={lang}
          choose={(l) => {
            setLang(l)
            set('')
          }}
        />
        <strong>{lang === 'de' ? 'Немецкий · A1' : 'Английский'}</strong>
      </div>
      <div className="search">
        <Search />
        <input
          type="search"
          value={query}
          placeholder="Слово, перевод или тема"
          aria-label="Поиск"
          onChange={(e) => set(e.target.value)}
        />
      </div>
      <small>
        {list.length} из {pool.length} · Нажми для примера
      </small>
      {list.map((w) => {
        const s = a.data.schedule[w.id]
        return (
          <details key={w.id}>
            <summary>
              <b>{w.en}</b> {w.ru}
              {w.reading && <span className="reading">{w.reading}</span>}
              <small>
                {!s
                  ? a.data.history.some((e) => e.word === w.id)
                    ? 'В тренировке'
                    : 'Новое'
                  : (s.due <= now ? 'Пора повторить' : s.step ? 'На повторении' : 'Закрепление') +
                    ' · ' +
                    date(s.due)}
              </small>
            </summary>
            <div>
              {w.example}
              <small>{w.translation}</small>
              {w.reading && <small>{w.note}</small>}
              <small>
                {w.level} · {w.topic}
              </small>
            </div>
          </details>
        )
      })}
      {!list.length && <p>Совпадений нет</p>}
    </>
  )
}
function Mix() {
  const m = a.data.mixes[a.mixIndex]
  return (
    <>
      <div className="row">
        <b>{tracks[m.track].name}</b>
        <Volume />
      </div>
      {partNames(m.track)
        .slice(0, a.mixLayers() + 1)
        .map((l, i) => (
          <Toggle key={l} value={m.mask[i]} action={(v) => (m.mask[i] = v)}>
            {m.mask[i] ? <Volume2 /> : <VolumeX />}
            {l}
          </Toggle>
        ))}
      <button className="primary" onClick={() => a.open('')}>
        Завершить прослушивание
      </button>
    </>
  )
}
const names = {
  tracks: 'Треки',
  upload: 'Добавить трек',
  settings: 'Настройки',
  dictionary: 'Словарь',
  topics: 'Наборы слов',
  library: 'Мои записи',
  mix: 'Мой микс',
  errors: 'Разбор ошибок',
  exit: 'Выйти из раунда?',
  silent: 'Звук недоступен',
  '': 'Пауза',
}
export function Panels() {
  const m = a.modal,
    r = a.round
  const root = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (root.current) {
      root.current.scrollTop = 0
      root.current.focus()
    }
  }, [m, r?.paused])
  if (a.audio.loading && !a.audio.test)
    return (
      <div className="overlay">
        <div className="card uploading">
          <p role="status">Загружаю трек…</p>
          <button className="plain" onClick={() => a.open('')}>
            Отмена
          </button>
        </div>
      </div>
    )
  if (a.countIn && !m && !r?.paused) return <div className="overlay countdown">{a.countIn}</div>
  if (!m && (!r?.paused || r.mode !== 'playing')) return null
  return (
    <div className="overlay" ref={root} tabIndex={-1} role="dialog" aria-modal="true" aria-label={names[m]}>
      <div className="card panel">
        <div className="row">
          <h2>{names[m]}</h2>
          {m && m !== 'silent' && (
            <Button label="Закрыть" action={() => a.open('')}>
              <X />
            </Button>
          )}
        </div>
        {!m && (
          <>
            <p>Продолжим после четырёх ударов.</p>
            <Mode />
            <button className="primary" onClick={() => a.resume()}>
              <Play />
              Продолжить
            </button>
            <button className="plain" onClick={() => a.open('topics')}>
              Сменить набор
            </button>
            <button className="plain" onClick={() => a.open('settings')}>
              <Settings2 />
              Настройки
            </button>
            <button className="plain" onClick={() => a.open('exit')}>
              Выйти
            </button>
          </>
        )}
        {m === 'exit' && (
          <>
            <p>История ответов сохранится. Чтобы вернуться к этому заданию, останься в раунде.</p>
            <button className="primary" onClick={() => a.open('')}>
              Остаться
            </button>
            <button className="plain" onClick={() => a.home()}>
              Выйти на главную
            </button>
          </>
        )}
        {m === 'silent' && (
          <>
            {a.audioError && <small>{a.audioError}</small>}
            <p>Можно продолжить с визуальным счётом. Звук можно вернуть в настройках.</p>
            <button
              className="primary"
              onClick={() => {
                a.audio.silent = true
                a.open('')
              }}
            >
              Играть без звука
            </button>
            <button className="plain" onClick={() => a.open('')}>
              Назад
            </button>
          </>
        )}
        {m === 'upload' && <UploadSong />}
        {m === 'tracks' && <Library />}
        {m === 'settings' && <Settings />}
        {m === 'topics' && <Topics />}
        {m === 'dictionary' && <Dictionary />}
        {m === 'mix' && <Mix />}
        {m === 'library' &&
          a.data.mixes.map((mix, i) => (
            <button className="listitem" key={i} onClick={() => a.mix(i)}>
              <Headphones />
              {tracks[mix.track].name}
              <small>
                {date(mix.at)} · {mix.score}/15
              </small>
            </button>
          ))}
        {m === 'errors' &&
          r &&
          stats(r.events).hard.map((id) => {
            const w = byId[id]
            return (
              <div className="mistake" key={id}>
                <b>{w.en}</b> — {w.ru}
                <small>{w.note}</small>
                <div>{w.gap.replace('___', w.en)}</div>
                <small>{w.full}</small>
                <small>Повторение · {date(a.data.schedule[id].due)}</small>
              </div>
            )
          })}
      </div>
    </div>
  )
}
