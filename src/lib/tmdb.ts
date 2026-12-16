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

/**
 * Picks a movie's accent colour from its poster: the most prominent saturated hue,
 * then lightened and softened so it always reads well on the app's dark greys.
 */
export async function posterAccent(posterPath: string): Promise<string | null> {
  const res = await fetch(`https://image.tmdb.org/t/p/w92${posterPath}`)
  if (!res.ok) return null
  const sharp = (await import('sharp')).default
  const { data } = await sharp(Buffer.from(await res.arrayBuffer())).resize(24, 36, { fit: 'fill' }).removeAlpha().raw().toBuffer({ resolveWithObject: true })
  const bins = Array.from({ length: 12 }, () => ({ w: 0, h: 0, s: 0 }))
  for (let i = 0; i < data.length; i += 3) {
    const [h, s, l] = rgbToHsl(data[i], data[i + 1], data[i + 2])
    if (l < 0.12 || l > 0.92 || s < 0.15) continue // skip near-black, near-white and greys
    const w = s * (1 - Math.abs(l - 0.5))
    const b = bins[Math.floor(h * 12) % 12]
    b.w += w; b.h += h * w; b.s += s * w
  }
  const best = bins.reduce((a, b) => (b.w > a.w ? b : a))
  if (best.w === 0) return null // black-and-white poster: use the fallback
  const hue = best.h / best.w
  const sat = Math.min(0.55, Math.max(0.28, best.s / best.w))
  return hslToHex(hue, sat, 0.68)
}

function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
  r /= 255; g /= 255; b /= 255
  const max = Math.max(r, g, b), min = Math.min(r, g, b), l = (max + min) / 2
  if (max === min) return [0, 0, l]
  const d = max - min
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min)
  const h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4
  return [h / 6, s, l]
}

function hslToHex(h: number, s: number, l: number) {
  const f = (n: number) => {
    const k = (n + h * 12) % 12
    const c = l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1))
    return Math.round(c * 255).toString(16).padStart(2, '0')
  }
  return `#${f(0)}${f(8)}${f(4)}`
}

export type Provider = { name: string; logo: string | null }
export type MovieInfo = {
  overview: string | null
  tagline: string | null
  director: string | null
  cast: string[]
  certification: string | null
  watch: { stream: Provider[]; rent: Provider[]; buy: Provider[]; link: string | null }
  wikipedia_url: string | null
}

type InfoResponse = {
  overview: string | null
  tagline: string | null
  credits?: { cast: { name: string; order: number }[]; crew: { name: string; job: string }[] }
  release_dates?: { results: { iso_3166_1: string; release_dates: { certification: string }[] }[] }
  'watch/providers'?: {
    results: Record<string, { link?: string; flatrate?: P[]; rent?: P[]; buy?: P[] }>
  }
  external_ids?: { wikidata_id: string | null }
}
type P = { provider_name: string; logo_path: string | null; display_priority: number }

/**
 * Spoiler-light context for a movie: TMDB's short synopsis and tagline, director and top cast,
 * rating, and where to watch it in Canada. Cached for a day.
 */
export async function movieInfo(tmdbId: number, knownWikipedia: string | null): Promise<MovieInfo> {
  const d = await tmdb<InfoResponse>(`/movie/${tmdbId}`, { append_to_response: 'credits,release_dates,watch/providers,external_ids' })
  const providers = (list?: P[]) =>
    (list ?? [])
      .sort((a, b) => a.display_priority - b.display_priority)
      .slice(0, 4)
      .map((p) => ({ name: p.provider_name, logo: p.logo_path ? `https://image.tmdb.org/t/p/w92${p.logo_path}` : null }))
  const ca = d['watch/providers']?.results?.CA
  const cert =
    d.release_dates?.results.find((r) => r.iso_3166_1 === 'CA')?.release_dates.find((x) => x.certification)?.certification ??
    d.release_dates?.results.find((r) => r.iso_3166_1 === 'US')?.release_dates.find((x) => x.certification)?.certification ??
    null

  let wikipedia_url = knownWikipedia
  const q = d.external_ids?.wikidata_id
  if (!wikipedia_url && q) {
    try {
      const r = await fetch(`https://www.wikidata.org/wiki/Special:EntityData/${q}.json`, { next: { revalidate: 60 * 60 * 24 * 7 } })
      const t = (await r.json())?.entities?.[q]?.sitelinks?.enwiki?.title
      if (t) wikipedia_url = `https://en.wikipedia.org/wiki/${encodeURIComponent(t.replace(/ /g, '_'))}`
    } catch {}
  }

  return {
    overview: d.overview || null,
    tagline: d.tagline || null,
    director: d.credits?.crew.find((c) => c.job === 'Director')?.name ?? null,
    cast: (d.credits?.cast ?? []).sort((a, b) => a.order - b.order).slice(0, 4).map((c) => c.name),
    certification: cert,
    watch: { stream: providers(ca?.flatrate), rent: providers(ca?.rent), buy: providers(ca?.buy), link: ca?.link ?? null },
    wikipedia_url,
  }
}
