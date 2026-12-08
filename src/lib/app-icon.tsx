import 'server-only'
import { ImageResponse } from 'next/og'
import { loadClub } from './data'
import { rankings } from './reveal-data'
import { posterUrl } from './poster'

/**
 * The home-screen icon: the poster of the club's top-ranked movie, cropped square.
 * Falls back to a simple star until posters have been fetched from TMDB.
 */
export async function appIcon(size: number) {
  let poster: string | null = null
  try {
    const top = rankings(await loadClub()).find((r) => r.movie.poster_path)
    poster = posterUrl(top?.movie.poster_path, size > 300 ? 'w780' : 'w342')
  } catch {
    // database unreachable: use the fallback
  }
  return new ImageResponse(
    poster ? (
      <div style={{ width: '100%', height: '100%', display: 'flex', background: '#111' }}>
        {/* eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text */}
        <img src={poster} width={size} height={size} style={{ width: '100%', height: '100%', objectFit: 'cover', objectPosition: 'center 30%' }} />
      </div>
    ) : (
      <div style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#111111' }}>
        <svg width={size * 0.55} height={size * 0.55} viewBox="0 0 24 24">
          <path d="M12 2.5l2.8 6 6.5.7-4.9 4.4 1.4 6.4L12 16.8 6.2 20l1.4-6.4-4.9-4.4 6.5-.7z" fill="#F2EEE6" />
        </svg>
      </div>
    ),
    { width: size, height: size },
  )
}
