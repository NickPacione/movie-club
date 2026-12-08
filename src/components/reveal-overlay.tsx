'use client'

import Link from 'next/link'
import { useEffect, useRef, useState } from 'react'
import { markRevealSeen } from '@/app/actions'

export type RevealData = {
  movieId: string
  title: string
  subtitle: string
  founders: { name: string; color: string; score: number }[]
  club: number | null
  rankNote: string | null
  accent: string
}

/** Curtain-up reveal of a movie's club score. Plays once per person; can be replayed from the movie page. */
export function RevealOverlay({ data, onClose, markSeen = true }: { data: RevealData; onClose?: () => void; markSeen?: boolean }) {
  const [open, setOpen] = useState(false)
  const [shown, setShown] = useState(0)
  const [count, setCount] = useState<number | null>(null)
  const [done, setDone] = useState(false)
  const [closed, setClosed] = useState(false)
  const timers = useRef<ReturnType<typeof setTimeout>[]>([])
  // Lowest score first, for suspense
  const order = [...data.founders].sort((a, b) => a.score - b.score)

  useEffect(() => () => timers.current.forEach(clearTimeout), [])

  function start() {
    timers.current.forEach(clearTimeout)
    setOpen(true); setShown(0); setCount(null); setDone(false)
    if (markSeen) void markRevealSeen(data.movieId)
    order.forEach((_, i) => timers.current.push(setTimeout(() => setShown(i + 1), 1500 + i * 800)))
    const begin = 1500 + order.length * 800 + 200
    timers.current.push(
      setTimeout(() => {
        const target = data.club ?? 0
        const t0 = performance.now()
        const tick = () => {
          const k = Math.min(1, (performance.now() - t0) / 1400)
          setCount(target * (1 - Math.pow(1 - k, 3)))
          if (k < 1) requestAnimationFrame(tick)
          else setDone(true)
        }
        requestAnimationFrame(tick)
      }, begin),
    )
  }

  if (closed) return null
  const close = () => { setClosed(true); onClose?.() }

  return (
    <div role="dialog" aria-modal="true" aria-label={`Score reveal: ${data.title}`} className="fixed inset-0 z-50 overflow-hidden bg-bg" style={{ '--movie': data.accent } as React.CSSProperties}>
      <div className="mx-auto flex h-full max-w-md flex-col items-center gap-5 px-6 pt-[calc(56px+env(safe-area-inset-top))] pb-[calc(32px+env(safe-area-inset-bottom))] text-center">
        <div className="label">The club has spoken</div>
        <h2 className="font-display tracking-tight text-[44px] font-extrabold leading-[1.02]">{data.title}</h2>
        <div className="-mt-2 text-sm text-muted">{data.subtitle}</div>
        <div className="flex w-full gap-2.5">
          {order.map((f, i) => (
            <div
              key={f.name}
              className="flex-1 rounded-2xl bg-surface px-2 py-3.5 transition-all duration-500"
              style={{ opacity: shown > i ? 1 : 0, transform: shown > i ? 'none' : 'translateY(24px)' }}
            >
              <div className="text-sm font-bold" style={{ color: f.color }}>{f.name}</div>
              <div className="font-display tracking-tight text-[32px] font-extrabold">{f.score.toFixed(1)}</div>
            </div>
          ))}
        </div>
        <div className="flex flex-col items-center gap-1.5 transition-opacity" style={{ opacity: count === null ? 0 : 1 }}>
          <div className="label text-muted">Club score</div>
          <div className={`font-display tracking-tight text-[112px] font-extrabold leading-none text-accent ${done ? 'glow' : ''}`}>{(count ?? 0).toFixed(1)}</div>
        </div>
        {data.rankNote && (
          <div className="rounded-full bg-accent px-4 py-2 text-sm font-bold text-accent-ink transition-all duration-500" style={{ opacity: done ? 1 : 0, transform: done ? 'scale(1)' : 'scale(0.8)' }}>
            {data.rankNote}
          </div>
        )}
        <div className="flex-1" />
        <div className="flex w-full gap-2.5 transition-opacity duration-500" style={{ opacity: done ? 1 : 0 }}>
          <button onClick={start} className="min-h-12 flex-1 rounded-2xl border border-[#3A3A45] font-semibold">Replay</button>
          <Link href={`/movies/${data.movieId}`} onClick={close} className="flex min-h-12 flex-1 items-center justify-center rounded-2xl bg-ink font-bold text-bg">
            See breakdown
          </Link>
        </div>
      </div>

      <div className="curtain absolute inset-y-0 left-0 w-1/2 shadow-[inset_-20px_0_30px_rgba(0,0,0,0.5)] transition-transform duration-[1300ms] ease-[cubic-bezier(.7,0,.2,1)]" style={{ transform: open ? 'translateX(-102%)' : 'none' }} />
      <div className="curtain absolute inset-y-0 right-0 w-1/2 shadow-[inset_20px_0_30px_rgba(0,0,0,0.5)] transition-transform duration-[1300ms] ease-[cubic-bezier(.7,0,.2,1)]" style={{ transform: open ? 'translateX(102%)' : 'none' }} />

      {!open && (
        <div className="absolute inset-0 flex items-center justify-center p-8">
          <div className="flex flex-col items-center gap-3.5 rounded-3xl bg-bg/85 px-6 py-7 text-center">
            <div className="label text-muted">
              {data.founders.length === 3 ? 'All three scores are in' : 'The window has closed'}
            </div>
            <div className="font-display tracking-tight text-[32px] font-extrabold leading-[1.02]">{data.title}</div>
            <button onClick={start} className="min-h-[52px] rounded-full bg-ink px-8 font-bold text-bg">Reveal the score</button>
            <button onClick={close} className="min-h-11 text-sm text-muted">Later</button>
          </div>
        </div>
      )}
    </div>
  )
}
