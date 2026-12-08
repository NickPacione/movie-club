import { redirect } from 'next/navigation'
import type { Metadata } from 'next'
import { latestSlateYear, loadClub } from '@/lib/data'
import { requireMember } from '@/lib/session'
import { db } from '@/lib/supabase'
import { dayNum, founderSlots, monthAbbr, today } from '@/lib/dates'
import { PicksForm } from '@/components/picks-form'
import { firstName } from '@/lib/names'

export const dynamic = 'force-dynamic'
export const metadata: Metadata = { title: 'Your picks' }

const norm = (t: string) => t.toLowerCase().replace(/^the\s+/, '').replace(/[^a-z0-9]/g, '')

export default async function Picks() {
  const member = await requireMember('/picks')
  if (member.role !== 'founder') redirect('/')
  const year = (await latestSlateYear()) + 1
  const club = await loadClub()

  const [{ data: mine }, { data: subs }, { data: counts }] = await Promise.all([
    db().from('picks').select('*').eq('slate_year', year).eq('member_id', member.id),
    db().from('slate_submissions').select('member_id').eq('slate_year', year),
    db().from('picks').select('member_id,title').eq('slate_year', year),
  ])
  const submittedIds = new Set((subs ?? []).map((s) => s.member_id))
  const watched = club.movies.filter((m) => m.starts_on <= today())

  const initial = Array.from({ length: 8 }, (_, i) => {
    const p = (mine ?? []).find((x) => x.slot === i + 1)
    const seen = p?.title
      ? watched.find((w) => (p.tmdb_id && w.tmdb_id === p.tmdb_id) || norm(w.title) === norm(p.title))
      : null
    return {
      slot: i + 1,
      title: p?.title ?? '',
      genre: p?.genre ?? '',
      runtime_minutes: p?.runtime_minutes ? String(p.runtime_minutes) : '',
      release_date: p?.release_date ?? '',
      wikipedia_url: p?.wikipedia_url ?? '',
      tmdb_id: p?.tmdb_id ?? null,
      poster_path: p?.poster_path ?? null,
      watchedOn: seen?.starts_on ?? null,
    }
  })

  const others = club.founders
    .filter((f) => f.id !== member.id)
    .map((f) => {
      const done = submittedIds.has(f.id)
      const n = (counts ?? []).filter((c) => c.member_id === f.id && c.title.trim()).length
      return { name: firstName(f.display_name), color: f.color ?? '#A09DA8', done, status: done ? 'Submitted' : n ? `${n} of 8` : 'Not started' }
    })

  const dates = founderSlots(year, member.rotation_order ?? 1).map((d) => ({ mon: monthAbbr(d.starts), day: dayNum(d.starts) }))

  return (
    <div className="mx-auto flex max-w-xl flex-col gap-4">
      <h1 className="font-display tracking-tight text-[32px] font-extrabold leading-none">Your {year} picks</h1>
      <PicksForm year={year} dates={dates} initial={initial} submitted={submittedIds.has(member.id)} others={others} />
    </div>
  )
}
