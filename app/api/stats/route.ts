// GET /api/stats?sem=3&branch=cs&subject=data-structures
//
// Returns ONLY aggregate statistics for one subject, never individual rows.
//   - fewer than 15 submissions: { enough: false, count, needed: 15 }
//   - otherwise: { enough: true, count, excluded, mean, median, ..., histogram }
//     where extreme outliers are left out of every number, `excluded` says
//     how many, and `count` is how many the stats are based on.

import { findBranch, findSubject, parseSemester } from "@/lib/subjects"
import {
  MIN_SUBMISSIONS,
  computeStats,
  removeOutliers,
  type StatsResponse,
} from "@/lib/stats"
import { getTotals } from "@/lib/submissions"

function badRequest(message: string) {
  return Response.json({ error: message }, { status: 400 })
}

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams

  const sem = parseSemester(params.get("sem") ?? "")
  if (sem === null) return badRequest("Unknown semester.")

  const branch = findBranch(sem, params.get("branch") ?? "")
  if (branch === null) return badRequest("Unknown branch.")

  const subject = findSubject(sem, branch, params.get("subject") ?? "")
  if (subject === null) return badRequest("Unknown subject.")

  let totals: number[]
  try {
    totals = await getTotals(sem, branch.slug, subject.slug)
  } catch (error) {
    console.error("Failed to load stats:", error)
    return Response.json(
      { error: "Couldn't load stats. Please try again." },
      { status: 500 }
    )
  }

  // Not enough data yet: only reveal how many submissions there are.
  if (totals.length < MIN_SUBMISSIONS) {
    const body: StatsResponse = {
      enough: false,
      count: totals.length,
      needed: MIN_SUBMISSIONS,
    }
    return Response.json(body)
  }

  const { kept, excluded } = removeOutliers(totals)
  const body: StatsResponse = { enough: true, excluded, ...computeStats(kept) }

  return Response.json(body)
}
