import 'server-only'
import { revalidateTag } from 'next/cache'
import { after } from 'next/server'
import { db } from './supabase'
import { CLUB_TAG } from './data'

const refreshClub = () => revalidateTag(CLUB_TAG, { expire: 0 })
import { emailScoreReady, emailSlateReady } from './email'
import { fmtDate, founderSlots, today } from './dates'
import { posterAccent } from './tmdb'
import { firstTime, pushToClub } from './push'
import { firstName } from './names'

/** Reveals a movie once (the update only succeeds while revealed_at is still empty) and emails the founders. */
async function reveal(movieId: string, reason: 'all_founders' | 'window_closed') {
  const { data } = await db()
    .from('movies')
    .update({ revealed_at: new Date().toISOString(), reveal_reason: reason })
    .eq('id', movieId)
    .is('revealed_at', null)
    .select('id,title')
  const movie = data?.[0]
  if (!movie) return false
  refreshClub()
  after(async () => {
    await pushToClub({ title: 'The verdict is in', body: `The score for ${movie.title} is ready. Tap to see the reveal.`, url: '/', tag: `reveal-${movie.id}` })
    await emailScoreReady(movie.title, movie.id, reason).catch((e) => console.error('[reveal] email failed', e))
  })
  return true
}

/** Daily job: announce any movie whose window starts today (once). */
export async function announceWindowStarts() {
  const { data } = await db().from('movies').select('id,title,ends_on,picked_by').eq('starts_on', today())
  let n = 0
  for (const m of data ?? []) {
    if (!(await firstTime(`window:${m.id}`))) continue
    const { data: who } = m.picked_by ? await db().from('members').select('display_name').eq('id', m.picked_by).maybeSingle() : { data: null }
    const picker = firstName(who?.display_name)
    await pushToClub({
      title: `Now showing: ${m.title}`,
      body: `${picker ? `${picker}'s pick. ` : ''}You have until ${fmtDate(m.ends_on, { month: 'short', day: 'numeric' })} to watch and score it.`,
      url: `/movies/${m.id}`,
      tag: `window-${m.id}`,
    })
    n++
  }
  return n
}

/** Called after every score submission: reveals as soon as all founders are in. */
export async function revealIfAllFoundersIn(movieId: string) {
  const [{ data: founders }, { data: rows }] = await Promise.all([
    db().from('members').select('id').eq('role', 'founder'),
    db().from('scores').select('member_id').eq('movie_id', movieId).not('submitted_at', 'is', null),
  ])
  const submitted = new Set((rows ?? []).map((r) => r.member_id))
  const all = (founders ?? []).length > 0 && (founders ?? []).every((f) => submitted.has(f.id))
  return all ? reveal(movieId, 'all_founders') : false
}

/** Daily job: reveal every movie whose window has closed, whoever has scored. */
export async function revealClosedWindows() {
  const { data } = await db().from('movies').select('id').is('revealed_at', null).lt('ends_on', today())
  let n = 0
  for (const m of data ?? []) if (await reveal(m.id, 'window_closed')) n++
  return n
}

/** Called after each founder submits their picks: when everyone is in, the year's schedule is created. */
export async function createSlateIfReady(year: number) {
  const [{ data: founders }, { data: subs }, { data: slate }] = await Promise.all([
    db().from('members').select('id,rotation_order').eq('role', 'founder'),
    db().from('slate_submissions').select('member_id').eq('slate_year', year),
    db().from('slates').select('revealed_at').eq('slate_year', year).maybeSingle(),
  ])
  if (slate?.revealed_at) return false
  const done = new Set((subs ?? []).map((s) => s.member_id))
  if (!founders?.length || !founders.every((f) => done.has(f.id))) return false

  const { data: picks } = await db().from('picks').select('*').eq('slate_year', year).order('slot')
  const rows = founders.flatMap((f) => {
    const dates = founderSlots(year, f.rotation_order ?? 1)
    return (picks ?? [])
      .filter((p) => p.member_id === f.id)
      .map((p, i) => ({
        title: p.title,
        genre: p.genre,
        runtime_minutes: p.runtime_minutes,
        release_date: p.release_date,
        wikipedia_url: p.wikipedia_url,
        tmdb_id: p.tmdb_id,
        poster_path: p.poster_path,
        picked_by: f.id,
        starts_on: dates[i].starts,
        ends_on: dates[i].ends,
        slate_year: year,
      }))
  })
  const { error } = await db().from('movies').upsert(rows, { onConflict: 'starts_on' })
  if (error) throw error
  await db().from('slates').upsert({ slate_year: year, revealed_at: new Date().toISOString() })
  refreshClub()
  // Poster colours (24 downloads) are filled in just after; movies use a fallback colour until then
  after(async () => {
    await Promise.all(
      rows.map(async (r) => {
        const accent = r.poster_path ? await posterAccent(r.poster_path).catch(() => null) : null
        if (accent) await db().from('movies').update({ accent_color: accent }).eq('starts_on', r.starts_on)
      }),
    )
    refreshClub()
    await emailSlateReady(year).catch((e) => console.error('[slate] email failed', e))
  })
  return true
}
