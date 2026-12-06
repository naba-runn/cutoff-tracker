// GET /api/health — a tiny "is everything up?" check.
//
// Returns { ok: true } if the app can reach the database, otherwise
// { ok: false } with status 500. Nothing about the data is sent back.
//
// Its real job: .github/workflows/keepalive.yml calls it twice a week.
// Supabase's free plan pauses a project after about a week with no database
// activity, so this small query keeps it awake during quiet weeks.

import { getSupabase } from "@/lib/supabase-server"

// Always run this when someone asks for it, never once during `next build`
// (which would try to reach the database at build time).
export const dynamic = "force-dynamic"

export async function GET() {
  // `head: true` = "just tell me if this works", so no rows are returned.
  const { error } = await getSupabase()
    .from("submissions")
    .select("id", { head: true, count: "exact" })
    .limit(1)

  if (error) {
    console.error("Health check failed:", error)
    return Response.json({ ok: false }, { status: 500 })
  }
  return Response.json({ ok: true })
}
