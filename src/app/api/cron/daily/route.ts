import { announceWindowStarts, revealClosedWindows } from '@/lib/reveal'

/** Runs once a day, mid-morning Toronto time (see vercel.json): reveals closed windows and announces new ones. */
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET
  if (!secret || request.headers.get('authorization') !== `Bearer ${secret}`) {
    return new Response('Unauthorized', { status: 401 })
  }
  const revealed = await revealClosedWindows()
  const announced = await announceWindowStarts()
  return Response.json({ revealed, announced })
}
