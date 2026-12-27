'use server'

import { revalidatePath, updateTag } from 'next/cache'
import { CLUB_TAG, openPickYears } from '@/lib/data'
import { redirect } from 'next/navigation'
import { after } from 'next/server'
import { db, authClient } from '@/lib/supabase'
import { getMember } from '@/lib/session'
import { CATEGORIES, clampScore, WRITEUP_MAX, type CategoryValues } from '@/lib/scoring'
import { createSlateIfReady, revealIfAllFoundersIn } from '@/lib/reveal'
import { today } from '@/lib/dates'
import { movieBasics, movieDetails, movieWikipedia, posterAccent, searchMovies } from '@/lib/tmdb'
import { FRIENDS_ENABLED } from '@/lib/config'
import { siteUrl } from '@/lib/email'
import { firstTime, pushKeys, pushToClub } from '@/lib/push'
import { firstName } from '@/lib/names'

async function mustMember() {
  const m = await getMember()
  if (!m) throw new Error('Please sign in')
  return m
}
async function mustAdmin() {
  const m = await mustMember()
  if (!m.is_admin) throw new Error('Admins only')
  return m
}
async function mustFounder() {
  const m = await mustMember()
  if (m.role !== 'founder') throw new Error('Founders only')
  return m
}

// ── Sign in ────────────────────────────────────────────────────────────────

export type LoginState = { step: 'email' | 'code'; email?: string; needsInvite?: boolean; error?: string }

/** Step 1: email (+ name and invite code for new friends). Sends a 6-digit code. */
export async function requestCode(_: LoginState, form: FormData): Promise<LoginState> {
  const email = String(form.get('email') || '').trim().toLowerCase()
  const code = String(form.get('invite') || '').trim().toUpperCase()
  const name = String(form.get('name') || '').trim().slice(0, 40)
  const nextRaw = String(form.get('next') || '/')
  const next = nextRaw.startsWith('/') && !nextRaw.startsWith('//') ? nextRaw : '/'
  if (!/^\S+@\S+\.\S+$/.test(email)) return { step: 'email', error: 'Enter a valid email.' }

  const { data: existing } = await db().from('members').select('id').eq('email', email).maybeSingle()
  if (!existing && !FRIENDS_ENABLED) return { step: 'email', email, error: "That email isn't on the founders list." }
  if (!existing) {
    if (!code) return { step: 'email', email, needsInvite: true }
    if (!name) return { step: 'email', email, needsInvite: true, error: 'Add your name so the club knows who you are.' }
    const { data: invite } = await db().from('invite_codes').select('*').eq('code', code).maybeSingle()
    if (!invite || !invite.active || invite.uses >= invite.max_uses) return { step: 'email', email, needsInvite: true, error: "That invite code doesn't work." }
    const ins = await db().from('members').insert({ email, display_name: name, role: 'friend' })
    if (ins.error) return { step: 'email', email, needsInvite: true, error: 'Could not create your account. Try again.' }
    await db().from('invite_codes').update({ uses: invite.uses + 1 }).eq('code', code)
    updateTag(CLUB_TAG)
  }

  const supabase = await authClient()
  const { error } = await supabase.auth.signInWithOtp({
    email,
    // The email holds a link (Supabase's default email) or a 6-digit code (custom template). Both work.
    options: { shouldCreateUser: true, emailRedirectTo: `${siteUrl()}/auth/callback?next=${encodeURIComponent(next)}` },
  })
  if (error) return { step: 'email', email, error: error.message }
  return { step: 'code', email }
}

/** Step 2: verify the code from the email. */
export async function verifyCode(_: LoginState, form: FormData): Promise<LoginState> {
  const email = String(form.get('email') || '')
  const token = String(form.get('code') || '').replace(/\D/g, '')
  const next = String(form.get('next') || '/')
  const supabase = await authClient()
  const { error } = await supabase.auth.verifyOtp({ email, token, type: 'email' })
  if (error) return { step: 'code', email, error: 'That code is wrong or expired.' }
  redirect(next.startsWith('/') ? next : '/')
}

