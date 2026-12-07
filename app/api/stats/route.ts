// GET /api/stats?sem=3&branch=cs&subject=data-structures
//
// Returns ONLY aggregate statistics for one subject in the CURRENT session
// (see lib/session.ts), never individual rows. What's in it: see
// lib/subject-stats.ts.
//
// The subject page already gets these with its HTML (rendered on the
// server). The browser calls this to refresh them after a submit, or when
// the page couldn't load them. Cached per subject for 60 seconds, and
// cleared on submit (lib/stats-cache.ts).

import { isLabSubject } from "@/lib/marks"
import { getCurrentSession } from "@/lib/session"
import { getSubjectStats } from "@/lib/stats-cache"
import { findBranch, findSubject, parseSemester } from "@/lib/subjects"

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

  try {
    const body = await getSubjectStats(
      getCurrentSession(),
      sem,
      branch.slug,
      subject.slug,
      isLabSubject(subject.name)
    )
    return Response.json(body)
  } catch (error) {
    console.error("Failed to load stats:", error)
    return Response.json(
      { error: "Couldn't load stats. Please try again." },
      { status: 500 }
    )
  }
}
