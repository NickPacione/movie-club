import Link from 'next/link'
import { redirect } from 'next/navigation'
import type { Metadata } from 'next'
import { loadClub, latestSlateYear } from '@/lib/data'
import { requireMember } from '@/lib/session'
import { authClient, db } from '@/lib/supabase'
import { clubDay, fmtDate, fmtShort, today } from '@/lib/dates'
import { backfillPosters, createInvite, toggleInvite, updateMovie } from '@/app/actions'
import { FRIENDS_ENABLED } from '@/lib/config'
import { searchMovies } from '@/lib/tmdb'
import { WrappedAdmin } from '@/components/wrapped-admin'
import { wrappedReadiness } from '@/lib/wrapped'
import { ResetPasswordForm } from '@/components/reset-password-form'

export const dynamic = 'force-dynamic'
export const metadata: Metadata = { title: 'Admin' }

const norm = (t: string) => t.toLowerCase().replace(/^the\s+/, '').replace(/[^a-z0-9]/g, '')
const input = 'min-h-11 rounded-xl border border-[#3A3835] bg-[#171614] px-3 text-[15px] text-ink'

export default async function Admin({ searchParams }: PageProps<'/admin'>) {
  const me = await requireMember('/admin')
  if (!me.is_admin) redirect('/')
  const sp = await searchParams
  const [club, latest, { data: invites }, { data: sent }] = await Promise.all([
    loadClub(),
    latestSlateYear(),
    db().from('invite_codes').select('*').order('created_at', { ascending: false }),
    db().from('notification_log').select('key').like('key', 'wrapped:%'),
  ])
  const now = today()
  const wrappedYears = [...new Set(club.movies.filter((m) => m.starts_on <= now).map((m) => m.slate_year))].sort((a, b) => b - a)
  const years = [...new Set(club.movies.map((m) => m.slate_year))].sort()
  const year = years.includes(Number(sp.year)) ? Number(sp.year) : latest
  const missingPosters = club.movies.filter((m) => !m.poster_path || !m.accent_color).length

  // How long one round trip from the server to the database takes (should be well under 50 ms)
  const dbMs = await timeDbRoundTrip()
  const auth = await timeAuthCheck()

  // System check: is every service reachable with the keys in Vercel?
  let tmdb: { ok: boolean; note: string }
  try {
    const hits = await searchMovies('Jaws')
    tmdb = { ok: hits.length > 0, note: hits.length ? `Working (found "${hits[0].title}")` : 'Connected, but the test search returned nothing' }
  } catch (e) {
    tmdb = { ok: false, note: e instanceof Error ? e.message : 'Failed' }
  }
  const checks = [
    { name: 'Database (Supabase)', ok: club.movies.length > 0, note: `${club.movies.length} movies, ${club.scores.length} scores, ${club.members.length} members` },
    { name: 'Server ↔ database distance', ok: dbMs < 40, note: `${dbMs} ms per round trip. ${dbMs < 40 ? 'Good.' : 'High: the Vercel region and Supabase region are probably far apart.'} Vercel region: ${process.env.VERCEL_REGION ?? 'unknown'}` },
    {
      name: 'Sign-in check',
      ok: auth.local,
      note: auth.local
        ? `Checked on the server without calling Supabase (${auth.ms} ms). Good.`
        : `Calls Supabase's login server on every page (${auth.ms} ms), because the project still uses the legacy "${auth.alg}" signing key. Fix: Supabase → Project Settings → JWT Keys → migrate to the new signing keys, then rotate.`,
    },
    { name: 'Founder logins linked', ok: club.founders.every((f) => f.email && !f.email.endsWith('@example.com')), note: club.founders.map((f) => `${f.display_name}: ${f.email}`).join(' · ') },
    { name: 'Movie search (TMDB)', ok: tmdb.ok, note: tmdb.note },
    { name: 'Nightly reveal job', ok: !!process.env.CRON_SECRET, note: process.env.CRON_SECRET ? 'CRON_SECRET is set' : 'CRON_SECRET is missing in Vercel' },
    { name: 'Email notifications', ok: !!(process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS), note: process.env.SMTP_HOST ? 'SMTP is set' : 'Not set up yet (optional). Reveals still work; just no emails.', optional: true },
  ]

  // Duplicate check: the same film appearing more than once anywhere in the schedule
  const groups = new Map<string, typeof club.movies>()
  for (const m of club.movies) {
    const k = m.tmdb_id ? `t${m.tmdb_id}` : norm(m.title)
    groups.set(k, [...(groups.get(k) ?? []), m])
  }
  const dupes = [...groups.values()].filter((g) => g.length > 1)

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-8">
      <h1 className="font-display tracking-tight text-[38px] font-extrabold leading-none">Admin</h1>

      <section className="flex flex-col gap-2">
        <h2 className="label">System check</h2>
        {checks.map((c) => (
          <div key={c.name} className="flex items-start gap-3 rounded-xl bg-surface px-4 py-3">
            <span aria-hidden="true" className={`mt-0.5 font-bold ${c.ok ? 'text-good' : c.optional ? 'text-muted' : 'text-[#FFB4A8]'}`}>{c.ok ? '✓' : c.optional ? '–' : '✕'}</span>
            <div className="min-w-0">
              <div className="text-sm font-semibold">{c.name} <span className="sr-only">{c.ok ? 'OK' : 'needs attention'}</span></div>
              <div className="break-words text-xs text-muted">{c.note}</div>
            </div>
          </div>
        ))}
      </section>

      {dupes.length > 0 && (
        <section className="flex flex-col gap-2 rounded-2xl border border-[#5A3420] bg-[#2A1A12] p-4">
          <h2 className="font-semibold text-[#FFC9A8]">Possible duplicates</h2>
          {dupes.map((g) => (
            <p key={g[0].id} className="text-sm text-[#FFC9A8]">
              <b>{g[0].title}</b>: {g.map((m) => `${fmtShort(m.starts_on)} ${m.slate_year} (${club.memberById.get(m.picked_by ?? '')?.display_name})`).join(', ')}
            </p>
          ))}
        </section>
      )}

      {FRIENDS_ENABLED && <section className="flex flex-col gap-3">
        <h2 className="label">Invite codes</h2>
        <form action={createInvite} className="flex flex-wrap gap-2">
          <input name="code" placeholder="Code (blank = random)" className={`${input} flex-1 uppercase`} aria-label="Invite code" />
          <input name="max_uses" type="number" min={1} defaultValue={25} className={`${input} w-24`} aria-label="Max uses" />
          <button className="min-h-11 rounded-xl bg-ink px-4 font-bold text-bg">Create</button>
        </form>
        {(invites ?? []).map((iv) => (
          <div key={iv.code} className="flex items-center justify-between rounded-xl bg-surface px-4 py-2.5">
            <div>
              <div className="font-mono text-lg font-semibold tracking-widest">{iv.code}</div>
              <div className="text-xs text-muted">{iv.uses} of {iv.max_uses} used{iv.active ? '' : ' · off'}</div>
            </div>
            <form action={toggleInvite.bind(null, iv.code, !iv.active)}>
              <button className="min-h-11 rounded-xl border border-[#3A3835] px-3.5 text-sm font-semibold">{iv.active ? 'Turn off' : 'Turn on'}</button>
            </form>
          </div>
        ))}
      </section>}

      <section className="flex flex-col gap-3">
        <h2 className="label">Wrapped</h2>
        {wrappedYears.map((y) => (
          <WrappedAdmin key={y} year={y} releasedOn={club.wrapped[y] ? fmtDate(clubDay(club.wrapped[y])) : null} notified={(sent ?? []).some((r) => r.key === `wrapped:${y}`)} {...wrappedReadiness(club, y)} />
        ))}
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="label">Passwords</h2>
        <ResetPasswordForm members={club.founders.map((f) => ({ id: f.id, name: f.display_name }))} />
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="label">Posters</h2>
        <form action={backfillPosters} className="flex items-center justify-between gap-3 rounded-xl bg-surface px-4 py-3">
          <span className="text-sm text-soft">{missingPosters} movie{missingPosters === 1 ? '' : 's'} missing a poster or colour</span>
          <button className="min-h-11 rounded-xl bg-surface-2 px-4 text-sm font-semibold">Fetch from TMDB</button>
        </form>
      </section>

      <section className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="label">Schedule</h2>
          <nav aria-label="Year" className="flex gap-1">
            {years.map((y) => (
              <Link key={y} href={`/admin?year=${y}`} className={`flex min-h-10 items-center rounded-full px-3 text-sm font-semibold ${y === year ? 'bg-surface-2' : 'text-muted'}`}>{y}</Link>
            ))}
          </nav>
        </div>
        {club.movies.filter((m) => m.slate_year === year).map((m) => (
          <details key={m.id} className="rounded-xl bg-surface">
            <summary className="flex min-h-12 cursor-pointer list-none items-center gap-3 px-4">
              <span className="w-16 text-sm text-muted">{fmtShort(m.starts_on)}</span>
              <span className="flex-1 truncate font-semibold">{m.title}</span>
              <span className="text-xs" style={{ color: club.memberById.get(m.picked_by ?? '')?.color ?? undefined }}>{club.memberById.get(m.picked_by ?? '')?.display_name}</span>
            </summary>
            <form action={updateMovie} className="grid grid-cols-2 gap-2.5 px-4 pb-4">
              <input type="hidden" name="id" value={m.id} />
              <Field label="Title" name="title" value={m.title} wide />
              <Field label="Starts" name="starts_on" value={m.starts_on} type="date" />
              <Field label="Ends" name="ends_on" value={m.ends_on} type="date" />
              <label className="flex flex-col gap-1 text-xs font-semibold text-muted">
                Picked by
                <select name="picked_by" defaultValue={m.picked_by ?? ''} className={input}>
                  {club.founders.map((f) => <option key={f.id} value={f.id}>{f.display_name}</option>)}
                </select>
              </label>
              <Field label="Genre" name="genre" value={m.genre ?? ''} />
              <Field label="Runtime (min)" name="runtime_minutes" value={m.runtime_minutes?.toString() ?? ''} />
              <Field label="Release date" name="release_date" value={m.release_date ?? ''} type="date" />
              <Field label="TMDB id" name="tmdb_id" value={m.tmdb_id?.toString() ?? ''} />
              <Field label="Wikipedia link" name="wikipedia_url" value={m.wikipedia_url ?? ''} wide />
              <button className="col-span-2 min-h-11 rounded-xl bg-ink font-bold text-bg">Save</button>
            </form>
          </details>
        ))}
      </section>
    </div>
  )
}

