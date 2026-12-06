import 'server-only'
import { cache } from 'react'
import { db } from './supabase'
import { average, CATEGORIES, type CategoryValues } from './scoring'
import { today } from './dates'

export type Member = {
  id: string
  email: string | null
  display_name: string
  role: 'founder' | 'friend'
  is_admin: boolean
  color: string | null
  rotation_order: number | null
  created_at: string
}

export type Movie = {
  id: string
  title: string
  release_date: string | null
  runtime_minutes: number | null
  genre: string | null
  tmdb_id: number | null
  poster_path: string | null
  wikipedia_url: string | null
  picked_by: string | null
  starts_on: string
  ends_on: string
  slate_year: number
  revealed_at: string | null
  reveal_reason: 'all_founders' | 'window_closed' | null
}

export type Score = CategoryValues & {
  movie_id: string
  member_id: string
  weighted: number | null
  writeup: string | null
  watched_at: string | null
  submitted_at: string | null
  is_late: boolean
  is_historical: boolean
}

const num = (v: unknown) => (v == null ? null : Number(v))

function toScore(r: Record<string, unknown>): Score {
  const s = { ...r } as Record<string, unknown>
  for (const c of CATEGORIES) s[c.key] = num(r[c.key])
  s.weighted = num(r.weighted)
  return s as Score
}

/** The whole club fits comfortably in memory, so each request loads it once. */
export const loadClub = cache(async () => {
  const [m, mv, sc] = await Promise.all([
    db().from('members').select('id,email,display_name,role,is_admin,color,rotation_order,created_at'),
    db().from('movies').select('*').order('starts_on'),
    db().from('scores').select('*'),
  ])
  if (m.error) throw m.error
  if (mv.error) throw mv.error
  if (sc.error) throw sc.error
  const members = m.data as Member[]
  const movies = mv.data as Movie[]
  const scores = (sc.data as Record<string, unknown>[]).map(toScore)
  const byId = new Map(members.map((x) => [x.id, x]))
  const founders = members.filter((x) => x.role === 'founder').sort((a, b) => (a.rotation_order ?? 9) - (b.rotation_order ?? 9))
  return { members, movies, scores, memberById: byId, founders }
})

export type Club = Awaited<ReturnType<typeof loadClub>>

export type Results = {
  revealed: boolean
  founderAvg: number | null
  publicAvg: number | null
  founderScores: { member: Member; score: Score }[]
  publicCount: number
  founderSubmitted: number
  categoryAvgs: { key: string; label: string; weight: number; avg: number }[]
}

/** Scores for one movie. Nothing but submission counts is exposed until the movie is revealed. */
export function resultsFor(club: Club, movie: Movie): Results {
  const submitted = club.scores.filter((s) => s.movie_id === movie.id && s.submitted_at && s.weighted != null)
  const founderRows = submitted
    .map((score) => ({ score, member: club.memberById.get(score.member_id)! }))
    .filter((x) => x.member?.role === 'founder')
    .sort((a, b) => (b.score.weighted ?? 0) - (a.score.weighted ?? 0))
  const revealed = !!movie.revealed_at
  return {
    revealed,
    founderSubmitted: founderRows.length,
    founderAvg: revealed ? average(founderRows.map((x) => x.score.weighted!)) : null,
    publicAvg: revealed ? average(submitted.map((s) => s.weighted!)) : null,
    publicCount: submitted.length,
    founderScores: revealed ? founderRows : [],
    categoryAvgs: revealed
      ? CATEGORIES.map((c) => ({ key: c.key, label: c.label, weight: c.weight, avg: average(founderRows.map((x) => x.score[c.key])) ?? 0 }))
      : [],
  }
}

export function currentMovie(club: Club, on = today()) {
  return club.movies.find((m) => m.starts_on <= on && m.ends_on >= on) ?? null
}

export function nextMovie(club: Club, on = today()) {
  return club.movies.find((m) => m.starts_on > on) ?? null
}

export function myScore(club: Club, memberId: string, movieId: string) {
  return club.scores.find((s) => s.member_id === memberId && s.movie_id === movieId) ?? null
}

/** Movies whose window has started that this member hasn't scored yet. */
export function backlogFor(club: Club, memberId: string, on = today()) {
  return club.movies.filter((m) => m.starts_on <= on && !club.scores.some((s) => s.movie_id === m.id && s.member_id === memberId && s.submitted_at))
}

export async function latestSlateYear(): Promise<number> {
  const { data } = await db().from('slates').select('slate_year').not('revealed_at', 'is', null).order('slate_year', { ascending: false }).limit(1)
  return data?.[0]?.slate_year ?? new Date().getFullYear()
}
