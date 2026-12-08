import type { Metadata, Viewport } from 'next'
import localFont from 'next/font/local'
import Link from 'next/link'
import './globals.css'
import { getMember } from '@/lib/session'
import { NavLinks } from '@/components/nav'

// Fonts are bundled from npm (@fontsource) so builds never depend on Google Fonts being reachable.
const display = localFont({
  src: [
    { path: '../../node_modules/@fontsource/big-shoulders/files/big-shoulders-latin-600-normal.woff2', weight: '600' },
    { path: '../../node_modules/@fontsource/big-shoulders/files/big-shoulders-latin-800-normal.woff2', weight: '800' },
  ],
  variable: '--font-big-shoulders',
  display: 'swap',
})
const inter = localFont({
  src: '../../node_modules/@fontsource-variable/inter/files/inter-latin-wght-normal.woff2',
  weight: '100 900',
  variable: '--font-inter',
  display: 'swap',
})

const CLUB = process.env.NEXT_PUBLIC_CLUB_NAME || 'The Movie Club'

export const metadata: Metadata = {
  title: { default: CLUB, template: `%s · ${CLUB}` },
  description: 'A movie every two weeks. Watch it, score it, see the verdict.',
  appleWebApp: { capable: true, title: CLUB.length > 12 ? 'Movie Club' : CLUB, statusBarStyle: 'black-translucent' },
}

export const viewport: Viewport = {
  themeColor: '#0b0b0e',
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
}

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const member = await getMember()
  return (
    <html lang="en" className={`${display.variable} ${inter.variable}`}>
      <body className="antialiased">
        <header className="sticky top-0 z-30 border-b border-line/60 bg-bg/85 backdrop-blur-md pt-[env(safe-area-inset-top)]">
          <div className="mx-auto flex h-14 max-w-5xl items-center gap-6 px-5">
            <Link href="/" className="font-display text-[26px] font-extrabold tracking-[0.12em] text-accent">
              {CLUB.toUpperCase()}
            </Link>
            {member && (
              <nav aria-label="Main" className="hidden flex-1 md:block">
                <NavLinks variant="top" />
              </nav>
            )}
            <div className="ml-auto md:ml-0">
              {member ? (
                <Link
                  href="/me"
                  aria-label={`Account: ${member.display_name}`}
                  className="flex h-10 w-10 items-center justify-center rounded-full bg-surface-2 text-[15px] font-semibold"
                  style={{ color: member.color ?? '#F4F1EC' }}
                >
                  {member.display_name.slice(0, 1).toUpperCase()}
                </Link>
              ) : (
                <Link href="/login" className="flex min-h-10 items-center rounded-full bg-surface-2 px-4 text-sm font-semibold">
                  Sign in
                </Link>
              )}
            </div>
          </div>
        </header>
        <main className="mx-auto max-w-5xl px-5 pb-[calc(110px+env(safe-area-inset-bottom))] pt-5 md:pb-16">{children}</main>
        {member && (
          <nav
            aria-label="Main"
            className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-bg/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-md md:hidden"
          >
            <NavLinks variant="tabs" />
          </nav>
        )}
        <footer className="mx-auto max-w-5xl px-5 pb-[calc(100px+env(safe-area-inset-bottom))] text-xs text-faint md:pb-8">
          Movie data and posters from TMDB. This product uses the TMDB API but is not endorsed or certified by TMDB.
        </footer>
      </body>
    </html>
  )
}
