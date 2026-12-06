// GET /api/stats?sem=3&branch=cs&subject=data-structures
//
// Returns ONLY aggregate statistics for one subject in the CURRENT session
// (see lib/session.ts), never individual rows.
//   - fewer than 15 submissions: { enough: false, count, needed: 15 }
//   - otherwise: { enough: true, count, mean, median, ..., histogram }
//     based on every valid submission (no outliers are removed).
//     Under 30 submissions, highest/lowest are rounded to the nearest 5
//     (see lib/privacy.ts) and `extremesRounded` is true.

import { findBranch, findSubject, parseSemester } from "@/lib/subjects"
import { MIN_SUBMISSIONS, computeStats, type StatsResponse } from "@/lib/stats"
import { applyPrivacy } from "@/lib/privacy"
import { getCurrentSession } from "@/lib/session"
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
    totals = await getTotals(
      getCurrentSession(),
      sem,
      branch.slug,
      subject.slug
    )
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

  const body: StatsResponse = {
    enough: true,
    ...applyPrivacy(computeStats(totals)),
  }

  return Response.json(body)
}
