import { readPublicEnv } from "@/config/env"
import { createBrowserClient } from '@supabase/ssr'

export function createClient() {
  return createBrowserClient(
    readPublicEnv().NEXT_PUBLIC_SUPABASE_URL,
    readPublicEnv().NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
  )
}
