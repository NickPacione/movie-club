'use client'

import { useEffect, useRef, useState } from 'react'
import type { MovieInfo as Info, Provider } from '@/lib/tmdb'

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

/**
 * Wraps the Now Showing poster: tapping it slides up a spoiler-light "About this movie" sheet
 * over the current page (synopsis, director and cast, rating, where to watch in Canada, Wikipedia).
 */
export function MovieInfoTrigger({ basics, info, children }: { basics: Basics; info: Info | null; children: React.ReactNode }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        aria-label={`About ${basics.title}`}
        className="group relative block w-full text-left"
      >
        {children}
        <span className="absolute top-3 right-3 flex items-center gap-1.5 rounded-full bg-black/45 px-2.5 py-1 text-[12px] font-semibold text-ink backdrop-blur-sm">
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true"><circle cx="12" cy="12" r="9" /><path d="M12 11v6M12 7.5v.01" /></svg>
          About
        </span>
      </button>
      {open && <MovieInfoSheet basics={basics} info={info} onClose={() => setOpen(false)} />}
    </>
  )
}

function MovieInfoSheet({ basics: b, info, onClose }: { basics: Basics; info: Info | null; onClose: () => void }) {
  const closeRef = useRef<HTMLButtonElement | null>(null)

  useEffect(() => {
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    closeRef.current?.focus()
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    return () => { document.body.style.overflow = prev; window.removeEventListener('keydown', onKey) }
  }, [onClose])

  const wiki = info?.wikipedia_url ?? b.wikipedia
  const watchRows: [string, Provider[]][] = info
    ? ([['Stream', info.watch.stream], ['Rent', info.watch.rent], ['Buy', info.watch.buy]] as [string, Provider[]][]).filter(([, l]) => l.length)
    : []

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center md:items-center" style={{ '--movie': b.accent } as React.CSSProperties}>
      <button aria-label="Close" tabIndex={-1} onClick={onClose} className="absolute inset-0 bg-black/65" />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="movie-info-title"
        className="rise relative flex max-h-[88dvh] w-full flex-col overflow-hidden rounded-t-3xl bg-surface md:max-w-lg md:rounded-3xl"
      >
        <div className="flex-none px-5 pt-3 md:hidden" aria-hidden="true"><div className="mx-auto h-1 w-10 rounded-full bg-[#3A3835]" /></div>
        <button ref={closeRef} onClick={onClose} aria-label="Close" className="absolute top-3 right-3 z-10 flex h-11 w-11 items-center justify-center rounded-full bg-surface-2">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
        </button>

        <div className="overflow-y-auto overscroll-contain px-5 pt-4 pb-[calc(24px+env(safe-area-inset-bottom))]">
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
              <div className="text-[13px] font-semibold text-accent">{b.picker}&apos;s pick · {b.window}</div>
            </div>
          </div>

          {info?.tagline && <p className="mt-5 text-[15px] italic text-soft">&ldquo;{info.tagline}&rdquo;</p>}

          <section className="mt-4 flex flex-col gap-1.5">
            <h3 className="label">What it&apos;s about</h3>
            <p className="text-[15px] leading-relaxed text-ink">
              {info?.overview ?? 'No summary yet. Fetch posters and details from TMDB on the Admin page.'}
            </p>
          </section>

          {(info?.director || info?.cast.length) && (
            <section className="mt-5 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-[14px]">
              {info.director && (<><div className="text-muted">Director</div><div>{info.director}</div></>)}
              {info.cast.length > 0 && (<><div className="text-muted">Starring</div><div>{info.cast.join(', ')}</div></>)}
            </section>
          )}

          {watchRows.length > 0 && (
            <section className="mt-5 flex flex-col gap-2.5">
              <h3 className="label">Where to watch in Canada</h3>
              {watchRows.map(([label, list]) => (
                <div key={label} className="flex items-center gap-3">
                  <div className="w-12 flex-none text-[13px] text-muted">{label}</div>
                  <ul className="flex flex-wrap gap-2">
                    {list.map((p) => (
                      <li key={p.name} className="flex items-center gap-1.5 rounded-full bg-surface-2 py-1 pr-2.5 pl-1 text-[12px] font-medium">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        {p.logo ? <img src={p.logo} alt="" className="h-5 w-5 rounded-md" /> : <span className="h-5 w-1" />}
                        {p.name}
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
              {info?.watch.link && (
                <a href={info.watch.link} target="_blank" rel="noreferrer" className="flex min-h-11 items-center text-[13px] font-semibold text-soft">All options and prices ↗</a>
              )}
            </section>
          )}

          {wiki && (
            <a href={wiki} target="_blank" rel="noreferrer" className="mt-4 flex min-h-12 items-center justify-between rounded-2xl bg-surface-2 px-4">
              <span>
                <span className="block text-[15px] font-semibold">Wikipedia</span>
                <span className="block text-[12px] text-muted">Heads up: the Plot section has spoilers</span>
              </span>
              <span aria-hidden="true" className="text-soft">↗</span>
            </a>
          )}
        </div>
      </div>
    </div>
  )
}