/** Email + password sign-in. Accounts are created by the admin in Supabase (Authentication → Users). */
export async function signInWithPassword(_: LoginState, form: FormData): Promise<LoginState> {
  const email = String(form.get('email') || '').trim().toLowerCase()
  const password = String(form.get('password') || '')
  const nextRaw = String(form.get('next') || '/')
  const next = nextRaw.startsWith('/') && !nextRaw.startsWith('//') ? nextRaw : '/'
  if (!email || !password) return { step: 'email', email, error: 'Enter your email and password.' }
  const supabase = await authClient()
  const { error } = await supabase.auth.signInWithPassword({ email, password })
  if (error) return { step: 'email', email, error: "That email and password don't match." }
  const { data: u } = await supabase.auth.getUser()
  if (u.user) await db().from('members').update({ auth_user_id: u.user.id }).eq('email', email).is('auth_user_id', null)
  redirect(next)
}

export async function changePassword(_: { ok?: boolean; error?: string }, form: FormData): Promise<{ ok?: boolean; error?: string }> {
  await mustMember()
  const password = String(form.get('password') || '')
  if (password.length < 8) return { error: 'Use at least 8 characters.' }
  const supabase = await authClient()
  const { error } = await supabase.auth.updateUser({ password })
  return error ? { error: error.message } : { ok: true }
}

export async function signOut() {
  const supabase = await authClient()
  await supabase.auth.signOut()
  redirect('/')
}

export async function updateName(form: FormData) {
  const m = await mustMember()
  const name = String(form.get('name') || '').trim().slice(0, 40)
  if (name) await db().from('members').update({ display_name: name }).eq('id', m.id)
  updateTag(CLUB_TAG)
  revalidatePath('/', 'layout')
}

// ── Watching & scoring ─────────────────────────────────────────────────────

async function movieOrThrow(movieId: string) {
  const { data } = await db().from('movies').select('id,title,starts_on,ends_on,revealed_at').eq('id', movieId).single()
  if (!data) throw new Error('Movie not found')
  if (data.starts_on > today()) throw new Error("This movie hasn't started yet")
  return data
}

/** Notifications only go out for activity inside a movie's viewing window, never for catch-up on old ones. */
const inWindow = (movie: { starts_on: string; ends_on: string; revealed_at: string | null }) =>
  !movie.revealed_at && movie.starts_on <= today() && movie.ends_on >= today()

export async function markWatched(movieId: string) {
  const m = await mustMember()
  const movie = await movieOrThrow(movieId)
  const { data: inserted } = await db()
    .from('scores')
    .upsert({ movie_id: movieId, member_id: m.id, watched_at: new Date().toISOString() }, { onConflict: 'movie_id,member_id', ignoreDuplicates: true })
    .select('movie_id')
  updateTag(CLUB_TAG)
  revalidatePath('/')
  if (inserted?.length && inWindow(movie)) {
    after(() => pushToClub({ title: `${firstName(m.display_name)} watched it`, body: `${firstName(m.display_name)} has watched ${movie.title}.`, url: `/movies/${movieId}`, tag: `watched-${movieId}-${m.id}` }, m.id))
  }
}

/** Undo "watched". Only possible before you've locked in a score. */
export async function unmarkWatched(movieId: string) {
  const m = await mustMember()
  await db().from('scores').delete().eq('movie_id', movieId).eq('member_id', m.id).is('submitted_at', null)
  updateTag(CLUB_TAG)
  revalidatePath('/')
}

