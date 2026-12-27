'use client'

import { useRouter } from 'next/navigation'
import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react'
import type { WMovie, WrappedData } from '@/lib/wrapped'
import { posterUrl, tileColor } from '@/lib/poster'

const INK = '#121110'
const one = (n: number) => n.toFixed(1)
const big = (n: number) => Math.round(n).toLocaleString('en-US')
const delay = (i: number, step = 140, from = 250) => ({ animationDelay: `${from + i * step}ms` })

/** Same hue as the movie's own colour, turned up: Wrapped should be louder than the rest of the app. */
function vivid(hex: string) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
  const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min
  if (!(d > 0)) return '#F2B8A0'
  const h = 60 * (max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4)
  return `hsl(${Math.round(h)} 82% 70%)`
}

type Slide = { key: string; bg: string; ms: number; label: string; node: ReactNode }

function useReducedMotion() {
  return useSyncExternalStore(
    (cb) => { const m = matchMedia('(prefers-reduced-motion: reduce)'); m.addEventListener('change', cb); return () => m.removeEventListener('change', cb) },
    () => matchMedia('(prefers-reduced-motion: reduce)').matches,
    () => false,
  )
}

/** The year in review: full-screen slides that play by themselves. Tap right or left to move, hold to pause. */
export function WrappedShow({ data, preview }: { data: WrappedData; preview: boolean }) {
  const router = useRouter()
  const still = useReducedMotion()
  const slides = buildSlides(data)
  const [at, setAt] = useState(0)
  const [paused, setPaused] = useState(false)
  const [held, setHeld] = useState(false)
  const downAt = useRef(0)
  const last = at === slides.length - 1
  const go = useCallback((d: number) => setAt((i) => Math.min(slides.length - 1, Math.max(0, i + d))), [slides.length])
  const close = useCallback(() => router.push(preview ? '/admin' : '/'), [router, preview])

  useEffect(() => {
    const overflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close()
      if (e.key === 'ArrowRight') go(1)
      if (e.key === 'ArrowLeft') go(-1)
    }
    window.addEventListener('keydown', onKey)
    return () => { document.body.style.overflow = overflow; window.removeEventListener('keydown', onKey) }
  }, [close, go])

  // Load the next slide's posters early so they don't pop in
  useEffect(() => { for (const m of data.movies) if (m.poster) new Image().src = posterUrl(m.poster, 'w342')! }, [data.movies])

  const slide = slides[at]
  const dark = slide.bg === INK
  const stopped = paused || held
  const hold = {
    onPointerDown: () => { downAt.current = Date.now(); setHeld(true) },
    onPointerUp: () => setHeld(false),
    onPointerCancel: () => setHeld(false),
    onPointerLeave: () => setHeld(false),
  }
  // A long press is a pause, not a tap
  const tap = (d: number) => (e: React.MouseEvent) => { if (e.detail === 0 || Date.now() - downAt.current < 350) go(d) }

  return (
    <div role="dialog" aria-modal="true" aria-label={`${data.year} Wrapped`} className="fixed inset-0 z-50 overflow-hidden transition-colors duration-500 select-none" style={{ background: slide.bg, color: dark ? '#EDE8DF' : INK, WebkitTouchCallout: 'none' }}>
      <div className="mx-auto flex h-full max-w-md flex-col px-6 pt-[calc(12px+env(safe-area-inset-top))] pb-[calc(20px+env(safe-area-inset-bottom))]">
        <div className="flex gap-1" role="progressbar" aria-label="Slide" aria-valuemin={1} aria-valuemax={slides.length} aria-valuenow={at + 1}>
          {slides.map((s, i) => (
            <div key={s.key} className="h-[3px] flex-1 overflow-hidden rounded-full bg-current/25">
              {i < at || (i === at && (still || last)) ? <div className="h-full bg-current" /> : i === at ? (
                <div key={at} className="h-full origin-left bg-current" style={{ animation: `wrapped-bar ${s.ms}ms linear forwards`, animationPlayState: stopped ? 'paused' : 'running' }} onAnimationEnd={() => go(1)} />
              ) : null}
            </div>
          ))}
        </div>
        <div className="relative z-20 mt-1 flex h-11 items-center justify-between">
          <span className="text-[13px] font-semibold">{data.year} Wrapped{preview && ' · Preview'}</span>
          <div className="-mr-2.5 flex">
            {!still && !last && (
              <button onClick={() => setPaused((p) => !p)} aria-label={paused ? 'Play' : 'Pause'} className="flex h-11 w-11 items-center justify-center">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d={paused ? 'M8 5v14l11-7z' : 'M7 5h4v14H7zM13 5h4v14h-4z'} /></svg>
              </button>
            )}
            <button onClick={close} aria-label="Close" className="flex h-11 w-11 items-center justify-center">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
            </button>
          </div>
        </div>
        <div key={slide.key} aria-live="polite" aria-label={slide.label} className={`flex min-h-0 flex-1 flex-col justify-center ${stopped ? 'wrapped-hold' : ''}`}>{slide.node}</div>
        {last && (
          <div className="rise relative z-20 flex gap-2.5" style={{ animationDelay: '5200ms' }}>
            <button onClick={() => setAt(0)} className="min-h-12 flex-1 rounded-2xl border border-current/40 font-semibold">Watch again</button>
            <button onClick={close} className="min-h-12 flex-1 rounded-2xl bg-ink font-bold text-bg">Done</button>
          </div>
        )}
      </div>
      <button aria-label="Previous" disabled={at === 0} onClick={tap(-1)} {...hold} className="absolute inset-y-0 left-0 z-10 w-[30%] touch-manipulation outline-offset-[-6px]" />
      <button aria-label="Next" disabled={last} onClick={tap(1)} {...hold} className="absolute inset-y-0 right-0 z-10 w-[70%] touch-manipulation outline-offset-[-6px]" />
    </div>
  )
}

