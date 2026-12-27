'use client'

import { useEffect, useRef, useState } from 'react'
import { markSlateSeen } from '@/app/actions'
import type { TimelineItem } from '@/lib/timeline'
import { SlateReveal } from './slate-reveal'
import { FastLink } from '@/components/fast-link'

/**
 * The year's schedule, grouped by month, with a clear status on every movie, opening scrolled to
 * what's showing now. The full-screen slate reveal plays by itself once in reveal week (intro) and
 * is always available from the "Watch the reveal" button.
 */
export function SlateList({ year, items, intro }: { year: number; items: TimelineItem[]; intro: boolean }) {
  const [revealing, setRevealing] = useState(intro)
  const nowRef = useRef<HTMLLIElement | null>(null)

  useEffect(() => {
    if (intro) void markSlateSeen(year)
    else nowRef.current?.scrollIntoView({ block: 'center' })
  }, [intro, year])

  const months: { name: string; rows: { item: TimelineItem }[] }[] = []
  items.forEach((item) => {
    const last = months[months.length - 1]
    if (last?.name === item.monthName) last.rows.push({ item })
    else months.push({ name: item.monthName, rows: [{ item }] })
  })

  return (
    <div className="relative flex flex-col gap-5">
      {revealing && <SlateReveal year={year} items={items} onClose={() => setRevealing(false)} />}
      {items.length > 0 && (
        <button onClick={() => setRevealing(true)} className="flex min-h-11 items-center gap-2 self-start rounded-full bg-surface px-4 text-[13px] font-semibold">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5v14l11-7z" /></svg>
          Watch the {year} reveal
        </button>
      )}
      {months.map((m) => (
        <section key={m.name} className="flex flex-col gap-2">
          <h2 className="label">{m.name}</h2>
          <ol className="flex flex-col gap-2">
            {m.rows.map(({ item: t }) => {
              const now = t.state === 'now'
              return (
                <li key={t.id} ref={now ? nowRef : undefined} className="relative min-h-[64px] scroll-mt-24" style={{ '--movie': t.accent } as React.CSSProperties}>
                  <FastLink
                    href={`/movies/${t.id}`}
                    className={`relative flex min-h-[64px] items-center gap-3.5 rounded-2xl px-3.5 py-2.5 ${now ? 'bg-surface ring-2 ring-accent' : t.state === 'past' ? 'bg-[#191816]' : 'bg-surface'}`}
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
                  </FastLink>
                </li>
              )
            })}
          </ol>
        </section>
      ))}
    </div>
  )
}
