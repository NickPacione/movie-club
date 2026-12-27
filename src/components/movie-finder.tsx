'use client'

import { useEffect, useRef, useState, useTransition } from 'react'
import { addPick, addPickByTitle, lookupInfo } from '@/app/actions'
import { DECADES, GENRES, LENGTHS, SORTS, type FoundMovie, type LengthKey, type SortKey } from '@/lib/movie-filters'
import type { Person } from '@/lib/movie-search'
import type { MovieInfo } from '@/lib/tmdb'
import { posterUrl, tileColor } from '@/lib/poster'
import { MovieInfoSheet } from './movie-info'

const fmt = (iso: string) => new Date(iso + 'T12:00:00Z').toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' })
const field = 'min-h-11 w-full rounded-xl border border-[#3A3835] bg-[#171614] px-3 text-[15px] font-normal text-ink placeholder:text-[#8A857C]'

type Picked = { id: number; name: string }
type Form = { genre: string; length: LengthKey | ''; decade: string; director: Picked | null; actor: Picked | null; sort: SortKey }
const BLANK: Form = { genre: '', length: '', decade: '', director: null, actor: null, sort: 'known' }

/** Search by title, filter, or both. The + on each movie adds it to the year you're working on. */
export function MovieFinder({ year, mine, full, locked }: { year: number; mine: Record<number, number>; full: boolean; locked: boolean }) {
  const [q, setQ] = useState('')
  const [f, setF] = useState<Form>(BLANK)
  const [showFilters, setShowFilters] = useState(false)
  const [hideWatched, setHideWatched] = useState(true)
  const [movies, setMovies] = useState<FoundMovie[]>([])
  const [more, setMore] = useState(false)
  const [page, setPage] = useState(1)
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading')
  const [problem, setProblem] = useState('')
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null)
  const [adding, setAdding] = useState<number | null>(null)
  const [about, setAbout] = useState<FoundMovie | null>(null)
  const [info, setInfo] = useState<{ id: number; info: MovieInfo | null } | null>(null)
  const [pending, start] = useTransition()
  const abort = useRef<AbortController | null>(null)

  const query = new URLSearchParams(
    Object.entries({
      q: q.trim(), genre: f.genre, length: f.length, decade: f.decade,
      director: f.director ? String(f.director.id) : '', actor: f.actor ? String(f.actor.id) : '', sort: f.sort,
    }).filter(([, v]) => v),
  ).toString()

  async function load(qs: string, p: number) {
    abort.current?.abort()
    const ctl = (abort.current = new AbortController())
    setState('loading')
    try {
      const res = await fetch(`/api/movies/search?${qs}&page=${p}`, { signal: ctl.signal })
      const data = (await res.json()) as { movies?: FoundMovie[]; more?: boolean; error?: string }
      if (!res.ok || !data.movies) throw new Error(data.error || 'Movie search failed.')
      const found = data.movies
      setMovies((old) => (p === 1 ? found : [...old, ...found.filter((m) => !old.some((o) => o.id === m.id))]))
      setMore(!!data.more)
      setPage(p)
      setState('ready')
    } catch (e) {
      if (ctl.signal.aborted) return
      setProblem(e instanceof Error && e.message !== 'Failed to fetch' ? e.message : 'No connection. Try again.')
      setState('error')
    }
  }

  // Search a moment after you stop typing or change a filter
  useEffect(() => {
    const t = setTimeout(() => void load(query, 1), 300)
    return () => clearTimeout(t)
  }, [query])
  useEffect(() => () => abort.current?.abort(), [])

  function add(m: FoundMovie) {
    setNotice(null)
    setAdding(m.id)
    start(async () => {
      const r = await addPick(year, m.id).catch(() => ({ ok: false as const, error: 'No connection. Try again.' }))
      setNotice(r.ok ? { ok: true, text: `${m.title} is in your ${year} picks.` } : { ok: false, text: r.error })
      setAdding(null)
    })
  }

  function openAbout(m: FoundMovie) {
    setAbout(m)
    if (info?.id !== m.id) void lookupInfo(m.id).then((i) => setInfo({ id: m.id, info: i })).catch(() => setInfo({ id: m.id, info: null }))
  }

  const active = [f.genre, f.length, f.decade, f.director, f.actor].filter(Boolean).length
  const shown = hideWatched ? movies.filter((m) => !m.clubState) : movies
  const hidden = movies.length - shown.length
  const cannotAdd = locked ? `Your ${year} picks are locked in. Unlock them from My list to add more.` : full ? `Your ${year} list is full. Remove a movie from My list to swap one in.` : null

  return (
    <div className="flex flex-col gap-3">
      <div className="flex gap-2">
        <div className="relative flex-1">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true" className="absolute top-[15px] left-3.5 text-muted"><circle cx="11" cy="11" r="7" /><path d="M20 20l-3.5-3.5" /></svg>
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by title" aria-label="Search by title" autoComplete="off" className="min-h-12 w-full rounded-2xl bg-surface pr-3 pl-10 text-base placeholder:text-muted" />
        </div>
        <button type="button" onClick={() => setShowFilters((s) => !s)} aria-expanded={showFilters} className={`min-h-12 flex-none rounded-2xl px-4 text-sm font-semibold ${active ? 'bg-ink text-bg' : 'bg-surface'}`}>
          Filters{active ? ` · ${active}` : ''}
        </button>
      </div>

      {showFilters && (
        <div className="grid grid-cols-2 gap-x-2.5 gap-y-3 rounded-2xl bg-surface p-4">
          <Select label="Genre" value={f.genre} onChange={(v) => setF({ ...f, genre: v })} options={GENRES.map(([id, n]) => [String(id), n])} any="Any genre" />
          <Select label="Length" value={f.length} onChange={(v) => setF({ ...f, length: v as LengthKey | '' })} options={Object.entries(LENGTHS).map(([k, v]) => [k, v.label])} any="Any length" />
          <PersonField role="director" label="Director" value={f.director} onChange={(director) => setF((o) => ({ ...o, director }))} />
          <PersonField role="actor" label="Main actor" value={f.actor} onChange={(actor) => setF((o) => ({ ...o, actor }))} />
          <Select label="Decade" value={f.decade} onChange={(v) => setF({ ...f, decade: v })} options={DECADES.map((d) => [String(d), `${d}s`])} any="Any decade" />
          <Select label="Sort by" value={f.sort} onChange={(v) => setF({ ...f, sort: v as SortKey })} options={Object.entries(SORTS)} />
          <label className="col-span-2 flex min-h-11 items-center gap-3 text-sm">
            <input type="checkbox" checked={hideWatched} onChange={(e) => setHideWatched(e.target.checked)} className="h-5 w-5 accent-[#EDE8DF]" />
            Hide movies the club has already done
          </label>
          {active > 0 && <button type="button" onClick={() => setF({ ...BLANK, sort: f.sort })} className="col-span-2 min-h-11 text-sm font-semibold text-soft">Clear filters</button>}
        </div>
      )}

      {cannotAdd && <p className="rounded-xl bg-surface px-4 py-3 text-[13px] leading-snug text-soft">{cannotAdd}</p>}
      {notice && <p role={notice.ok ? 'status' : 'alert'} className={`sticky top-[calc(64px+env(safe-area-inset-top))] z-10 rounded-xl px-4 py-3 text-sm font-medium ${notice.ok ? 'bg-[#1F3326] text-good' : 'bg-[#2A1212] text-[#FFB4A8]'}`}>{notice.text}</p>}
      {state === 'error' && (
        <div role="alert" className="flex items-center justify-between gap-3 rounded-xl bg-[#2A1212] px-4 py-2 text-sm text-[#FFB4A8]">
          {problem}
          <button type="button" onClick={() => void load(query, 1)} className="min-h-11 flex-none font-semibold text-ink">Try again</button>
        </div>
      )}

      <ul className={`flex flex-col transition-opacity ${state === 'loading' && page === 1 ? 'opacity-50' : ''}`} aria-busy={state === 'loading'}>
        {shown.map((m) => {
          const inYear = mine[m.id]
          return (
            <li key={m.id} className="flex items-center gap-1 border-b border-line">
              <button type="button" onClick={() => openAbout(m)} aria-label={`About ${m.title}`} className="flex min-w-0 flex-1 items-center gap-3 py-2 text-left">
                {m.poster_path ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={posterUrl(m.poster_path, 'w185')!} alt="" loading="lazy" className="h-[72px] w-12 flex-none rounded-md object-cover" />
                ) : (
                  <div className="h-[72px] w-12 flex-none rounded-md" style={{ background: tileColor(m.title) }} />
                )}
                <span className="min-w-0 flex-1">
                  <span className="line-clamp-2 text-[15px] leading-tight font-semibold">{m.title}</span>
                  <span className="mt-0.5 block truncate text-xs text-muted">{[m.year, m.genre].filter(Boolean).join(' · ')}</span>
                  {m.clubState && <span className="block text-xs text-[#FF9A6B]">{m.clubState === 'watched' ? 'Already watched' : 'Already scheduled'} · {fmt(m.clubDate!)}</span>}
                </span>
              </button>
              {inYear ? (
                <span className="flex min-w-12 flex-none items-center justify-center gap-1 text-xs font-semibold text-good">
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7" /></svg>
                  {inYear}
                </span>
              ) : (
                <button type="button" onClick={() => add(m)} disabled={!!cannotAdd || pending} aria-label={`Add ${m.title} to ${year}`} className="flex h-12 w-12 flex-none items-center justify-center disabled:opacity-35">
                  <span className="flex h-9 w-9 items-center justify-center rounded-full bg-ink text-bg">
                    {adding === m.id ? <span className="h-4 w-4 animate-spin rounded-full border-2 border-bg border-t-transparent" /> : (
                      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>
                    )}
                  </span>
                </button>
              )}
            </li>
          )
        })}
      </ul>

      {state === 'loading' && movies.length === 0 && <p className="py-6 text-center text-sm text-muted">Searching…</p>}
      {state === 'ready' && shown.length === 0 && (
        <div className="flex flex-col items-center gap-2 py-6 text-center text-sm text-muted">
          <p>{hidden ? `Only movies the club has already done match (${hidden}).` : 'No movies match.'}</p>
          {hidden > 0 && <button type="button" onClick={() => setHideWatched(false)} className="min-h-11 font-semibold text-ink">Show them</button>}
        </div>
      )}
      {more && state !== 'error' && (
        <button type="button" disabled={state === 'loading'} onClick={() => void load(query, page + 1)} className="min-h-12 rounded-2xl bg-surface text-sm font-semibold">
          {state === 'loading' ? 'Loading…' : 'Show more'}
        </button>
      )}
      {state === 'ready' && q.trim().length > 1 && !active && !cannotAdd && (
        <button
          type="button"
          disabled={pending}
          onClick={() => start(async () => {
            const t = q.trim()
            const r = await addPickByTitle(year, t).catch(() => ({ ok: false as const, error: 'No connection. Try again.' }))
            setNotice(r.ok ? { ok: true, text: `${t} is in your ${year} picks.` } : { ok: false, text: r.error })
          })}
          className="min-h-11 text-[13px] font-semibold text-soft"
        >
          Can&apos;t find it? Add &ldquo;{q.trim()}&rdquo; by title
        </button>
      )}

      {about && (
        <MovieInfoSheet
          loading={info?.id !== about.id}
          info={info?.id === about.id ? info.info : null}
          onClose={() => setAbout(null)}
          basics={{
            title: about.title, poster: posterUrl(about.poster_path, 'w342'), tile: tileColor(about.title), accent: '#EDE8DF',
            meta: [about.year, info?.id === about.id && info.info?.runtime ? `${info.info.runtime} min` : '', about.genre].filter(Boolean).join(' · '),
            picker: '', window: '', wikipedia: null,
          }}
        />
      )}
    </div>
  )
}

