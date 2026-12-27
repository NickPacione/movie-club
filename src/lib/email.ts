import 'server-only'
import { db } from './supabase'

export const siteUrl = () => (process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000').replace(/\/$/, '')

async function transport() {
  const { SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS } = process.env
  if (!SMTP_HOST || !SMTP_USER || !SMTP_PASS) return null
  const port = Number(SMTP_PORT || 465)
  const nodemailer = (await import('nodemailer')).default
  return nodemailer.createTransport({ host: SMTP_HOST, port, secure: port === 465, auth: { user: SMTP_USER, pass: SMTP_PASS } })
}

function layout(heading: string, body: string, cta: { label: string; href: string }) {
  return `<!doctype html><html><body style="margin:0;background:#0B0B0E;font-family:-apple-system,Segoe UI,Inter,sans-serif;color:#F4F1EC">
<div style="max-width:480px;margin:0 auto;padding:32px 24px">
<div style="font-weight:800;letter-spacing:3px;color:#FFB547;font-size:14px">${(process.env.NEXT_PUBLIC_CLUB_NAME || 'The Movie Club').toUpperCase()}</div>
<h1 style="font-size:28px;line-height:1.15;margin:20px 0 12px">${heading}</h1>
<p style="font-size:16px;line-height:1.5;color:#D8D2C6;margin:0 0 24px">${body}</p>
<a href="${cta.href}" style="display:inline-block;background:#FFB547;color:#1A1206;font-weight:700;text-decoration:none;padding:14px 22px;border-radius:12px">${cta.label}</a>
</div></body></html>`
}

async function founderEmails(): Promise<string[]> {
  const { data } = await db().from('members').select('email').eq('role', 'founder')
  return (data ?? []).map((r) => r.email).filter((e): e is string => !!e && !e.endsWith('@example.com'))
}

async function sendToFounders(subject: string, html: string) {
  const t = await transport()
  const to = await founderEmails()
  if (!t || !to.length) {
    console.warn('[email] SMTP not configured or no founder emails; skipped:', subject)
    return
  }
  await t.sendMail({ from: process.env.SMTP_FROM || process.env.SMTP_USER, bcc: to, subject, html })
}

export async function emailScoreReady(movieTitle: string, movieId: string, reason: 'all_founders' | 'window_closed') {
  const body =
    reason === 'all_founders'
      ? `All three founders have scored <b>${movieTitle}</b>. The club score is ready. Open the app to see the reveal.`
      : `The window for <b>${movieTitle}</b> has closed and the scores are in. Open the app to see the reveal.`
  await sendToFounders(`The score for ${movieTitle} is in`, layout('The verdict is in.', body, { label: 'See the reveal', href: `${siteUrl()}/movies/${movieId}` }))
}

export async function emailSlateReady(year: number) {
  await sendToFounders(
    `The ${year} slate is here`,
    layout(`The ${year} slate is here.`, 'Everyone has locked in their picks. The full schedule is ready to reveal.', { label: 'Reveal the slate', href: `${siteUrl()}/schedule` }),
  )
}
