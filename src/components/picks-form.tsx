'use client'

import { useEffect, useRef, useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { lookupDetails, lookupTitle, savePicks, submitPicks, unsubmitPicks, type PickInput } from '@/app/actions'
import { posterUrl } from '@/lib/poster'

type Hit = Extract<Awaited<ReturnType<typeof lookupTitle>>, { ok: true }>['hits'][number]
type Slot = PickInput & { watchedOn: string | null }

const fmt = (iso: string) => new Date(iso + 'T12:00:00Z').toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' })

export function PicksForm({ year, dates, initial, submitted, others }: {
  year: number
  dates: { mon: string; day: string }[]
  initial: Slot[]
  submitted: boolean
  others: { name: string; color: string; status: string; done: boolean }[]
}) {
  const router = useRouter()
  const [picks, setPicks] = useState<Slot[]>(initial)
  const [open, setOpen] = useState(initial.findIndex((p) => !p.title.trim()))
  const [msg, setMsg] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null)
  const [editing, setEditing] = useState<number | null>(null) // slot whose detail fields are expanded
  const [pending, start] = useTransition()
  const filled = picks.filter((p) => p.title.trim()).length

  const update = (i: number, patch: Partial<Slot>) => setPicks((ps) => ps.map((p, k) => (k === i ? { ...p, ...patch } : p)))
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const payload = () => picks.map(({ watchedOn, ...p }) => p)

  function run(fn: () => Promise<void>) {
    setMsg(null)
    start(async () => {
      try { await fn() } catch (e) { setMsg({ kind: 'err', text: e instanceof Error ? e.message : 'Something went wrong' }) }
    })
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-2.5 rounded-2xl bg-surface px-4 py-3.5">
        <div className="flex justify-between text-sm"><span className="font-bold text-ink">You</span><span>{submitted ? <span className="font-semibold text-good">Submitted</span> : `${filled} of 8`}</span></div>
        {others.map((o) => (
          <div key={o.name} className="flex justify-between text-sm">
            <span className="font-bold" style={{ color: o.color }}>{o.name}</span>
            <span className={o.done ? 'font-semibold text-good' : 'text-muted'}>{o.status}</span>
          </div>
        ))}
        <p className="border-t border-line pt-2.5 text-xs leading-relaxed text-muted">
          Picks stay hidden from everyone, admin included, until all three founders submit. Then the slate reveal plays for a week.
        </p>
      </div>

      {picks.map((p, i) => {
        const isOpen = open === i && !submitted
        return (
          <div key={p.slot} className="overflow-hidden rounded-2xl bg-surface">
            <button
              type="button"
              onClick={() => { if (!submitted) { setOpen(isOpen ? -1 : i); setEditing(null) } }}
              aria-expanded={isOpen}
              className="flex min-h-14 w-full items-center gap-3 px-4 text-left"
            >
              <div className="w-11 flex-none">
                <div className="text-[11px] font-bold text-muted">{dates[i].mon}</div>
                <div className="font-display tracking-tight text-[20px] font-extrabold leading-none">{dates[i].day}</div>
              </div>
              <div className={`min-w-0 flex-1 truncate text-[15px] ${p.title ? 'font-semibold' : 'text-faint'}`}>{p.title || `Pick ${i + 1} — empty`}</div>
              {p.watchedOn && <span className="rounded-full bg-[#2A1A12] px-2 py-0.5 text-[11px] font-semibold text-[#FF9A6B]">Watched</span>}
              {!submitted && (
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#A09DA8" strokeWidth="2" aria-hidden="true" style={{ transform: isOpen ? 'rotate(180deg)' : 'none' }}><path d="M6 9l6 6 6-6" /></svg>
              )}
            </button>
            {isOpen && (
              <div className="flex flex-col gap-2.5 px-4 pt-1 pb-4">
                <TitleField
                  value={p.title}
                  onType={(title) => update(i, { title, tmdb_id: null, poster_path: null, watchedOn: null })}
                  onPick={async (hit) => {
                    update(i, { title: hit.title, watchedOn: hit.watchedOn })
                    try {
                      const d = await lookupDetails(hit.id)
                      update(i, {
                        title: d.title,
                        genre: d.genre ?? '',
                        runtime_minutes: d.runtime_minutes ? String(d.runtime_minutes) : '',
                        release_date: d.release_date ?? '',
                        wikipedia_url: d.wikipedia_url ?? '',
                        tmdb_id: d.tmdb_id,
                        poster_path: d.poster_path,
                      })
                    } catch {
                      setMsg({ kind: 'err', text: "Couldn't load details from TMDB. You can fill them in by hand." })
                    }
                  }}
                />
                {p.watchedOn && (
                  <p className="rounded-xl border border-[#5A3420] bg-[#2A1A12] px-3 py-2.5 text-[13px] leading-snug text-[#FFC9A8]">
                    Heads up: the club already watched this on {fmt(p.watchedOn)}. You can keep it, but the admin will see it flagged.
                  </p>
                )}
                {p.title.trim() && editing !== i && (
                  // Compact summary once a movie is chosen; the fields stay tucked away unless you edit
                  <div className="flex items-center gap-3 rounded-xl bg-[#171614] p-2.5">
                    {p.poster_path ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={posterUrl(p.poster_path, 'w185')!} alt="" className="h-[60px] w-10 flex-none rounded object-cover" />
                    ) : (
                      <div className="h-[60px] w-10 flex-none rounded bg-surface-2" />
                    )}
                    <div className="min-w-0 flex-1 text-[13px] text-muted">
                      {[p.release_date.slice(0, 4), p.runtime_minutes && `${p.runtime_minutes} min`, p.genre].filter(Boolean).join(' · ') || 'No details yet'}
                      {p.wikipedia_url && <div className="truncate text-faint">Wikipedia linked</div>}
                    </div>
                    <button type="button" onClick={() => setEditing(i)} className="min-h-11 flex-none rounded-lg px-3 text-[13px] font-semibold text-ink">
                      {p.tmdb_id || p.genre || p.release_date ? 'Edit details' : 'Add details'}
                    </button>
                  </div>
                )}
                {editing === i && (
                  <>
                    <Field label="Genre" value={p.genre} onChange={(v) => update(i, { genre: v })} placeholder="e.g. Crime/Thriller" />
                    <div className="flex gap-2.5">
                      <Field label="Runtime (min)" value={p.runtime_minutes} onChange={(v) => update(i, { runtime_minutes: v.replace(/\D/g, '') })} placeholder="124" inputMode="numeric" />
                      <Field label="Release date" type="date" value={p.release_date} onChange={(v) => update(i, { release_date: v })} />
                    </div>
                    <Field label="Wikipedia link" value={p.wikipedia_url} onChange={(v) => update(i, { wikipedia_url: v })} placeholder="https://en.wikipedia.org/…" inputMode="url" />
                    <button type="button" onClick={() => setEditing(null)} className="min-h-11 self-start text-[13px] font-semibold text-ink">Done</button>
                  </>
                )}
                {!p.title.trim() && <p className="text-xs text-muted">Start typing and pick a match. Genre, runtime, release date and Wikipedia fill in for you.</p>}
              </div>
            )}
          </div>
        )
      })}

      {msg && <p role="status" className={`rounded-xl px-4 py-3 text-sm ${msg.kind === 'ok' ? 'bg-[#1F3326] text-good' : 'bg-[#2A1212] text-[#FFB4A8]'}`}>{msg.text}</p>}

      {submitted ? (
        <button disabled={pending} onClick={() => run(async () => { await unsubmitPicks(year); router.refresh() })} className="min-h-[52px] rounded-2xl border border-[#3A3835] font-semibold">
          {pending ? 'One sec…' : 'Unsubmit to make changes'}
        </button>
      ) : (
        <div className="flex gap-2.5">
          <button disabled={pending} onClick={() => run(async () => { await savePicks(year, payload()); setMsg({ kind: 'ok', text: 'Draft saved.' }) })} className="min-h-[52px] flex-1 rounded-2xl border border-[#3A3835] font-semibold">
            Save draft
          </button>
          <button
            disabled={pending || filled < 8}
            onClick={() => run(async () => {
              const r = await submitPicks(year, payload())
              if (r.slateRevealed) router.push(`/schedule?year=${year}`)
              else router.refresh()
            })}
            className="min-h-[52px] flex-[1.4] rounded-2xl bg-ink font-bold text-bg disabled:bg-surface-2 disabled:text-muted"
          >
            {pending ? 'Saving…' : filled < 8 ? `${8 - filled} pick${8 - filled === 1 ? '' : 's'} to go` : 'Submit my 8 picks'}
          </button>
        </div>
      )}
    </div>
  )
}