function Select({ label, value, onChange, options, any }: { label: string; value: string; onChange: (v: string) => void; options: (readonly [string, string])[]; any?: string }) {
  return (
    <label className="flex min-w-0 flex-col gap-1.5 text-xs font-semibold text-muted">
      {label}
      <select value={value} onChange={(e) => onChange(e.target.value)} className={field}>
        {any && <option value="">{any}</option>}
        {options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
      </select>
    </label>
  )
}

/** Type a name, pick the person. */
function PersonField({ role, label, value, onChange }: { role: 'director' | 'actor'; label: string; value: Picked | null; onChange: (p: Picked | null) => void }) {
  const [text, setText] = useState('')
  const [people, setPeople] = useState<Person[] | null>(null)
  const latest = useRef('')

  useEffect(() => {
    const q = text.trim()
    latest.current = q
    if (q.length < 2) return
    const t = setTimeout(async () => {
      const r = await fetch(`/api/movies/people?role=${role}&q=${encodeURIComponent(q)}`).then((x) => x.json()).catch(() => null)
      if (latest.current === q) setPeople(r?.people ?? [])
    }, 300)
    return () => clearTimeout(t)
  }, [text, role])

  if (value) {
    return (
      <div className="flex min-w-0 flex-col gap-1.5 text-xs font-semibold text-muted">
        {label}
        <button type="button" onClick={() => { onChange(null); setText(''); setPeople(null) }} aria-label={`Remove ${label.toLowerCase()} ${value.name}`} className="flex min-h-11 items-center justify-between gap-2 rounded-xl bg-surface-2 px-3 text-left text-[15px] text-ink">
          <span className="truncate">{value.name}</span><span aria-hidden="true" className="text-muted">✕</span>
        </button>
      </div>
    )
  }
  const open = text.trim().length >= 2 && people !== null
  return (
    <div className={`flex min-w-0 flex-col gap-1.5 ${open ? 'col-span-2' : ''}`}>
      <label className="flex flex-col gap-1.5 text-xs font-semibold text-muted">
        {label}
        <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Any" autoComplete="off" className={field} />
      </label>
      {open && (
        <ul className="overflow-hidden rounded-xl border border-[#3A3835] bg-[#171614]">
          {people.length === 0 && <li className="px-3 py-3 text-sm text-muted">Nobody by that name</li>}
          {people.map((p) => (
            <li key={p.id} className="border-b border-line last:border-0">
              <button type="button" onClick={() => onChange({ id: p.id, name: p.name })} className="flex min-h-12 w-full flex-col justify-center px-3 py-1.5 text-left">
                <span className="text-sm font-semibold">{p.name}</span>
                {p.known && <span className="w-full truncate text-xs text-muted">{p.known}</span>}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
