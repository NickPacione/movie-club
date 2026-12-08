import { redirect } from 'next/navigation'
import type { Metadata } from 'next'
import { getMember } from '@/lib/session'
import { LoginForm } from '@/components/login-form'

export const metadata: Metadata = { title: 'Sign in' }

export default async function Login({ searchParams }: PageProps<'/login'>) {
  const sp = await searchParams
  const next = typeof sp.next === 'string' && sp.next.startsWith('/') ? sp.next : '/'
  if (await getMember()) redirect(next)
  return (
    <div className="mx-auto flex max-w-sm flex-col gap-6 pt-6">
      <h1 className="font-display tracking-tight text-[38px] font-extrabold leading-[1.02]">Sign in</h1>
      {sp.error === 'link' && (
        <p role="alert" className="rounded-xl bg-[#2A1212] px-4 py-3 text-sm text-[#FFB4A8]">
          That link didn&apos;t work. It may have expired, or been opened in a different browser from the one you requested it in. Try again below.
        </p>
      )}
      <LoginForm next={next} />
    </div>
  )
}
