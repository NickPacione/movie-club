import Link from 'next/link'
import type { Metadata } from 'next'
import { currentMovie, latestSlateYear, loadClub } from '@/lib/data'
import { requireMember } from '@/lib/session'
import { db } from '@/lib/supabase'
import { today, withinDays } from '@/lib/dates'
import { SlateList } from '@/components/slate-list'
import { YearStrip } from '@/components/year-strip'
import { timeline } from '@/lib/timeline'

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
  const freshSlate = withinDays(club.slates.find((s) => s.slate_year === latest)?.revealed_at, 7)
  const year = years.includes(Number(sp.year)) ? Number(sp.year) : freshSlate && years.includes(latest) ? latest : nowYear

  // Reveal week: the slate plays by itself once for each member during its first 7 days.
  // After that (and for every past year) it's always available from the "Watch the reveal" button.
  let intro = false
  if (member) {
    if (withinDays(club.slates.find((s) => s.slate_year === year)?.revealed_at, 7)) {
      const { data: seen } = await db().from('slate_views').select('slate_year').eq('member_id', member.id).eq('slate_year', year).maybeSingle()
      intro = !seen
    }
  }

  const items = timeline(club, year, member.id, now)

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h1 className="font-display tracking-tight text-[34px] font-extrabold leading-none">The {year} slate</h1>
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

      {!intro && <YearStrip year={year} items={items} />}

      <SlateList key={year} year={year} items={items} intro={intro} />
    </div>
  )
}
