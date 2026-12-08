import { notFound, redirect } from 'next/navigation'
import type { Metadata } from 'next'
import { loadClub, myScore } from '@/lib/data'
import { requireMember } from '@/lib/session'
import { today, year } from '@/lib/dates'
import { CATEGORIES, type CategoryValues } from '@/lib/scoring'
import { movieAccent, posterUrl, tileColor } from '@/lib/poster'
import { ScoreFlow } from '@/components/score-flow'
import { firstName } from '@/lib/names'

export const dynamic = 'force-dynamic'
export const metadata: Metadata = { title: 'Score' }

export default async function ScorePage({ params }: PageProps<'/movies/[id]/score'>) {
  const { id } = await params
  const member = await requireMember(`/movies/${id}/score`)
  const club = await loadClub()
  const movie = club.movies.find((m) => m.id === id)
  if (!movie) notFound()
  if (movie.starts_on > today()) redirect(`/movies/${id}`)

  const mine = myScore(club, member.id, id)
  if (movie.revealed_at && mine?.submitted_at) redirect(`/movies/${id}`)

  const initial = mine?.submitted_at ? (Object.fromEntries(CATEGORIES.map((c) => [c.key, mine[c.key]])) as CategoryValues) : null
  const submittedFounders = new Set(club.scores.filter((s) => s.movie_id === id && s.submitted_at).map((s) => s.member_id))
  const waitingOn = club.founders.filter((f) => f.id !== member.id && !submittedFounders.has(f.id)).map((f) => firstName(f.display_name))
  const picker = movie.picked_by ? firstName(club.memberById.get(movie.picked_by)?.display_name) : null

  return (
    <ScoreFlow
      movieId={movie.id}
      title={movie.title}
      subtitle={[picker && `${picker}'s pick`, year(movie.release_date)].filter(Boolean).join(' · ')}
      posterUrl={posterUrl(movie.poster_path, 'w780')}
      tile={tileColor(movie.title)}
      accent={movieAccent(movie)}
      initial={initial}
      initialWriteup={mine?.writeup ?? ''}
      watched={!!mine?.watched_at}
      editing={!!mine?.submitted_at && !movie.revealed_at}
      late={!!movie.revealed_at}
      waitingOn={waitingOn}
    />
  )
}
