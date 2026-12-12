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
// After results (semesters in GRADE_ENTRY_SEMESTERS) the browser can also
// send `finalGrade` ("A+" … "F") for a theory subject: with the marks, or
// on its own to add it to this browser's existing entry. While grade entry
// is open, new theory marks must come with the grade. A grade that can't go
// with the total (like a C with 100) is refused; see lib/grade-check.ts.
// A grade on its own gets { ok: true, total: 82, finalGrade: "A" } back.
//
// The browser also sends `turnstileToken`: proof from Cloudflare Turnstile
// (an invisible bot check) that a real browser filled in the form. Marks
// need it; a grade on its own doesn't (see saveGradeOnly at the bottom).
//
// Anti-spam: one row per browser per subject per session (resubmitting
// replaces it), and a Turnstile check before saving (see lib/turnstile.ts).
// There's deliberately no limit per IP address: on campus Wi-Fi many
// students share one IP.

import { revalidateTag } from "next/cache"

import { type Grade, checkGrade, isGrade, takesGrade } from "@/lib/grade-check"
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
import {
  entryClosedReason,
  getCurrentSession,
  isGradeEntryOpen,
} from "@/lib/session"
import { MIN_SUBMISSIONS, percentBelow } from "@/lib/stats"
import { getTotals } from "@/lib/submissions"
import { getSupabase } from "@/lib/supabase-server"
import { verifyTurnstileToken } from "@/lib/turnstile"

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

function badRequest(message: string) {
  return Response.json({ error: message }, { status: 400 })
}

