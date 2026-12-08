import 'server-only'
import { resultsFor, type Club } from './data'
import { daysBetween, dayNum, fmtDate, monthAbbr, today } from './dates'
import { fmtScore } from './scoring'
import { movieAccent } from './poster'
import { firstName } from '@/lib/names'

export type TimelineItem = {
  id: string
  title: string
  startsOn: string
  month: string // "JAN"
  monthName: string // "January"
  day: string
  picker: string
  pickerColor: string
  accent: string
  state: 'past' | 'now' | 'future'
  isNext: boolean
  score: string | null
  missingMine: boolean // the viewer hasn't scored a movie whose window has started
  status: string // one short line, e.g. "8 days left" or "Starts in 9 days"
  progress: number // 0–1 through the viewing window (only for "now")
  posterPath: string | null
  meta: string // "1963 · 172 min · Epic War Adventure"
  dateLabel: string // "Jan 1"
}

/** Everything the year strip and schedule list need, for one slate year, from one viewer's point of view. */
export function timeline(club: Club, year: number, memberId: string | null, on = today()): TimelineItem[] {
  const movies = club.movies.filter((m) => m.slate_year === year)
  const nextId = movies.find((m) => m.starts_on > on)?.id
  return movies.map((m) => {
    const state = m.ends_on < on ? 'past' : m.starts_on > on ? 'future' : 'now'
    const r = resultsFor(club, m)
    const picker = m.picked_by ? club.memberById.get(m.picked_by) : null
    const mine = memberId ? club.scores.find((s) => s.movie_id === m.id && s.member_id === memberId) : null
    const missingMine = !!memberId && state !== 'future' && !mine?.submitted_at
    const left = daysBetween(on, m.ends_on)
    const until = daysBetween(on, m.starts_on)
    let status: string
    if (state === 'now') status = left === 0 ? 'Last day' : `${left} day${left === 1 ? '' : 's'} left`
    else if (state === 'future') status = until === 1 ? 'Starts tomorrow' : until <= 21 ? `Starts in ${until} days` : `Starts ${fmtDate(m.starts_on, { month: 'short', day: 'numeric' })}`
    else status = r.founderAvg != null ? 'Revealed' : 'Awaiting reveal'
    const total = daysBetween(m.starts_on, m.ends_on) + 1
    return {
      id: m.id,
      title: m.title,
      startsOn: m.starts_on,
      month: monthAbbr(m.starts_on),
      monthName: fmtDate(m.starts_on, { month: 'long' }),
      day: dayNum(m.starts_on),
      picker: firstName(picker?.display_name),
      pickerColor: picker?.color ?? '#9A958C',
      accent: movieAccent(m),
      state,
      isNext: m.id === nextId,
      score: r.founderAvg != null ? fmtScore(r.founderAvg) : null,
      missingMine,
      status,
      progress: state === 'now' ? Math.min(1, (daysBetween(m.starts_on, on) + 1) / total) : 0,
      posterPath: m.poster_path,
      meta: [m.release_date?.slice(0, 4), m.runtime_minutes && `${m.runtime_minutes} min`, m.genre].filter(Boolean).join(' · '),
      dateLabel: fmtDate(m.starts_on, { month: 'short', day: 'numeric' }),
    }
  })
}
