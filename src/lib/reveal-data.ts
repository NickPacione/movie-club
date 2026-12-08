import 'server-only'
import { resultsFor, type Club, type Movie } from './data'
import { year } from './dates'
import type { RevealData } from '@/components/reveal-overlay'
import { movieAccent } from './poster'
import { firstName } from '@/lib/names'

/** Revealed movies with their founders' average, best first. */
export function rankings(club: Club) {
  return club.movies
    .filter((m) => m.revealed_at)
    .map((m) => ({ movie: m, results: resultsFor(club, m) }))
    .filter((x) => x.results.founderAvg != null)
    .sort((a, b) => b.results.founderAvg! - a.results.founderAvg!)
}

export function revealDataFor(club: Club, movie: Movie): RevealData {
  const r = resultsFor(club, movie)
  const ranked = rankings(club)
  const pos = ranked.findIndex((x) => x.movie.id === movie.id)
  const picker = movie.picked_by ? firstName(club.memberById.get(movie.picked_by)?.display_name) : null
  return {
    movieId: movie.id,
    title: movie.title,
    subtitle: [picker ? `${picker}'s pick` : null, year(movie.release_date)].filter(Boolean).join(' · '),
    founders: r.founderScores.map((f) => ({ name: firstName(f.member.display_name), color: f.member.color ?? '#F4F1EC', score: f.score.weighted! })),
    club: r.founderAvg,
    accent: movieAccent(movie),
    rankNote: pos < 0 ? null : pos === 0 ? 'New #1 of all time' : `#${pos + 1} of ${ranked.length} all time`,
  }
}
