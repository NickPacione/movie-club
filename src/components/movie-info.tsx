'use client'

import { useEffect, useRef, useState } from 'react'
import type { MovieInfo as Info } from '@/lib/tmdb'

type Basics = {
  title: string
  poster: string | null
  tile: string
  accent: string
  meta: string // "1940 · 97 min · Romantic"
  picker: string
  window: string // "Dec 1 – Dec 15"
  wikipedia: string | null
}

const cache = new Map<number, Promise<Info | null>>()

/** Loads a movie's About details in the background, once per visit. */
export function useMovieInfo(tmdbId: number | null) {
  const [got, setGot] = useState<{ id: number; info: Info | null } | null>(null)
  useEffect(() => {
    if (!tmdbId) return
    let live = true
    if (!cache.has(tmdbId)) {
      const p = fetch(`/api/movies/info?id=${tmdbId}`).then((r) => (r.ok ? (r.json() as Promise<Info>) : null)).catch(() => null)
      cache.set(tmdbId, p)
      void p.then((v) => { if (!v) cache.delete(tmdbId) }) // let a failed load be retried
    }
    void cache.get(tmdbId)!.then((info) => { if (live) setGot({ id: tmdbId, info }) })
    return () => { live = false }
  }, [tmdbId])
  const ready = got?.id === tmdbId
  return { info: ready ? got.info : null, loading: !!tmdbId && !ready }
}

/**
 * Wraps a movie's poster: tapping it opens a floating, spoiler-light "About this movie" card. Closes with ✕ or a tap outside.
 */
export function MovieInfoTrigger({ basics, tmdbId, children, className = 'w-full' }: { basics: Basics; tmdbId: number | null; children: React.ReactNode; className?: string }) {
  const [open, setOpen] = useState(false)
  const { info, loading } = useMovieInfo(tmdbId)
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        aria-label={`About ${basics.title}`}
        className={`group relative block text-left ${className}`}
      >
        {children}
        <span className="absolute top-3 right-3 flex items-center gap-1.5 rounded-full bg-black/45 px-2.5 py-1 text-[12px] font-semibold text-ink backdrop-blur-sm">
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true"><circle cx="12" cy="12" r="9" /><path d="M12 11v6M12 7.5v.01" /></svg>
          About
        </span>
      </button>
      {open && <MovieInfoSheet basics={basics} info={info} loading={loading} onClose={() => setOpen(false)} />}
    </>
  )
}

export function MovieInfoSheet({ basics: b, info, onClose, loading = false }: { basics: Basics; info: Info | null; onClose: () => void; loading?: boolean }) {
  const closeRef = useRef<HTMLButtonElement | null>(null)

  useEffect(() => {
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    closeRef.current?.focus()
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    return () => { document.body.style.overflow = prev; window.removeEventListener('keydown', onKey) }
  }, [onClose])

  const wiki = b.wikipedia ?? info?.wikipedia_url

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center px-4 pt-[calc(16px+env(safe-area-inset-top))] pb-[calc(16px+env(safe-area-inset-bottom))]"
      style={{ '--movie': b.accent } as React.CSSProperties}
    >
      <button aria-label="Close" tabIndex={-1} onClick={onClose} className="absolute inset-0 bg-black/65" />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="movie-info-title"
        className="pop-modal relative flex max-h-[min(80dvh,720px)] w-full max-w-lg flex-col overflow-hidden rounded-3xl bg-surface shadow-[0_24px_80px_rgba(0,0,0,0.6)]"
      >
        <button ref={closeRef} onClick={onClose} aria-label="Close" className="absolute top-3 right-3 z-10 flex h-11 w-11 items-center justify-center rounded-full bg-surface-2">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
        </button>

        <div className="overflow-y-auto overscroll-contain px-5 pt-5 pb-6">
          <div className="flex gap-4 pr-10">
            {b.poster ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={b.poster} alt={`${b.title} poster`} className="aspect-[2/3] w-[104px] flex-none rounded-xl object-cover shadow-[0_12px_32px_rgba(0,0,0,0.45)]" />
            ) : (
              <div className="aspect-[2/3] w-[104px] flex-none rounded-xl" style={{ background: b.tile }} />
            )}
            <div className="flex min-w-0 flex-col gap-1.5 pt-1">
              <h2 id="movie-info-title" className="font-display text-[26px] font-extrabold leading-[1.05] tracking-tight">{b.title}</h2>
              <div className="text-[13px] text-muted">
                {[b.meta, info?.certification].filter(Boolean).join(' · ')}
              </div>
              {b.picker && <div className="text-[13px] font-semibold text-accent">{b.picker}&apos;s pick · {b.window}</div>}
            </div>
          </div>

          {wiki && (
            <a href={wiki} target="_blank" rel="noreferrer" className="mt-5 flex min-h-12 items-center justify-between rounded-2xl bg-surface-2 px-4">
              <span>
                <span className="block text-[15px] font-semibold">Wikipedia</span>
                <span className="block text-[12px] text-muted">Heads up: the Plot section has spoilers</span>
              </span>
              <span aria-hidden="true" className="text-soft">↗</span>
            </a>
          )}
          {info?.tagline && <p className="mt-5 text-[15px] italic text-soft">&ldquo;{info.tagline}&rdquo;</p>}

          <section className="mt-4 flex flex-col gap-1.5">
            <h3 className="label">What it&apos;s about</h3>
            <p className="text-[15px] leading-relaxed text-ink">
              {info?.overview ?? (loading ? 'Loading…' : 'No summary available.')}
            </p>
          </section>

          {(info?.director || info?.cast.length) && (
            <section className="mt-5 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-[14px]">
              {info.director && (<><div className="text-muted">Director</div><div>{info.director}</div></>)}
              {info.cast.length > 0 && (<><div className="text-muted">Starring</div><div>{info.cast.join(', ')}</div></>)}
            </section>
          )}

        </div>
      </div>
    </div>
  )
}
