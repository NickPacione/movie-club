export const CATEGORIES = [
  { key: 'story', label: 'Story / Plot', weight: 0.2, hint: 'How strong and compelling was the story?' },
  { key: 'acting', label: 'Acting', weight: 0.15, hint: 'How convincing were the performances?' },
  { key: 'cinematography', label: 'Cinematography', weight: 0.1, hint: 'How did it look? Shots, lighting, framing.' },
  { key: 'direction', label: 'Direction', weight: 0.2, hint: 'How well did the director pull it all together?' },
  { key: 'script', label: 'Script', weight: 0.1, hint: 'Dialogue and writing.' },
  { key: 'pacing', label: 'Pacing', weight: 0.05, hint: 'Did it move at the right speed?' },
  { key: 'sound', label: 'Sound / Music', weight: 0.05, hint: 'Score, soundtrack and sound design.' },
  { key: 'character', label: 'Character Development', weight: 0.1, hint: 'Did the characters grow and feel real?' },
  { key: 'entertainment', label: 'Entertainment', weight: 0.05, hint: 'Simply: how much did you enjoy it?' },
] as const

export type CategoryKey = (typeof CATEGORIES)[number]['key']
export type CategoryValues = Record<CategoryKey, number>

export const WRITEUP_MAX = 500

export function weighted(v: CategoryValues): number {
  return CATEGORIES.reduce((sum, c) => sum + v[c.key] * c.weight, 0) * 10
}

/** Snap to 0–10 in half-point steps. */
export function clampScore(n: number): number {
  if (!Number.isFinite(n)) return 0
  return Math.min(10, Math.max(0, Math.round(n * 2) / 2))
}

export const fmtScore = (n: number | null | undefined) => (n == null ? '—' : n.toFixed(1))
export const fmtCat = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1))

export function average(nums: number[]): number | null {
  return nums.length ? nums.reduce((a, b) => a + b, 0) / nums.length : null
}
