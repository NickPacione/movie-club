import type { MetadataRoute } from 'next'

export default function manifest(): MetadataRoute.Manifest {
  const name = process.env.NEXT_PUBLIC_CLUB_NAME || 'Fortnight'
  return {
    name,
    short_name: name,
    description: 'A movie every two weeks. Watch it, score it, see the verdict.',
    start_url: '/',
    display: 'standalone',
    background_color: '#0b0b0e',
    theme_color: '#0b0b0e',
    icons: [
      { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
      { src: '/icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  }
}
