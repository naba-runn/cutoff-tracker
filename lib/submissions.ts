// Database reads for submissions. Server-only, because it uses the secret key.
import "server-only"

import type { Grade } from "@/lib/grade-check"
import type { GradedEntry } from "@/lib/real-cutoffs"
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

// Every entry with a grade for one subject in one session (after results),
// e.g. [{ total: 82, endsem: 40, grade: "A" }, ...], for working out the
// real cutoffs (lib/real-cutoffs.ts). Individual marks: never send them
// to the browser. Needs migration 006 (the final_grade column).
export async function getGradedEntries(
  session: string,
  semester: number,
  branches: string[],
  subject: string
): Promise<GradedEntry[]> {
  const entries: GradedEntry[] = []

  for (let from = 0; ; from += PAGE_SIZE) {
    const { data, error } = await getSupabase()
      .from("submissions")
      .select("total, endsem, final_grade")
      .eq("session", session)
      .eq("semester", semester)
      .in("branch", branches)
      .eq("subject", subject)
      .not("final_grade", "is", null)
      .order("id") // a fixed order so pages don't overlap
      .range(from, from + PAGE_SIZE - 1)

    if (error) throw error

    for (const row of data) {
      entries.push({
        total: row.total,
        endsem: row.endsem,
        grade: row.final_grade as Grade,
      })
    }
    if (data.length < PAGE_SIZE) break
  }

  return entries
}
