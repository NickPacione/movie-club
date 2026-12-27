import 'server-only'
import { resultsFor, type Club, type Member, type Movie } from './data'
import { CATEGORIES, average } from './scoring'
import { fmtDate, today } from './dates'
import { firstName } from './names'
import { movieAccent } from './poster'
import { tmdb } from './tmdb'

export type WMovie = { title: string; poster: string | null; accent: string; year: string; score: number | null; picker: string }
type Who = { name: string; color: string }
type Named = { name: string; count: number; titles: string[]; score: number | null }

export type WrappedData = {
  year: number
  movies: WMovie[]
  minutes: number
  marathonEnds: string
  longest: (WMovie & { minutes: number }) | null
  shortest: (WMovie & { minutes: number }) | null
  oldest: WMovie | null
  newest: WMovie | null
  decades: { label: string; count: number }[]
  genres: { name: string; count: number }[]
  directors: Named[]
  actors: Named[]
  top: WMovie[]
  bottom: WMovie | null
  awards: { label: string; title: string; score: number }[]
  split: { movie: WMovie; scores: (Who & { score: number })[]; gap: number } | null
  agreed: { title: string; gap: number } | null
  critics: (Who & { avg: number; count: number })[]
  twins: { a: Who; b: Who; gap: number; shared: number } | null
  you: { name: string; count: number; hours: number; best: WMovie; bestScore: number; worst: string; worstScore: number; category: string; hotTake: { title: string; mine: number; others: number } | null } | null
  ranking: (Who & { avg: number; picks: number; best: string; bestScore: number })[]
}

type Film = {
  genres: { name: string }[]
  credits?: { cast: { id: number; name: string; order: number; character?: string }[]; crew: { id: number; name: string; job: string }[] }
}

/** Movies of a year that count towards its Wrapped: everything whose window has started. */
export const wrappedMovies = (club: Club, year: number, on = today()) => club.movies.filter((m) => m.slate_year === year && m.starts_on <= on)

/**
 * Everything the slideshow shows for one year, from one member's point of view.
 * Scores are only used for movies that have been revealed, so nothing leaks early.
 */
