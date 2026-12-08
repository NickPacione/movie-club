'use client'

import { useOptimistic, useTransition } from 'react'
import { markWatched } from '@/app/actions'

export function WatchButton({ movieId, watched }: { movieId: string; watched: boolean }) {
  const [, start] = useTransition()
  // Show "Watched" the moment it's tapped; the save happens in the background
  const [shown, setShown] = useOptimistic(watched)
  return (
    <button
      type="button"
      disabled={shown}
      onClick={() => start(async () => { setShown(true); await markWatched(movieId) })}
      className={`flex min-h-12 flex-1 items-center justify-center gap-2 rounded-2xl border text-[15px] font-semibold transition-colors ${
        shown ? 'border-[#4A6B55] bg-[#1F2B23]' : 'border-[#3A3835] bg-transparent'
      }`}
    >
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
        <path d="M5 12.5l4.5 4.5L19 7" />
      </svg>
      {shown ? 'Watched' : 'Mark watched'}
    </button>
  )
}
