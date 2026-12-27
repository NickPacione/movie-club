/** Filter choices for the movie finder, shared by the screen and the search API. */
export const GENRES = [
  [28, 'Action'], [12, 'Adventure'], [16, 'Animation'], [35, 'Comedy'], [80, 'Crime'], [99, 'Documentary'],
  [18, 'Drama'], [10751, 'Family'], [14, 'Fantasy'], [36, 'History'], [27, 'Horror'], [10402, 'Music'],
  [9648, 'Mystery'], [10749, 'Romance'], [878, 'Sci-Fi'], [53, 'Thriller'], [10752, 'War'], [37, 'Western'],
] as const

export const LENGTHS = {
  short: { label: 'Under 90 min', min: 1, max: 89 },
  medium: { label: '90–120 min', min: 90, max: 120 },
  long: { label: '2–2½ hours', min: 121, max: 150 },
  epic: { label: 'Over 2½ hours', min: 151, max: 600 },
} as const
export type LengthKey = keyof typeof LENGTHS

export const DECADES = [2020, 2010, 2000, 1990, 1980, 1970, 1960, 1950, 1940, 1930, 1920] as const

export const SORTS = { known: 'Best known', rated: 'Top rated', newest: 'Newest' } as const
export type SortKey = keyof typeof SORTS

export type Filters = {
  q: string
  genre: number | null
  length: LengthKey | null
  decade: number | null
  director: number | null
  actor: number | null
  sort: SortKey
}

export type FoundMovie = {
  id: number
  title: string
  year: string
  genre: string
  poster_path: string | null
  /** Start date of the club's window for it, when the club has already watched or scheduled it */
  clubDate: string | null
  clubState: 'watched' | 'scheduled' | null
}
