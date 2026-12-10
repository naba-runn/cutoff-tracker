// Prints the real cutoffs (Step 5) for every subject that has grades in
// the current session, so they can be checked privately before
// SHOW_REAL_CUTOFFS (lib/site-config.ts) is switched on.
//
// Run from the project folder, with the real keys in .env.local:
//   npx tsx --env-file=.env.local scripts/real-cutoffs.ts       (all semesters)
//   npx tsx --env-file=.env.local scripts/real-cutoffs.ts 5     (only sem 5)
//
// It only reads. It prints the same numbers the site would show (one per
// grade, from lib/real-cutoffs.ts), never anyone's individual marks.

import { createClient } from "@supabase/supabase-js"

import type { Grade } from "@/lib/grade-check"
import { type GradedEntry, realCutoffs } from "@/lib/real-cutoffs"
import { poolBranches, poolKey } from "@/lib/shared-subjects"
import { CURRENT_SESSION } from "@/lib/site-config"

const PAGE_SIZE = 1000

type Row = {
  semester: number
  branch: string
  subject: string
  total: number
  endsem: number | null
  final_grade: string
}

async function main() {
  const url = process.env.SUPABASE_URL
  const key = process.env.SUPABASE_SECRET_KEY
  if (!url || !key) {
    throw new Error("Missing SUPABASE_URL or SUPABASE_SECRET_KEY in .env.local")
  }
  const supabase = createClient(url, key, { auth: { persistSession: false } })
  const onlySem = process.argv[2] ? Number(process.argv[2]) : null

  // Every graded entry this session, read in pages of 1000.
  const rows: Row[] = []
  for (let from = 0; ; from += PAGE_SIZE) {
    let query = supabase
      .from("submissions")
      .select("semester, branch, subject, total, endsem, final_grade")
      .eq("session", CURRENT_SESSION)
      .not("final_grade", "is", null)
    if (onlySem !== null) query = query.eq("semester", onlySem)
    const { data, error } = await query
      .order("id")
      .range(from, from + PAGE_SIZE - 1)
    if (error) throw error
    rows.push(...(data as Row[]))
    if (data.length < PAGE_SIZE) break
  }

  // Grouped as the site groups them: a shared subject's branches together.
  const groups = new Map<string, GradedEntry[]>()
  for (const row of rows) {
    const pool = poolKey(poolBranches(row.semester, row.branch, row.subject))
    const name = `Sem ${row.semester} · ${row.subject} · ${pool}`
    const list = groups.get(name) ?? []
    list.push({
      total: row.total,
      endsem: row.endsem,
      grade: row.final_grade as Grade,
    })
    groups.set(name, list)
  }

  console.log(`Session ${CURRENT_SESSION}: ${rows.length} graded entries`)
  for (const [name, entries] of [...groups].sort()) {
    const result = realCutoffs(entries)
    const cells = result.cutoffs.map((c) =>
      c.kind === "unknown"
        ? `${c.grade} –`
        : c.kind === "real"
          ? `${c.grade} ${c.value}${c.approx ? " approx" : ""}`
          : `${c.grade} ${c.value} est.`
    )
    console.log(
      `\n${name}: ${result.graded} grades, ${result.leftOut} left out\n  ${cells.join(" | ")}`
    )
  }
}

main().catch((error) => {
  console.error(error)
  process.exit(1)
})
