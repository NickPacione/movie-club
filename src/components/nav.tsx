'use client'

import Link, { useLinkStatus } from 'next/link'
import { usePathname } from 'next/navigation'

const ITEMS = [
  { href: '/', label: 'Home', icon: <path d="M3 10.5 12 3l9 7.5V21h-6v-6H9v6H3z" /> },
  { href: '/schedule', label: 'Schedule', icon: <><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M3 10h18M8 3v4M16 3v4" /></> },
  { href: '/score', label: 'Score', icon: <path d="M12 3l2.6 5.6 6.1.7-4.5 4.1 1.2 6L12 16.4l-5.4 3 1.2-6-4.5-4.1 6.1-.7z" /> },
  { href: '/picks', label: 'My Picks', founderOnly: true, icon: <path d="M6 3h12v18l-6-4.5L6 21zM12 7v6M9 10h6" /> },
  { href: '/history', label: 'History', icon: <path d="M5 20V11M12 20V4M19 20v-6" /> },
]

export function NavLinks({ variant, founder, scoreHref }: { variant: 'tabs' | 'top'; founder: boolean; scoreHref: string }) {
  const items = ITEMS.filter((i) => founder || !i.founderOnly)
  // Straight to the current movie: /score only forwards there, which costs an extra trip
  const to = (href: string) => (href === '/score' ? scoreHref : href)
  const path = usePathname()
  const active = (href: string) => (href === '/' ? path === '/' : path.startsWith(href) || (href === '/score' && path.endsWith('/score')))
  if (variant === 'top') {
    return (
      <ul className="flex gap-1">
        {items.map((i) => (
          <li key={i.href}>
            <Link
              href={to(i.href)}
              prefetch={true}
              aria-current={active(i.href) ? 'page' : undefined}
              className={`relative flex min-h-10 items-center rounded-full px-4 text-sm font-semibold ${active(i.href) ? 'bg-surface-2 text-ink' : 'text-muted hover:text-ink'}`}
            >
              {i.label}
              <Pending />
            </Link>
          </li>
        ))}
      </ul>
    )
  }
  return (
    <ul className="flex justify-around pt-2.5 pb-2">
      {items.map((i) => (
        <li key={i.href} className="min-w-0 flex-1">
          <Link
            href={to(i.href)}
            prefetch={true}
            aria-current={active(i.href) ? 'page' : undefined}
            className={`relative flex min-h-11 w-full flex-col items-center gap-1 text-[11px] ${active(i.href) ? 'font-semibold text-accent' : 'font-medium text-faint'}`}
          >
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
              {i.icon}
            </svg>
            {i.label}
            <Pending />
          </Link>
        </li>
      ))}
    </ul>
  )
}

/** A tab lights up as soon as it's tapped, even if its page needs a moment. */
function Pending() {
  const { pending } = useLinkStatus()
  return pending ? <span aria-hidden="true" className="absolute -inset-y-1 inset-x-2 animate-pulse rounded-2xl bg-ink/15" /> : null
}
