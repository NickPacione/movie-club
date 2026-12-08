/** "Nick Pacione" → "Nick". Used wherever space is tight; full names stay on the account page and in Admin. */
export const firstName = (name: string | null | undefined) => (name ?? '').trim().split(/\s+/)[0] ?? ''
