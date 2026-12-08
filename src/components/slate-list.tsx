'use client'

import Link from 'next/link'
import { useEffect, useRef, useState } from 'react'
import { markSlateSeen } from '@/app/actions'

export type SlateTile = { id: string; title: string; mon: string; day: string; by: string; color: string; past: boolean; current: boolean; score: string | null }

/** The year's schedule. During reveal week it starts face-down and flips in one by one. */
export function SlateList({ year, tiles, intro, replayable }: { year: number; tiles: SlateTile[]; intro: boolean; replayable: boolean }) {
  const [started, setStarted] = useState(!intro)
  const [n, setN] = useState(intro ? 0 : tiles.length)
  const iv = useRef<ReturnType<typeof setInterval> | null>(null)
  useEffect(() => () => { if (iv.current) clearInterval(iv.current) }, [])

  function run() {
    if (iv.current) clearInterval(iv.current)
    setStarted(true)
    setN(0)
    void markSlateSeen(year)
    let k = 0
    iv.current = setInterval(() => {
      k++
      setN(k)
      if (k >= tiles.length && iv.current) clearInterval(iv.current)
    }, 140)
  }

  return (
    <div className="relative">
      {replayable && started && n >= tiles.length && (
        <button onClick={run} className="absolute -top-14 right-0 min-h-11 rounded-xl border border-[#3A3A45] px-3.5 text-[13px] font-semibold">Replay</button>
      )}
      <ol className="grid gap-2 md:grid-cols-2">
        {tiles.map((t, i) => {
          const on = i < n
          return (
            <li key={t.id} className="relative h-[62px]">
              <div aria-hidden="true" className="card-back absolute inset-0 flex items-center justify-center rounded-2xl font-display tracking-tight text-[22px] font-extrabold text-[#6B5524] transition-opacity duration-300" style={{ opacity: on ? 0 : 1 }}>?</div>
              <Link
                href={`/movies/${t.id}`}
                tabIndex={on ? 0 : -1}
                aria-hidden={!on}
                className={`absolute inset-0 flex items-center gap-3.5 rounded-2xl px-3.5 transition-all duration-500 ${t.current ? 'bg-surface ring-1 ring-line' : 'bg-surface'}`}
                style={{ opacity: on ? 1 : 0, transform: on ? 'none' : 'scale(0.92) translateY(8px)' }}
              >
                <div className="w-11 flex-none text-center">
                  <div className="text-[11px] font-bold tracking-wider text-muted">{t.mon}</div>
                  <div className="font-display tracking-tight text-[22px] font-extrabold leading-none">{t.day}</div>
                </div>
                <div className="h-[34px] w-[3px] flex-none rounded" style={{ background: t.color }} />
                <div className="min-w-0 flex-1">
                  <div className={`truncate text-[15px] font-semibold ${t.past && !t.current ? 'text-soft' : ''}`}>{t.title}</div>
                  <div className="text-xs font-semibold" style={{ color: t.color }}>{t.current ? 'Now showing · ' : ''}{t.by}&apos;s pick</div>
                </div>
                {t.score && <div className="font-display tracking-tight text-xl font-extrabold text-muted">{t.score}</div>}
              </Link>
            </li>
          )
        })}
      </ol>
      {!started && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-bg/80 p-7 backdrop-blur-sm">
          <div className="flex max-w-sm flex-col items-center gap-3.5 rounded-3xl border border-line bg-surface px-6 py-7 text-center">
            <div className="label text-muted">All picks are in</div>
            <div className="font-display tracking-tight text-[32px] font-extrabold leading-[1.02]">{tiles.length} movies.<br />One year.</div>
            <p className="text-sm leading-relaxed text-muted">The founders have locked in their picks for {year}. See what&apos;s coming.</p>
            <button onClick={run} className="min-h-[52px] rounded-full bg-ink px-8 font-bold text-bg">Reveal the slate</button>
          </div>
        </div>
      )}
    </div>
  )
}
