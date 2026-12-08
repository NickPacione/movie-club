import { appIcon } from '@/lib/app-icon'

export const revalidate = 3600

/** /app-icon/192 and /app-icon/512, used by the web app manifest (Android, desktop). */
export async function GET(_: Request, ctx: RouteContext<'/app-icon/[size]'>) {
  const { size } = await ctx.params
  const n = size === '512' ? 512 : 192
  return appIcon(n)
}
