export const CLUB_TZ = 'America/Toronto'

/** Today's date in the club's time zone, as YYYY-MM-DD. */
export function today(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: CLUB_TZ }).format(new Date())
}

function asDate(iso: string) {
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d, 12))
}

export function fmtDate(iso: string | null | undefined, opts: Intl.DateTimeFormatOptions = { month: 'short', day: 'numeric', year: 'numeric' }) {
  if (!iso) return ''
  return asDate(iso).toLocaleDateString('en-US', { ...opts, timeZone: 'UTC' })
}

export const fmtShort = (iso: string) => fmtDate(iso, { month: 'short', day: 'numeric' })
export const monthAbbr = (iso: string) => fmtDate(iso, { month: 'short' }).toUpperCase()
export const dayNum = (iso: string) => String(asDate(iso).getUTCDate())
export const year = (iso: string | null | undefined) => (iso ? iso.slice(0, 4) : '')

export function daysBetween(fromIso: string, toIso: string) {
  return Math.round((asDate(toIso).getTime() - asDate(fromIso).getTime()) / 86_400_000)
}

export function addDays(iso: string, n: number) {
  const d = asDate(iso)
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}

/** The 24 movie start dates of a year: the 1st and 16th of every month. */
export function slateDates(y: number): { starts: string; ends: string }[] {
  const out: { starts: string; ends: string }[] = []
  for (let m = 1; m <= 12; m++) {
    const mm = String(m).padStart(2, '0')
    const lastDay = new Date(Date.UTC(y, m, 0)).getUTCDate()
    out.push({ starts: `${y}-${mm}-01`, ends: `${y}-${mm}-15` })
    out.push({ starts: `${y}-${mm}-16`, ends: `${y}-${mm}-${lastDay}` })
  }
  return out
}

/** Which of the 24 slots belong to the founder with this rotation order (1, 2 or 3). */
export function founderSlots(y: number, rotationOrder: number) {
  return slateDates(y).filter((_, i) => i % 3 === rotationOrder - 1)
}

/** True if the timestamp is less than `days` days old. */
export function withinDays(ts: string | null | undefined, days: number) {
  return !!ts && Date.now() - new Date(ts).getTime() < days * 86_400_000
}

export function daysAgoIso(days: number) {
  return new Date(Date.now() - days * 86_400_000).toISOString()
}

/** The club-time date (YYYY-MM-DD) of a timestamp. */
export const clubDay = (ts: string) => new Intl.DateTimeFormat('en-CA', { timeZone: CLUB_TZ }).format(new Date(ts))
