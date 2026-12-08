'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { posterUrl, tileColor } from '@/lib/poster'
import type { TimelineItem } from '@/lib/timeline'

const STEP_MS = 2600

/**
 * Full-screen slate reveal, in the spirit of the score reveal: curtains part, then each movie
 * pops up on its own card, one at a time, and it ends on the whole year at a glance.
 * Plays automatically; tap anywhere for the next one.
 */
export function SlateReveal({ year, items, onClose }: { year: number; items: TimelineItem[]; onClose: () => void }) {
  const [phase, setPhase] = useState<'intro' | 'cards' | 'done'>('intro')
  const [i, setI] = useState(0)
  const [paused, setPaused] = useState(false)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)

  const next = useCallback(() => {
    setI((k) => {
      if (k + 1 >= items.length) { setPhase('done'); return k }
      return k + 1
    })
  }, [items.length])

  // Auto-advance while playing
  useEffect(() => {
    if (phase !== 'cards' || paused) return
    timer.current = setTimeout(next, STEP_MS)
    return () => { if (timer.current) clearTimeout(timer.current) }
  }, [phase, i, paused, next])

  // Escape closes, arrow keys step
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
      if (phase === 'cards' && (e.key === 'ArrowRight' || e.key === ' ')) { e.preventDefault(); next() }
      if (phase === 'cards' && e.key === 'ArrowLeft') setI((k) => Math.max(0, k - 1))
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [phase, next, onClose])

  const t = items[i]
  const src = t ? posterUrl(t.posterPath, 'w500') : null

  return (
    <div role="dialog" aria-modal="true" aria-label={`The ${year} slate`} className="fixed inset-0 z-50 overflow-hidden bg-bg">
      {/* curtains part when the cards start */}
      <div aria-hidden="true" className="curtain pointer-events-none absolute inset-y-0 left-0 w-1/2 shadow-[inset_-20px_0_30px_rgba(0,0,0,0.5)] transition-transform duration-[1300ms] ease-[cubic-bezier(.7,0,.2,1)]" style={{ transform: phase === 'intro' ? 'translateX(0)' : 'translateX(-102%)' }} />
      <div aria-hidden="true" className="curtain pointer-events-none absolute inset-y-0 right-0 w-1/2 shadow-[inset_20px_0_30px_rgba(0,0,0,0.5)] transition-transform duration-[1300ms] ease-[cubic-bezier(.7,0,.2,1)]" style={{ transform: phase === 'intro' ? 'translateX(0)' : 'translateX(102%)' }} />
      {/* soft wash of the current movie's colour */}
      {phase === 'cards' && t && (
        <div aria-hidden="true" className="absolute inset-0 transition-[background] duration-700" style={{ background: `radial-gradient(120% 70% at 50% 35%, color-mix(in srgb, ${t.accent} 22%, transparent), transparent 70%)` }} />
      )}

      <div className="relative z-10 mx-auto flex h-full max-w-md flex-col px-6 pt-[calc(18px+env(safe-area-inset-top))] pb-[calc(24px+env(safe-area-inset-bottom))]">
        <div className="flex h-11 items-center justify-between">
          <div className="text-sm font-semibold text-muted">The {year} slate{phase === 'cards' && ` · ${i + 1} of ${items.length}`}</div>
          <button onClick={onClose} aria-label="Close" className="flex h-11 w-11 items-center justify-center rounded-full bg-surface">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
          </button>
        </div>

        {phase === 'cards' && (
          <div className="mt-2 flex gap-[3px]" aria-hidden="true">
            {items.map((x, k) => <div key={x.id} className="h-[3px] flex-1 rounded-full transition-colors" style={{ background: k <= i ? x.accent : '#2E2C29' }} />)}
          </div>
        )}

        {phase === 'cards' && t && (
          <button
            type="button"
            onClick={next}
            aria-label={`${t.title}, ${t.dateLabel}, ${t.picker}'s pick. Tap for the next movie.`}
            className="flex flex-1 flex-col items-center justify-center gap-5 text-center"
          >
            <div key={t.id} className="pop-card flex flex-col items-center gap-5" style={{ '--movie': t.accent } as React.CSSProperties}>
              <div className="text-[13px] font-semibold" style={{ color: t.accent }}>{t.dateLabel}</div>
              {src ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={src} alt="" className="aspect-[2/3] w-[min(62vw,240px)] rounded-xl object-cover shadow-[0_24px_60px_rgba(0,0,0,0.55)]" />
              ) : (
                <div className="flex aspect-[2/3] w-[min(62vw,240px)] items-end rounded-xl p-4 text-left font-display text-2xl font-extrabold leading-tight tracking-tight shadow-[0_24px_60px_rgba(0,0,0,0.55)]" style={{ background: tileColor(t.title) }}>{t.title}</div>
              )}
              <div className="flex flex-col items-center gap-1.5">
                <h2 className="font-display text-[32px] font-extrabold leading-[1.05] tracking-tight">{t.title}</h2>
                {t.meta && <div className="text-sm text-muted">{t.meta}</div>}
                <div className="mt-1 rounded-full px-3 py-1 text-[13px] font-semibold" style={{ color: t.pickerColor, background: 'rgba(255,255,255,0.06)' }}>{t.picker}&apos;s pick</div>
              </div>
            </div>
          </button>
        )}

        {phase === 'cards' && (
          <div className="flex items-center justify-between gap-3">
            <button onClick={() => setPaused((p) => !p)} className="min-h-11 rounded-full bg-surface px-4 text-[13px] font-semibold">{paused ? 'Play' : 'Pause'}</button>
            <span className="text-xs text-faint">Tap for next</span>
            <button onClick={() => setPhase('done')} className="min-h-11 rounded-full bg-surface px-4 text-[13px] font-semibold">Skip to the end</button>
          </div>
        )}

        {phase === 'done' && (
          <div className="flex flex-1 flex-col gap-5 overflow-y-auto pt-4">
            <div className="rise text-center">
              <div className="label">That&apos;s the year</div>
              <h2 className="font-display text-[32px] font-extrabold tracking-tight">{items.length} movies</h2>
            </div>
            <ol className="grid grid-cols-4 gap-2.5">
              {items.map((x, k) => (
                <li key={x.id} className="pop-card flex flex-col gap-1" style={{ animationDelay: `${k * 40}ms` }}>
                  {x.posterPath ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={posterUrl(x.posterPath, 'w185')!} alt="" className="aspect-[2/3] w-full rounded-md object-cover" />
                  ) : (
                    <div className="aspect-[2/3] w-full rounded-md" style={{ background: tileColor(x.title) }} />
                  )}
                  <div className="truncate text-[11px] font-semibold">{x.title}</div>
                  <div className="text-[10px] text-faint">{x.dateLabel} · <span style={{ color: x.pickerColor }}>{x.picker}</span></div>
                </li>
              ))}
            </ol>
            <div className="sticky bottom-0 flex gap-2.5 bg-bg pt-2">
              <button onClick={() => { setI(0); setPhase('cards'); setPaused(false) }} className="min-h-12 flex-1 rounded-2xl border border-[#3A3835] font-semibold">Watch again</button>
              <button onClick={onClose} className="min-h-12 flex-1 rounded-2xl bg-ink font-bold text-bg">See the schedule</button>
            </div>
          </div>
        )}

        {phase === 'intro' && (
          <div className="flex flex-1 items-center justify-center">
            <div className="rise flex flex-col items-center gap-4 rounded-3xl bg-bg/85 px-6 py-8 text-center backdrop-blur-sm">
              <div className="label">All picks are in</div>
              <div className="font-display text-[40px] font-extrabold leading-[1.02] tracking-tight">{items.length} movies.<br />One year.</div>
              <p className="max-w-[280px] text-sm leading-relaxed text-muted">Here&apos;s what the club is watching in {year}, one at a time.</p>
              <button onClick={() => setPhase('cards')} className="mt-2 min-h-[52px] rounded-full bg-ink px-8 font-bold text-bg">Reveal the slate</button>
            </div>
          </div>
        )}
      </div>

    </div>
  )
}
