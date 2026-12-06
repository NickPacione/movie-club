import 'server-only'

const BASE = 'https://api.themoviedb.org/3'

async function tmdb<T>(path: string, params: Record<string, string> = {}): Promise<T> {
  const token = process.env.TMDB_READ_TOKEN?.trim()
  if (!token) throw new Error('TMDB_READ_TOKEN is not set in Vercel')
  const qs = new URLSearchParams({ language: 'en-US', ...params })
  const res = await fetch(`${BASE}${path}?${qs}`, {
    headers: { Authorization: `Bearer ${token}`, accept: 'application/json' },
    next: { revalidate: 60 * 60 * 24 },
  })
  if (res.status === 401) throw new Error('TMDB rejected the token. Check TMDB_READ_TOKEN is the long "API Read Access Token".')
  if (!res.ok) throw new Error(`TMDB returned an error (${res.status})`)
  return res.json() as Promise<T>
}

export type TmdbHit = { id: number; title: string; release_date: string; poster_path: string | null; popularity: number }

export async function searchMovies(query: string) {
  const data = await tmdb<{ results: TmdbHit[] }>('/search/movie', { query, include_adult: 'false' })
  return data.results.slice(0, 8)
}

type Details = {
  id: number
  title: string
  release_date: string
  runtime: number | null
  poster_path: string | null
  genres: { name: string }[]
  external_ids?: { wikidata_id: string | null }
}

/** Full details, plus the English Wikipedia link found through Wikidata. */
export async function movieDetails(id: number) {
  const d = await tmdb<Details>(`/movie/${id}`, { append_to_response: 'external_ids' })
  let wikipedia_url: string | null = null
  const q = d.external_ids?.wikidata_id
  if (q) {
    try {
      const r = await fetch(`https://www.wikidata.org/wiki/Special:EntityData/${q}.json`, { next: { revalidate: 60 * 60 * 24 * 7 } })
      const j = await r.json()
      const t = j?.entities?.[q]?.sitelinks?.enwiki?.title
      if (t) wikipedia_url = `https://en.wikipedia.org/wiki/${encodeURIComponent(t.replace(/ /g, '_'))}`
    } catch {
      // leave it blank; the picker can paste one
    }
  }
  return {
    tmdb_id: d.id,
    title: d.title,
    release_date: d.release_date || null,
    runtime_minutes: d.runtime || null,
    genre: d.genres.slice(0, 2).map((g) => g.name).join('/') || null,
    poster_path: d.poster_path,
    wikipedia_url,
  }
}

export const normTitle = (t: string) => t.toLowerCase().replace(/^the\s+/, '').replace(/[^a-z0-9]/g, '')