/* ── Building blocks ─────────────────────────────────────────────────────── */

const H = ({ children }: { children: ReactNode }) => <h2 className="rise font-display text-[clamp(28px,8.6vw,38px)] leading-[1.04] font-extrabold tracking-tight text-balance">{children}</h2>
const Note = ({ children, i = 3 }: { children: ReactNode; i?: number }) => <p className="rise text-[16px] leading-relaxed font-medium text-pretty" style={delay(i)}>{children}</p>

function Art({ m, className = '', bare = false }: { m: WMovie; className?: string; bare?: boolean }) {
  return m.poster ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={posterUrl(m.poster, 'w342')!} alt="" draggable={false} className={`aspect-[2/3] object-cover ${className}`} />
  ) : (
    <div className={`flex aspect-[2/3] items-end p-1.5 text-left font-display text-[11px] leading-tight font-extrabold text-ink ${className}`} style={{ background: tileColor(m.title) }}>{!bare && m.title}</div>
  )
}

/** Counts up to a number. The final value is always what's announced to screen readers. */
function Count({ to, format = big }: { to: number; format?: (n: number) => string }) {
  const still = useReducedMotion()
  const [n, setN] = useState(0)
  useEffect(() => {
    if (still) return
    const t0 = performance.now()
    let id = requestAnimationFrame(function tick() {
      const k = Math.min(1, (performance.now() - t0) / 1600)
      setN(to * (1 - Math.pow(1 - k, 3)))
      if (k < 1) id = requestAnimationFrame(tick)
    })
    return () => cancelAnimationFrame(id)
  }, [to, still])
  return <><span className="sr-only">{format(to)}</span><span aria-hidden="true" className="tabular-nums">{format(still ? to : n)}</span></>
}

function Bars({ rows }: { rows: { label: string; value: number }[] }) {
  const max = Math.max(...rows.map((r) => r.value))
  return (
    <ul className="flex flex-col gap-2.5">
      {rows.map((r, i) => (
        <li key={r.label} className="rise flex items-center gap-3" style={delay(i)}>
          <span className="w-[92px] flex-none text-[15px] font-semibold">{r.label}</span>
          <span className="h-8 flex-1"><span className="block h-full origin-left rounded-md" style={{ width: `${(r.value / max) * 100}%`, background: INK, animation: 'wrapped-bar .7s cubic-bezier(.2,.8,.2,1) both', ...delay(i, 140, 400) }} /></span>
          <span className="w-6 text-right font-display text-[20px] font-extrabold">{r.value}</span>
        </li>
      ))}
    </ul>
  )
}

function People({ rows }: { rows: WrappedData['directors'] }) {
  return (
    <ol className="flex flex-col gap-4">
      {rows.map((p, i) => (
        <li key={p.name} className="rise" style={delay(i, 220)}>
          <div className="flex items-baseline justify-between gap-3">
            <span className="font-display text-[24px] leading-tight font-extrabold tracking-tight">{p.name}</span>
            <span className="flex-none text-[14px] font-semibold">{p.count} movies</span>
          </div>
          <div className="text-[14px] leading-snug">{p.titles.join(', ')}</div>
        </li>
      ))}
    </ol>
  )
}