export async function saveScore(movieId: string, values: CategoryValues, writeup: string) {
  const m = await mustMember()
  const [movie, { data: existing }] = await Promise.all([
    movieOrThrow(movieId),
    db().from('scores').select('submitted_at').eq('movie_id', movieId).eq('member_id', m.id).maybeSingle(),
  ])
  const revealed = !!movie.revealed_at
  // Before the reveal you can change your score as often as you like.
  // After it, you can still add a late score once, but not change it.
  if (revealed && existing?.submitted_at) throw new Error('Scores are locked once a movie is revealed')

  const row: Record<string, unknown> = {
    movie_id: movieId,
    member_id: m.id,
    writeup: writeup.trim().slice(0, WRITEUP_MAX) || null,
    submitted_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
    is_late: revealed,
  }
  for (const c of CATEGORIES) row[c.key] = clampScore(Number(values[c.key]))
  if (!existing) row.watched_at = new Date().toISOString()
  const { error } = await db().from('scores').upsert(row, { onConflict: 'movie_id,member_id' })
  if (error) throw new Error(error.message)

  const firstSubmission = !existing?.submitted_at
  const revealedNow = m.role === 'founder' && !revealed ? await revealIfAllFoundersIn(movieId) : false
  // A new score inside the window: tell the others (never the score itself). The reveal sends its own notification.
  if (firstSubmission && !revealedNow && inWindow(movie)) after(async () => {
    const [{ data: founders }, { data: rows }] = await Promise.all([
      db().from('members').select('id').eq('role', 'founder'),
      db().from('scores').select('member_id').eq('movie_id', movieId).not('submitted_at', 'is', null),
    ])
    const ids = new Set((founders ?? []).map((f) => f.id))
    const inCount = (rows ?? []).filter((r) => ids.has(r.member_id)).length
    await pushToClub(
      { title: `${firstName(m.display_name)} locked in a score`, body: `${movie.title}: ${inCount} of ${ids.size} founders are in.`, url: `/movies/${movieId}`, tag: `scored-${movieId}` },
      m.id,
    )
  })
  updateTag(CLUB_TAG)
  revalidatePath('/', 'layout')
}

export async function markRevealSeen(movieId: string) {
  const m = await getMember()
  if (!m) return
  await db().from('reveal_views').upsert({ member_id: m.id, movie_id: movieId }, { onConflict: 'member_id,movie_id', ignoreDuplicates: true })
}

export async function markSlateSeen(year: number) {
  const m = await getMember()
  if (!m) return
  await db().from('slate_views').upsert({ member_id: m.id, slate_year: year }, { onConflict: 'member_id,slate_year', ignoreDuplicates: true })
}

// ── Push notifications ─────────────────────────────────────────────────────

export async function getPushPublicKey() {
  await mustMember()
  return (await pushKeys()).publicKey
}

export async function savePushSubscription(sub: { endpoint: string; keys: { p256dh: string; auth: string } }, userAgent: string) {
  const m = await mustMember()
  if (!sub?.endpoint?.startsWith('https://') || !sub.keys?.p256dh || !sub.keys?.auth) throw new Error('Invalid subscription')
  await db().from('push_subscriptions').upsert(
    { endpoint: sub.endpoint, member_id: m.id, p256dh: sub.keys.p256dh, auth: sub.keys.auth, user_agent: userAgent.slice(0, 300) },
    { onConflict: 'endpoint' },
  )
}

export async function removePushSubscription(endpoint: string) {
  const m = await mustMember()
  await db().from('push_subscriptions').delete().eq('endpoint', endpoint).eq('member_id', m.id)
}

