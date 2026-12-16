import Link from 'next/link'
import { notFound } from 'next/navigation'
import type { Metadata } from 'next'
import { loadClub, myScore, resultsFor } from '@/lib/data'
import { requireMember } from '@/lib/session'
import { FRIENDS_ENABLED } from '@/lib/config'
import { addDays, fmtDate, today, year } from '@/lib/dates'
import { fmtScore } from '@/lib/scoring'
import { movieAccent, movieStyle, posterUrl, tileColor } from '@/lib/poster'
import { rankings, revealDataFor } from '@/lib/reveal-data'
import { ReplayReveal } from '@/components/replay-reveal'
import { firstName } from '@/lib/names'
import { MovieInfoTrigger } from '@/components/movie-info'
import { movieInfo } from '@/lib/tmdb'

export const dynamic = 'force-dynamic'

export async function generateMetadata({ params }: PageProps<'/movies/[id]'>): Promise<Metadata> {
  const { id } = await params
  const club = await loadClub()
  return { title: club.movies.find((m) => m.id === id)?.title ?? 'Movie' }
}

export default async function MoviePage({ params }: PageProps<'/movies/[id]'>) {
  const { id } = await params
  const member = await requireMember(`/movies/${id}`)
  const club = await loadClub()
  const movie = club.movies.find((m) => m.id === id)
  if (!movie) notFound()
  const r = resultsFor(club, movie)
  const now = today()
  const started = movie.starts_on <= now
  const picker = movie.picked_by ? club.memberById.get(movie.picked_by) : null
  const ranked = rankings(club)
  const rank = ranked.findIndex((x) => x.movie.id === movie.id)
  const mine = member ? myScore(club, member.id, movie.id) : null
  const writeups = r.revealed && member
    ? club.scores
        .filter((s) => s.movie_id === movie.id && s.submitted_at && s.writeup)
        .map((s) => ({ s, m: club.memberById.get(s.member_id)! }))
        .sort((a, b) => (a.m.role === b.m.role ? 0 : a.m.role === 'founder' ? -1 : 1))
    : []
  const poster = posterUrl(movie.poster_path, 'w780')
  // Spoiler-light details for the "About" sheet (cached for a day; the page still works if TMDB is down)
  const info = movie.tmdb_id ? await movieInfo(movie.tmdb_id, movie.wikipedia_url).catch(() => null) : null

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-5" style={movieStyle(movie)}>
      <h1 className="sr-only">{movie.title}</h1>
      <MovieInfoTrigger
        className="-mx-5 -mt-5 w-[calc(100%+2.5rem)] md:mx-0 md:mt-0 md:w-full"
        info={info}
        basics={{
          title: movie.title,
          poster: posterUrl(movie.poster_path, 'w342'),
          tile: tileColor(movie.title),
          accent: movieAccent(movie),
          meta: [year(movie.release_date), movie.runtime_minutes && `${movie.runtime_minutes} min`, movie.genre].filter(Boolean).join(' · '),
          picker: picker ? firstName(picker.display_name) : '',
          window: `${fmtDate(movie.starts_on, { month: 'short', day: 'numeric' })} – ${fmtDate(movie.ends_on, { month: 'short', day: 'numeric', year: 'numeric' })}`,
          wikipedia: movie.wikipedia_url,
        }}
      >
      <div className="relative flex min-h-[260px] flex-col justify-end gap-1.5 overflow-hidden px-5 pt-16 pb-6 md:rounded-3xl" style={{ background: tileColor(movie.title) }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {poster && <img src={poster} alt="" aria-hidden="true" className="absolute inset-0 h-full w-full object-cover opacity-50" />}
        <div className="absolute inset-0 bg-gradient-to-t from-bg via-bg/30 to-transparent" />
        <div className="relative text-xs font-semibold tracking-wider text-soft">
          {picker ? `${firstName(picker.display_name)}'s pick · ` : ''}{fmtDate(movie.starts_on)}
        </div>
        <span aria-hidden="true" className="relative block font-display tracking-tight text-[38px] font-extrabold leading-[1.02]">{movie.title}</span>
        <span className="relative block text-sm text-soft">
          {[year(movie.release_date), movie.runtime_minutes && `${movie.runtime_minutes} min`, movie.genre].filter(Boolean).join(' · ')}
        </span>
      </div>
      </MovieInfoTrigger>

      {!started && <p className="rounded-2xl bg-surface p-4 text-[15px] text-soft">Starts {fmtDate(movie.starts_on)}.</p>}

      {started && !r.revealed && (
        <section className="flex flex-col gap-3 rounded-2xl bg-surface p-4">
          <p className="text-[15px] text-soft">
            Scores are hidden until all three founders are in or the window closes on {fmtDate(addDays(movie.ends_on, 1), { month: 'short', day: 'numeric' })}.
            {' '}{r.founderSubmitted} of {club.founders.length} founders have scored.
          </p>
          {member && (
            <Link href={`/movies/${movie.id}/score`} className="flex min-h-12 items-center justify-center rounded-2xl bg-ink font-bold text-bg">
              {mine?.submitted_at ? `Edit your score · ${fmtScore(mine.weighted)}` : 'Score it'}
            </Link>
          )}
        </section>
      )}

      {r.revealed && (
        <>
          <div className="flex gap-2.5">
            <div className="flex-[1.3] rounded-2xl border border-line bg-surface px-4 py-3.5">
              <div className="label text-muted">Founders</div>
              <div className="font-display tracking-tight text-[44px] font-extrabold leading-none text-accent">{fmtScore(r.founderAvg)}</div>
              <div className="text-xs text-muted">{rank >= 0 ? `#${rank + 1} of ${ranked.length} all time` : 'No founder scores'}</div>
            </div>
            {FRIENDS_ENABLED && <div className="flex-1 rounded-2xl bg-surface px-4 py-3.5">
              <div className="label">Public</div>
              <div className="font-display tracking-tight text-[44px] font-extrabold leading-none">{fmtScore(r.publicAvg)}</div>
              <div className="text-xs text-muted">{r.publicCount} rater{r.publicCount === 1 ? '' : 's'}</div>
            </div>}
          </div>

          {r.founderScores.length > 0 && (
            <div className="flex gap-2.5">
              {r.founderScores.map(({ member: f, score }) => (
                <div key={f.id} className="flex-1 rounded-2xl bg-surface p-3 text-center">
                  <div className="text-sm font-bold" style={{ color: f.color ?? undefined }}>{firstName(f.display_name)}</div>
                  <div className="font-display tracking-tight text-[28px] font-extrabold">{fmtScore(score.weighted)}</div>
                  {score.is_late && <div className="text-[11px] font-semibold text-muted">Late</div>}
                </div>
              ))}
              {club.founders.filter((f) => !r.founderScores.some((x) => x.member.id === f.id)).map((f) => (
                <div key={f.id} className="flex-1 rounded-2xl border border-dashed border-line p-3 text-center">
                  <div className="text-sm font-bold" style={{ color: f.color ?? undefined }}>{firstName(f.display_name)}</div>
                  <div className="font-display tracking-tight text-[28px] font-extrabold text-faint">—</div>
                </div>
              ))}
            </div>
          )}

          {r.founderScores.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <ReplayReveal data={revealDataFor(club, movie)} />
              {member && !mine?.submitted_at && (
                <Link href={`/movies/${movie.id}/score`} className="flex min-h-11 items-center text-sm font-semibold text-accent">Add a late score →</Link>
              )}
            </div>
          )}

          {r.categoryAvgs.length > 0 && (
            <section className="flex flex-col gap-3">
              <h2 className="label">Category averages · founders</h2>
              {r.categoryAvgs.map((c) => (
                <div key={c.key} className="flex flex-col gap-1.5">
                  <div className="flex justify-between text-sm">
                    <span>{c.label} <span className="text-xs text-muted">{Math.round(c.weight * 100)}%</span></span>
                    <span className="font-semibold">{c.avg.toFixed(1)}</span>
                  </div>
                  <div className="h-1.5 overflow-hidden rounded-full bg-surface-2">
                    <div className="h-full" style={{ width: `${c.avg * 10}%`, background: c.avg >= 8 ? '#FFB547' : '#6E6A78' }} />
                  </div>
                </div>
              ))}
            </section>
          )}

          <section className="flex flex-col gap-2.5">
            <h2 className="label">Write-ups</h2>
            {!member ? (
              <p className="rounded-2xl bg-surface p-4 text-sm text-muted"><Link href="/login" className="font-semibold text-accent">Sign in</Link> to read the club&apos;s write-ups.</p>
            ) : writeups.length === 0 ? (
              <p className="rounded-2xl bg-surface p-4 text-sm text-muted">No write-ups for this one.</p>
            ) : (
              writeups.map(({ s, m }) => (
                <article key={m.id} className="flex flex-col gap-2 rounded-2xl bg-surface p-4">
                  <div className="flex items-baseline justify-between">
                    <span className="font-bold" style={{ color: m.color ?? undefined }}>{firstName(m.display_name)}</span>
                    <span className="font-display tracking-tight text-xl font-extrabold">{fmtScore(s.weighted)}</span>
                  </div>
                  <p className="whitespace-pre-line text-[15px] leading-relaxed text-soft">{s.writeup}</p>
                </article>
              ))
            )}
          </section>
        </>
      )}
    </div>
  )
}
