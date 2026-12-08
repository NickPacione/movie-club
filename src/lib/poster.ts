export const posterUrl = (path: string | null | undefined, size: 'w185' | 'w342' | 'w500' | 'w780' = 'w342') =>
  path ? `https://image.tmdb.org/t/p/${size}${path}` : null

const TILES = ['#33302C', '#3A2A24', '#24302C', '#2E2A33', '#36301F', '#22303A']
/** A stable colour per title, for typographic posters when TMDB has no image yet. */
function hash(title: string) {
  let h = 0
  for (const ch of title) h = (h * 31 + ch.charCodeAt(0)) >>> 0
  return h
}
export function tileColor(title: string) {
  return TILES[hash(title) % TILES.length]
}

// Soft, light tones that read well on the dark greys, used until a poster colour is available
const ACCENTS = ['#D98B6E', '#8FB3C9', '#C9B27A', '#A8C49A', '#C9A0B8', '#9FB8B0']
/** The movie's colour: picked from its poster, or a stable fallback. Set as --movie on screens about it. */
export function movieAccent(m: { title: string; accent_color?: string | null }) {
  return m.accent_color || ACCENTS[hash(m.title) % ACCENTS.length]
}
export const movieStyle = (m: { title: string; accent_color?: string | null }) => ({ '--movie': movieAccent(m) }) as React.CSSProperties
