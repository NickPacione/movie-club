import 'server-only'
import { db } from './supabase'
import { siteUrl } from './email'

/**
 * Web push for members who added the app to their home screen and turned notifications on.
 * The app makes its own VAPID keys the first time they're needed and keeps them in app_settings,
 * so there's nothing to configure in Vercel.
 */
type Keys = { publicKey: string; privateKey: string }
let cached: Keys | null = null

export async function pushKeys(): Promise<Keys> {
  if (cached) return cached
  const { data } = await db().from('app_settings').select('key,value').in('key', ['vapid_public', 'vapid_private'])
  const pub = data?.find((r) => r.key === 'vapid_public')?.value
  const priv = data?.find((r) => r.key === 'vapid_private')?.value
  if (pub && priv) return (cached = { publicKey: pub, privateKey: priv })
  // First run: create a pair. If two requests race, the first insert wins and both re-read it.
  const { generateVAPIDKeys } = await import('web-push')
  const k = generateVAPIDKeys()
  await db().from('app_settings').upsert(
    [{ key: 'vapid_public', value: k.publicKey }, { key: 'vapid_private', value: k.privateKey }],
    { onConflict: 'key', ignoreDuplicates: true },
  )
  cached = null
  const again = await db().from('app_settings').select('key,value').in('key', ['vapid_public', 'vapid_private'])
  return (cached = {
    publicKey: again.data!.find((r) => r.key === 'vapid_public')!.value,
    privateKey: again.data!.find((r) => r.key === 'vapid_private')!.value,
  })
}

export type PushMessage = { title: string; body: string; url?: string; tag?: string }

/** Sends to every subscribed member except `exceptMemberId`. Dead subscriptions are cleaned up. */
export async function pushToClub(msg: PushMessage, exceptMemberId?: string | null) {
  try {
    let q = db().from('push_subscriptions').select('endpoint,p256dh,auth,member_id')
    if (exceptMemberId) q = q.neq('member_id', exceptMemberId)
    const { data: subs } = await q
    if (!subs?.length) return
    const { sendNotification } = await import('web-push')
    const keys = await pushKeys()
    const payload = JSON.stringify({ ...msg, url: msg.url ?? '/' })
    const vapidDetails = { subject: siteUrl().startsWith('https') ? siteUrl() : 'mailto:club@example.com', ...keys }
    await Promise.all(
      subs.map(async (s) => {
        try {
          await sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload, { vapidDetails, TTL: 60 * 60 * 24 })
        } catch (e) {
          const code = (e as { statusCode?: number }).statusCode
          if (code === 404 || code === 410) await db().from('push_subscriptions').delete().eq('endpoint', s.endpoint)
          else console.error('[push] send failed', code, e)
        }
      }),
    )
  } catch (e) {
    console.error('[push]', e) // never let a notification problem break the action that triggered it
  }
}

/** True the first time it's called for a key, false after that. Stops duplicate notifications. */
export async function firstTime(key: string) {
  const { data } = await db().from('notification_log').upsert({ key }, { onConflict: 'key', ignoreDuplicates: true }).select('key')
  return (data?.length ?? 0) > 0
}
