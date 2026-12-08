// POST /api/submit — saves one student's marks for one subject.
//
// The browser sends JSON like:
//   { sem: 3, branch: "cs", subject: "data-structures", browserId: "<uuid>",
//     mode: "breakdown", internal: 17.5, midsem: 24, endsem: 38.5 }
// (lab subjects send no midsem: internal is out of 60, end-sem out of 40),
// or, for total-only:
//   { sem: 3, branch: "cs", subject: "data-structures", browserId: "<uuid>",
//     mode: "total", total: 80.2 }
//
// Nothing the browser sends is trusted: every value is checked again here,
// rounding is redone here, and the total is computed here. Whether a
// subject is theory or lab is decided here from its name, never by the browser.
// The response never contains other students' data. On success it's
//   { ok: true, total: 82, percentile: 64, count: 31 }
// where `percentile` is the % of other submissions below yours, or null
// while the subject has fewer than 15 submissions, and `count` is how many
// submissions the subject has now, yours included (an aggregate that
// /api/stats shows anyway; the form uses it for "Saved · 2 of 15").
// Both are null if that last lookup fails, since the marks are saved by then.
//
// Every submission is tagged with the current academic session (e.g.
// "2026-27-odd", set in lib/site-config.ts); the browser never chooses it.
// Only semesters in OPEN_SEMESTERS accept marks.
//
// The browser also sends `turnstileToken`: proof from Cloudflare Turnstile
// (an invisible bot check) that a real browser filled in the form.
//
// Anti-spam: one row per browser per subject per session (resubmitting
// replaces it), and a Turnstile check before saving (see lib/turnstile.ts).
// There's deliberately no limit per IP address: on campus Wi-Fi many
// students share one IP.

import { revalidateTag } from "next/cache"

import {
  TOTAL_MAX,
  checkBreakdown,
  isValidMark,
  roundUp,
  structureFor,
  type Structure,
} from "@/lib/marks"
import { findBranch, findSubject, parseSemester } from "@/lib/subjects"
import { poolBranches, poolKey } from "@/lib/shared-subjects"
import { statsTag } from "@/lib/subject-stats"
import { entryClosedReason, getCurrentSession } from "@/lib/session"
import { MIN_SUBMISSIONS, percentBelow } from "@/lib/stats"
import { getTotals } from "@/lib/submissions"
import { getSupabase } from "@/lib/supabase-server"
import { verifyTurnstileToken } from "@/lib/turnstile"

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

function badRequest(message: string) {
  return Response.json({ error: message }, { status: 400 })
}

