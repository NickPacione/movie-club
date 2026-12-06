import { redirect } from 'next/navigation'
import { currentMovie, loadClub } from '@/lib/data'

export const dynamic = 'force-dynamic'

/** The Score tab always points at whatever's showing now. */
export default async function ScoreTab() {
  const club = await loadClub()
  const m = currentMovie(club)
  redirect(m ? `/movies/${m.id}/score` : '/')
}
