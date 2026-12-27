import { notFound, redirect } from 'next/navigation'
import type { Metadata } from 'next'
import { loadClub } from '@/lib/data'
import { requireMember } from '@/lib/session'
import { buildWrapped, wrappedMovies } from '@/lib/wrapped'
import { WrappedShow } from '@/components/wrapped-show'

export const dynamic = 'force-dynamic'
export const metadata: Metadata = { title: 'Wrapped' }

/** A year's Wrapped. Hidden until the admin releases it; the admin can always preview. */
export default async function WrappedPage({ params }: PageProps<'/wrapped/[year]'>) {
  const { year: raw } = await params
  const member = await requireMember(`/wrapped/${raw}`)
  const club = await loadClub()
  const year = Number(raw)
  if (!wrappedMovies(club, year).length) notFound()
  const released = !!club.wrapped[year]
  if (!released && !member.is_admin) redirect('/')
  return <WrappedShow data={await buildWrapped(club, year, member)} preview={!released} />
}
