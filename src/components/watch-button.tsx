'use client'

import { useTransition } from 'react'
import { markWatched } from '@/app/actions'

export function WatchButton({ movieId, watched }: { movieId: string; watched: boolean }) {
  const [pending, start] = useTransition()
  return (
    <button
      type="button"
      disabled={watched || pending}
      onClick={() => start(() => markWatched(movieId))}
      className={`flex min-h-12 flex-1 items-center justify-center gap-2 rounded-2xl border text-[15px] font-semibold ${
        watched ? 'border-[#3E7A52] bg-[#1F3326]' : 'border-[#3A3A45] bg-transparent'
      }`}
    >
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
        <path d="M5 12.5l4.5 4.5L19 7" />
      </svg>
      {watched ? 'Watched' : pending ? 'Saving…' : 'Mark watched'}
    </button>
  )
}
