import { revealClosedWindows } from '@/lib/reveal'

/** Runs once a day (see vercel.json): reveals any movie whose window has closed. */
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET
  if (!secret || request.headers.get('authorization') !== `Bearer ${secret}`) {
    return new Response('Unauthorized', { status: 401 })
  }
  const revealed = await revealClosedWindows()
  return Response.json({ revealed })
}
