import Link from 'next/link'
import type { Metadata } from 'next'
import { backlogFor, loadClub, resultsFor } from '@/lib/data'
import { requireMember } from '@/lib/session'
import { FRIENDS_ENABLED } from '@/lib/config'
import { average, fmtScore } from '@/lib/scoring'
import { fmtDate, today, year } from '@/lib/dates'
import { Poster } from '@/components/poster'
import { firstName } from '@/lib/names'
import { FastLink } from '@/components/fast-link'

export const dynamic = 'force-dynamic'
export const metadata: Metadata = { title: 'History' }

export default async function History({ searchParams }: PageProps<'/history'>) {
  const sp = await searchParams
  const view = FRIENDS_ENABLED && sp.view === 'public' ? 'public' : 'founders'
  const member = await requireMember('/history')
  const club = await loadClub()
  const now = today()

  const rows = club.movies
    .filter((m) => m.revealed_at)
    .map((m) => {
      const r = resultsFor(club, m)
      return { m, r, score: view === 'public' ? r.publicAvg : r.founderAvg }
    })
    .filter((x) => x.score != null)
    .sort((a, b) => b.score! - a.score!)
  const clubAvg = average(rows.map((x) => x.score!))
  const awaiting = club.movies.filter((m) => !m.revealed_at && m.starts_on <= now)
  const friendScores = club.scores.some((s) => s.submitted_at && club.memberById.get(s.member_id)?.role === 'friend')
  const mine = backlogFor(club, member.id, now).filter((m) => m.revealed_at)

  const tab = (v: 'founders' | 'public', label: string) => (
    <Link
      href={v === 'public' ? '/history?view=public' : '/history'}
      aria-current={view === v ? 'page' : undefined}
      className={`flex min-h-11 flex-1 items-center justify-center rounded-[11px] text-sm font-semibold ${view === v ? 'bg-ink text-bg' : 'text-muted'}`}
    >
      {label}
    </Link>
  )

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-5">
      <h1 className="font-display tracking-tight text-[34px] font-extrabold leading-none">History</h1>
      {FRIENDS_ENABLED && <div className="flex rounded-2xl bg-surface p-1">{tab('founders', 'Founders')}{tab('public', 'Public')}</div>}
      {view === 'public' && !friendScores && (
        <p className="rounded-2xl bg-surface px-4 py-3 text-[13px] leading-relaxed text-soft">No friends have scored yet, so public scores match the founders&apos; for now.</p>
      )}

      {Object.keys(club.wrapped).sort().reverse().map((y) => (
        <FastLink key={y} href={`/wrapped/${y}`} className="flex min-h-12 items-center justify-between rounded-2xl bg-ink px-4 text-bg">
          <span className="font-display text-[17px] font-extrabold tracking-tight">{y} Wrapped</span>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5v14l11-7z" /></svg>
        </FastLink>
      ))}

      <div className="flex gap-2.5">
        <Stat value={String(rows.length)} label="revealed" />
        <Stat value={fmtScore(clubAvg)} label="club average" />
        <Stat value={String(awaiting.length)} label="awaiting" accent />
      </div>

      <ol className="flex flex-col">
        {rows.map(({ m, r, score }, i) => (
          <li key={m.id}>
            <FastLink href={`/movies/${m.id}`} className="flex min-h-11 items-center gap-3 border-b border-line py-2.5">
              <div className={`w-6 text-sm font-bold ${i < 3 ? 'text-accent' : 'text-muted'}`}>{i + 1}</div>
              <Poster title={m.title} path={m.poster_path} size="w185" className="h-14 w-10 flex-none rounded-md" textClass="text-[0px]" />
              <div className="min-w-0 flex-1">
                <div className="truncate text-[15px] font-semibold">{m.title}</div>
                <div className="text-xs text-muted">
                  {year(m.release_date)} · {firstName(club.memberById.get(m.picked_by ?? '')?.display_name)}&apos;s pick
                  {view === 'founders' && r.founderSubmitted < club.founders.length ? ` · ${r.founderSubmitted} of ${club.founders.length} founders` : ''}
                  {view === 'public' ? ` · ${r.publicCount} raters` : ''}
                </div>
              </div>
              <div className={`font-display tracking-tight text-[24px] font-extrabold ${i < 3 ? 'text-accent' : ''}`}>{fmtScore(score)}</div>
            </FastLink>
          </li>
        ))}
      </ol>

      {awaiting.length > 0 && (
        <section className="flex flex-col gap-2.5">
          <h2 className="label">Awaiting reveal</h2>
          {awaiting.map((m) => {
            const n = resultsFor(club, m).founderSubmitted
            return (
              <FastLink key={m.id} href={`/movies/${m.id}`} className="flex items-center gap-3 rounded-xl bg-surface px-3.5 py-2.5">
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-semibold">{m.title}</div>
                  <div className="text-xs text-muted">Window closes {fmtDate(m.ends_on, { month: 'short', day: 'numeric' })}</div>
                </div>
                <div className="flex gap-1" aria-label={`${n} of ${club.founders.length} founders scored`}>
                  {club.founders.map((f, i) => <div key={f.id} className={`h-2 w-2 rounded-full ${i < n ? 'bg-accent' : 'bg-[#3A3835]'}`} />)}
                </div>
              </FastLink>
            )
          })}
        </section>
      )}

      {mine.length > 0 && (
        <section id="unscored" className="flex scroll-mt-20 flex-col gap-2.5">
          <h2 className="label">Missing your score ({mine.length})</h2>
          {mine.map((m) => (
            <FastLink key={m.id} href={`/movies/${m.id}/score`} className="flex min-h-11 items-center justify-between rounded-xl bg-surface px-3.5 py-2.5 text-sm">
              <span className="font-semibold">{m.title}</span>
              <span className="text-accent">Add late score →</span>
            </FastLink>
          ))}
        </section>
      )}
    </div>
  )
}

function Stat({ value, label, accent }: { value: string; label: string; accent?: boolean }) {
  return (
    <div className="flex-1 rounded-2xl bg-surface px-3.5 py-3">
      <div className={`font-display tracking-tight text-[26px] font-extrabold ${accent ? 'text-accent' : ''}`}>{value}</div>
      <div className="text-xs text-muted">{label}</div>
    </div>
  )
}
