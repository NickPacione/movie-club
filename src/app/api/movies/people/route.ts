import { getMember } from '@/lib/session'
import { findPeople } from '@/lib/movie-search'

/** GET /api/movies/people?q=&role=director|actor (founders only) */
export async function GET(request: Request) {
  const member = await getMember()
  if (member?.role !== 'founder') return Response.json({ error: 'Please sign in again.' }, { status: 401 })
  const p = new URL(request.url).searchParams
  const q = (p.get('q') ?? '').trim().slice(0, 100)
  if (q.length < 2) return Response.json({ people: [] })
  try {
    return Response.json({ people: await findPeople(q, p.get('role') === 'director' ? 'director' : 'actor') })
  } catch (e) {
    return Response.json({ error: e instanceof Error ? e.message : 'Search failed.' }, { status: 502 })
  }
}
