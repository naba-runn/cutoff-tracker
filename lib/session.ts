// The current academic session and which semesters are open, read from the
// hand-written settings in lib/site-config.ts. No dates are involved.
//
// Plain functions with no server code, so both the API and the browser use them.

import {
  CURRENT_SESSION,
  GRADE_ENTRY_SEMESTERS,
  OPEN_SEMESTERS,
} from "@/lib/site-config"

// e.g. "2026-27-odd". Every submission is saved under it, and stats only
// count submissions from it.
export function getCurrentSession(): string {
  return CURRENT_SESSION
}

// Can students enter marks for this semester right now?
export function isSemesterOpen(sem: number): boolean {
  return OPEN_SEMESTERS.includes(sem)
}

// Can students add their final grade for this semester right now? (Step 4A)
export function isGradeEntryOpen(sem: number): boolean {
  return GRADE_ENTRY_SEMESTERS.includes(sem)
}

// What a request to /api/submit contains: marks, a final grade, or both.
export type SubmissionParts = { marks: boolean; grade: boolean }

// Why this request can't be accepted right now, or null if it can.
// Marks and grades are controlled independently: marks need the semester in
// OPEN_SEMESTERS, a grade needs it in GRADE_ENTRY_SEMESTERS. A grade-only
// request (for an existing entry) doesn't care whether marks are open.
// `config` defaults to lib/site-config.ts; tests pass their own.
export function entryClosedReason(
  sem: number,
  parts: SubmissionParts,
  config: Pick<SiteConfig, "openSemesters" | "gradeEntrySemesters"> = {
    openSemesters: OPEN_SEMESTERS,
    gradeEntrySemesters: GRADE_ENTRY_SEMESTERS,
  }
): string | null {
  if (parts.grade && !config.gradeEntrySemesters.includes(sem)) {
    return `Grade entry for semester ${sem} isn't open right now.`
  }
  if (parts.marks && !config.openSemesters.includes(sem)) {
    return `Submissions for semester ${sem} aren't open right now.`
  }
  return null
}

// A session in readable form: "2026-27-odd" → "2026-27 odd semester".
export function sessionLabel(session: string): string {
  const [years, half] = splitSession(session)
  return `${years} ${half} semester`
}

// "2026-27-odd" → ["2026-27", "odd"]
function splitSession(session: string): [string, string] {
  const lastDash = session.lastIndexOf("-")
  return [session.slice(0, lastDash), session.slice(lastDash + 1)]
}

// ---------------------------------------------------------------------------
// Checking the settings, so a typo in lib/site-config.ts fails `npm test`
// (and therefore CI) instead of breaking the live site.

export type SiteConfig = {
  currentSession: string
  openSemesters: number[]
  gradeEntrySemesters: number[]
}

// "2026-27-odd": a 4-digit start year, the next year's last 2 digits,
// then "odd" or "even".
const SESSION_PATTERN = /^(\d{4})-(\d{2})-(odd|even)$/

// Returns a list of problems; an empty list means the settings are fine.
export function checkSiteConfig(config: SiteConfig): string[] {
  const problems: string[] = []

  const match = SESSION_PATTERN.exec(config.currentSession)
  if (!match) {
    problems.push(
      `CURRENT_SESSION "${config.currentSession}" must look like "2026-27-odd" or "2026-27-even".`
    )
  } else {
    const startYear = Number(match[1])
    const expectedEnd = String((startYear + 1) % 100).padStart(2, "0")
    if (match[2] !== expectedEnd) {
      problems.push(
        `CURRENT_SESSION "${config.currentSession}": the year after ${startYear} should end in "${expectedEnd}".`
      )
    }
  }

  problems.push(...checkSemesterList("OPEN_SEMESTERS", config.openSemesters))
  problems.push(
    ...checkSemesterList("GRADE_ENTRY_SEMESTERS", config.gradeEntrySemesters)
  )

  // Marks and grades are only ever entered for semesters running in the
  // current session: odd semesters in an odd session, even in an even one.
  // (Grades are collected before switching to the next session.)
  if (match) {
    problems.push(
      ...checkSessionType("OPEN_SEMESTERS", config.openSemesters, match[3]),
      ...checkSessionType(
        "GRADE_ENTRY_SEMESTERS",
        config.gradeEntrySemesters,
        match[3]
      )
    )
  }

  return problems
}

// Every semester odd in an "odd" session, even in an "even" one.
function checkSessionType(
  name: string,
  semesters: number[],
  sessionType: string // "odd" or "even"
): string[] {
  const problems: string[] = []
  for (const sem of semesters) {
    if (!isValidSemester(sem)) continue // already reported by checkSemesterList
    const semType = sem % 2 === 1 ? "odd" : "even"
    if (semType !== sessionType) {
      problems.push(
        `${name} has semester ${sem}, but the session is ${sessionType}.`
      )
    }
  }
  return problems
}

// Every entry a whole number from 1 to 8, with no repeats.
function checkSemesterList(name: string, semesters: number[]): string[] {
  const problems: string[] = []
  for (const sem of semesters) {
    if (!isValidSemester(sem)) {
      problems.push(`${name} has ${sem}, but semesters go from 1 to 8.`)
    }
  }
  if (new Set(semesters).size !== semesters.length) {
    problems.push(`${name} lists a semester more than once.`)
  }
  return problems
}

// A whole number from 1 to 8.
function isValidSemester(sem: number): boolean {
  return Number.isInteger(sem) && sem >= 1 && sem <= 8
}
