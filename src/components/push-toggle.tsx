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
      const sub = await reg.pushManager.getSubscription()
      setStatus(sub && Notification.permission === 'granted' ? 'on' : 'off')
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

/** A one-time nudge on Home for people who've installed the app but haven't turned notifications on. */
export function PushPrompt() {
  const { status, busy, enable } = usePush()
  // Read once on the client. Nothing renders until the push status loads, so this can't cause a hydration mismatch.
  const [dismissed, setDismissed] = useState(() => {
    if (typeof window === 'undefined') return true
    try { return localStorage.getItem('push-prompt-dismissed') === '1' } catch { return false }
  })
  if (status !== 'off' || dismissed) return null
  const dismiss = () => { setDismissed(true); try { localStorage.setItem('push-prompt-dismissed', '1') } catch {} }
  return (
    <section className="flex items-center gap-3 rounded-2xl bg-surface px-4 py-3">
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true" className="flex-none text-soft">
        <path d="M18 8a6 6 0 1 0-12 0c0 7-3 9-3 9h18s-3-2-3-9M13.7 21a2 2 0 0 1-3.4 0" />
      </svg>
      <p className="min-w-0 flex-1 text-[13px] leading-snug text-soft">Get a heads-up when someone watches, scores, or a reveal is ready.</p>
      <button onClick={enable} disabled={busy} className="min-h-10 flex-none rounded-full bg-ink px-3.5 text-[13px] font-semibold text-bg">Turn on</button>
      <button onClick={dismiss} aria-label="Not now" className="flex h-10 w-8 flex-none items-center justify-center text-faint">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
      </button>
    </section>
  )
}
