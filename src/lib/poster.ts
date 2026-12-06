export const posterUrl = (path: string | null | undefined, size: 'w185' | 'w342' | 'w500' | 'w780' = 'w342') =>
  path ? `https://image.tmdb.org/t/p/${size}${path}` : null

const TILES = ['#2B3A55', '#4A2C2A', '#2F4A3A', '#3A2D4F', '#4B3B1F', '#203F44']
/** A stable colour per title, for typographic posters when TMDB has no image yet. */
export function tileColor(title: string) {
  let h = 0
  for (const ch of title) h = (h * 31 + ch.charCodeAt(0)) >>> 0
  return TILES[h % TILES.length]
}
