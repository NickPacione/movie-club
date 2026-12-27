'use client'

import { useEffect, useState } from 'react'
import { getPushPublicKey, removePushSubscription, savePushSubscription, sendTestPush } from '@/app/actions'

type Status = 'loading' | 'unsupported' | 'browser' | 'off' | 'on' | 'blocked'

const isStandalone = () =>
  window.matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true

function toKey(base64: string) {
  const pad = '='.repeat((4 - (base64.length % 4)) % 4)
  const raw = atob((base64 + pad).replace(/-/g, '+').replace(/_/g, '/'))
  return Uint8Array.from(raw, (c) => c.charCodeAt(0))
}

async function registration() {
  return (await navigator.serviceWorker.getRegistration('/')) ?? navigator.serviceWorker.register('/sw.js', { scope: '/' })
}

/** Works out whether this device can get notifications, and whether they're on. */
export function usePush() {
  const [status, setStatus] = useState<Status>('loading')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    void (async () => {
      if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) {
        // iPhones only allow notifications once the app is on the home screen
        setStatus(/iPhone|iPad/.test(navigator.userAgent) && !isStandalone() ? 'browser' : 'unsupported')
        return
      }
      if (!isStandalone()) return setStatus('browser')
      if (Notification.permission === 'denied') return setStatus('blocked')
      const reg = await registration()
      let sub = await reg.pushManager.getSubscription()
      if (Notification.permission === 'granted') {
        // Already allowed on this phone: (re)connect silently, no tap needed
        try {
          sub ??= await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: toKey(await getPushPublicKey()) })
          const stamp = `${new Date().toDateString()} ${sub.endpoint}`
          let done: string | null = null
          try { done = localStorage.getItem('push-saved') } catch {}
          if (done !== stamp) {
            await savePushSubscription(sub.toJSON() as { endpoint: string; keys: { p256dh: string; auth: string } }, navigator.userAgent)
            try { localStorage.setItem('push-saved', stamp) } catch {}
          }
          return setStatus('on')
        } catch {
          return setStatus('off')
        }
      }
      setStatus('off')
    })()
  }, [])

  async function enable() {
    setBusy(true); setError(null)
    try {
      const permission = await Notification.requestPermission()
      if (permission !== 'granted') { setStatus(permission === 'denied' ? 'blocked' : 'off'); return }
      const reg = await registration()
      const key = await getPushPublicKey()
      const sub = (await reg.pushManager.getSubscription()) ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: toKey(key) }))
      const json = sub.toJSON() as { endpoint: string; keys: { p256dh: string; auth: string } }
      await savePushSubscription(json, navigator.userAgent)
      setStatus('on')
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not turn on notifications.')
    } finally {
      setBusy(false)
    }
  }

  async function disable() {
    setBusy(true); setError(null)
    try {
      const sub = await (await registration()).pushManager.getSubscription()
      try { localStorage.removeItem('push-saved') } catch {}
      if (sub) { await removePushSubscription(sub.endpoint); await sub.unsubscribe() }
      setStatus('off')
    } finally {
      setBusy(false)
    }
  }

  return { status, busy, error, enable, disable }
}

/** The notifications section on the account page. */
export function PushToggle() {
  const { status, busy, error, enable, disable } = usePush()
  const [tested, setTested] = useState<string | null>(null)
  return (
    <section className="flex flex-col gap-2.5 rounded-2xl bg-surface p-4">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="font-semibold">Notifications</h2>
          <p className="text-[13px] leading-snug text-muted">Watches, scores, new movies and reveals.</p>
        </div>
        {(status === 'on' || status === 'off') && (
          <button
            role="switch"
            aria-checked={status === 'on'}
            aria-label="Notifications"
            disabled={busy}
            onClick={status === 'on' ? disable : enable}
            className={`relative h-8 w-[52px] flex-none rounded-full transition-colors ${status === 'on' ? 'bg-good' : 'bg-surface-2'}`}
          >
            <span className={`absolute top-1 h-6 w-6 rounded-full bg-ink transition-all ${status === 'on' ? 'left-[24px]' : 'left-1'}`} />
          </button>
        )}
      </div>
      {status === 'browser' && <p className="text-[13px] leading-relaxed text-soft">Add the app to your home screen first (see below), then open it from there and turn this on.</p>}
      {status === 'blocked' && <p className="text-[13px] leading-relaxed text-soft">Notifications are blocked for this app. Turn them on in your phone&apos;s Settings → Notifications → The Movie Club.</p>}
      {status === 'unsupported' && <p className="text-[13px] leading-relaxed text-soft">This browser can&apos;t show notifications.</p>}
      {status === 'on' && (
        <button
          onClick={async () => { setTested(null); try { await sendTestPush(); setTested('Sent! It should arrive in a few seconds.') } catch (e) { setTested(e instanceof Error ? e.message : 'Failed') } }}
          className="min-h-11 self-start text-[13px] font-semibold text-soft"
        >
          Send a test notification
        </button>
      )}
      {tested && <p role="status" className="text-[13px] text-good">{tested}</p>}
      {error && <p role="alert" className="text-[13px] text-[#FFB4A8]">{error}</p>}
    </section>
  )
}

/**
 * Asks to turn notifications on the first time someone opens the home-screen app.
 * Phones require a tap on "Allow", so this is as automatic as it can be. "Not now" hides it for a week.
 */
export function PushPrompt() {
  const { status, busy, enable } = usePush()
  const WEEK = 7 * 24 * 60 * 60 * 1000
  // Read once on the client. Nothing renders until the push status loads, so this can't cause a hydration mismatch.
  const [snoozed, setSnoozed] = useState(() => {
    if (typeof window === 'undefined') return true
    try { return Date.now() - Number(localStorage.getItem('push-prompt-snoozed') || 0) < WEEK } catch { return false }
  })
  if (status !== 'off' || snoozed) return null
  const later = () => { setSnoozed(true); try { localStorage.setItem('push-prompt-snoozed', String(Date.now())) } catch {} }
  return (
    <div role="dialog" aria-modal="true" aria-labelledby="push-title" className="fixed inset-0 z-50 flex items-end bg-black/60 md:items-center md:justify-center">
      <div className="rise w-full rounded-t-3xl bg-surface px-6 pt-6 pb-[calc(24px+env(safe-area-inset-bottom))] md:max-w-sm md:rounded-3xl">
        <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-surface-2">
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
            <path d="M18 8a6 6 0 1 0-12 0c0 7-3 9-3 9h18s-3-2-3-9M13.7 21a2 2 0 0 1-3.4 0" />
          </svg>
        </div>
        <h2 id="push-title" className="font-display text-[26px] font-extrabold leading-tight tracking-tight">Stay in the loop</h2>
        <p className="mt-2 text-[15px] leading-relaxed text-soft">Get a notification when someone watches or scores, when a new movie starts, and when a reveal is ready.</p>
        <button onClick={enable} disabled={busy} className="mt-5 min-h-14 w-full rounded-2xl bg-ink text-[17px] font-bold text-bg">{busy ? 'One sec…' : 'Turn on notifications'}</button>
        <button onClick={later} className="mt-1 min-h-12 w-full text-[15px] font-semibold text-muted">Not now</button>
      </div>
    </div>
  )
}
