'use client'

import { useActionState } from 'react'
import { resetMemberPassword } from '@/app/actions'

const input = 'min-h-11 rounded-xl border border-[#3A3835] bg-[#171614] px-3 text-[15px] text-ink'

export function ResetPasswordForm({ members }: { members: { id: string; name: string }[] }) {
  const [state, action, pending] = useActionState(resetMemberPassword, {})
  return (
    <form action={action} className="flex flex-col gap-2 rounded-xl bg-surface p-4">
      <p className="text-sm text-soft">Set a new password for anyone who forgot theirs, then tell them what it is. They can change it on their account page.</p>
      <div className="flex flex-wrap gap-2">
        <select name="member_id" aria-label="Founder" className={`${input} flex-1`}>
          {members.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
        </select>
        <input name="password" type="text" autoComplete="off" minLength={8} required placeholder="New password" aria-label="New password" className={`${input} flex-1`} />
        <button disabled={pending} className="min-h-11 rounded-xl bg-ink px-4 font-semibold text-bg">{pending ? 'Saving…' : 'Set'}</button>
      </div>
      {state.error && <p role="alert" className="text-sm text-[#FFB4A8]">{state.error}</p>}
      {state.ok && <p role="status" className="text-sm text-good">{state.ok}</p>}
    </form>
  )
}
