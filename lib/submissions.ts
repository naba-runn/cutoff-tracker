// Database reads for submissions. Server-only, because it uses the secret key.
import "server-only"

import { getSupabase } from "@/lib/supabase-server"

// Supabase returns at most 1000 rows per request, so read in pages of 1000
// until a page comes back short.
const PAGE_SIZE = 1000

// Every submitted total for one subject in one session (e.g. "2026-27-odd"),
// e.g. [72, 81, 64, ...], from any of `branches`: usually just the page's
// own branch, or every branch in the pool for a shared subject (see
// lib/shared-subjects.ts).
// Pass `excludeBrowserId` to leave out one browser's own submission (used to
// compare a student against everyone else).
// These are individual marks: use them to compute aggregates, never send
// them to the browser.
export async function getTotals(
  session: string,
  semester: number,
  branches: string[],
  subject: string,
  excludeBrowserId?: string
): Promise<number[]> {
  const totals: number[] = []

  for (let from = 0; ; from += PAGE_SIZE) {
    let query = getSupabase()
      .from("submissions")
      .select("total")
      .eq("session", session)
      .eq("semester", semester)
      .in("branch", branches)
      .eq("subject", subject)

    if (excludeBrowserId) query = query.neq("browser_id", excludeBrowserId)

    const { data, error } = await query
      .order("id") // a fixed order so pages don't overlap
      .range(from, from + PAGE_SIZE - 1)

    if (error) throw error

    for (const row of data) totals.push(row.total)
    if (data.length < PAGE_SIZE) break
  }

  return totals
}
