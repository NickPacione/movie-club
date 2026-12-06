import Link from 'next/link'
import type { Metadata } from 'next'
import { currentMovie, latestSlateYear, loadClub, resultsFor } from '@/lib/data'
import { requireMember } from '@/lib/session'
import { db } from '@/lib/supabase'
import { dayNum, monthAbbr, today, withinDays } from '@/lib/dates'
import { fmtScore } from '@/lib/scoring'
import { SlateList, type SlateTile } from '@/components/slate-list'

export const dynamic = 'force-dynamic'
export const metadata: Metadata = { title: 'Schedule' }

export default async function Schedule({ searchParams }: PageProps<'/schedule'>) {
  const sp = await searchParams
  const member = await requireMember('/schedule')
  const [club, latest] = await Promise.all([loadClub(), latestSlateYear()])
  const now = today()
  const years = [...new Set(club.movies.map((m) => m.slate_year))].sort()
  const nowYear = currentMovie(club, now)?.slate_year ?? latest
  // Default to the newest slate during its reveal week, otherwise the year that's playing now.
  const { data: latestSlate } = await db().from('slates').select('revealed_at').eq('slate_year', latest).maybeSingle()
  const freshSlate = withinDays(latestSlate?.revealed_at, 7)
  const year = years.includes(Number(sp.year)) ? Number(sp.year) : freshSlate && years.includes(latest) ? latest : nowYear
  const current = currentMovie(club, now)

  // Reveal week: the slate plays face-down once for each member during its first 7 days.
  let intro = false
  let replayable = false
  if (member) {
    const { data: slate } = await db().from('slates').select('revealed_at').eq('slate_year', year).maybeSingle()
    if (withinDays(slate?.revealed_at, 7)) {
      replayable = true
      const { data: seen } = await db().from('slate_views').select('slate_year').eq('member_id', member.id).eq('slate_year', year).maybeSingle()
      intro = !seen
    }
  }

  const tiles: SlateTile[] = club.movies
    .filter((m) => m.slate_year === year)
    .map((m) => {
      const picker = m.picked_by ? club.memberById.get(m.picked_by) : null
      const r = resultsFor(club, m)
      return {
        id: m.id,
        title: m.title,
        mon: monthAbbr(m.starts_on),
        day: dayNum(m.starts_on),
        by: picker?.display_name ?? '',
        color: picker?.color ?? '#A09DA8',
        past: m.ends_on < now,
        current: current?.id === m.id,
        score: r.founderAvg != null ? fmtScore(r.founderAvg) : null,
      }
    })

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h1 className="font-display text-[44px] font-extrabold leading-none">THE {year} SLATE</h1>
        <nav aria-label="Year" className="flex gap-1">
          {years.map((y) => (
            <Link key={y} href={`/schedule?year=${y}`} aria-current={y === year ? 'page' : undefined} className={`flex min-h-10 items-center rounded-full px-3.5 text-sm font-semibold ${y === year ? 'bg-surface-2' : 'text-muted'}`}>
              {y}
            </Link>
          ))}
        </nav>
      </div>

      {member?.role === 'founder' && (
        <Link href="/picks" className="flex min-h-12 items-center justify-between rounded-2xl bg-surface px-4">
          <span className="text-[15px] font-semibold">Your {latest + 1} picks</span>
          <span className="text-sm font-semibold text-accent">Open →</span>
        </Link>
      )}
      {member?.is_admin && (
        <Link href="/admin" className="flex min-h-11 items-center text-sm font-semibold text-muted">Admin: edit schedule, invites, posters →</Link>
      )}

      <div className="pt-1">
        <SlateList key={year} year={year} tiles={tiles} intro={intro} replayable={replayable} />
      </div>
    </div>
  )
}
