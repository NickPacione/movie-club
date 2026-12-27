'use client'

import Link from 'next/link'
import { useEffect, useRef, useState, useTransition } from 'react'
import { CATEGORIES, clampScore, fmtCat, weighted, WRITEUP_MAX, type CategoryValues } from '@/lib/scoring'
import { markWatched, saveScore } from '@/app/actions'

type Screen = 'intro' | 'step' | 'writeup' | 'result' | 'review' | 'locked'

type Props = {
  movieId: string
  title: string
  subtitle: string
  posterUrl: string | null
  tile: string
  accent: string
  initial: CategoryValues | null
  initialWriteup: string
  watched: boolean
  editing: boolean // already locked in, before the reveal
  late: boolean // movie already revealed: this will be a late score
  waitingOn: string[]
}

const DEFAULT = Object.fromEntries(CATEGORIES.map((c) => [c.key, 5])) as CategoryValues

export function ScoreFlow(p: Props) {
  const [screen, setScreen] = useState<Screen>(p.editing ? 'locked' : 'intro')
  const [step, setStep] = useState(0)
  const [vals, setVals] = useState<CategoryValues>(p.initial ?? DEFAULT)
  const [writeup, setWriteup] = useState(p.initialWriteup)
  // What's locked in on the server, so an edit can be cancelled
  const [saved, setSaved] = useState(p.editing && p.initial ? { vals: p.initial, writeup: p.initialWriteup } : null)
  const [count, setCount] = useState(0)
  const [counted, setCounted] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [pending, start] = useTransition()
  const raf = useRef<number | null>(null)
  const total = weighted(vals)

  useEffect(() => () => { if (raf.current) cancelAnimationFrame(raf.current) }, [])

  const set = (k: keyof CategoryValues, n: number) => setVals((v) => ({ ...v, [k]: clampScore(n) }))

  function begin() {
    if (!p.watched) void markWatched(p.movieId)
    setStep(0)
    setScreen('step')
  }

  function showResult() {
    setScreen('result'); setCount(0); setCounted(false)
    const t0 = performance.now()
    const tick = () => {
      const k = Math.min(1, (performance.now() - t0) / 1500)
      setCount(total * (1 - Math.pow(1 - k, 3)))
      if (k < 1) raf.current = requestAnimationFrame(tick)
      else setCounted(true)
    }
    raf.current = requestAnimationFrame(tick)
  }

  function lock() {
    setError(null)
    start(async () => {
      try {
        await saveScore(p.movieId, vals, writeup)
        setSaved({ vals, writeup })
        setScreen('locked')
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Something went wrong. Try again.')
      }
    })
  }

  function cancelEdit() {
    if (!saved) return
    setVals(saved.vals)
    setWriteup(saved.writeup)
    setError(null)
    setScreen('locked')
  }
  const changed = !saved || writeup.trim() !== saved.writeup.trim() || CATEGORIES.some((c) => vals[c.key] !== saved.vals[c.key])

  const cat = CATEGORIES[step]
  const ranked = CATEGORIES.map((c) => ({ label: c.label, v: vals[c.key] })).sort((a, b) => b.v - a.v)
  const errorBox = error && <p role="alert" className="rounded-xl bg-[#2A1212] px-4 py-3 text-sm text-[#FFB4A8]">{error}</p>
  const backBtn = (onClick: () => void, label = 'Back') => (
    <button onClick={onClick} aria-label={label} className="flex h-11 w-11 flex-none items-center justify-center rounded-full bg-surface">
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg>
    </button>
  )
  const primary = 'min-h-14 w-full rounded-2xl bg-ink text-[17px] font-bold text-bg disabled:opacity-60'

  return (
    <div
      className="fixed inset-x-0 top-[calc(56px+env(safe-area-inset-top))] bottom-[calc(64px+env(safe-area-inset-bottom))] z-20 bg-bg md:bottom-0"
      style={{ '--movie': p.accent } as React.CSSProperties}
    >
    <div className={`mx-auto flex h-full max-w-md flex-col px-5 ${screen === 'review' ? 'overflow-y-auto pb-6' : 'pt-4 pb-4'}`}>
      {screen === 'intro' && (
        <div className="flex min-h-0 flex-1 flex-col gap-4">
          <div className="relative flex min-h-[140px] flex-1 flex-col justify-end gap-1.5 overflow-hidden rounded-3xl p-5" style={{ background: p.tile }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {p.posterUrl && <img src={p.posterUrl} alt="" aria-hidden="true" className="absolute inset-0 h-full w-full object-cover opacity-55" />}
            <div className="absolute inset-0 bg-gradient-to-t from-black/70 to-transparent" />
            <div className="relative text-xs font-semibold tracking-wider text-soft">{p.subtitle}</div>
            <h1 className="relative font-display tracking-tight text-[38px] font-extrabold leading-[1.02]">{p.title}</h1>
          </div>
          <p className="flex-none text-[15px] leading-relaxed text-soft">
            Nine categories, one at a time. You&apos;ll see your score at the end and can tweak anything before you lock it in.
            {p.late && ' This movie has already been revealed, so your score will be marked as late.'}
          </p>
          <button onClick={begin} className={`${primary} flex-none`}>{p.watched ? 'Start scoring' : 'Mark as watched & start scoring'}</button>
        </div>
      )}

      {screen === 'step' && (
        <div className="flex min-h-0 flex-1 flex-col gap-4">
          <div className="flex items-center gap-3">
            {backBtn(() => (step === 0 ? setScreen('intro') : setStep(step - 1)), 'Previous')}
            <div className="flex flex-1 gap-1" role="progressbar" aria-valuemin={1} aria-valuemax={9} aria-valuenow={step + 1} aria-label="Category progress">
              {CATEGORIES.map((c, i) => <div key={c.key} className={`h-1 flex-1 rounded-full ${i <= step ? 'bg-accent' : 'bg-surface-2'}`} />)}
            </div>
            <div className="w-10 text-right text-[13px] text-muted">{step + 1}/9</div>
          </div>
          <div key={cat.key} className="rise flex min-h-0 flex-1 flex-col justify-center gap-[clamp(10px,2.5vh,20px)]">
            <div className="flex flex-col gap-1.5">
              <div className="label">{Math.round(cat.weight * 100)}% of the score</div>
              <h2 className="font-display tracking-tight text-[38px] font-extrabold leading-[1.02]">{cat.label}</h2>
              <p className="text-[15px] text-soft">{cat.hint}</p>
            </div>
            <div className="text-center font-display tracking-tight text-[clamp(72px,15vh,128px)] font-extrabold leading-[0.85] text-accent" aria-live="polite">{fmtCat(vals[cat.key])}</div>
            <div className="flex items-center gap-3">
              <button onClick={() => set(cat.key, vals[cat.key] - 0.5)} aria-label="Minus half a point" className="h-12 w-12 flex-none rounded-full border border-[#3A3835] text-2xl">−</button>
              <input className="big" type="range" min={0} max={10} step={0.5} value={vals[cat.key]} aria-label={`${cat.label} score`} onChange={(e) => set(cat.key, Number(e.target.value))} />
              <button onClick={() => set(cat.key, vals[cat.key] + 0.5)} aria-label="Plus half a point" className="h-12 w-12 flex-none rounded-full border border-[#3A3835] text-2xl">+</button>
            </div>
            <div className="flex justify-between px-[60px] text-xs text-faint" aria-hidden="true"><span>0</span><span>5</span><span>10</span></div>
          </div>
          <button onClick={() => (step < 8 ? setStep(step + 1) : setScreen('writeup'))} className={primary}>Next</button>
        </div>
      )}

      {screen === 'writeup' && (
        <div className="rise flex min-h-0 flex-1 flex-col gap-4">
          {backBtn(() => { setScreen('step'); setStep(8) }, 'Previous')}
          <div className="flex min-h-0 flex-1 flex-col justify-center gap-3">
            <div className="label">Optional</div>
            <h2 className="font-display tracking-tight text-[38px] font-extrabold leading-[1.02]">Anything to add?</h2>
            <label htmlFor="writeup-step" className="text-[15px] text-soft">A short write-up for the club. Shown after the reveal.</label>
            <textarea id="writeup-step" maxLength={WRITEUP_MAX} value={writeup} onChange={(e) => setWriteup(e.target.value)} placeholder="What stuck with you?" className="min-h-[96px] max-h-[220px] flex-1 resize-none rounded-2xl border border-[#3A3835] bg-surface p-3.5 text-base leading-relaxed" />
            <div className="text-right text-xs text-muted">{writeup.length} / {WRITEUP_MAX}</div>
          </div>
          <button onClick={showResult} className={primary}>{writeup.trim() ? 'See my score' : 'Skip · see my score'}</button>
        </div>
      )}

      {screen === 'result' && (
        <div className="flex min-h-0 flex-1 flex-col items-center gap-2.5 pt-[clamp(8px,4vh,32px)] text-center">
          <div className="label">Your score</div>
          <div className="text-[15px] text-soft">{p.title}</div>
          <div className="flex flex-1 flex-col justify-center gap-3">
            <div className={`font-display tracking-tight text-[clamp(80px,17vh,120px)] font-extrabold leading-[0.85] text-accent ${counted ? 'glow' : ''}`}>{count.toFixed(1)}</div>
            <div className="text-sm text-muted transition-opacity duration-500" style={{ opacity: counted ? 1 : 0 }}>
              Highest: {ranked[0].label} {fmtCat(ranked[0].v)} · Lowest: {ranked[8].label} {fmtCat(ranked[8].v)}
            </div>
          </div>
          <div className="flex w-full flex-col gap-2.5 transition-opacity duration-500" style={{ opacity: counted ? 1 : 0 }}>
            {errorBox}
            <button onClick={lock} disabled={pending || !counted} className={primary}>{pending ? 'Locking in…' : 'Lock in scores'}</button>
            <button onClick={() => setScreen('review')} disabled={!counted} className="min-h-[52px] w-full rounded-2xl border border-[#3A3835] font-semibold">Review scores</button>
          </div>
        </div>
      )}

      {screen === 'review' && (
        <div className="flex flex-col gap-4">
          <div className="sticky top-0 z-10 -mx-5 flex items-center gap-3 border-b border-line bg-bg px-5 py-3">
            <div className="flex-1">
              <div className="label">{saved ? 'Edit your score' : 'Review'}</div>
              <div className="text-[15px] font-semibold">{p.title}</div>
            </div>
            <div className="font-display tracking-tight text-[38px] font-extrabold leading-none text-accent" aria-live="polite">{total.toFixed(1)}</div>
          </div>
          {CATEGORIES.map((c) => (
            <div key={c.key} className="flex flex-col gap-0.5">
              <div className="flex items-baseline gap-2">
                <label htmlFor={`cat-${c.key}`} className="flex-1 text-[15px] font-semibold">{c.label}</label>
                <span className="text-xs text-muted">{Math.round(c.weight * 100)}%</span>
                <span className="min-w-10 text-right font-display tracking-tight text-[22px] font-extrabold">{fmtCat(vals[c.key])}</span>
              </div>
              <input id={`cat-${c.key}`} type="range" min={0} max={10} step={0.5} value={vals[c.key]} onChange={(e) => set(c.key, Number(e.target.value))} />
            </div>
          ))}
          <div className="mt-1 flex flex-col gap-1.5">
            <label htmlFor="writeup" className="text-[15px] font-semibold">Write-up <span className="font-normal text-muted">(optional)</span></label>
            <textarea id="writeup" maxLength={WRITEUP_MAX} value={writeup} onChange={(e) => setWriteup(e.target.value)} placeholder="What stuck with you?" className="min-h-[104px] resize-none rounded-2xl border border-[#3A3835] bg-surface px-3.5 py-3 text-[15px] leading-relaxed" />
            <div className="text-right text-xs text-muted">{writeup.length} / {WRITEUP_MAX}</div>
          </div>
          {errorBox}
          {saved ? (
            <div className="flex flex-col gap-2.5">
              <button onClick={lock} disabled={pending || !changed} className={primary}>{pending ? 'Saving…' : changed ? `Save changes · ${total.toFixed(1)}` : 'No changes yet'}</button>
              <button onClick={cancelEdit} disabled={pending} className="min-h-[52px] w-full rounded-2xl border border-[#3A3835] font-semibold">Cancel</button>
            </div>
          ) : (
            <button onClick={lock} disabled={pending} className={primary}>{pending ? 'Locking in…' : `Lock in · ${total.toFixed(1)}`}</button>
          )}
        </div>
      )}

      {screen === 'locked' && (
        <div className="flex flex-1 flex-col items-center justify-center gap-4 px-2 text-center">
          <div className="flex h-[72px] w-[72px] items-center justify-center rounded-full bg-[#1F3326] text-good">
            <svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7" /></svg>
          </div>
          <div className="flex flex-col gap-2">
            <div className="text-[15px] font-semibold text-soft">{p.title}</div>
            <div className="font-display tracking-tight text-[34px] font-extrabold leading-none">Locked in · {total.toFixed(1)}</div>
          </div>
          <p className="text-[15px] leading-relaxed text-soft">
            {p.late
              ? 'Added as a late score. It counts toward the club average now.'
              : p.waitingOn.length
                ? `Waiting on ${p.waitingOn.join(' and ')}. The reveal is ready once ${p.waitingOn.length === 1 ? 'that score is' : 'both scores are'} in, or when the window closes.`
                : "That's everyone. Head home for the reveal."}
          </p>
          {!p.late && p.waitingOn.length > 0 && <button onClick={() => setScreen('review')} className="min-h-12 rounded-2xl border border-[#3A3835] px-6 font-semibold">Edit my score</button>}
          <Link href="/" className={p.waitingOn.length || p.late ? 'flex min-h-11 items-center text-sm font-semibold text-accent' : 'flex min-h-12 items-center rounded-2xl bg-ink px-6 font-bold text-bg'}>{p.waitingOn.length || p.late ? 'Back to home' : 'See the reveal'}</Link>
        </div>
      )}
    </div>
    </div>
  )
}
