import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import {
  ArrowRight,
  Plus,
  ListMusic,
  AudioLines,
  BookOpen,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Layers3,
  Pause,
  Play,
  Settings2,
  Volume2,
  VolumeX,
  X,
  Headphones,
  RotateCcw,
  LockKeyhole,
} from 'lucide-react'
import '@fontsource/anton/latin-400.css'
import '@fontsource-variable/manrope'
import './style.css'
import './stage.css'
import { app as a } from './session'
import { cycle } from './tempo'
import { tracks, byId, stepTopic, type Language } from './content'
import {
  type Round,
  part,
  titles,
  secondsAt,
  previewDuration,
  count,
  duration,
  thresholds,
  lengthInBars,
} from './round'
import { partNames } from './recordings'
import { stats, grade, matches } from './learning'
import { Flight } from './Flight'
import { Scene } from './Scene'
import { Panels } from './Panels'
const play = <Play fill="currentColor" />,
  pause = <Pause fill="currentColor" />
export const clock = (sec: number) =>
  Math.floor(sec / 60) + ':' + String(Math.floor(sec % 60)).padStart(2, '0')
export const date = (n: number) =>
  new Date(n).toLocaleString('ru', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
export const short = (n: number) => String(n).padStart(2, '0')
function Logo() {
  return (
    <div className="logo" aria-label="SYNK">
      <svg viewBox="0 0 157 38" fill="currentColor">
        <g fill="#caff00">
          <path d="M1 22 11 3h7L4 30zm9 13L27 3h8L18 35zm15 0L39 8l3 8-10 19z" />
        </g>
        <g transform="translate(48 5) skewX(-11)">
          <path d="M26 0H7Q0 0 0 7v4q0 6 6 6h12v4H0v7h20q6 0 6-7v-4q0-6-6-6H8V7h18zM27 0h9l6 10 6-10h9L46 17v11h-8V17zM58 0h8l11 15V0h8v28h-8L66 13v15h-8zM89 0h8v11l9-11h10l-12 14 12 14h-11l-8-10v10h-8z" />
        </g>
      </svg>
    </div>
  )
}
export function Button({
  children,
  label,
  action,
  style = 'icon',
  disabled = false,
}: {
  children: ReactNode
  label: string
  action: () => void
  style?: string
  disabled?: boolean
}) {
  return (
    <button className={style} aria-label={label} title={label} onClick={action} disabled={disabled}>
      {children}
    </button>
  )
}
export function Volume() {
  const s = a.data.settings
  return (
    <div className="volume">
      <Button
        style="bare"
        label={s.mute ? 'Включить звук' : 'Выключить звук'}
        action={() => {
          s.mute = !s.mute
          if (!s.volume) s.volume = 0.5
          a.update(true)
        }}
      >
        {s.mute || !s.volume ? <VolumeX /> : <Volume2 />}
      </Button>
      <input
        aria-label="Громкость"
        type="range"
        min="0"
        max="1"
        step=".01"
        value={s.mute ? 0 : s.volume}
        style={{ backgroundSize: (s.mute ? 0 : s.volume * 100) + '% 3px' }}
        onChange={(e) => {
          s.mute = false
          s.volume = +e.target.value
          a.update(true)
        }}
      />
    </div>
  )
}
const inLanguage = () => (a.data.lang === 'de' ? 'по-немецки' : 'по-английски')
export function Languages({ value, choose }: { value: Language; choose: (lang: Language) => void }) {
  return (
    <div className="languages" role="group" aria-label="Язык тренировки">
      {(['de', 'en'] as const).map((lang) => {
        const label = lang === 'de' ? 'Немецкий' : 'Английский'
        return (
          <button
            key={lang}
            aria-pressed={lang === value}
            aria-label={label}
            title={label}
            onClick={() => choose(lang)}
          >
            {lang.toUpperCase()}
          </button>
        )
      })}
    </div>
  )
}
function Header({ r }: { r: Round | null }) {
  return (
    <header>
      <Logo />
      {!r ? (
        <nav>
          <Languages
            value={a.data.lang}
            choose={(lang) => {
              if (lang !== a.data.lang) a.selectPack(lang, a.data.remembered[lang])
            }}
          />
          <button className="navbtn dictionary" aria-label="Словарь" onClick={() => a.open('dictionary')}>
            <BookOpen />
            <span>Словарь</span>
          </button>
          <Button label="Настройки" action={() => a.open('settings')}>
            <Settings2 />
          </Button>
        </nav>
      ) : (
        <nav>
          <Button label="Сменить набор" action={() => a.open('topics')}>
            <Layers3 />
          </Button>
          {r.mode === 'playing' && (
            <>
              <Volume />
              <Button label="Пауза" action={() => a.pause()}>
                {pause}
              </Button>
            </>
          )}
          <Button
            label={r.mode === 'result' ? 'На главную' : 'Выйти'}
            action={() => (r.mode === 'result' ? a.home() : a.open('exit'))}
          >
            <X />
          </Button>
        </nav>
      )}
    </header>
  )
}
function Player() {
  const t = a.data.track,
    elapsed = useRef<HTMLSpanElement>(null),
    wave = useRef<HTMLDivElement>(null)
  useEffect(() => {
    let frame = 0
    const tick = () => {
      const p = a.preview ? Math.min(1, Math.max(0, a.audio.elapsed() / previewDuration(t))) : 0
      elapsed.current!.textContent = clock(p * previewDuration(t))
      wave.current!.style.setProperty('--pos', p * 100 + '%')
      if (a.preview) frame = requestAnimationFrame(tick)
    }
    tick()
    return () => cancelAnimationFrame(frame)
  }, [a.preview, t])
  return (
    <footer>
      <Button
        style="icon preview"
        label={a.preview ? 'Остановить' : 'Послушать трек'}
        action={() => a.togglePreview()}
      >
        {a.preview ? pause : play}
      </Button>
      <span ref={elapsed}>0:00</span>
      <div className="wave" ref={wave}>
        {Array.from({ length: 220 }, (_, i) => {
          const h = i + t * 47
          return (
            <i
              key={i}
              style={{
                height: tracks[t].grid
                  ? Math.max(4, tracks[t].grid!.wave[i]) + '%'
                  : 10 +
                    Math.abs(Math.sin(h * 159) * Math.cos(0.064 * h) + Math.sin(h * 18) * 0.48) * 60 +
                    '%',
              }}
            />
          )
        })}
      </div>
      <span className="dim">{clock(previewDuration(t))}</span>
      <Volume />
    </footer>
  )
}
export function Mode() {
  const s = a.data.settings
  return (
    <div className="mode">
      {['2D', '3D · Полёт'].map((l, i) => (
        <button
          key={i}
          aria-pressed={s.flight === !!i}
          onClick={() => {
            s.flight = !!i
            a.update(true)
          }}
        >
          {l}
        </button>
      ))}
    </div>
  )
}
function Home() {
  const { lang, topic } = a.data
  const cyclePack = (direction: number) => a.selectPack(lang, stepTopic(lang, topic, direction))
  const i = a.data.track,
    t = tracks[i]
  return (
    <>
      <main className="hero">
        <div className="selection">
          <div className="switch">
            <Button label="Предыдущий трек" action={() => a.track(-1, tracks.length)}>
              <ChevronLeft />
            </Button>
            <div>
              ТРЕК <b>{short(i + 1)}</b>
              <em>/</em>
              <span>{short(tracks.length)}</span>
            </div>
            <Button label="Следующий трек" action={() => a.track(1, tracks.length)}>
              <ChevronRight />
            </Button>
          </div>
          <div className="modes">
            <Mode />
            <button
              className="difficulty"
              aria-pressed={a.data.settings.hard}
              onClick={() => {
                a.data.settings.hard = !a.data.settings.hard
                a.update(true)
              }}
            >
              HARD MODE
            </button>
          </div>
        </div>
        <h1
          title={t.name}
          className={
            'title t' +
            i +
            (/[^\x00-\x7F]/.test(t.name) || i >= 7 ? ' native' : '') +
            (t.name.length > 11 ? ' long' : '')
          }
        >
          {t.name}
        </h1>
        <div className="genre">
          <AudioLines />
          <span>{t.genre}</span>
          <i />
          <span>
            {t.bpm}
            {t.grid?.change ? ' → ' + t.grid.change.bpm : ''} BPM
          </span>
        </div>
        <div className="meta deck-meta">
          <div className="deck-control">
            <Button style="deck-step" label="Предыдущий набор" action={() => cyclePack(-1)}>
              <ChevronLeft size={18} />
            </Button>
            <button className="deck-title" onClick={() => a.open('topics')} title="Все наборы">
              <span aria-live="polite">{topic || 'Мой микс'}</span>
              <ChevronDown size={16} />
            </button>
            <Button style="deck-step" label="Следующий набор" action={() => cyclePack(1)}>
              <ChevronRight size={18} />
            </Button>
          </div>
          <span className="deck-length">5 слов · ≈{clock(duration(i))}</span>
        </div>
        <button className="primary start" onClick={() => a.begin()}>
          {play}Собрать трек
        </button>
        <p className="tip">
          {a.data.settings.hard
            ? a.data.settings.slow
              ? 'Печатай без таймера. Опечатки засчитываются.'
              : 'Введи ответ за 12 ударов. Опечатки засчитываются.'
            : a.data.settings.flight
              ? 'Рули к переводу. Ворота примут ответ на ударе.'
              : 'Выбирай перевод. Верные ответы открывают новые партии.'}
        </p>
        <div className="music-links">
          <button onClick={() => a.open('tracks')}>
            <ListMusic />
            Треки
          </button>
          <button onClick={() => a.open('upload')}>
            <Plus />
            Добавить трек
          </button>
        </div>
        {a.storageError && <small className="error">{a.storageError}</small>}
      </main>
      <Player />
    </>
  )
}
function Meter({ r }: { r: Round }) {
  const meter = useRef<HTMLDivElement>(null),
    time = useRef<HTMLSpanElement>(null)
  useEffect(() => {
    let frame = 0
    const counter = meter.current!.querySelector('output')!
    const bpm = meter.current!.querySelector('em')!
    const tick = () => {
      const p = part(r)
      meter.current!.style.setProperty('--beat', String((a.bar * 4 + 0.5) % 1))
      const timed = !!p.options.length && !r.feedback && (r.hard ? !r.slow : a.data.settings.flight)
      const remaining = r.end - a.bar - (timed ? 1 : 0)
      counter.textContent = timed
        ? (r.hard ? 'До проверки · ' : 'До ворот · ') + Math.max(0, Math.ceil(remaining * 4))
        : r.hard && r.slow
          ? 'Без таймера'
          : ''
      const grid = tracks[r.track].grid
      const changed = grid?.change && (a.bar * 4) % cycle(grid).beats >= grid.change.beat
      bpm.textContent = (changed ? grid.change!.bpm : tracks[r.track].bpm) + ' BPM'
      meter.current!.style.setProperty(
        '--left',
        Math.min(100, Math.max(0, (remaining / (timed ? 3 : p.bars)) * 100)) + '%',
      )
      time.current!.textContent =
        clock(secondsAt(r.track, a.bar)) +
        ' / ' +
        clock(secondsAt(r.track, lengthInBars + r.end - p.start - p.bars))
      frame = requestAnimationFrame(tick)
    }
    tick()
    return () => cancelAnimationFrame(frame)
  }, [r])
  return (
    <div className="meter" ref={meter}>
      <div className="row">
        <span>
          {tracks[r.track].name} · <em />
        </span>
        <output />
        <span ref={time} />
      </div>
      <div className="progress" />
      <div className="beats">
        <i />
        <b />
        <i />
      </div>
    </div>
  )
}
function HardAnswer({ r }: { r: Round }) {
  const ref = useRef<HTMLInputElement>(null)
  const active = !r.paused && !a.modal && !a.countIn && a.audio.active && !r.feedback
  useEffect(() => {
    if (active) ref.current?.focus({ preventScroll: true })
  }, [active, r.index])
  return (
    <form
      className="hard-entry"
      onSubmit={(ev) => {
        ev.preventDefault()
        a.submitDraft()
      }}
    >
      <input
        ref={ref}
        type="text"
        lang={a.data.lang}
        autoComplete="off"
        autoCorrect="off"
        autoCapitalize="none"
        spellCheck={false}
        aria-label={'Ответ ' + inLanguage()}
        placeholder={'Напиши ' + inLanguage()}
        maxLength={128}
        value={r.draft}
        disabled={!active}
        onChange={(ev) => {
          if (r.slow || a.audio.position() < r.end - 1) {
            r.draft = ev.target.value
            a.update()
          }
        }}
      />
      <button className="primary" aria-label="Ответить" disabled={!active || !r.draft.trim()}>
        <ArrowRight />
      </button>
    </form>
  )
}
function Game({ r }: { r: Round }) {
  const p = part(r),
    w = byId[p.word],
    e = r.feedback,
    known = r.known.includes(p.word),
    n = count(r, a.bar)
  const score = stats(r.events).score,
    layers = partNames(r.track).slice(1)
  const info = p.phase === 'learn',
    intro = p.phase === 'intro',
    drop = p.phase === 'drop'
  const label = info
    ? known
      ? 'Вспомни перевод'
      : 'Запомни выражение'
    : p.phase === 'gap'
      ? 'Заполни пропуск'
      : r.hard
        ? 'Введи выражение ' + inLanguage()
        : a.data.settings.flight
          ? 'Выбери ворота с переводом'
          : 'Выбери перевод'
  const flight = a.data.settings.flight

  return (
    <main className={'game' + (r.hard ? ' hard' : '')}>
      <div className="gamebar">
        <span className="tag">{titles[p.phase]}</span>
        {!intro && !drop && (
          <b>{r.index <= 10 ? Math.ceil(r.index / 2) : r.index <= 15 ? r.index - 10 : r.index - 15} / 5</b>
        )}
        {flight && <span className="lime">♫ {r.notes.length}</span>}
        <span className="score">
          {r.hard ? 'HARD · ' : r.slow ? 'Без спешки · ' : ''}Верно {score}/15
        </span>
      </div>
      <div className="playfield" key={r.index}>
        {intro || drop ? (
          <>
            <h2>
              {intro
                ? flight
                  ? 'Выбери полосу'
                  : 'Лови ритм'
                : score === 15
                  ? 'Идеальный микс'
                  : 'Твой дроп'}
            </h2>
            <p>
              {flight
                ? 'Лови ноты! Рули свайпом, касанием или стрелками.'
                : intro && r.hard
                  ? 'Вводи ответ ' + inLanguage() + '. Небольшие опечатки засчитываются.'
                  : intro
                    ? 'Выбирай ответ в любой момент. За попадание в бит получишь бонус.'
                    : 'Слушай, как звучит твой трек. Дальше — проверка без таймера.'}
            </p>
            {intro && (
              <small>
                {r.hard
                  ? r.slow
                    ? 'Без таймера · отправь ответ вручную'
                    : '12 ударов на ввод · Enter для раннего ответа'
                  : flight
                    ? 'Рули к ответу · ворота сработают на ударе'
                    : 'Нажми на ответ'}
                {!r.hard && <span className="desktop"> · 1 / 2 / 3 или A / S / D</span>}
              </small>
            )}
          </>
        ) : (
          <>
            <small>{label}</small>
            <h2
              className={
                p.phase === 'gap' ||
                p.phase === 'reverse' ||
                (r.hard && !info) ||
                (w.lang === 'de' && w.en.length > 12)
                  ? 'sentence'
                  : ''
              }
            >
              {p.phase === 'gap' ? w.gap : p.phase === 'reverse' || (r.hard && !info) ? w.ru : w.en}
            </h2>
            {w.reading && (info || (!r.hard && p.phase === 'forward')) && (
              <span className="reading">{w.reading}</span>
            )}
            {w.lang === 'de' && p.phase === 'gap' && <small>{w.full}</small>}
            {info &&
              (!known ? (
                <>
                  <h3>{w.ru}</h3>
                  <div className="example">
                    {w.example}
                    <small>{w.translation}</small>
                  </div>
                </>
              ) : (
                <p>Сначала попробуй вспомнить значение самостоятельно.</p>
              ))}
          </>
        )}
      </div>
      <Meter r={r} />
      {flight && (intro || drop) && (
        <div className="steer">
          {[0, 1, 2].map((i) => (
            <button
              aria-label={['Левая полоса', 'Центральная полоса', 'Правая полоса'][i]}
              key={i}
              onClick={(ev) => {
                if (!ev.detail) a.steer(i)
              }}
              aria-pressed={a.lane === i}
            >
              {['‹', '•', '›'][i]}
            </button>
          ))}
        </div>
      )}
      {r.hard && !!p.options.length && !e && <HardAnswer key={'hard-' + r.index} r={r} />}
      {!r.hard && p.options.length > 0 && (
        <div className={e ? 'choices answered' : 'choices'}>
          {p.options.map((id, i) => (
            <button
              key={i}
              disabled={!!e}
              aria-current={flight && a.gateLane === i}
              onClick={(ev) => {
                if (!flight || !ev.detail) a.answer(i)
              }}
              className={e ? (id === w.id ? 'good' : e.answer === id ? 'bad' : '') : ''}
            >
              <kbd>
                {i + 1}
                <span> · {'ASD'[i]}</span>
              </kbd>
              <span>{p.phase === 'forward' ? byId[id].ru : byId[id].en}</span>
              {e && (id === w.id ? <Check /> : e.answer === id ? <X /> : null)}
            </button>
          ))}
        </div>
      )}
      <div className="feedback" aria-live="polite">
        {e && (
          <>
            <strong className={e.ok ? 'lime' : 'error'}>
              {e.ok
                ? r.hard && !matches(w.id, e.answer)
                  ? 'Верно · опечатка'
                  : 'Верно'
                : e.answer
                  ? 'Ошибка'
                  : 'Пропуск'}
            </strong>
            {e.rhythm !== undefined && e.rhythm <= 120 && <b>{grade(e.rhythm)}</b>}
            <span>
              {w.en} — {w.ru}
            </span>
            <small>
              {p.phase === 'gap'
                ? w.gap.replace('___', w.en) + ' · ' + w.full
                : e.ok && thresholds.includes(score)
                  ? 'Новая партия · ' + layers[thresholds.indexOf(score)]
                  : w.note}
            </small>
          </>
        )}
      </div>
      <div className="mixer">
        {layers.map((l, i) => (
          <div className={i < n ? 'on' : ''} key={l}>
            {i < n ? <AudioLines /> : <LockKeyhole />}
            {l}
          </div>
        ))}
      </div>
    </main>
  )
}
function Recall({ r }: { r: Round }) {
  const w = byId[r.pending[0]],
    e = r.feedback,
    due = r.mode === 'due',
    retry =
      r.events.filter((x) => x.kind === 'recall' && x.word === w.id).length > Number(e?.kind === 'recall')
  const [input, setInput] = useState('')
  return (
    <main className="card recall">
      <div className="row">
        <span className="tag">{due ? 'Плановое повторение' : retry ? 'Ещё попытка' : 'Проверка'}</span>
        <span>Осталось {r.pending.length}</span>
      </div>
      <h2>{w.ru}</h2>
      <p>{retry ? 'Введи выражение по памяти' : w.gap}</p>
      {!e ? (
        <form
          onSubmit={(ev) => {
            ev.preventDefault()
            if (input.trim()) a.type(input)
          }}
        >
          <input
            type="text"
            lang={a.data.lang}
            autoComplete="off"
            autoCorrect="off"
            autoCapitalize="none"
            spellCheck={false}
            aria-label="Выражение"
            placeholder={'Напиши ' + inLanguage()}
            value={input}
            onChange={(ev) => setInput(ev.target.value)}
          />
          <button className="primary" disabled={!input.trim()}>
            Проверить <ArrowRight />
          </button>
          <button type="button" className="plain" onClick={() => a.type(null)}>
            Не помню
          </button>
        </form>
      ) : (
        <>
          <div className="review">
            <strong className={e.ok ? 'lime' : 'error'}>
              {e.ok
                ? r.hard && !matches(w.id, e.answer)
                  ? 'Верно · опечатка'
                  : 'Верно'
                : e.answer
                  ? 'Ошибка · ' + e.answer
                  : 'Вспоминаем'}
            </strong>
            <h3>{w.en}</h3>
            {w.reading && <span className="reading">{w.reading}</span>}
            <span>
              {w.gap.replace('___', w.en)}
              <br />
              {w.full}
            </span>
            <small>{w.note}</small>
          </div>
          <button className="primary" onClick={() => a.next()}>
            {r.pending.length > 1 ? 'Дальше' : due ? 'Собрать трек' : 'К результатам'}
            <ArrowRight />
          </button>
        </>
      )}
    </main>
  )
}
function Result({ r }: { r: Round }) {
  const { score, recall, beat, hard } = stats(r.events)
  const due = Math.min(...r.ids.map((id) => a.data.schedule[id].due))
  return (
    <main className="card result">
      <div className="tag">
        <AudioLines /> {tracks[r.track].name}
      </div>
      <h2>Трек собран</h2>
      {a.data.settings.flight && <strong className="lime">♫ Собрано нот · {r.notes.length}/12</strong>}
      <div className="stats">
        <div>
          {r.hard ? 'Ввод' : 'Выбор'}
          <b>{score}/15</b>
        </div>
        <div>
          Вспомнил сам<b>{recall}/5</b>
        </div>
        <div>
          Ритм<b>{beat}</b>
        </div>
      </div>
      {hard.length > 0 ? (
        <>
          <h4>Стоит повторить</h4>
          {hard.map((id) => (
            <div key={id} className="wordline">
              <b>{byId[id].en}</b> {byId[id].ru}
            </div>
          ))}
        </>
      ) : (
        <p>Все ответы верны с первой попытки.</p>
      )}
      <small>
        <Clock3 size={17} /> Повторение · {date(due)}
      </small>
      <div className="actions">
        {!!hard.length && (
          <button className="secondary" onClick={() => a.open('errors')}>
            <RotateCcw />
            Разобрать ошибки
          </button>
        )}
        <button className="secondary" onClick={() => a.mix()}>
          <Headphones />
          Послушать микс
        </button>
      </div>
      <button
        className="plain"
        onClick={() => {
          a.data.settings.flight = !a.data.settings.flight
          a.begin(r.ids)
        }}
      >
        Та же пятёрка · {a.data.settings.flight ? '2D' : '3D · Полёт'}
      </button>
      <button
        className="primary"
        onClick={() => {
          a.selectPack(a.data.lang, a.data.topic ? stepTopic(a.data.lang, a.data.topic, 1) : '')
        }}
      >
        Следующая пятёрка
        <ArrowRight />
      </button>
    </main>
  )
}
function App() {
  useSyncExternalStore(a.subscribe, a.snapshot)
  const r = a.round
  useEffect(() => {
    const key = (ev: KeyboardEvent) => {
      if (ev.repeat || ev.metaKey || ev.altKey || ev.ctrlKey) return
      if (ev.code === 'Escape') {
        if (a.modal) a.open('')
        else if (r?.mode === 'playing' && !r.paused) a.pause()
        return
      }
      if (
        ev.target instanceof HTMLInputElement ||
        (r?.hard && r.mode === 'playing' && part(r).options.length)
      )
        return
      if (
        a.data.settings.flight &&
        r?.mode === 'playing' &&
        !a.modal &&
        !r.paused &&
        ['ArrowLeft', 'ArrowRight'].includes(ev.code)
      ) {
        ev.preventDefault()
        a.steer(a.lane + (ev.code === 'ArrowRight' ? 1 : -1))
        return
      }
      const i = [
        'Digit1',
        'Digit2',
        'Digit3',
        'KeyA',
        'KeyS',
        'KeyD',
        'Numpad1',
        'Numpad2',
        'Numpad3',
      ].indexOf(ev.code)
      if (i !== -1) a.answer(i % 3)
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [r])
  if (!a.loaded) return null
  const fly = r?.mode === 'playing' && a.data.settings.flight
  return (
    <div
      className={
        'shell ' +
        (r ? r.mode : 'home') +
        (fly ? ' flight' : '') +
        (a.data.settings.motion ? ' reduced' : '') +
        (r?.hard && r.mode === 'playing' && part(r).options.length ? ' typing' : '')
      }
    >
      {fly ? (
        <Flight r={r} />
      ) : (
        <Scene
          track={a.data.track}
          reduced={a.data.settings.motion || matchMedia('(prefers-reduced-motion: reduce)').matches}
        />
      )}
      <div className="wrap" inert={!!a.modal || !!(r?.paused && r.mode === 'playing') || !!a.countIn}>
        <Header r={r} />
        {!r ? (
          <Home />
        ) : r.mode === 'playing' ? (
          <Game r={r} />
        ) : r.mode === 'result' ? (
          <Result r={r} />
        ) : (
          <Recall r={r} key={r.pending[0] + r.pending.length} />
        )}
      </div>
      <Panels />
      {a.temporary && <div className="warning">Прогресс временный · хранилище недоступно</div>}
    </div>
  )
}
createRoot(document.getElementById('root')!).render(<App />)
void a.init()
