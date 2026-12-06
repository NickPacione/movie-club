import 'server-only'
import { cache } from 'react'
import { redirect } from 'next/navigation'
import { authClient, db } from './supabase'
import type { Member } from './data'

/** The signed-in club member, or null. Links the auth account to a member row on first sign-in. */
export const getMember = cache(async (): Promise<Member | null> => {
  const supabase = await authClient()
  const { data } = await supabase.auth.getUser()
  const user = data.user
  if (!user) return null
  const cols = 'id,email,display_name,role,is_admin,color,rotation_order,created_at'
  const byAuth = await db().from('members').select(cols).eq('auth_user_id', user.id).maybeSingle()
  if (byAuth.data) return byAuth.data as Member
  if (!user.email) return null
  const byEmail = await db().from('members').select(cols).eq('email', user.email.toLowerCase()).maybeSingle()
  if (!byEmail.data) return null
  await db().from('members').update({ auth_user_id: user.id }).eq('id', byEmail.data.id)
  return byEmail.data as Member
})

export async function requireMember(next = '/') {
  const m = await getMember()
  if (!m) redirect(`/login?next=${encodeURIComponent(next)}`)
  return m
}
