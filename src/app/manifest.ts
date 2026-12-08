import type { MetadataRoute } from 'next'

export default function manifest(): MetadataRoute.Manifest {
  const name = process.env.NEXT_PUBLIC_CLUB_NAME || 'The Movie Club'
  return {
    name,
    short_name: name.length > 12 ? 'Movie Club' : name,
    description: 'A movie every two weeks. Watch it, score it, see the verdict.',
    start_url: '/',
    display: 'standalone',
    background_color: '#0b0b0e',
    theme_color: '#0b0b0e',
    icons: [
      // The top-ranked movie's poster (see src/lib/app-icon.tsx)
      { src: '/app-icon/192', sizes: '192x192', type: 'image/png' },
      { src: '/app-icon/512', sizes: '512x512', type: 'image/png' },
      { src: '/app-icon/512', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  }
}
