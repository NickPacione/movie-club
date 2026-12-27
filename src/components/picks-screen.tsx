'use client'

import { useRouter } from 'next/navigation'
import { useOptimistic, useState, useTransition } from 'react'
import { movePick, removePick, submitPicks, unsubmitPicks, type PickResult } from '@/app/actions'
import { posterUrl, tileColor } from '@/lib/poster'
import { MovieFinder } from './movie-finder'
import { FastLink } from '@/components/fast-link'

export type SlotView = {
  slot: number
  date: string // "Jan 1"
  title: string
  meta: string
  poster_path: string | null
  tmdb_id: number | null
  clubNote: string | null // "Already watched"
}

type Props = {
  year: number
  slots: SlotView[]
  submitted: boolean
  canLock: boolean // only the next schedule can be locked in
  blockedBy: number // the year that has to come first otherwise
  others: { name: string; color: string; status: string; done: boolean }[]
  /** tmdb id → year, for everything already on this founder's open lists */
  mine: Record<number, number>
}

/** One open year: a "My list" side with the 8 dates, and a "Find movies" side with search and filters. */
export function PicksScreen({ year, slots: saved, submitted, canLock, blockedBy, others, mine }: Props) {
  const router = useRouter()
  // A removed movie disappears as you tap; it comes back with a message if that fails to save
  const [slots, hideSlot] = useOptimistic(saved, (now, slot: number) => now.map((s) => (s.slot === slot ? { ...s, title: '' } : s)))
  const filled = slots.filter((s) => s.title).length
  const [tab, setTab] = useState<'find' | 'list'>(submitted || filled === 8 ? 'list' : 'find')
  const [error, setError] = useState<string | null>(null)
  const [confirming, setConfirming] = useState(false)
  const [pending, start] = useTransition()
  const lastOneIn = canLock && others.every((o) => o.done)

  function run(fn: () => Promise<PickResult>, then?: (r: Extract<PickResult, { ok: true }>) => void, instantly?: () => void) {
    setError(null)
    start(async () => {
      instantly?.()
      const r = await fn().catch((): PickResult => ({ ok: false, error: 'No connection. Try again.' }))
      if (r.ok) then?.(r)
      else setError(r.error)
    })
  }

  const tabBtn = (id: 'find' | 'list', label: string) => (
    <button type="button" onClick={() => setTab(id)} aria-pressed={tab === id} className={`min-h-11 flex-1 rounded-[11px] text-sm font-semibold ${tab === id ? 'bg-ink text-bg' : 'text-muted'}`}>
      {label}
    </button>
  )

  return (
    <div className="flex flex-col gap-4">
      <div className="flex rounded-2xl bg-surface p-1">
        {tabBtn('find', 'Find movies')}
        {tabBtn('list', `My list · ${filled} of 8`)}
      </div>

      {/* Kept mounted so a search isn't lost when you peek at your list */}
      <div hidden={tab !== 'find'}>
        <MovieFinder year={year} mine={mine} full={filled === 8} locked={submitted} />
      </div>

      {tab === 'list' && (
        <div className="flex flex-col gap-4">
          <ol className="flex flex-col gap-2">
            {slots.map((s) => (
              <li key={s.slot} className="flex min-h-[72px] items-center gap-3 rounded-2xl bg-surface py-2 pr-2 pl-3">
                {s.title ? (
                  <>
                    {s.poster_path ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={posterUrl(s.poster_path, 'w185')!} alt="" className="h-14 w-[38px] flex-none rounded-md object-cover" />
                    ) : (
                      <div className="h-14 w-[38px] flex-none rounded-md" style={{ background: tileColor(s.title) }} />
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-[15px] font-semibold">{s.title}</div>
                      <div className="truncate text-xs text-muted">{s.meta || 'Added by title'}</div>
                      {s.clubNote && <div className="truncate text-xs text-[#FF9A6B]">{s.clubNote}</div>}
                    </div>
                    {submitted ? (
                      <div className="flex-none pr-2 text-[13px] font-semibold text-soft">{s.date}</div>
                    ) : (
                      <>
                        <select
                          aria-label={`Date for ${s.title}`}
                          value={s.slot}
                          disabled={pending}
                          onChange={(e) => { const to = Number(e.target.value); run(() => movePick(year, s.slot, to)) }}
                          className="min-h-11 w-[86px] flex-none rounded-xl bg-surface-2 px-2 text-[13px] font-semibold text-ink"
                        >
                          {slots.map((o) => <option key={o.slot} value={o.slot}>{o.date}</option>)}
                        </select>
                        <button type="button" disabled={pending} aria-label={`Remove ${s.title}`} onClick={() => run(() => removePick(year, s.slot), undefined, () => hideSlot(s.slot))} className="flex h-11 w-9 flex-none items-center justify-center text-faint">
                          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
                        </button>
                      </>
                    )}
                  </>
                ) : (
                  <button type="button" onClick={() => setTab('find')} className="flex min-h-14 flex-1 items-center gap-3 text-left">
                    <span className="flex h-14 w-[38px] flex-none items-center justify-center rounded-md border border-dashed border-[#4A4743] text-lg text-faint" aria-hidden="true">+</span>
                    <span className="flex-1 text-[15px] text-faint">Pick a movie</span>
                    <span className="pr-2 text-[13px] font-semibold text-muted">{s.date}</span>
                  </button>
                )}
              </li>
            ))}
          </ol>

          {error && <p role="alert" className="rounded-xl bg-[#2A1212] px-4 py-3 text-sm text-[#FFB4A8]">{error}</p>}

          {!canLock ? (
            <p className="rounded-2xl bg-surface px-4 py-3 text-[13px] leading-relaxed text-soft">Planning ahead. You can lock in {year} once the {blockedBy} schedule is out.</p>
          ) : submitted ? (
            <button type="button" disabled={pending} onClick={() => run(() => unsubmitPicks(year))} className="min-h-[52px] rounded-2xl border border-[#3A3835] font-semibold">
              {pending ? 'One sec…' : 'Unlock to make changes'}
            </button>
          ) : confirming && filled === 8 ? (
            <div className="flex flex-col gap-3 rounded-2xl bg-surface p-4">
              <p className="text-[15px] leading-relaxed text-soft">
                {lastOneIn
                  ? `You're the last one in. This creates the ${year} schedule for everyone and can't be undone.`
                  : `Lock in your ${year} picks? You can unlock them until all three of you are in.`}
              </p>
              <div className="flex gap-2.5">
                <button type="button" onClick={() => setConfirming(false)} className="min-h-12 flex-1 rounded-2xl border border-[#3A3835] font-semibold">Not yet</button>
                <button
                  type="button"
                  disabled={pending}
                  onClick={() => run(() => submitPicks(year), (r) => { setConfirming(false); if (r.slateRevealed) router.push(`/schedule?year=${year}`) })}
                  className="min-h-12 flex-1 rounded-2xl bg-ink font-bold text-bg"
                >
                  {pending ? 'Locking in…' : 'Lock in'}
                </button>
              </div>
            </div>
          ) : (
            <button type="button" disabled={filled < 8 || pending} onClick={() => setConfirming(true)} className="min-h-[52px] rounded-2xl bg-ink font-bold text-bg disabled:bg-surface-2 disabled:text-muted">
              {filled < 8 ? `${8 - filled} more to pick` : 'Lock in my 8 picks'}
            </button>
          )}

          {canLock && (
            <section className="flex flex-col gap-2 rounded-2xl bg-surface px-4 py-3.5">
              {others.map((o) => (
                <div key={o.name} className="flex justify-between text-sm">
                  <span className="font-bold" style={{ color: o.color }}>{o.name}</span>
                  <span className={o.done ? 'font-semibold text-good' : 'text-muted'}>{o.status}</span>
                </div>
              ))}
              <p className="border-t border-line pt-2 text-xs leading-relaxed text-muted">Nobody can see anyone else&apos;s movies until all three are locked in.</p>
            </section>
          )}
        </div>
      )}
    </div>
  )
}

export type PastPick = { id: string; title: string; date: string; meta: string; poster_path: string | null; score: string | null; status: string }

/** A year that's already scheduled: read-only, each movie links to its page. */
export function PastPicks({ picks, average, best }: { picks: PastPick[]; average: string | null; best: string | null }) {
  if (!picks.length) return <p className="rounded-2xl bg-surface p-4 text-sm text-muted">You had no picks this year.</p>
  return (
    <div className="flex flex-col gap-4">
      {average && (
        <div className="flex gap-2.5">
          <div className="flex-1 rounded-2xl bg-surface px-4 py-3">
            <div className="font-display text-[26px] font-extrabold tracking-tight">{average}</div>
            <div className="text-xs text-muted">average club score</div>
          </div>
          <div className="min-w-0 flex-[1.6] rounded-2xl bg-surface px-4 py-3">
            <div className="truncate font-display text-[20px] leading-[1.95] font-extrabold tracking-tight">{best}</div>
            <div className="text-xs text-muted">your best pick</div>
          </div>
        </div>
      )}
      <ol className="flex flex-col gap-2">
        {picks.map((p) => (
          <li key={p.id}>
            <FastLink href={`/movies/${p.id}`} className="flex min-h-[72px] items-center gap-3 rounded-2xl bg-surface py-2 pr-4 pl-3">
              {p.poster_path ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={posterUrl(p.poster_path, 'w185')!} alt="" loading="lazy" className="h-14 w-[38px] flex-none rounded-md object-cover" />
              ) : (
                <div className="h-14 w-[38px] flex-none rounded-md" style={{ background: tileColor(p.title) }} />
              )}
              <div className="min-w-0 flex-1">
                <div className="truncate text-[15px] font-semibold">{p.title}</div>
                <div className="truncate text-xs text-muted">{p.date} · {p.meta}</div>
              </div>
              {p.score ? <div className="font-display text-[22px] font-extrabold tracking-tight">{p.score}</div> : <div className="text-xs text-muted">{p.status}</div>}
            </FastLink>
          </li>
        ))}
      </ol>
    </div>
  )
}
