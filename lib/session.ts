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

  // Marks can only be entered for semesters running in this session.
  // (Grade entry has no such rule: results often come out a session later.)
  if (match) {
    const sessionIsOdd = match[3] === "odd"
    for (const sem of config.openSemesters) {
      const semIsOdd = sem % 2 === 1
      if (semIsOdd !== sessionIsOdd) {
        problems.push(
          `OPEN_SEMESTERS has semester ${sem}, but "${config.currentSession}" is an ${match[3]} session.`
        )
      }
    }
  }

  return problems
}

// Every entry a whole number from 1 to 8, with no repeats.
function checkSemesterList(name: string, semesters: number[]): string[] {
  const problems: string[] = []
  for (const sem of semesters) {
    if (!Number.isInteger(sem) || sem < 1 || sem > 8) {
      problems.push(`${name} has ${sem}, but semesters go from 1 to 8.`)
    }
  }
  if (new Set(semesters).size !== semesters.length) {
    problems.push(`${name} lists a semester more than once.`)
  }
  return problems
}
