import { posterUrl, tileColor } from '@/lib/poster'

type Props = { title: string; path: string | null; className?: string; size?: 'w185' | 'w342' | 'w500' | 'w780'; textClass?: string }

/** TMDB poster, or a typographic stand-in until one is fetched. */
export function Poster({ title, path, className = '', size = 'w342', textClass = 'text-[13px]' }: Props) {
  const src = posterUrl(path, size)
  if (src) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={src} alt={`${title} poster`} className={`object-cover ${className}`} loading="lazy" />
  }
  return (
    <div
      role="img"
      aria-label={`${title} poster`}
      className={`flex items-end p-2 font-display tracking-tight font-extrabold leading-[1.02] ${textClass} ${className}`}
      style={{ background: tileColor(title) }}
    >
      {title}
    </div>
  )
}
