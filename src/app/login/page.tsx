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
      <h1 className="font-display text-5xl font-extrabold leading-[0.95]">SIGN IN</h1>
      <LoginForm next={next} />
    </div>
  )
}