function Field({ label, name, value, type = 'text', wide }: { label: string; name: string; value: string; type?: string; wide?: boolean }) {
  return (
    <label className={`flex flex-col gap-1 text-xs font-semibold text-muted ${wide ? 'col-span-2' : ''}`}>
      {label}
      <input name={name} type={type} defaultValue={value} className={input} />
    </label>
  )
}

async function timeDbRoundTrip() {
  await db().from('slates').select('slate_year').limit(1) // warm up: the first call also sets up the connection
  const t0 = performance.now()
  await db().from('slates').select('slate_year').limit(1)
  return Math.round(performance.now() - t0)
}

/** Times the per-request sign-in check and reports whether the session token can be verified locally. */
async function timeAuthCheck() {
  const supabase = await authClient()
  const { data } = await supabase.auth.getSession()
  let alg = 'unknown'
  try {
    const header = data.session?.access_token.split('.')[0]
    if (header) alg = JSON.parse(Buffer.from(header, 'base64url').toString()).alg ?? 'unknown'
  } catch {}
  const t0 = performance.now()
  await supabase.auth.getClaims()
  const ms = Math.round(performance.now() - t0)
  // HS256 tokens can't be checked locally, so getClaims falls back to asking Supabase every time
  return { ms, alg, local: alg !== 'HS256' && alg !== 'unknown' }
}
