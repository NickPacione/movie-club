import Link from 'next/link'
import type { Metadata } from 'next'
import { requireMember } from '@/lib/session'
import { signOut, updateName } from '@/app/actions'
import { PasswordForm } from '@/components/password-form'
import { PushToggle } from '@/components/push-toggle'

export const metadata: Metadata = { title: 'Account' }

export default async function Me() {
  const m = await requireMember('/me')
  return (
    <div className="mx-auto flex max-w-sm flex-col gap-6">
      <h1 className="font-display tracking-tight text-[38px] font-extrabold leading-[1.02]">{m.display_name}</h1>
      <p className="text-sm text-muted">{m.email} · {m.role === 'founder' ? 'Founder' : 'Friend of the club'}{m.is_admin ? ' · Admin' : ''}</p>

      <form action={updateName} className="flex flex-col gap-2">
        <label htmlFor="name" className="text-sm font-semibold text-muted">Display name</label>
        <div className="flex gap-2">
          <input id="name" name="name" defaultValue={m.display_name} maxLength={40} className="min-h-12 flex-1 rounded-xl border border-[#3A3835] bg-surface px-3.5" />
          <button className="min-h-12 rounded-xl bg-surface-2 px-4 font-semibold">Save</button>
        </div>
      </form>

      <PushToggle />

      <PasswordForm />

      <section className="flex flex-col gap-2 rounded-2xl bg-surface p-4 text-sm leading-relaxed text-soft">
        <h2 className="font-semibold text-ink">Put it on your home screen</h2>
        <p><b className="text-ink">iPhone:</b> open this site in Safari, tap Share, then &ldquo;Add to Home Screen&rdquo;.</p>
        <p><b className="text-ink">Android:</b> open it in Chrome, tap the ⋮ menu, then &ldquo;Add to Home screen&rdquo;.</p>
      </section>

      {m.role === 'founder' && <Link href="/picks" className="flex min-h-12 items-center justify-between rounded-2xl bg-surface px-4 font-semibold">Your picks <span className="text-accent">→</span></Link>}
      {m.is_admin && <Link href="/admin" className="flex min-h-12 items-center justify-between rounded-2xl bg-surface px-4 font-semibold">Admin <span className="text-accent">→</span></Link>}

      <form action={signOut}>
        <button className="min-h-12 w-full rounded-2xl border border-[#3A3835] font-semibold">Sign out</button>
      </form>
    </div>
  )
}
