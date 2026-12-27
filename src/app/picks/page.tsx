import Link from 'next/link'
import { redirect } from 'next/navigation'
import type { Metadata } from 'next'
import { loadClub, openPickYears, picksOpenOn, resultsFor } from '@/lib/data'
import { requireMember } from '@/lib/session'
import { db } from '@/lib/supabase'
import { fmtDate, fmtShort, founderSlots, today, year as yearOf } from '@/lib/dates'
import { average, fmtScore } from '@/lib/scoring'
import { normTitle } from '@/lib/tmdb'
import { firstName } from '@/lib/names'
import { PastPicks, PicksScreen, type SlotView } from '@/components/picks-screen'

export const dynamic = 'force-dynamic'
export const metadata: Metadata = { title: 'My picks' }

type Row = { member_id: string; slate_year: number; slot: number; title: string; genre: string | null; runtime_minutes: number | null; release_date: string | null; tmdb_id: number | null; poster_path: string | null }

const metaLine = (m: { release_date: string | null; runtime_minutes: number | null; genre: string | null }) =>
  [yearOf(m.release_date), m.runtime_minutes && `${m.runtime_minutes} min`, m.genre].filter(Boolean).join(' · ')

export default async function Picks({ searchParams }: PageProps<'/picks'>) {
  const member = await requireMember('/picks')
  if (member.role !== 'founder') redirect('/')
  const [sp, club, open] = await Promise.all([searchParams, loadClub(), openPickYears()])
  const past = [...new Set(club.movies.map((m) => m.slate_year))].filter((y) => !open.includes(y)).sort()
  const years = [...past, ...open]
  const year = years.includes(Number(sp.year)) ? Number(sp.year) : (open[0] ?? years[years.length - 1])
  const nextYear = years[years.length - 1] + 1
  const now = today()

  return (
    <div className="mx-auto flex max-w-xl flex-col gap-4">
      <h1 className="font-display text-[34px] leading-none font-extrabold tracking-tight">My picks</h1>
      <nav aria-label="Year" className="no-scrollbar -mx-5 flex gap-1.5 overflow-x-auto px-5">
        {years.map((y) => (
          <Link key={y} prefetch={true} href={`/picks?year=${y}`} aria-current={y === year ? 'page' : undefined} className={`flex min-h-11 flex-none items-center rounded-full px-4 text-sm font-semibold ${y === year ? 'bg-surface-2 text-ink' : 'text-muted'}`}>
            {y}
          </Link>
        ))}
      </nav>
      {open.length === 0 && (
        <p className="rounded-2xl bg-surface px-4 py-3 text-[13px] leading-relaxed text-soft">Picks for {nextYear} open on {fmtDate(picksOpenOn(nextYear))}.</p>
      )}
      {open.includes(year) ? <OpenYear /> : <PastYear />}
    </div>
  )

  function PastYear() {
    const rows = club.movies.filter((m) => m.slate_year === year && m.picked_by === member.id).map((m) => ({ m, score: resultsFor(club, m).founderAvg }))
    const scored = rows.filter((r) => r.score != null).sort((a, b) => b.score! - a.score!)
    const avg = average(scored.map((r) => r.score!))
    return (
      <PastPicks
        average={avg == null ? null : fmtScore(avg)}
        best={scored[0]?.m.title ?? null}
        picks={rows.map(({ m, score }) => ({
          id: m.id, title: m.title, date: fmtShort(m.starts_on), meta: metaLine(m), poster_path: m.poster_path,
          score: score == null ? null : fmtScore(score),
          status: m.starts_on > now ? 'Coming up' : m.ends_on >= now ? 'Now showing' : 'No scores',
        }))}
      />
    )
  }

  async function OpenYear() {
    const [{ data: rows, error }, { data: subs }] = await Promise.all([
      db().from('picks').select('member_id,slate_year,slot,title,genre,runtime_minutes,release_date,tmdb_id,poster_path').in('slate_year', open),
      db().from('slate_submissions').select('member_id').eq('slate_year', year),
    ])
    if (error) throw new Error(error.message)
    const all = ((rows ?? []) as Row[]).filter((r) => r.title.trim())
    const locked = new Set((subs ?? []).map((s) => s.member_id))
    const mine = all.filter((r) => r.member_id === member.id)

    const slots: SlotView[] = founderSlots(year, member.rotation_order ?? 1).map((d, i) => {
      const p = mine.find((r) => r.slate_year === year && r.slot === i + 1)
      const club_ = p && club.movies.find((m) => (p.tmdb_id && m.tmdb_id === p.tmdb_id) || (!(p.tmdb_id && m.tmdb_id) && normTitle(m.title) === normTitle(p.title)))
      return {
        slot: i + 1, date: fmtShort(d.starts), title: p?.title ?? '', meta: p ? metaLine(p) : '', poster_path: p?.poster_path ?? null, tmdb_id: p?.tmdb_id ?? null,
        clubNote: club_ ? (club_.starts_on <= now ? 'Already watched' : 'Already scheduled') : null,
      }
    })

    return (
      <PicksScreen
        key={year}
        year={year}
        slots={slots}
        submitted={locked.has(member.id)}
        canLock={year === open[0]}
        blockedBy={open[0]}
        mine={Object.fromEntries(mine.filter((r) => r.tmdb_id).map((r) => [r.tmdb_id!, r.slate_year]))}
        others={club.founders.filter((f) => f.id !== member.id).map((f) => {
          // Only a count ever leaves the server, never another founder's titles
          const n = all.filter((r) => r.member_id === f.id && r.slate_year === year).length
          return { name: firstName(f.display_name), color: f.color ?? '#9A958C', done: locked.has(f.id), status: locked.has(f.id) ? 'Locked in' : n ? `${n} of 8` : 'Not started' }
        })}
      />
    )
  }
}
