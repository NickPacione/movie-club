import 'server-only'
import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { createServerClient } from '@supabase/ssr'
import { cookies } from 'next/headers'

const url = () => process.env.NEXT_PUBLIC_SUPABASE_URL!
const anonKey = () => process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!

let adminClient: SupabaseClient | null = null

/** Service-role client: bypasses RLS. Only ever used on the server. */
export function db(): SupabaseClient {
  if (!adminClient) {
    adminClient = createClient(url(), process.env.SUPABASE_SERVICE_ROLE_KEY!, {
      auth: { persistSession: false, autoRefreshToken: false },
    })
  }
  return adminClient
}

/** Cookie-based auth client, used only for sign-in and reading the session. */
export async function authClient() {
  const store = await cookies()
  return createServerClient(url(), anonKey(), {
    cookies: {
      getAll: () => store.getAll(),
      setAll: (list) => {
        try {
          list.forEach(({ name, value, options }) => store.set(name, value, options))
        } catch {
          // Called from a Server Component: the proxy refreshes cookies instead.
        }
      },
    },
  })
}
