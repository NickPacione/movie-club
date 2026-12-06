'use client'

import { useActionState } from 'react'
import { signInWithPassword, type LoginState } from '@/app/actions'

const input = 'min-h-12 rounded-xl border border-[#2E2E38] bg-surface px-3.5 text-base text-ink placeholder:text-[#6E6A78]'

/**
 * Founders sign in with an email and password the admin created for them in Supabase.
 * (The emailed-code sign-in in actions.ts — requestCode / verifyCode — is kept for when friends are switched on.)
 */
export function LoginForm({ next }: { next: string }) {
  const [state, action, pending] = useActionState<LoginState, FormData>(signInWithPassword, { step: 'email' })
  return (
    <form action={action} className="flex flex-col gap-4">
      <input type="hidden" name="next" value={next} />
      <label className="flex flex-col gap-1.5 text-sm font-semibold text-muted">
        Email
        <input name="email" type="email" autoComplete="username" required defaultValue={state.email} className={input} />
      </label>
      <label className="flex flex-col gap-1.5 text-sm font-semibold text-muted">
        Password
        <input name="password" type="password" autoComplete="current-password" required className={input} />
      </label>
      {state.error && <p role="alert" className="text-sm text-[#FFB4A8]">{state.error}</p>}
      <button disabled={pending} className="min-h-14 rounded-2xl bg-accent text-[17px] font-bold text-accent-ink disabled:opacity-60">
        {pending ? 'Signing in…' : 'Sign in'}
      </button>
      <p className="text-center text-xs text-muted">Founders only for now. Ask Nick if you need your login.</p>
    </form>
  )
}
