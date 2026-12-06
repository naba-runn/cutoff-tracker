// A Supabase client that uses the SECRET key, which can bypass Row Level
// Security. It must only ever run on the server.
//
// `import "server-only"` makes the build fail if any browser code (a
// "use client" component) imports this file, so the key can't leak by accident.
import "server-only"

import { createClient, type SupabaseClient } from "@supabase/supabase-js"

let client: SupabaseClient | null = null

// Creates the client the first time it's needed, then reuses it.
// (Created lazily so `next build` works even before .env.local exists.)
export function getSupabase(): SupabaseClient {
  if (client) return client

  const url = process.env.SUPABASE_URL
  const secretKey = process.env.SUPABASE_SECRET_KEY
  if (!url || !secretKey) {
    throw new Error(
      "Missing SUPABASE_URL or SUPABASE_SECRET_KEY. Add them to .env.local (see .env.example)."
    )
  }

  client = createClient(url, secretKey, {
    // There are no user logins in this app, so don't try to store sessions.
    auth: { persistSession: false, autoRefreshToken: false },
  })
  return client
}
