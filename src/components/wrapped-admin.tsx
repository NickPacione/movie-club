'use client'

import Link from 'next/link'
import { useState, useTransition } from 'react'
import { hideWrapped, releaseWrapped } from '@/app/actions'

type Props = { year: number; releasedOn: string | null; notified: boolean; total: number; unrevealed: string[]; missing: { name: string; count: number }[] }

/** Preview, release and hide one year's Wrapped. Releasing asks first, because it notifies everyone. */
export function WrappedAdmin({ year, releasedOn, notified, total, unrevealed, missing }: Props) {
  const [asking, setAsking] = useState(false)
  const [error, setError] = useState(false)
  const [pending, start] = useTransition()
  const run = (fn: () => Promise<void>) => { setError(false); start(async () => { try { await fn(); setAsking(false) } catch { setError(true) } }) }
  const outline = 'flex min-h-11 flex-1 items-center justify-center rounded-xl border border-[#3A3835] px-3 text-sm font-semibold'
  return (
    <div className="flex flex-col gap-3 rounded-xl bg-surface p-4">
      <div className="flex items-baseline justify-between gap-3">
        <div className="font-semibold">{year} Wrapped</div>
        <div className={`text-[13px] font-semibold ${releasedOn ? 'text-good' : 'text-muted'}`}>{releasedOn ? `Released ${releasedOn}` : 'Hidden'}</div>
      </div>
      {!releasedOn && (missing.length > 0 || unrevealed.length > 0) && (
        <p className="text-[13px] leading-relaxed text-soft">
          {missing.length > 0 && <>Scores still missing, out of {total} movies: {missing.map((m) => `${m.name} ${m.count}`).join(', ')}. </>}
          {unrevealed.length > 0 && <>{unrevealed.join(', ')} {unrevealed.length === 1 ? "hasn't" : "haven't"} been revealed yet, so {unrevealed.length === 1 ? 'its score is' : 'their scores are'} left out. </>}
          The results update by themselves as scores come in.
        </p>
      )}
      {asking ? (
        <>
          <p className="text-[15px] leading-relaxed">{notified ? 'Show it again? The banner comes back. Nobody gets a second notification.' : 'Release it now? A banner goes up on Home and everyone with notifications on gets one.'}</p>
          <div className="flex gap-2">
            <button onClick={() => setAsking(false)} className={outline}>Not yet</button>
            <button disabled={pending} onClick={() => run(() => releaseWrapped(year))} className="min-h-11 flex-1 rounded-xl bg-ink text-sm font-bold text-bg">{pending ? 'One sec…' : 'Release'}</button>
          </div>
        </>
      ) : (
        <div className="flex gap-2">
          <Link href={`/wrapped/${year}`} prefetch={false} className={outline}>{releasedOn ? 'Watch' : 'Preview'}</Link>
          {releasedOn ? (
            <button disabled={pending} onClick={() => run(() => hideWrapped(year))} className={outline}>{pending ? 'One sec…' : 'Hide'}</button>
          ) : (
            <button onClick={() => setAsking(true)} className="min-h-11 flex-1 rounded-xl bg-ink text-sm font-bold text-bg">Release…</button>
          )}
        </div>
      )}
      {error && <p role="alert" className="text-sm text-[#FFB4A8]">That didn&apos;t save. Try again.</p>}
    </div>
  )
}
