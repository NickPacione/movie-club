'use client'

import Link from 'next/link'
import { useEffect, useRef, useState } from 'react'
import { markSlateSeen } from '@/app/actions'
import type { TimelineItem } from '@/lib/timeline'

/**
 * The year's schedule, grouped by month, with a clear status on every movie.
 * Opens scrolled to what's showing now. During reveal week it starts face-down and flips in one by one.
 */
export function SlateList({ year, items, intro }: { year: number; items: TimelineItem[]; intro: boolean }) {
  const [started, setStarted] = useState(!intro)
  const [n, setN] = useState(intro ? 0 : items.length)
  const iv = useRef<ReturnType<typeof setInterval> | null>(null)
  const nowRef = useRef<HTMLLIElement | null>(null)

  useEffect(() => {
    if (!intro) nowRef.current?.scrollIntoView({ block: 'center' })
    return () => { if (iv.current) clearInterval(iv.current) }
  }, [intro])

  function run() {
    if (iv.current) clearInterval(iv.current)
    window.scrollTo({ top: 0, behavior: 'smooth' })
    setStarted(true)
    setN(0)
    void markSlateSeen(year)
    let k = 0
    iv.current = setInterval(() => {
      k++
      setN(k)
      if (k >= items.length && iv.current) clearInterval(iv.current)
    }, 140)
  }

  // Group by month, keeping each item's position for the flip animation
  const months: { name: string; rows: { item: TimelineItem; index: number }[] }[] = []
  items.forEach((item, index) => {
    const last = months[months.length - 1]
    if (last?.name === item.monthName) last.rows.push({ item, index })
    else months.push({ name: item.monthName, rows: [{ item, index }] })
  })

  return (
    <div className="relative flex flex-col gap-5">
      {started && n >= items.length && items.length > 0 && (
        <button onClick={run} className="flex min-h-11 items-center gap-2 self-start rounded-full bg-surface px-4 text-[13px] font-semibold">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5v14l11-7z" /></svg>
          Watch the {year} reveal
        </button>
      )}
      {months.map((m) => (
        <section key={m.name} className="flex flex-col gap-2">
          <h2 className="label">{m.name}</h2>
          <ol className="flex flex-col gap-2">
            {m.rows.map(({ item: t, index }) => {
              const on = index < n
              const now = t.state === 'now'
              return (
                <li key={t.id} ref={now ? nowRef : undefined} className="relative min-h-[64px] scroll-mt-24" style={{ '--movie': t.accent } as React.CSSProperties}>
                  <div aria-hidden="true" className="card-back absolute inset-0 rounded-2xl transition-opacity duration-300" style={{ opacity: on ? 0 : 1 }} />
                  <Link
                    href={`/movies/${t.id}`}
                    tabIndex={on ? 0 : -1}
                    aria-hidden={!on}
                    className={`relative flex min-h-[64px] items-center gap-3.5 rounded-2xl px-3.5 py-2.5 transition-all duration-500 ${now ? 'bg-surface ring-2 ring-accent' : t.state === 'past' ? 'bg-[#191816]' : 'bg-surface'}`}
                    style={{ opacity: on ? 1 : 0, transform: on ? 'none' : 'scale(0.94) translateY(8px)' }}
                  >
                    <div className="w-9 flex-none text-center">
                      <div className={`font-display text-[22px] font-extrabold leading-none tracking-tight ${t.state === 'past' ? 'text-muted' : ''}`}>{t.day}</div>
                      <div className="text-[10px] font-semibold text-faint">{t.month}</div>
                    </div>
                    <div className="h-9 w-[3px] flex-none rounded" style={{ background: t.pickerColor }} />
                    <div className="min-w-0 flex-1">
                      <div className={`truncate text-[15px] font-semibold ${t.state === 'past' ? 'text-soft' : ''}`}>{t.title}</div>
                      <div className="flex flex-wrap items-center gap-x-2 text-xs">
                        <span style={{ color: t.pickerColor }} className="font-semibold">{t.picker}</span>
                        {now && <span className="font-semibold text-accent">Now showing · {t.status}</span>}
                        {t.isNext && <span className="text-soft">{t.status}</span>}
                        {t.state === 'past' && !t.score && <span className="text-muted">{t.status}</span>}
                        {t.missingMine && !now && <span className="text-[#E8A88F]">Needs your score</span>}
                      </div>
                      {now && (
                        <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-surface-2" aria-hidden="true">
                          <div className="h-full bg-accent" style={{ width: `${t.progress * 100}%` }} />
                        </div>
                      )}
                    </div>
                    {t.score && <div className="font-display text-[20px] font-extrabold tracking-tight text-soft">{t.score}</div>}
                  </Link>
                </li>
              )
            })}
          </ol>
        </section>
      ))}
      {!started && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-bg/80 p-7 backdrop-blur-sm">
          <div className="flex max-w-sm flex-col items-center gap-3.5 rounded-3xl border border-line bg-surface px-6 py-7 text-center">
            <div className="label">All picks are in</div>
            <div className="font-display text-[32px] font-extrabold leading-[1.02] tracking-tight">{items.length} movies.<br />One year.</div>
            <p className="text-sm leading-relaxed text-muted">The founders have locked in their picks for {year}. See what&apos;s coming.</p>
            <button onClick={run} className="min-h-[52px] rounded-full bg-ink px-8 font-bold text-bg">Reveal the slate</button>
          </div>
        </div>
      )}
    </div>
  )
}