export async function buildWrapped(club: Club, year: number, member: Member): Promise<WrappedData> {
  const list = wrappedMovies(club, year)
  const who = (m: Member): Who => ({ name: firstName(m.display_name), color: m.color ?? '#EDE8DF' })
  const results = new Map(list.map((m) => [m.id, resultsFor(club, m)]))
  const view = (m: Movie): WMovie => ({
    title: m.title, poster: m.poster_path, accent: movieAccent(m), year: m.release_date?.slice(0, 4) ?? '',
    score: results.get(m.id)!.founderAvg, picker: m.picked_by ? firstName(club.memberById.get(m.picked_by)?.display_name) : '',
  })
  const scored = list.filter((m) => results.get(m.id)!.founderAvg != null)
  const avgOf = (m: Movie) => results.get(m.id)!.founderAvg!
  const byScore = [...scored].sort((a, b) => avgOf(b) - avgOf(a))
  const timed = list.filter((m) => m.runtime_minutes).sort((a, b) => b.runtime_minutes! - a.runtime_minutes!)
  const minutes = timed.reduce((s, m) => s + m.runtime_minutes!, 0)
  const dated = list.filter((m) => m.release_date).sort((a, b) => a.release_date!.localeCompare(b.release_date!))

  // Genres, directors and cast come from TMDB (kept for a month). If it's unavailable those slides are skipped.
  const films = await Promise.all(
    list.map(async (m) => ({ m, film: m.tmdb_id ? await tmdb<Film>(`/movie/${m.tmdb_id}`, { append_to_response: 'credits' }, 30).catch(() => null) : null })),
  )
  const genreCount = new Map<string, number>()
  const directors = new Map<number, { name: string; in: Movie[] }>()
  const actors = new Map<number, { name: string; in: Movie[]; billing: number }>()
  for (const { m, film } of films) {
    const genres = film?.genres.map((g) => (g.name === 'Science Fiction' ? 'Sci-Fi' : g.name)) ?? m.genre?.split('/').map((g) => g.trim()) ?? []
    for (const g of new Set(genres)) genreCount.set(g, (genreCount.get(g) ?? 0) + 1)
    for (const c of film?.credits?.crew ?? []) {
      if (c.job !== 'Director') continue
      const d = directors.get(c.id) ?? { name: c.name, in: [] }
      if (!d.in.includes(m)) d.in.push(m)
      directors.set(c.id, d)
    }
    for (const c of film?.credits?.cast ?? []) {
      if (c.order >= 40 || /uncredited/i.test(c.character ?? '')) continue
      const a = actors.get(c.id) ?? { name: c.name, in: [], billing: 0 }
      if (!a.in.includes(m)) { a.in.push(m); a.billing += c.order }
      actors.set(c.id, a)
    }
  }
  const named = (p: { name: string; in: Movie[] }): Named => ({
    name: p.name, count: p.in.length, titles: p.in.map((m) => m.title), score: average(p.in.filter((m) => results.get(m.id)!.founderAvg != null).map(avgOf)),
  })

  const decades = new Map<number, number>()
  for (const m of dated) { const d = Math.floor(Number(m.release_date!.slice(0, 4)) / 10) * 10; decades.set(d, (decades.get(d) ?? 0) + 1) }

  const spreads = scored
    .map((m) => ({ m, rows: results.get(m.id)!.founderScores }))
    .filter((x) => x.rows.length >= 2)
    .map((x) => ({ ...x, gap: x.rows[0].score.weighted! - x.rows[x.rows.length - 1].score.weighted! }))
    .sort((a, b) => b.gap - a.gap)

  const given = (id: string) => scored.flatMap((m) => {
    const s = results.get(m.id)!.founderScores.find((r) => r.member.id === id)
    return s ? [{ m, s: s.score }] : []
  })
  const critics = club.founders
    .map((f) => ({ ...who(f), g: given(f.id) }))
    .filter((c) => c.g.length)
    .map(({ g, ...w }) => ({ ...w, avg: average(g.map((x) => x.s.weighted!))!, count: g.length }))
    .sort((a, b) => a.avg - b.avg)

  let twins: WrappedData['twins'] = null
  club.founders.forEach((a, i) => club.founders.slice(i + 1).forEach((b) => {
    const theirs = new Map(given(b.id).map((x) => [x.m.id, x.s.weighted!]))
    const gaps = given(a.id).flatMap((x) => (theirs.has(x.m.id) ? [Math.abs(x.s.weighted! - theirs.get(x.m.id)!)] : []))
    if (gaps.length < 3) return
    const gap = average(gaps)!
    if (!twins || gap < twins.gap) twins = { a: who(a), b: who(b), gap, shared: gaps.length }
  }))

  const mine = given(member.id).sort((a, b) => b.s.weighted! - a.s.weighted!)
  let you: WrappedData['you'] = null
  if (mine.length) {
    const cats = CATEGORIES.map((c) => ({ label: c.label, avg: average(mine.map((x) => x.s[c.key]))! })).sort((a, b) => b.avg - a.avg)
    const takes = mine.flatMap((x) => {
      const others = results.get(x.m.id)!.founderScores.filter((r) => r.member.id !== member.id).map((r) => r.score.weighted!)
      return others.length ? [{ title: x.m.title, mine: x.s.weighted!, others: average(others)! }] : []
    }).sort((a, b) => Math.abs(b.mine - b.others) - Math.abs(a.mine - a.others))
    const last = mine[mine.length - 1]
    you = {
      name: firstName(member.display_name), count: mine.length, hours: Math.round(mine.reduce((s, x) => s + (x.m.runtime_minutes ?? 0), 0) / 60),
      best: view(mine[0].m), bestScore: mine[0].s.weighted!, worst: last.m.title, worstScore: last.s.weighted!, category: cats[0].label, hotTake: takes[0] ?? null,
    }
  }

  const ranking = club.founders.flatMap((f) => {
    const picks = byScore.filter((m) => m.picked_by === f.id)
    return picks.length ? [{ ...who(f), avg: average(picks.map(avgOf))!, picks: picks.length, best: picks[0].title, bestScore: avgOf(picks[0]) }] : []
  }).sort((a, b) => b.avg - a.avg)

  const end = new Date(Date.UTC(year, 0, 1) + minutes * 60_000)
  const withMinutes = (m: Movie | undefined) => (m ? { ...view(m), minutes: m.runtime_minutes! } : null)
  const closest = spreads[spreads.length - 1]
  return {
    year, movies: list.map(view), minutes,
    marathonEnds: `${fmtDate(end.toISOString(), { month: 'long', day: 'numeric' })} at ${end.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone: 'UTC' })}`,
    longest: withMinutes(timed[0]), shortest: withMinutes(timed[timed.length - 1]),
    oldest: dated[0] ? view(dated[0]) : null, newest: dated.length ? view(dated[dated.length - 1]) : null,
    decades: [...decades].sort((a, b) => a[0] - b[0]).map(([d, count]) => ({ label: `${d}s`, count })),
    genres: [...genreCount].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count || a.name.localeCompare(b.name)).slice(0, 5),
    directors: [...directors.values()].map(named).filter((d) => d.count >= 2).sort((a, b) => b.count - a.count || (b.score ?? 0) - (a.score ?? 0)).slice(0, 4),
    actors: [...actors.values()].filter((a) => a.in.length >= 2).sort((a, b) => b.in.length - a.in.length || a.billing - b.billing).slice(0, 5).map(named),
    top: byScore.slice(0, 5).map(view), bottom: byScore.length > 5 ? view(byScore[byScore.length - 1]) : null,
    awards: byScore.length < 3 ? [] : CATEGORIES.map((c) => {
      const best = byScore.map((m) => ({ m, v: results.get(m.id)!.categoryAvgs.find((x) => x.key === c.key)!.avg })).sort((a, b) => b.v - a.v)[0]
      return { label: c.label, title: best.m.title, score: best.v }
    }),
    split: spreads[0] ? { movie: view(spreads[0].m), gap: spreads[0].gap, scores: spreads[0].rows.map((r) => ({ ...who(r.member), score: r.score.weighted! })) } : null,
    agreed: closest && closest !== spreads[0] ? { title: closest.m.title, gap: closest.gap } : null,
    critics, twins, you, ranking,
  }
}

/** For the admin: whose scores are still missing for the year, since they change the results. */
export function wrappedReadiness(club: Club, year: number) {
  const list = wrappedMovies(club, year)
  return {
    total: list.length,
    unrevealed: list.filter((m) => !m.revealed_at).map((m) => m.title),
    missing: club.founders
      .map((f) => ({ name: firstName(f.display_name), count: list.filter((m) => !club.scores.some((s) => s.movie_id === m.id && s.member_id === f.id && s.submitted_at)).length }))
      .filter((x) => x.count),
  }
}