function Field({ label, value, onChange, placeholder, type = 'text', inputMode }: { label: string; value: string; onChange: (v: string) => void; placeholder?: string; type?: string; inputMode?: 'numeric' | 'url' }) {
  return (
    <label className="flex flex-1 flex-col gap-1.5 text-xs font-semibold text-muted">
      {label}
      <input type={type} value={value} inputMode={inputMode} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} className="min-h-11 rounded-xl border border-[#3A3835] bg-[#171614] px-3 text-[15px] font-normal text-ink placeholder:text-[#6E6A78]" />
    </label>
  )
}

function TitleField({ value, onType, onPick }: { value: string; onType: (v: string) => void; onPick: (h: Hit) => void }) {
  const [hits, setHits] = useState<Hit[]>([])
  const [show, setShow] = useState(false)
  const [loading, setLoading] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const latest = useRef('')

  useEffect(() => () => { if (timer.current) clearTimeout(timer.current) }, [])

  function type(v: string) {
    onType(v)
    setShow(true)
    if (timer.current) clearTimeout(timer.current)
    if (v.trim().length < 2) { setHits([]); return }
    latest.current = v
    timer.current = setTimeout(async () => {
      setLoading(true)
      try {
        const r = await lookupTitle(v)
        if (latest.current !== v) return
        if (r.ok) { setHits(r.hits); setErr(null) } else { setHits([]); setErr(r.error) }
      } catch {
        setHits([])
        setErr('Movie search failed. Check your connection.')
      } finally {
        setLoading(false)
      }
    }, 300)
  }

  return (
    <div className="relative flex flex-col gap-1.5">
      <label htmlFor="pick-title" className="text-xs font-semibold text-muted">Title</label>
      <input
        id="pick-title"
        value={value}
        autoComplete="off"
        placeholder="Start typing a movie title"
        onChange={(e) => type(e.target.value)}
        onFocus={() => setShow(true)}
        onBlur={() => setTimeout(() => setShow(false), 150)}
        role="combobox"
        aria-expanded={show && hits.length > 0}
        aria-controls="pick-suggestions"
        className="min-h-11 rounded-xl border border-[#3A3835] bg-[#171614] px-3 text-[15px] text-ink placeholder:text-[#6E6A78]"
      />
      {err && <p role="alert" className="rounded-xl bg-[#2A1212] px-3 py-2.5 text-[13px] text-[#FFB4A8]">{err} You can still type the details in by hand.</p>}
      {show && (hits.length > 0 || loading) && (
        <ul id="pick-suggestions" role="listbox" className="overflow-hidden rounded-xl border border-[#3A3835] bg-[#171614]">
          {loading && hits.length === 0 && <li className="px-3 py-3 text-sm text-muted">Searching…</li>}
          {hits.map((h) => (
            <li key={h.id} role="option" aria-selected={false}>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => { setShow(false); onPick(h) }}
                className="flex min-h-[52px] w-full items-center gap-3 border-b border-line px-3 py-1.5 text-left"
              >
                {h.poster_path ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={posterUrl(h.poster_path, 'w185')!} alt="" className="h-11 w-[30px] flex-none rounded object-cover" />
                ) : (
                  <div className="h-11 w-[30px] flex-none rounded bg-surface-2" />
                )}
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-semibold">{h.title} {h.year && <span className="font-normal text-muted">({h.year})</span>}</div>
                  {h.watchedOn && <div className="text-xs text-[#FF9A6B]">Already watched · {fmt(h.watchedOn)}</div>}
                </div>
              </button>
            </li>
          ))}
          <li className="px-3 py-1.5 text-[11px] text-faint">Suggestions from TMDB</li>
        </ul>
      )}
    </div>
  )
}
