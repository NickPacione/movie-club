import { getMember } from '@/lib/session'
import { loadClub } from '@/lib/data'
import { findMovies, genreNames } from '@/lib/movie-search'
import { DECADES, GENRES, LENGTHS, SORTS, type FoundMovie, type LengthKey, type SortKey } from '@/lib/movie-filters'
import { normTitle } from '@/lib/tmdb'
import { today } from '@/lib/dates'

const int = (v: string | null) => (v && /^\d+$/.test(v) ? Number(v) : null)

/** GET /api/movies/search?q=&genre=&length=&decade=&director=&actor=&sort=&page= (founders only) */
export async function GET(request: Request) {
  const member = await getMember()
  if (member?.role !== 'founder') return Response.json({ error: 'Please sign in again.' }, { status: 401 })
  const p = new URL(request.url).searchParams
  const genre = int(p.get('genre'))
  const decade = int(p.get('decade'))
  const length = p.get('length') ?? ''
  const sort = p.get('sort') ?? ''
  try {
    const [{ movies, more }, club] = await Promise.all([
      findMovies(
        {
          q: (p.get('q') ?? '').trim().slice(0, 100),
          genre: GENRES.some(([id]) => id === genre) ? genre : null,
          decade: DECADES.some((d) => d === decade) ? decade : null,
          length: Object.hasOwn(LENGTHS, length) ? (length as LengthKey) : null,
          director: int(p.get('director')),
          actor: int(p.get('actor')),
          sort: Object.hasOwn(SORTS, sort) ? (sort as SortKey) : 'known',
        },
        Math.min(50, Math.max(1, int(p.get('page')) ?? 1)),
      ),
      loadClub(),
    ])
    const now = today()
    const found: FoundMovie[] = movies.map((m) => {
      const y = m.release_date?.slice(0, 4) ?? ''
      const club_ = club.movies.find(
        (c) => c.tmdb_id === m.id || (!c.tmdb_id && normTitle(c.title) === normTitle(m.title) && (!c.release_date || c.release_date.slice(0, 4) === y)),
      )
      return {
        id: m.id, title: m.title, year: y, genre: genreNames(m.genre_ids ?? []), poster_path: m.poster_path,
        clubDate: club_?.starts_on ?? null,
        clubState: club_ ? (club_.starts_on <= now ? 'watched' : 'scheduled') : null,
      }
    })
    return Response.json({ movies: found, more })
  } catch (e) {
    return Response.json({ error: e instanceof Error ? e.message : 'Movie search failed.' }, { status: 502 })
  }
}
