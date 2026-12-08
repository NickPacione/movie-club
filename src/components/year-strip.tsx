import Link from 'next/link'
import type { TimelineItem } from '@/lib/timeline'

const MONTHS = ['J', 'F', 'M', 'A', 'M', 'J', 'J', 'A', 'S', 'O', 'N', 'D']

/**
 * The whole year at a glance: 12 months × 2 movies. Watched movies are solid, the current one is lit
 * in its own colour, upcoming ones are outlined. Each block links to its movie.
 */
export function YearStrip({ year, items, href = true }: { year: number; items: TimelineItem[]; href?: boolean }) {
  const now = items.find((i) => i.state === 'now')
  const next = items.find((i) => i.isNext)
  const done = items.filter((i) => i.state === 'past').length
  const nowMonth = now ? Number(now.startsOn.slice(5, 7)) - 1 : -1
  return (
    <section aria-label={`${year} timeline`} className="flex flex-col gap-3 rounded-2xl bg-surface px-4 pt-3.5 pb-3">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="text-[15px] font-semibold">{year}</h2>
        <div className="text-[13px] text-muted">
          {now ? `Movie ${done + 1} of ${items.length}` : `${done} of ${items.length} watched`}
          {next && ` · next ${next.status.replace('Starts ', '')}`}
        </div>
      </div>
      <ol className="grid grid-cols-12 gap-1">
        {Array.from({ length: 12 }, (_, mi) => {
          const pair = items.filter((i) => Number(i.startsOn.slice(5, 7)) - 1 === mi)
          return (
            <li key={mi} className="flex flex-col items-center gap-1.5">
              <div className="flex w-full gap-[3px]">
                {pair.map((i) => {
                  const cls =
                    i.state === 'now'
                      ? 'bg-accent shadow-[0_0_0_2px_color-mix(in_srgb,var(--movie)_35%,transparent)]'
                      : i.state === 'past'
                        ? 'bg-[#55514B]'
                        : 'border border-[#3A3835]'
                  const block = <span className={`block h-7 w-full rounded-[3px] ${cls}`} style={i.state === 'now' ? ({ '--movie': i.accent } as React.CSSProperties) : undefined} />
                  const label = `${i.title}, ${i.month} ${i.day}: ${i.state === 'now' ? 'now showing' : i.state === 'past' ? (i.score ? `scored ${i.score}` : 'watched') : 'coming up'}`
                  return href ? (
                    <Link key={i.id} href={`/movies/${i.id}`} aria-label={label} className="flex-1">{block}</Link>
                  ) : (
                    <span key={i.id} role="img" aria-label={label} className="flex-1">{block}</span>
                  )
                })}
              </div>
              <span aria-hidden="true" className={`text-[11px] ${mi === nowMonth ? 'font-bold text-ink' : 'text-faint'}`}>{MONTHS[mi]}</span>
            </li>
          )
        })}
      </ol>
      <div className="flex gap-4 text-[11px] text-faint" aria-hidden="true">
        <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-[2px] bg-[#55514B]" />Watched</span>
        <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-[2px]" style={{ background: now?.accent ?? '#EDE8DF' }} />Now</span>
        <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-[2px] border border-[#3A3835]" />Coming up</span>
      </div>
    </section>
  )
}
