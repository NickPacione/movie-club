import 'server-only'
import { cache } from 'react'
import { redirect } from 'next/navigation'
import { authClient } from './supabase'
import { loadClub, type Member } from './data'

/**
 * The signed-in club member, or null.
 * getClaims() checks the session token's signature locally (no call to Supabase's login server),
 * and the member comes from the cached club snapshot, so this is usually instant.
 */
export const getMember = cache(async (): Promise<Member | null> => {
  const supabase = await authClient()
  const { data } = await supabase.auth.getClaims()
  const email = typeof data?.claims?.email === 'string' ? data.claims.email.toLowerCase() : null
  if (!email) return null
  const club = await loadClub()
  return club.members.find((m) => m.email === email) ?? null
})

export async function requireMember(next = '/') {
  const m = await getMember()
  if (!m) redirect(`/login?next=${encodeURIComponent(next)}`)
  return m
}
