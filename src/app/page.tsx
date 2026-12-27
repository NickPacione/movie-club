import Link from 'next/link'
import { currentMovie, loadClub, myScore, resultsFor, backlogFor, type Movie } from '@/lib/data'
import { getMember } from '@/lib/session'
import { db } from '@/lib/supabase'
import { daysBetween, fmtDate, fmtShort, today, year, addDays, daysAgoIso, withinDays } from '@/lib/dates'
import { fmtScore } from '@/lib/scoring'
import { Poster } from '@/components/poster'
import { movieAccent, movieStyle, posterUrl, tileColor } from '@/lib/poster'
import { WatchButton } from '@/components/watch-button'
import { RevealOverlay } from '@/components/reveal-overlay'
import { PushPrompt } from '@/components/push-toggle'
import { MovieInfoTrigger } from '@/components/movie-info'
import { rankings, revealDataFor } from '@/lib/reveal-data'
import { firstName } from '@/lib/names'
import { FastLink } from '@/components/fast-link'

export const dynamic = 'force-dynamic'

export default async function Home() {
  const [club, member] = await Promise.all([loadClub(), getMember()])
  const now = today()
  const current = currentMovie(club, now)
  const name = (id: string | null) => (id ? firstName(club.memberById.get(id)?.display_name) : '')

  // A reveal this person hasn't seen yet (only for movies revealed after they joined)
  let pendingReveal = null
  let slateBanner: number | null = null
  if (member) {
    const [{ data: seen }, { data: slateSeen }] = await Promise.all([
      db().from('reveal_views').select('movie_id').eq('member_id', member.id),
      db().from('slate_views').select('slate_year').eq('member_id', member.id),
    ])
    const recentCutoff = daysAgoIso(7)
    const slates = club.slates.filter((s) => s.revealed_at && s.revealed_at >= recentCutoff)
    const seenIds = new Set((seen ?? []).map((r) => r.movie_id))
    const unseen = club.movies
      .filter((m) => m.revealed_at && m.revealed_at > member.created_at && !seenIds.has(m.id))
      .sort((a, b) => b.revealed_at!.localeCompare(a.revealed_at!))[0]
    if (unseen && resultsFor(club, unseen).founderAvg != null) pendingReveal = revealDataFor(club, unseen)
    const seenYears = new Set((slateSeen ?? []).map((s) => s.slate_year))
    slateBanner = slates.find((s) => !seenYears.has(s.slate_year))?.slate_year ?? null
  }

  // Wrapped: a banner for 30 days after the admin releases it (it stays on History after that)
  const wrappedYear = Object.keys(club.wrapped).filter((y) => withinDays(club.wrapped[y], 30)).sort().pop() ?? null
  const wrappedPosters = wrappedYear ? rankings(club).filter((r) => r.movie.slate_year === Number(wrappedYear)).slice(0, 3).map((r) => r.movie) : []

  // Until you've watched the slate reveal, Home keeps that year's movies to itself
  const upcoming = club.movies.filter((m) => m.starts_on > now && m.slate_year !== slateBanner).slice(0, 3)

  if (!member) return <PublicHome club={club} current={current} now={now} pickerName={current ? name(current.picked_by) : ''} />

  const lastRevealed = [...club.movies].filter((m) => m.revealed_at && resultsFor(club, m).founderAvg != null).sort((a, b) => b.starts_on.localeCompare(a.starts_on))[0]

  return (
    <div className="flex flex-col gap-6">
      {pendingReveal && <RevealOverlay data={pendingReveal} />}

      <PushPrompt />

      {wrappedYear && (
        <Link href={`/wrapped/${wrappedYear}`} className="flex items-center gap-4 overflow-hidden rounded-2xl bg-ink py-4 pr-5 pl-4 text-bg">
          <span className="flex flex-none -space-x-5" aria-hidden="true">
            {wrappedPosters.map((m, i) => (
              <span key={m.id} className="rounded-md ring-2 ring-ink" style={{ rotate: `${(i - 1) * 7}deg` }}><Poster title={m.title} path={m.poster_path} size="w185" className="h-[66px] w-11 rounded-md" textClass="text-[0px]" /></span>
            ))}
          </span>
          <span className="min-w-0 flex-1">
            <span className="block font-display text-[24px] leading-none font-extrabold tracking-tight">{wrappedYear} Wrapped</span>
            <span className="mt-1.5 block text-[13px] leading-snug font-medium">Our year in movies. Tap to watch.</span>
          </span>
          <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" className="flex-none" aria-hidden="true"><path d="M8 5v14l11-7z" /></svg>
        </Link>
      )}

      {slateBanner && (
        <Link href="/schedule" className="flex items-center justify-between rounded-2xl border border-line bg-surface px-5 py-4">
          <div>
            <div className="label text-muted">All picks are in</div>
            <div className="font-display tracking-tight text-[26px] font-extrabold text-accent">The {slateBanner} slate is here</div>
          </div>
          <span aria-hidden="true" className="text-2xl text-accent">→</span>
        </Link>
      )}

      <div className="grid gap-6 md:grid-cols-[1.1fr_1fr] md:items-start">
        <div className="flex flex-col gap-4">
          {current ? <NowShowing movie={current} club={club} memberId={member.id} now={now} pickerName={name(current.picked_by)} /> : (
            <div className="rounded-3xl bg-surface p-6 text-muted">Nothing is scheduled right now. The next slate is on its way.</div>
          )}
        </div>

        <div className="flex flex-col gap-6">
          {current && <FounderStatus club={club} movie={current} />}

          <Backlog club={club} memberId={member.id} currentId={current?.id} />

          {upcoming.length > 0 && (
            <section className="flex flex-col gap-2.5">
              <div className="flex items-baseline justify-between">
                <h2 className="label">Coming up</h2>
                <Link href="/schedule" className="flex min-h-11 items-center text-[13px] font-semibold text-soft">Full schedule →</Link>
              </div>
              <ol className="flex flex-col gap-2">
                {upcoming.map((m) => (
                  <li key={m.id}>
                    <FastLink href={`/movies/${m.id}`} className="flex items-center gap-3.5 rounded-2xl bg-surface p-3">
                      <Poster title={m.title} path={m.poster_path} size="w185" className="h-[72px] w-12 flex-none rounded-lg" textClass="text-[0px]" />
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-[15px] font-semibold">{m.title}</div>
                        <div className="text-[13px] text-muted">
                          {fmtShort(m.starts_on)} · <span style={{ color: club.memberById.get(m.picked_by ?? '')?.color ?? undefined }}>{name(m.picked_by)}</span>
                          {m.runtime_minutes ? ` · ${m.runtime_minutes} min` : ''}
                        </div>
                      </div>
                      <div className="flex-none text-right text-xs text-faint">in {daysBetween(now, m.starts_on)}d</div>
                    </FastLink>
                  </li>
                ))}
              </ol>
            </section>
          )}

          {lastRevealed && (
            <FastLink href={`/movies/${lastRevealed.id}`} style={movieStyle(lastRevealed)} className="flex min-h-11 items-center justify-between rounded-2xl bg-surface px-4 py-3.5">
              <div>
                <div className="label">Last reveal</div>
                <div className="font-semibold">{lastRevealed.title}</div>
              </div>
              <div className="font-display tracking-tight text-[32px] font-extrabold text-accent">{fmtScore(resultsFor(club, lastRevealed).founderAvg)}</div>
            </FastLink>
          )}

        </div>
      </div>
    </div>
  )
}

