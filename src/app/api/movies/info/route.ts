import { getMember } from '@/lib/session'
import { currentMovie, loadClub } from '@/lib/data'
import { movieInfo } from '@/lib/tmdb'

/**
 * GET /api/movies/info?id=<tmdb id>: details for the "About" card.
 * Fetched by the browser after the page is up, so no page ever waits for TMDB.
 * Visitors who aren't signed in can only ask about the movie on the public Home page.
 */
export async function GET(request: Request) {
  const id = Number(new URL(request.url).searchParams.get('id'))
  if (!Number.isInteger(id) || id <= 0) return Response.json({ error: 'Bad id' }, { status: 400 })
  const [member, club] = await Promise.all([getMember(), loadClub()])
  if (!member && currentMovie(club)?.tmdb_id !== id) return Response.json({ error: 'Please sign in.' }, { status: 401 })
  try {
    const known = club.movies.find((m) => m.tmdb_id === id)?.wikipedia_url ?? null
    return Response.json(await movieInfo(id, known), { headers: { 'Cache-Control': 'private, max-age=86400' } })
  } catch {
    return Response.json({ error: 'Unavailable' }, { status: 502 })
  }
}
