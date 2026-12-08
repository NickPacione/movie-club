import { appIcon } from '@/lib/app-icon'

export const size = { width: 180, height: 180 }
export const contentType = 'image/png'
export const revalidate = 3600

/** iPhone home-screen icon. */
export default function AppleIcon() {
  return appIcon(180)
}