/* ── The slides, in order. Any slide without enough data is left out. ─────── */

function buildSlides(d: WrappedData): Slide[] {
  const s: Slide[] = []
  // Each slide takes the colour of a movie from the year, never the same one twice in a row
  const palette = [...new Set(d.movies.map((m) => vivid(m.accent)))]
  let k = 0
  const next = () => {
    let c = palette[k++ % palette.length]
    if (c === s[s.length - 1]?.bg && palette.length > 1) c = palette[k++ % palette.length]
    return c
  }
  const add = (key: string, label: string, node: ReactNode, ms = 7000, bg?: string) => s.push({ key, label, ms, node, bg: bg && bg !== s[s.length - 1]?.bg ? bg : next() })

  add('intro', `${d.year} Wrapped`, (
    <div className="flex flex-col gap-6">
      <div className="-mx-6 grid grid-cols-6 gap-1.5 px-3">
        {d.movies.slice(0, 24).map((m, i) => <div key={m.title} className="pop-card" style={delay(i, 55, 100)}><Art m={m} className="w-full rounded-[4px]" /></div>)}
      </div>
      <div className="rise" style={{ animationDelay: '1400ms' }}>
        <div className="font-display text-[clamp(44px,14vw,60px)] leading-[0.95] font-extrabold tracking-tight">{d.year}<br />Wrapped</div>
        <p className="mt-3 text-[16px] font-medium">{d.movies.length} movies. Three founders. Plenty of opinions.</p>
      </div>
    </div>
  ), 6500, INK)

  if (d.minutes) add('minutes', 'Minutes watched', (
    <div className="flex flex-col gap-5">
      <H>This year&apos;s movies ran for</H>
      <div>
        <div className="font-display text-[clamp(76px,25vw,104px)] leading-none font-extrabold tracking-tighter"><Count to={d.minutes} /></div>
        <div className="font-display text-[26px] font-extrabold tracking-tight">minutes</div>
      </div>
      <Note>That&apos;s <b>{Math.round(d.minutes / 60)} hours</b>, or {one(d.minutes / 1440)} days straight.</Note>
      <Note i={8}>Press play at midnight on New Year&apos;s Day and you&apos;d finish on {d.marathonEnds}. No bathroom breaks.</Note>
    </div>
  ), 9000)

  if (d.longest && d.shortest && d.longest.title !== d.shortest.title) add('length', 'Longest and shortest', (
    <div className="flex flex-col gap-6">
      <H>The long and the short of it</H>
      <div className="flex items-end gap-4">
        {[d.longest, d.shortest].map((m, i) => (
          <div key={m.title} className={`rise flex flex-col gap-2 ${i ? 'flex-1' : 'flex-[1.5]'}`} style={delay(i, 600)}>
            <Art m={m} className="w-full rounded-xl" />
            <div className="font-display text-[26px] leading-none font-extrabold tracking-tight">{Math.floor(m.minutes / 60)}h {m.minutes % 60}m</div>
            <div className="text-[14px] leading-tight font-semibold">{m.title}</div>
          </div>
        ))}
      </div>
    </div>
  ), 7000, vivid(d.longest.accent))

  if (d.oldest && d.newest && d.decades.length > 1) add('decades', 'Decades', (
    <div className="flex flex-col gap-6">
      <H>We covered {Number(d.newest.year) - Number(d.oldest.year)} years of movies</H>
      <Bars rows={d.decades.map((x) => ({ label: x.label, value: x.count }))} />
      <Note i={9}>From <b>{d.oldest.title}</b> ({d.oldest.year}) to <b>{d.newest.title}</b> ({d.newest.year}).</Note>
    </div>
  ), 8000)

  if (d.genres.length > 1) add('genres', 'Top genres', (
    <div className="flex flex-col gap-7">
      <H>We couldn&apos;t get enough {d.genres[0].name.toLowerCase()}</H>
      <Bars rows={d.genres.map((g) => ({ label: g.name, value: g.count }))} />
      <Note i={7}>Most movies count for more than one genre.</Note>
    </div>
  ), 7500)

  if (d.directors.length) add('directors', 'Top directors', (
    <div className="flex flex-col gap-7">
      <H>{d.directors.length === 1 ? 'One director made the list twice' : 'The directors we kept coming back to'}</H>
      <People rows={d.directors} />
    </div>
  ), 7500)

  if (d.actors.length) add('actors', 'Top actors', (
    <div className="flex flex-col gap-6">
      <H>Didn&apos;t we just see them?</H>
      <People rows={d.actors} />
    </div>
  ), 8500)

  if (d.top.length >= 3) add('top', 'Highest rated', (
    <div className="flex flex-col gap-5">
      <H>The club&apos;s best of {d.year}</H>
      <ol className="flex flex-col gap-2.5">
        {d.top.map((m, i) => (
          <li key={m.title} className="rise flex items-center gap-3.5" style={delay(d.top.length - 1 - i, 650, 300)}>
            <span className="w-5 font-display text-[22px] font-extrabold">{i + 1}</span>
            <Art bare m={m} className={`flex-none rounded-md ${i ? 'w-11' : 'w-[76px]'}`} />
            <span className={`min-w-0 flex-1 leading-tight font-semibold ${i ? 'text-[15px]' : 'font-display text-[21px] font-extrabold tracking-tight'}`}>{m.title}</span>
            <span className={`font-display font-extrabold tracking-tight ${i ? 'text-[22px]' : 'text-[32px]'}`}>{one(m.score!)}</span>
          </li>
        ))}
      </ol>
    </div>
  ), 9500, vivid(d.top[0].accent))

  if (d.bottom) add('bottom', 'Lowest rated', (
    <div className="flex flex-col gap-6">
      <H>And then there was this one</H>
      <div className="rise flex items-end gap-5" style={delay(4)}>
        <Art m={d.bottom} className="w-[46%] rounded-xl" />
        <div className="font-display text-[clamp(56px,18vw,76px)] leading-none font-extrabold tracking-tighter">{one(d.bottom.score!)}</div>
      </div>
      <Note i={9}><b>{d.bottom.title}</b> came last. Thanks, {d.bottom.picker}.</Note>
    </div>
  ), 7000, vivid(d.bottom.accent))

  if (d.awards.length) add('awards', 'Category awards', (
    <div className="flex flex-col gap-4">
      <H>The Movie Club awards</H>
      <ul className="flex flex-col">
        {d.awards.map((a, i) => (
          <li key={a.label} className="rise flex items-center gap-3 border-b border-current/20 py-[clamp(4px,1vh,8px)]" style={delay(i, 280)}>
            <div className="min-w-0 flex-1">
              <div className="text-[12px] font-medium">{a.label}</div>
              <div className="truncate text-[16px] leading-tight font-bold">{a.title}</div>
            </div>
            <span className="font-display text-[21px] font-extrabold">{one(a.score)}</span>
          </li>
        ))}
      </ul>
    </div>
  ), 11000)

  if (d.split && d.split.gap > 0) add('split', 'Biggest disagreement', (
    <div className="flex flex-col gap-6">
      <H>Nothing split us like {d.split.movie.title}</H>
      <div className="flex items-center gap-5">
        <Art m={d.split.movie} className="rise w-[40%] flex-none rounded-xl" />
        <ul className="flex flex-1 flex-col gap-3">
          {d.split.scores.map((x, i) => (
            <li key={x.name} className="rise flex items-baseline justify-between" style={delay(i, 500, 500)}>
              <span className="text-[17px] font-semibold">{x.name}</span><span className="font-display text-[34px] leading-none font-extrabold tracking-tight">{one(x.score)}</span>
            </li>
          ))}
        </ul>
      </div>
      <Note i={13}>A {one(d.split.gap)}-point gap.{d.agreed && <> We agreed most on <b>{d.agreed.title}</b>, just {one(d.agreed.gap)} apart.</>}</Note>
    </div>
  ), 9000, vivid(d.split.movie.accent))

  if (d.critics.length > 1) add('critics', 'Toughest critic', (
    <div className="flex flex-col gap-6">
      <H>{d.critics[0].name} was the hardest to impress</H>
      <ul className="flex flex-col gap-4">
        {d.critics.map((c, i) => (
          <li key={c.name} className="rise flex flex-col gap-1.5" style={delay(i, 450)}>
            <div className="flex items-baseline justify-between"><span className="text-[17px] font-semibold">{c.name}</span><span className="font-display text-[30px] leading-none font-extrabold tracking-tight">{one(c.avg)}</span></div>
            <span className="block h-3 overflow-hidden rounded-full bg-current/20"><span className="block h-full origin-left rounded-full" style={{ width: `${c.avg}%`, background: INK, animation: 'wrapped-bar .8s cubic-bezier(.2,.8,.2,1) both', ...delay(i, 450, 400) }} /></span>
            <span className="text-[13px]">average across {c.count} movie{c.count === 1 ? '' : 's'} scored</span>
          </li>
        ))}
      </ul>
    </div>
  ), 8000)

  if (d.twins) add('twins', 'Taste twins', (
    <div className="flex flex-col gap-5">
      <H>Taste twins</H>
      <div className="font-display text-[clamp(44px,14vw,60px)] leading-[0.98] font-extrabold tracking-tight">
        <div className="rise" style={delay(3)}>{d.twins.a.name}</div><div className="rise" style={delay(6)}>&amp; {d.twins.b.name}</div>
      </div>
      <Note i={10}>On the {d.twins.shared} movies they both scored, they were only {one(d.twins.gap)} points apart on average.</Note>
    </div>
  ), 7000)

  if (d.you) {
    const y = d.you
    add('you', 'Your year', (
      <div className="flex flex-col gap-5">
        <H>{y.name}, here&apos;s your year</H>
        <div className="rise flex items-center gap-4" style={delay(2)}>
          <Art m={y.best} className="w-[30%] flex-none rounded-lg" />
          <div><div className="text-[13px] font-medium">Your favourite</div><div className="font-display text-[23px] leading-tight font-extrabold tracking-tight">{y.best.title}</div><div className="text-[15px] font-semibold">You gave it {one(y.bestScore)}</div></div>
        </div>
        <ul className="flex flex-col gap-2.5 text-[16px] leading-snug">
          <li className="rise" style={delay(6)}>You scored <b>{y.count} movie{y.count === 1 ? '' : 's'}</b>, about {y.hours} hours of watching.</li>
          <li className="rise" style={delay(9)}>You were most generous with <b>{y.category}</b>.</li>
          {y.count > 1 && <li className="rise" style={delay(12)}>Your lowest: <b>{y.worst}</b>, {one(y.worstScore)}.</li>}
          {y.hotTake && <li className="rise" style={delay(15)}>Your hottest take: <b>{y.hotTake.title}</b>. You said {one(y.hotTake.mine)}, the others said {one(y.hotTake.others)}.</li>}
        </ul>
      </div>
    ), 11000)
  }

  if (d.ranking.length) {
    add('drumroll', 'One last thing', <div className="flex flex-col gap-4"><H>One last thing.</H><Note i={9}>Whose picks were the best this year?</Note></div>, 4500)
    add('finale', 'Whose picks scored best', <Finale d={d} />, 0, INK)
  }
  return s
}

