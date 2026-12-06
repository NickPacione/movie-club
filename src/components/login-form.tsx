'use client'

import { useActionState } from 'react'
import { requestCode, verifyCode, type LoginState } from '@/app/actions'

const input = 'min-h-12 rounded-xl border border-[#2E2E38] bg-surface px-3.5 text-base text-ink placeholder:text-[#6E6A78]'
const primary = 'min-h-14 rounded-2xl bg-accent text-[17px] font-bold text-accent-ink disabled:opacity-60'

export function LoginForm({ next }: { next: string }) {
  const [sent, send, sending] = useActionState<LoginState, FormData>(requestCode, { step: 'email' })
  const [checked, check, checking] = useActionState<LoginState, FormData>(verifyCode, { step: 'code' })

  if (sent.step === 'code') {
    return (
      <form action={check} className="flex flex-col gap-4">
        <p className="text-[15px] leading-relaxed text-soft">
          Check <b className="text-ink">{sent.email}</b>. Tap the sign-in link in the email, on this device. If the email shows a 6-digit code instead, enter it below.
        </p>
        <input type="hidden" name="email" value={sent.email} />
        <input type="hidden" name="next" value={next} />
        <label className="flex flex-col gap-1.5 text-sm font-semibold text-muted">
          Code
          <input name="code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9 ]*" maxLength={7} required className={`${input} text-center font-display text-3xl font-extrabold tracking-[0.3em]`} />
        </label>
        {checked.error && <p role="alert" className="text-sm text-[#FFB4A8]">{checked.error}</p>}
        <button disabled={checking} className={primary}>{checking ? 'Checking…' : 'Sign in'}</button>
        <p className="text-center text-xs text-muted">No email? Check spam, or go back and try again.</p>
      </form>
    )
  }

  return (
    <form action={send} className="flex flex-col gap-4">
      <input type="hidden" name="next" value={next} />
      <label className="flex flex-col gap-1.5 text-sm font-semibold text-muted">
        Email
        <input name="email" type="email" autoComplete="email" required defaultValue={sent.email} className={input} />
      </label>
      {sent.needsInvite && (
        <>
          <p className="rounded-xl bg-surface px-4 py-3 text-sm leading-relaxed text-soft">New here? Ask a founder for an invite code.</p>
          <label className="flex flex-col gap-1.5 text-sm font-semibold text-muted">
            Your name
            <input name="name" autoComplete="given-name" required maxLength={40} className={input} />
          </label>
          <label className="flex flex-col gap-1.5 text-sm font-semibold text-muted">
            Invite code
            <input name="invite" autoCapitalize="characters" required className={`${input} uppercase tracking-widest`} />
          </label>
        </>
      )}
      {sent.error && <p role="alert" className="text-sm text-[#FFB4A8]">{sent.error}</p>}
      <button disabled={sending} className={primary}>{sending ? 'Sending…' : sent.needsInvite ? 'Join and send code' : 'Email me a code'}</button>
      <p className="text-center text-xs text-muted">No passwords. We email you a sign-in link.</p>
    </form>
  )
}