function NowShowing({ movie, club, memberId, now, pickerName }: { movie: Movie; club: Awaited<ReturnType<typeof loadClub>>; memberId: string | null; now: string; pickerName: string }) {
  const total = daysBetween(movie.starts_on, movie.ends_on) + 1
  const elapsed = daysBetween(movie.starts_on, now) + 1
  const left = daysBetween(now, movie.ends_on)
  const mine = memberId ? myScore(club, memberId, movie.id) : null
  return (
    <section className="flex flex-col gap-3" style={movieStyle(movie)}>
      <h2 className="label">Now showing</h2>
      <div className="overflow-hidden rounded-3xl bg-surface">
        <MovieInfoTrigger
          tmdbId={movie.tmdb_id}
          basics={{
            title: movie.title,
            poster: posterUrl(movie.poster_path, 'w342'),
            tile: tileColor(movie.title),
            accent: movieAccent(movie),
            meta: [year(movie.release_date), movie.runtime_minutes && `${movie.runtime_minutes} min`, movie.genre].filter(Boolean).join(' · '),
            picker: pickerName,
            window: `${fmtShort(movie.starts_on)} – ${fmtShort(movie.ends_on)}`,
            wikipedia: movie.wikipedia_url,
          }}
        >
        <div className="relative flex h-[230px] flex-col justify-end gap-1.5 overflow-hidden p-5 md:h-[300px]">
          {movie.poster_path ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={posterUrl(movie.poster_path, 'w780')!} alt="" aria-hidden="true" className="absolute inset-0 h-full w-full object-cover opacity-60" />
          ) : (
            <div aria-hidden="true" className="absolute inset-0" style={{ background: tileColor(movie.title) }} />
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-surface via-surface/40 to-transparent" />
          <div className="relative text-xs font-semibold tracking-wider text-soft">{pickerName}&apos;s pick</div>
          <span className="relative block font-display tracking-tight text-[34px] font-extrabold leading-[1.02] md:text-[56px]">{movie.title}</span>
        </div>
        </MovieInfoTrigger>
        <div className="flex flex-col gap-3.5 px-[18px] pt-4 pb-[18px]">
          <div className="text-sm text-muted">{[year(movie.release_date), movie.runtime_minutes && `${movie.runtime_minutes} min`, movie.genre].filter(Boolean).join(' · ')}</div>
          <div className="flex flex-col gap-2">
            <div className="h-1.5 overflow-hidden rounded-full bg-surface-2" role="progressbar" aria-valuemin={0} aria-valuemax={total} aria-valuenow={elapsed} aria-label="Viewing window">
              <div className="h-full bg-accent" style={{ width: `${Math.min(100, (elapsed / total) * 100)}%` }} />
            </div>
            <div className="flex justify-between text-[13px]">
              <span className="text-muted">{fmtShort(movie.starts_on)} – {fmtShort(movie.ends_on)}</span>
              <span className="font-semibold">{left === 0 ? 'Last day' : `${left} day${left === 1 ? '' : 's'} left`}</span>
            </div>
          </div>
          {memberId ? (
            mine?.submitted_at ? (
              <FastLink href={`/movies/${movie.id}/score`} className="flex min-h-12 items-center justify-between rounded-2xl bg-surface-2 px-4">
                <span className="text-[15px] font-semibold">Your score · locked in</span>
                <span className="font-display tracking-tight text-[26px] font-extrabold text-accent">{fmtScore(mine.weighted)}</span>
              </FastLink>
            ) : (
              <div className="flex gap-2.5">
                <WatchButton movieId={movie.id} watched={!!mine?.watched_at} />
                <FastLink href={`/movies/${movie.id}/score`} className="flex min-h-12 flex-1 items-center justify-center rounded-2xl bg-ink text-[15px] font-bold text-bg">
                  Score it
                </FastLink>
              </div>
            )
          ) : null}
        </div>
      </div>
    </section>
  )
}

function FounderStatus({ club, movie }: { club: Awaited<ReturnType<typeof loadClub>>; movie: Movie }) {
  const rows = club.founders.map((f) => {
    const s = club.scores.find((x) => x.movie_id === movie.id && x.member_id === f.id)
    return { f, status: s?.submitted_at ? 'Scored' : s?.watched_at ? 'Watched' : 'Not yet' }
  })
  const n = rows.filter((r) => r.status === 'Scored').length
  return (
    <section className="flex flex-col gap-3 rounded-2xl bg-surface px-[18px] py-4">
      <div className="flex items-baseline justify-between">
        <h2 className="text-[15px] font-semibold">Founders</h2>
        <div className="text-[13px] text-muted">{n} of {rows.length} scored</div>
      </div>
      <div className="flex gap-2.5">
        {rows.map(({ f, status }) => (
          <div key={f.id} className="flex flex-1 flex-col items-center gap-1 rounded-xl bg-surface-2 p-2.5">
            <div className="font-bold" style={{ color: f.color ?? undefined }}>{firstName(f.display_name)}</div>
            <div className={`text-xs ${status === 'Scored' ? 'font-semibold text-good' : 'text-muted'}`}>{status}</div>
          </div>
        ))}
      </div>
      <p className="text-[13px] leading-relaxed text-muted">
        Scores stay hidden until all three founders are in or the window closes on {fmtDate(addDays(movie.ends_on, 1), { month: 'short', day: 'numeric' })}.
      </p>
    </section>
  )
}

function Backlog({ club, memberId, currentId }: { club: Awaited<ReturnType<typeof loadClub>>; memberId: string; currentId?: string }) {
  const list = backlogFor(club, memberId).filter((m) => m.id !== currentId).reverse()
  if (!list.length) return null
  return (
    <section className="flex flex-col gap-2.5 rounded-2xl border border-line bg-surface px-[18px] py-4">
      <h2 className="font-display tracking-tight text-[26px] font-extrabold leading-none text-accent">
        {list.length} movie{list.length === 1 ? '' : 's'} to catch up on
      </h2>
      <p className="text-sm leading-relaxed text-soft">These windows have closed, but you can still add a score. It&apos;s marked as late.</p>
      <div className="flex flex-col">
        {list.slice(0, 3).map((m) => (
          <FastLink key={m.id} href={`/movies/${m.id}/score`} className="flex min-h-11 items-center justify-between text-sm">
            <span>{m.title}</span>
            <span className="text-muted">{fmtShort(m.starts_on)}, {year(m.starts_on)}</span>
          </FastLink>
        ))}
      </div>
      {list.length > 3 && (
        <Link href="/history#unscored" className="flex min-h-11 items-center text-sm font-semibold text-accent">See all {list.length} →</Link>
      )}
    </section>
  )
}

/** What logged-out visitors see: the current movie and every past rating. Nothing else is public. */
function PublicHome({ club, current, now, pickerName }: { club: Awaited<ReturnType<typeof loadClub>>; current: Movie | null; now: string; pickerName: string }) {
  const past = club.movies
    .filter((m) => m.revealed_at)
    .map((m) => ({ m, avg: resultsFor(club, m).founderAvg }))
    .filter((x) => x.avg != null)
    .sort((a, b) => b.m.starts_on.localeCompare(a.m.starts_on))
  return (
    <div className="grid gap-6 md:grid-cols-[1.1fr_1fr] md:items-start">
      <div className="flex flex-col gap-4">
        {current ? (
          <NowShowing movie={current} club={club} memberId={null} now={now} pickerName={pickerName} />
        ) : (
          <div className="rounded-3xl bg-surface p-6 text-muted">Nothing is showing right now.</div>
        )}
      </div>
      <section className="flex flex-col">
        <h2 className="label mb-2">Past ratings</h2>
        <ol className="flex flex-col">
          {past.map(({ m, avg }) => (
            <li key={m.id} className="flex items-center gap-3 border-b border-line py-2.5">
              <Poster title={m.title} path={m.poster_path} size="w185" className="h-14 w-10 flex-none rounded-md" textClass="text-[0px]" />
              <div className="min-w-0 flex-1">
                <div className="truncate text-[15px] font-semibold">{m.title}</div>
                <div className="text-xs text-muted">{fmtShort(m.starts_on)}, {year(m.starts_on)} · {firstName(club.memberById.get(m.picked_by ?? '')?.display_name)}&apos;s pick</div>
              </div>
              <div className="font-display tracking-tight text-[24px] font-extrabold">{fmtScore(avg)}</div>
            </li>
          ))}
        </ol>
      </section>
    </div>
  )
}