export async function sendTestPush() {
  const m = await mustMember()
  const { data: subs } = await db().from('push_subscriptions').select('endpoint').eq('member_id', m.id)
  if (!subs?.length) throw new Error('Notifications are not turned on for this device yet.')
  const { sendNotification } = await import('web-push')
  const keys = await pushKeys()
  const { data: full } = await db().from('push_subscriptions').select('endpoint,p256dh,auth').eq('member_id', m.id)
  for (const s of full ?? []) {
    await sendNotification(
      { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
      JSON.stringify({ title: 'Notifications are on', body: "You'll hear about watches, scores, new windows and reveals.", url: '/' }),
      { vapidDetails: { subject: siteUrl().startsWith('https') ? siteUrl() : 'mailto:club@example.com', ...keys } },
    ).catch(() => {})
  }
}

// ── Picks ──────────────────────────────────────────────────────────────────

type PickRow = {
  title: string
  genre: string | null
  runtime_minutes: number | null
  release_date: string | null
  wikipedia_url: string | null
  tmdb_id: number | null
  poster_path: string | null
}
const EMPTY_PICK: PickRow = { title: '', genre: null, runtime_minutes: null, release_date: null, wikipedia_url: null, tmdb_id: null, poster_path: null }
const PICK_COLS = 'title,genre,runtime_minutes,release_date,wikipedia_url,tmdb_id,poster_path'

/** Errors come back as values: Next.js hides thrown messages in production. */
export type PickResult = { ok: true; slateRevealed?: boolean } | { ok: false; error: string }

async function pickAction(fn: () => Promise<{ slateRevealed?: boolean } | void>): Promise<PickResult> {
  try {
    const r = await fn()
    revalidatePath('/picks')
    return { ok: true, ...(r ?? {}) }
  } catch (e) {
    console.error('[picks]', e)
    return { ok: false, error: e instanceof Error ? e.message : 'Something went wrong. Try again.' }
  }
}

/** Checks this founder can still change this year's picks, and returns them. */
async function openPicks(year: number) {
  const m = await mustFounder()
  const open = await openPickYears()
  if (!open.includes(year)) throw new Error(`The ${year} picks are closed.`)
  const [{ data: sub }, { data: rows, error }] = await Promise.all([
    db().from('slate_submissions').select('member_id').eq('slate_year', year).eq('member_id', m.id).maybeSingle(),
    db().from('picks').select(`slot,slate_year,${PICK_COLS}`).eq('member_id', m.id).in('slate_year', open),
  ])
  if (error) throw new Error(error.message)
  if (sub) throw new Error(`Your ${year} picks are locked in. Unlock them to make changes.`)
  const all = (rows ?? []) as unknown as (PickRow & { slot: number; slate_year: number })[]
  return { m, all, mine: all.filter((r) => r.slate_year === year), nextYear: open[0] }
}

async function writePicks(memberId: string, year: number, rows: { slot: number; pick: PickRow }[]) {
  const { error } = await db().from('picks').upsert(
    rows.map(({ slot, pick }) => ({ ...pick, member_id: memberId, slate_year: year, slot, updated_at: new Date().toISOString() })),
    { onConflict: 'member_id,slate_year,slot' },
  )
  if (error) throw new Error(error.message)
}

function firstOpenSlot(mine: { slot: number; title: string }[], year: number) {
  const slot = [1, 2, 3, 4, 5, 6, 7, 8].find((n) => !mine.some((r) => r.slot === n && r.title.trim()))
  if (!slot) throw new Error(`Your ${year} list is full. Remove a movie first.`)
  return slot
}

/** The + button: puts a movie on the first open date of that year. */
export async function addPick(year: number, tmdbId: number): Promise<PickResult> {
  return pickAction(async () => {
    const [{ m, all, mine }, movie] = await Promise.all([openPicks(year), movieBasics(tmdbId)])
    const already = all.find((r) => r.tmdb_id === tmdbId)
    if (already) throw new Error(`${already.title} is already in your ${already.slate_year} picks.`)
    const slot = firstOpenSlot(mine, year)
    await writePicks(m.id, year, [{ slot, pick: movie }])
    after(async () => {
      const wikipedia_url = await movieWikipedia(tmdbId).catch(() => null)
      if (wikipedia_url) await db().from('picks').update({ wikipedia_url }).eq('member_id', m.id).eq('tmdb_id', tmdbId).is('wikipedia_url', null)
    })
  })
}

/** For the rare movie TMDB doesn't have. */
export async function addPickByTitle(year: number, title: string): Promise<PickResult> {
  return pickAction(async () => {
    const t = title.trim().slice(0, 200)
    if (!t) throw new Error('Type a title first.')
    const { m, mine } = await openPicks(year)
    await writePicks(m.id, year, [{ slot: firstOpenSlot(mine, year), pick: { ...EMPTY_PICK, title: t } }])
  })
}

export async function removePick(year: number, slot: number): Promise<PickResult> {
  return pickAction(async () => {
    const { m } = await openPicks(year)
    const { error } = await db().from('picks').delete().eq('member_id', m.id).eq('slate_year', year).eq('slot', slot)
    if (error) throw new Error(error.message)
  })
}

/** Moves a pick to another of your dates, swapping with whatever is there. */
export async function movePick(year: number, from: number, to: number): Promise<PickResult> {
  return pickAction(async () => {
    if (![from, to].every((n) => Number.isInteger(n) && n >= 1 && n <= 8) || from === to) return
    const { m, mine } = await openPicks(year)
    const at = (slot: number): PickRow => {
      const r = mine.find((x) => x.slot === slot)
      if (!r) return EMPTY_PICK
      const { title, genre, runtime_minutes, release_date, wikipedia_url, tmdb_id, poster_path } = r
      return { title, genre, runtime_minutes, release_date, wikipedia_url, tmdb_id, poster_path }
    }
    await writePicks(m.id, year, [{ slot: to, pick: at(from) }, { slot: from, pick: at(to) }])
  })
}

/** Locks in the 8 picks. The last founder in creates the year's schedule. */
export async function submitPicks(year: number): Promise<PickResult> {
  return pickAction(async () => {
    const { m, mine, nextYear } = await openPicks(year)
    // Years are revealed in order: locking in 2028 before 2027 exists would skip 2027
    if (year !== nextYear) throw new Error(`You can lock in ${year} once the ${nextYear} schedule is out.`)
    const filled = mine.filter((p) => p.title.trim()).length
    if (filled < 8) throw new Error(`${8 - filled} more to go before you can lock in.`)
    await db().from('slate_submissions').upsert({ slate_year: year, member_id: m.id }, { onConflict: 'slate_year,member_id', ignoreDuplicates: true })
    const slateRevealed = await createSlateIfReady(year)
    updateTag(CLUB_TAG)
    revalidatePath('/', 'layout')
    return { slateRevealed }
  })
}

export async function unsubmitPicks(year: number): Promise<PickResult> {
  return pickAction(async () => {
    const m = await mustFounder()
    if (!(await openPickYears()).includes(year)) throw new Error(`The ${year} schedule is already out, so picks can't be changed.`)
    await db().from('slate_submissions').delete().eq('slate_year', year).eq('member_id', m.id)
  })
}

// ── Admin ──────────────────────────────────────────────────────────────────

/** Makes a year's Wrapped available, and tells everyone (only the first time it's released). */
export async function releaseWrapped(year: number) {
  await mustAdmin()
  if (!Number.isInteger(year)) throw new Error('Bad year')
  const { error } = await db().from('app_settings').upsert({ key: `wrapped:${year}`, value: new Date().toISOString() }, { onConflict: 'key' })
  if (error) throw new Error(error.message)
  updateTag(CLUB_TAG)
  revalidatePath('/', 'layout')
  after(async () => {
    if (await firstTime(`wrapped:${year}`)) {
      await pushToClub({ title: `${year} Wrapped is here`, body: 'The minutes, the arguments, and whose picks were best. Tap to watch.', url: `/wrapped/${year}`, tag: `wrapped-${year}` })
    }
  })
}

export async function hideWrapped(year: number) {
  await mustAdmin()
  const { error } = await db().from('app_settings').delete().eq('key', `wrapped:${Number(year)}`)
  if (error) throw new Error(error.message)
  updateTag(CLUB_TAG)
  revalidatePath('/', 'layout')
}

/** Admin sets a new password for a founder who forgot theirs. */
export async function resetMemberPassword(_: { ok?: string; error?: string }, form: FormData): Promise<{ ok?: string; error?: string }> {
  await mustAdmin()
  const memberId = String(form.get('member_id') || '')
  const password = String(form.get('password') || '')
  if (password.length < 8) return { error: 'Use at least 8 characters.' }
  const { data: member } = await db().from('members').select('email,display_name,auth_user_id').eq('id', memberId).single()
  if (!member?.email) return { error: 'That member has no email.' }
  let userId = member.auth_user_id as string | null
  if (!userId) {
    const { data } = await db().auth.admin.listUsers({ page: 1, perPage: 1000 })
    userId = data?.users.find((u) => u.email?.toLowerCase() === member.email)?.id ?? null
  }
  if (!userId) return { error: `No login exists for ${member.email}. Create it in Supabase → Authentication → Users.` }
  const { error } = await db().auth.admin.updateUserById(userId, { password })
  return error ? { error: error.message } : { ok: `New password set for ${member.display_name}.` }
}

export async function createInvite(form: FormData) {
  const m = await mustAdmin()
  if (!FRIENDS_ENABLED) throw new Error('Friends are switched off')
  const raw = String(form.get('code') || '').trim().toUpperCase().replace(/[^A-Z0-9-]/g, '')
  const code = raw || Math.random().toString(36).slice(2, 8).toUpperCase()
  const maxUses = Number(form.get('max_uses')) || 25
  await db().from('invite_codes').insert({ code, created_by: m.id, max_uses: maxUses })
  revalidatePath('/admin')
}

export async function toggleInvite(code: string, active: boolean) {
  await mustAdmin()
  await db().from('invite_codes').update({ active }).eq('code', code)
  revalidatePath('/admin')
}

export async function updateMovie(form: FormData) {
  await mustAdmin()
  const id = String(form.get('id'))
  const str = (k: string) => String(form.get(k) || '').trim() || null
  const update = {
    title: str('title') ?? undefined,
    genre: str('genre'),
    runtime_minutes: Number.parseInt(String(form.get('runtime_minutes')), 10) || null,
    release_date: str('release_date'),
    wikipedia_url: str('wikipedia_url'),
    tmdb_id: Number.parseInt(String(form.get('tmdb_id')), 10) || null,
    picked_by: str('picked_by'),
    starts_on: str('starts_on') ?? undefined,
    ends_on: str('ends_on') ?? undefined,
  }
  const { error } = await db().from('movies').update(update).eq('id', id)
  if (error) throw new Error(error.message)
  updateTag(CLUB_TAG)
  revalidatePath('/', 'layout')
}

/** Finds TMDB posters (title + release year match) and poster colours for movies missing either. */
export async function backfillPosters(): Promise<void> {
  await mustAdmin()
  const { data } = await db().from('movies').select('id,title,release_date,tmdb_id,wikipedia_url,poster_path,accent_color').or('poster_path.is.null,accent_color.is.null')
  let n = 0
  for (const m of data ?? []) {
    try {
      if (m.poster_path) {
        // Poster already there: just pick its colour
        const accent = await posterAccent(m.poster_path)
        if (accent) await db().from('movies').update({ accent_color: accent }).eq('id', m.id)
        n++
        continue
      }
      let id = m.tmdb_id as number | null
      if (!id) {
        const hits = await searchMovies(m.title)
        const y = m.release_date?.slice(0, 4)
        const hit = hits.find((h) => y && h.release_date?.startsWith(y)) ?? hits.find((h) => y && Math.abs(Number(h.release_date?.slice(0, 4)) - Number(y)) <= 1) ?? hits[0]
        id = hit?.id ?? null
      }
      if (!id) continue
      const d = await movieDetails(id)
      await db()
        .from('movies')
        .update({
          tmdb_id: id,
          poster_path: d.poster_path,
          accent_color: d.poster_path ? await posterAccent(d.poster_path).catch(() => null) : null,
          ...(m.wikipedia_url ? {} : { wikipedia_url: d.wikipedia_url }),
        })
        .eq('id', m.id)
      n++
    } catch (e) {
      console.error('[backfill]', m.title, e)
    }
  }
  console.log(`[backfill] updated ${n} movies`)
  updateTag(CLUB_TAG)
  revalidatePath('/', 'layout')
}
