import 'server-only'
import { tmdb } from './tmdb'
import { GENRES, LENGTHS, type Filters } from './movie-filters'

export type RawMovie = {
  id: number
  title: string
  release_date?: string
  poster_path: string | null
  genre_ids: number[]
  vote_count: number
  vote_average: number
}
type Page = { results: RawMovie[]; page: number; total_pages: number }
type Credits = {
  cast: (RawMovie & { order?: number })[]
  crew: (RawMovie & { job: string })[]
}

/** "Main actor" means billed in the top five, so cameos and bit parts don't clutter the list. */
const TOP_BILLED = 5
const PAGE_SIZE = 20

const plain = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
const yearOf = (m: RawMovie) => Number(m.release_date?.slice(0, 4)) || 0

export const genreNames = (ids: number[]) =>
  ids.map((id) => GENRES.find(([g]) => g === id)?.[1]).filter(Boolean).slice(0, 2).join('/')

function matches(m: RawMovie, f: Filters) {
  if (f.genre && !m.genre_ids?.includes(f.genre)) return false
  if (f.decade && (yearOf(m) < f.decade || yearOf(m) > f.decade + 9)) return false
  if (f.q && !plain(m.title).includes(plain(f.q))) return false
  return true
}

function sorter(f: Filters) {
  if (f.sort === 'newest') return (a: RawMovie, b: RawMovie) => (b.release_date ?? '').localeCompare(a.release_date ?? '')
  // A handful of votes can make an obscure title look like a 10, so lightly-voted movies rank last
  if (f.sort === 'rated') return (a: RawMovie, b: RawMovie) => Number(b.vote_count >= 200) - Number(a.vote_count >= 200) || b.vote_average - a.vote_average
  return (a: RawMovie, b: RawMovie) => b.vote_count - a.vote_count
}

const dedupe = (list: RawMovie[]) => [...new Map(list.map((m) => [m.id, m])).values()]

/** Keeps movies of the right length. Lists don't include runtimes, so each candidate is looked up (cached for a day). */
async function filterByLength(list: RawMovie[], f: Filters) {
  if (!f.length) return list
  const { min, max } = LENGTHS[f.length]
  const checked = await Promise.all(
    list.slice(0, 60).map(async (m) => {
      const d = await tmdb<{ runtime: number | null }>(`/movie/${m.id}`).catch(() => null)
      return d?.runtime && d.runtime >= min && d.runtime <= max ? m : null
    }),
  )
  return checked.filter((m): m is RawMovie => !!m)
}

const slicePage = (list: RawMovie[], page: number) => ({
  movies: list.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE),
  more: list.length > page * PAGE_SIZE,
})

/**
 * Finds movies by title, filters, or both. TMDB can't combine a title with filters in one request, so:
 *  - a director or actor: take their filmography and filter it here
 *  - a title: search by title and filter the matches here
 *  - filters only: TMDB's own "discover" does the work
 */
export async function findMovies(f: Filters, page: number): Promise<{ movies: RawMovie[]; more: boolean }> {
  const now = new Date().toISOString().slice(0, 10)
  const released = (m: RawMovie) => !!m.release_date && m.release_date <= now

  if (f.director || f.actor) {
    const lists = await Promise.all([
      f.director ? tmdb<Credits>(`/person/${f.director}/movie_credits`).then((c) => c.crew.filter((m) => m.job === 'Director') as RawMovie[]) : null,
      f.actor ? tmdb<Credits>(`/person/${f.actor}/movie_credits`).then((c) => c.cast.filter((m) => (m.order ?? 0) < TOP_BILLED) as RawMovie[]) : null,
    ])
    const [byDirector, byActor] = lists
    let list = byDirector ?? byActor ?? []
    if (byDirector && byActor) {
      const ids = new Set(byActor.map((m) => m.id))
      list = byDirector.filter((m) => ids.has(m.id))
    }
    list = dedupe(list).filter((m) => released(m) && matches(m, f)).sort(sorter(f))
    return slicePage(await filterByLength(list, f), page)
  }

  if (f.q) {
    const first = await tmdb<Page>('/search/movie', { query: f.q, include_adult: 'false' })
    const filtering = !!(f.genre || f.decade || f.length)
    if (!filtering && f.sort === 'known') {
      // Plain title search: keep TMDB's own relevance order
      const p = page === 1 ? first : await tmdb<Page>('/search/movie', { query: f.q, include_adult: 'false', page: String(page) })
      return { movies: p.results, more: p.page < p.total_pages }
    }
    const rest = await Promise.all(
      Array.from({ length: Math.min(first.total_pages, 3) - 1 }, (_, i) => tmdb<Page>('/search/movie', { query: f.q, include_adult: 'false', page: String(i + 2) })),
    )
    // The title already matched on TMDB's side (it also knows alternate titles), so only apply the other filters
    let list = dedupe([first, ...rest].flatMap((p) => p.results)).filter((m) => matches(m, { ...f, q: '' }))
    if (f.sort !== 'known') list = list.sort(sorter(f))
    return slicePage(await filterByLength(list, f), page)
  }

  const params: Record<string, string> = {
    include_adult: 'false',
    include_video: 'false',
    page: String(page),
    sort_by: { known: 'vote_count.desc', rated: 'vote_average.desc', newest: 'primary_release_date.desc' }[f.sort],
    'vote_count.gte': { known: '50', rated: '500', newest: '50' }[f.sort],
    'primary_release_date.lte': now,
  }
  if (f.genre) params.with_genres = String(f.genre)
  if (f.length) {
    params['with_runtime.gte'] = String(LENGTHS[f.length].min)
    params['with_runtime.lte'] = String(LENGTHS[f.length].max)
  }
  if (f.decade) {
    params['primary_release_date.gte'] = `${f.decade}-01-01`
    const end = `${f.decade + 9}-12-31`
    params['primary_release_date.lte'] = end < now ? end : now
  }
  const p = await tmdb<Page>('/discover/movie', params)
  return { movies: p.results, more: p.page < Math.min(p.total_pages, 500) }
}

export type Person = { id: number; name: string; known: string; photo: string | null }

/** People matching a name, directors first when looking for a director. */
export async function findPeople(q: string, role: 'director' | 'actor'): Promise<Person[]> {
  const d = await tmdb<{ results: { id: number; name: string; known_for_department?: string; profile_path: string | null; known_for?: { title?: string }[] }[] }>(
    '/search/person', { query: q, include_adult: 'false' },
  )
  const dept = role === 'director' ? 'Directing' : 'Acting'
  return d.results
    .map((p, i) => ({ p, i }))
    .sort((a, b) => Number(b.p.known_for_department === dept) - Number(a.p.known_for_department === dept) || a.i - b.i)
    .slice(0, 6)
    .map(({ p }) => ({ id: p.id, name: p.name, photo: p.profile_path, known: (p.known_for ?? []).map((k) => k.title).filter(Boolean).slice(0, 2).join(', ') }))
}