/** Third, second, then first: ranked by the average club score of each founder's picks. */
function Finale({ d }: { d: WrappedData }) {
  const n = d.ranking.length
  const place = (i: number) => 1 + d.ranking.filter((r) => Number(one(r.avg)) > Number(one(d.ranking[i].avg))).length
  return (
    <div className="flex flex-col gap-6">
      <div className="rise">
        <h2 className="font-display text-[30px] leading-[1.05] font-extrabold tracking-tight">Best picks of {d.year}</h2>
        <p className="mt-1.5 text-[14px] text-muted">Average club score of the movies each of us picked</p>
      </div>
      <ol className="flex flex-col gap-5">
        {d.ranking.map((r, i) => {
          const first = place(i) === 1
          return (
            <li key={r.name} className="pop-card flex items-center gap-4" style={{ animationDelay: `${900 + (n - 1 - i) * 1500}ms` }}>
              <span className={`w-9 flex-none font-display font-extrabold ${first ? 'text-[48px]' : 'text-[30px] text-muted'}`}>{place(i)}</span>
              <div className="min-w-0 flex-1">
                <div className={`font-display leading-none font-extrabold tracking-tight ${first ? 'text-[clamp(48px,16vw,64px)]' : 'text-[32px]'}`} style={{ color: r.color }}>{r.name}</div>
                <div className="mt-1.5 text-[13px] leading-snug text-soft">Best pick: {r.best}, {one(r.bestScore)}</div>
              </div>
              <span className={`flex-none font-display font-extrabold tracking-tight ${first ? 'text-[40px]' : 'text-[26px]'}`}>{one(r.avg)}</span>
            </li>
          )
        })}
      </ol>
    </div>
  )
}
