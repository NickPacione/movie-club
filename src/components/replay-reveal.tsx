'use client'

import { useState } from 'react'
import { RevealOverlay, type RevealData } from './reveal-overlay'

export function ReplayReveal({ data }: { data: RevealData }) {
  const [show, setShow] = useState(false)
  return (
    <>
      <button onClick={() => setShow(true)} className="flex min-h-11 items-center gap-2 rounded-full bg-surface-2 px-4 text-sm font-semibold">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5v14l11-7z" /></svg>
        Replay reveal
      </button>
      {show && <RevealOverlay data={data} markSeen={false} onClose={() => setShow(false)} />}
    </>
  )
}