export async function POST(request: Request) {
  // 1. Read the JSON body.
  let body: Record<string, unknown>
  try {
    body = await request.json()
  } catch {
    return badRequest("Request body must be JSON.")
  }
  if (typeof body !== "object" || body === null) {
    return badRequest("Request body must be a JSON object.")
  }

  // 2. Check the subject really exists in data/subjects.json.
  const sem = parseSemester(String(body.sem))
  if (sem === null) return badRequest("Unknown semester.")

  const branch = findBranch(sem, String(body.branch))
  if (branch === null) return badRequest("Unknown branch.")

  const subject = findSubject(sem, branch, String(body.subject))
  if (subject === null) return badRequest("Unknown subject.")

  // 3. Check what's open (lib/site-config.ts). The page hides the form for
  //    closed semesters, but the browser can't be trusted, so check here too.
  //    Grade entry (Step 4A) is controlled separately from marks entry:
  //    marks need OPEN_SEMESTERS, a grade needs GRADE_ENTRY_SEMESTERS, and a
  //    grade on its own (for an existing entry) ignores OPEN_SEMESTERS.
  //    A request with neither is treated as marks, and step 5 rejects it.
  const hasGrade = body.finalGrade !== undefined
  const hasMarks = body.mode !== undefined || !hasGrade
  const closed = entryClosedReason(sem, { marks: hasMarks, grade: hasGrade })
  if (closed !== null) return badRequest(closed)

  // Saving grades comes in Step 4A. (Unreachable while
  // GRADE_ENTRY_SEMESTERS is empty.)
  if (!hasMarks) return badRequest("Saving grades isn't available yet.")

  // 4. Check the browser ID.
  const browserId = body.browserId
  if (typeof browserId !== "string" || !UUID_PATTERN.test(browserId)) {
    return badRequest("Invalid browser ID.")
  }

  // 5. Check the marks and round them up. A breakdown is checked against
  //    the subject's structure: theory (20/30/50) or lab (60/40, no mid-sem).
  //    `structure` stays null for total-only, since there's no breakdown.
  let internal: number | null = null
  let midsem: number | null = null
  let endsem: number | null = null
  let structure: Structure | null = null
  let total: number

  if (body.mode === "breakdown") {
    structure = structureFor(subject.name)
    const result = checkBreakdown(structure, body)
    if (!result.ok) return badRequest(result.error)
    internal = result.marks.internal
    midsem = result.marks.midsem // null for lab subjects
    endsem = result.marks.endsem
    total = result.total
  } else if (body.mode === "total") {
    const value = body.total
    if (typeof value !== "number" || !isValidMark(value, TOTAL_MAX)) {
      return badRequest(`Total must be a number between 0 and ${TOTAL_MAX}.`)
    }
    total = roundUp(value)
  } else {
    return badRequest('Mode must be "breakdown" or "total".')
  }

  // 6. Bot check: ask Cloudflare whether the Turnstile token is genuine.
  //    (Checked after the cheap checks above, so a typo gets a helpful
  //    message instead of a call to Cloudflare.)
  if (!(await verifyTurnstileToken(body.turnstileToken))) {
    return Response.json(
      {
        error:
          "Couldn't confirm you're not a bot. Please refresh the page and try again.",
      },
      { status: 403 } // 403 = "Forbidden"
    )
  }

  // 7. Save it. If this browser already submitted for this subject this
  //    session, replace that row instead of adding a second one (see the
  //    unique constraint in supabase/schema.sql).
  const session = getCurrentSession()
  const { error } = await getSupabase().from("submissions").upsert(
    {
      session,
      semester: sem,
      branch: branch.slug,
      subject: subject.slug,
      structure,
      internal,
      midsem,
      endsem,
      total,
      browser_id: browserId,
      updated_at: new Date().toISOString(), // created_at keeps the first time
    },
    { onConflict: "browser_id,session,semester,branch,subject" }
  )

  if (error) {
    // Log the details on the server, but don't send them to the browser.
    console.error("Failed to save submission:", error)
    return Response.json(
      { error: "Couldn't save your marks. Please try again." },
      { status: 500 }
    )
  }

  // The subject's cached stats (and its cached page) are now out of date:
  // clear them so the next look, like the refresh the page does after this
  // submit, reads the database again. `expire: 0` means nobody is shown the
  // old copy while the new one is worked out.
  // For a shared subject that's the whole pool's copy, so every branch's
  // page for it updates.
  const branches = poolBranches(sem, branch.slug, subject.slug)
  revalidateTag(statsTag(session, sem, poolKey(branches), subject.slug), {
    expire: 0,
  })

  // 8. Work out where this total falls among everyone else's. The marks are
  //    already saved, so if this part fails just leave the percentile out.
  let percentile: number | null = null
  let count: number | null = null
  try {
    const others = await getTotals(
      session,
      sem,
      branches,
      subject.slug,
      browserId
    )
    // +1 for this student's own submission.
    count = others.length + 1
    if (count >= MIN_SUBMISSIONS) {
      percentile = percentBelow(others, total)
    }
  } catch (error) {
    console.error("Failed to compute percentile:", error)
  }

  return Response.json({ ok: true, total, percentile, count })
}
