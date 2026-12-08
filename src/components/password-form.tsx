'use client'

import { useActionState } from 'react'
import { changePassword } from '@/app/actions'

export function PasswordForm() {
  const [state, action, pending] = useActionState(changePassword, {})
  return (
    <form action={action} className="flex flex-col gap-2">
      <label htmlFor="new-password" className="text-sm font-semibold text-muted">Change password</label>
      <div className="flex gap-2">
        <input id="new-password" name="password" type="password" autoComplete="new-password" minLength={8} required placeholder="New password" className="min-h-12 min-w-0 flex-1 rounded-xl border border-[#3A3835] bg-surface px-3.5 placeholder:text-[#6E6A78]" />
        <button disabled={pending} className="min-h-12 rounded-xl bg-surface-2 px-4 font-semibold">{pending ? '…' : 'Update'}</button>
      </div>
      {state.error && <p role="alert" className="text-sm text-[#FFB4A8]">{state.error}</p>}
      {state.ok && <p role="status" className="text-sm text-good">Password updated.</p>}
    </form>
  )
}