function failedBotCheck() {
  return Response.json(
    {
      error:
        "Couldn't confirm you're not a bot. Please refresh the page and try again.",
    },
    { status: 403 } // 403 = "Forbidden"
  )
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
  //    A request with neither is treated as marks, and step 6 rejects it.
  const hasGrade = body.finalGrade !== undefined
  const hasMarks = body.mode !== undefined || !hasGrade
  const closed = entryClosedReason(sem, { marks: hasMarks, grade: hasGrade })
  if (closed !== null) return badRequest(closed)

  // 4. The grade, if any (lib/grade-check.ts): theory subjects only, and
  //    one of the seven real grades. While grade entry is open, new theory
  //    marks must come with the grade, so every entry made after results
  //    has one. (Whether the grade fits the total is checked once the
  //    total is known.)
  let finalGrade: Grade | null = null
  if (hasGrade) {
    if (!takesGrade(subject.name)) {
      return badRequest("Labs have fixed cutoffs, so there's no grade to add.")
    }
    if (!isGrade(body.finalGrade)) {
      return badRequest("Grade must be one of A+, A, B, C, D, E or F.")
    }
    finalGrade = body.finalGrade
  } else if (isGradeEntryOpen(sem) && takesGrade(subject.name)) {
    return badRequest("Results are out, so please add the grade you got too.")
  }

  // 5. Check the browser ID.
  const browserId = body.browserId
  if (typeof browserId !== "string" || !UUID_PATTERN.test(browserId)) {
    return badRequest("Invalid browser ID.")
  }

  // A grade on its own goes on this browser's existing entry.
  if (!hasMarks && finalGrade !== null) {
    return saveGradeOnly({
      sem,
      branch: branch.slug,
      subject: subject.slug,
      browserId,
      finalGrade,
    })
  }

  // 6. Check the marks and round them up. A breakdown is checked against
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

  // A grade sent with the marks must fit them.
  if (finalGrade !== null) {
    const gradeProblem = checkGrade(finalGrade, total, endsem)
    if (gradeProblem !== null) return badRequest(gradeProblem)
  }

  // 7. Bot check: ask Cloudflare whether the Turnstile token is genuine.
  //    (Checked after the cheap checks above, so a typo gets a helpful
  //    message instead of a call to Cloudflare.)
  if (!(await verifyTurnstileToken(body.turnstileToken))) {
    return failedBotCheck()
  }

  // 8. Save it. If this browser already submitted for this subject this
  //    session, replace that row instead of adding a second one (see the
  //    unique constraint in supabase/schema.sql).
  const session = getCurrentSession()
  const { error } = await getSupabase()
    .from("submissions")
    .upsert(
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
        // Only sent when there is a grade, so a resubmission without one
        // keeps the grade already saved (and the column isn't needed until
        // grade entry opens).
        ...(finalGrade !== null && { final_grade: finalGrade }),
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

  // 9. Work out where this total falls among everyone else's. The marks are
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

// Adds a grade to this browser's existing entry for the subject, in the
// current session. The grade is checked against the marks already saved
// there, never against marks the browser sends.
//
// No Turnstile check here: a grade on its own can only change a row this
// browser ID already made, and making that row needed the bot check. (So
// the small "add your grade" box doesn't have to load Cloudflare's script.)
async function saveGradeOnly(entry: {
  sem: number
  branch: string
  subject: string
  browserId: string
  finalGrade: Grade
}) {
  const session = getCurrentSession()
  const supabase = getSupabase()
  const thisEntry = {
    session,
    semester: entry.sem,
    branch: entry.branch,
    subject: entry.subject,
    browser_id: entry.browserId,
  }

  // 1. Find the marks this browser saved for the subject.
  const { data: saved, error: findError } = await supabase
    .from("submissions")
    .select("total, endsem")
    .match(thisEntry)
    .maybeSingle()

  if (findError) {
    console.error("Failed to find submission for grade:", findError)
    return Response.json(
      { error: "Couldn't save your grade. Please try again." },
      { status: 500 }
    )
  }
  if (saved === null) {
    return badRequest("Enter your marks first, then add your grade.")
  }

  // 2. The grade must fit those marks.
  const gradeProblem = checkGrade(entry.finalGrade, saved.total, saved.endsem)
  if (gradeProblem !== null) return badRequest(gradeProblem)

  // 3. Save it on the same row.
  const { error: updateError } = await supabase
    .from("submissions")
    .update({
      final_grade: entry.finalGrade,
      updated_at: new Date().toISOString(),
    })
    .match(thisEntry)

  if (updateError) {
    console.error("Failed to save grade:", updateError)
    return Response.json(
      { error: "Couldn't save your grade. Please try again." },
      { status: 500 }
    )
  }

  // The real cutoffs (lib/real-cutoffs.ts) may have changed: clear the
  // subject's cached stats, as a marks submit does.
  const branches = poolBranches(entry.sem, entry.branch, entry.subject)
  revalidateTag(
    statsTag(session, entry.sem, poolKey(branches), entry.subject),
    {
      expire: 0,
    }
  )

  return Response.json({
    ok: true,
    total: saved.total,
    finalGrade: entry.finalGrade,
  })
}

// DELETE /api/submit — removes this browser's own entry for one subject.
//
//   { sem: 5, branch: "ece", subject: "vlsi-testing-and-testability",
//     browserId: "<uuid>" }
//
// Used when a student picked the wrong elective: once the marks are saved
// under the right subject, the mistaken entry is removed, so it stops
// counting in the other class's stats.
//
// It can only ever remove the row with this browser ID (a random ID nobody
// else knows), in the current session. As with a grade on its own, no
// Turnstile check: making that row needed the bot check.
export async function DELETE(request: Request) {
  let body: Record<string, unknown>
  try {
    body = await request.json()
  } catch {
    return badRequest("Request body must be JSON.")
  }
  if (typeof body !== "object" || body === null) {
    return badRequest("Request body must be a JSON object.")
  }

  const sem = parseSemester(String(body.sem))
  if (sem === null) return badRequest("Unknown semester.")

  const branch = findBranch(sem, String(body.branch))
  if (branch === null) return badRequest("Unknown branch.")

  const subject = findSubject(sem, branch, String(body.subject))
  if (subject === null) return badRequest("Unknown subject.")

  // Entries can only change while the semester takes marks.
  const closed = entryClosedReason(sem, { marks: true, grade: false })
  if (closed !== null) return badRequest(closed)

  const browserId = body.browserId
  if (typeof browserId !== "string" || !UUID_PATTERN.test(browserId)) {
    return badRequest("Invalid browser ID.")
  }

  const session = getCurrentSession()
  const { error } = await getSupabase().from("submissions").delete().match({
    session,
    semester: sem,
    branch: branch.slug,
    subject: subject.slug,
    browser_id: browserId,
  })

  if (error) {
    console.error("Failed to remove submission:", error)
    return Response.json(
      { error: "Couldn't remove your old entry. Please try again." },
      { status: 500 }
    )
  }

  const branches = poolBranches(sem, branch.slug, subject.slug)
  revalidateTag(statsTag(session, sem, poolKey(branches), subject.slug), {
    expire: 0,
  })

  return Response.json({ ok: true })
}
