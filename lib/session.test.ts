// Tests for lib/session.ts and the settings in lib/site-config.ts.
// Run with `npm test`.
import { describe, expect, it } from "vitest"

import {
  checkSiteConfig,
  entryClosedReason,
  getCurrentSession,
  isGradeEntryOpen,
  isSemesterOpen,
  sessionLabel,
  type SiteConfig,
} from "@/lib/session"
import {
  CURRENT_SESSION,
  GRADE_ENTRY_SEMESTERS,
  OPEN_SEMESTERS,
} from "@/lib/site-config"

// If this fails, read the message: it says what's wrong in lib/site-config.ts.
describe("lib/site-config.ts", () => {
  it("has valid settings", () => {
    expect(
      checkSiteConfig({
        currentSession: CURRENT_SESSION,
        openSemesters: OPEN_SEMESTERS,
        gradeEntrySemesters: GRADE_ENTRY_SEMESTERS,
      })
    ).toEqual([])
  })
})

describe("checkSiteConfig", () => {
  const valid: SiteConfig = {
    currentSession: "2026-27-odd",
    openSemesters: [1, 3, 5, 7],
    gradeEntrySemesters: [],
  }

  it("accepts valid odd and even settings", () => {
    expect(checkSiteConfig(valid)).toEqual([])
    expect(
      checkSiteConfig({
        currentSession: "2026-27-even",
        openSemesters: [2, 4, 6, 8],
        gradeEntrySemesters: [2, 4],
      })
    ).toEqual([])
  })

  it("accepts nothing open", () => {
    expect(checkSiteConfig({ ...valid, openSemesters: [] })).toEqual([])
  })

  it("accepts the century rollover", () => {
    expect(
      checkSiteConfig({ ...valid, currentSession: "2099-00-odd" })
    ).toEqual([])
  })

  it.each(["2026-27", "2026-27-Odd", "26-27-odd", "2026-2027-odd", ""])(
    'rejects a badly formatted session: "%s"',
    (currentSession) => {
      expect(checkSiteConfig({ ...valid, currentSession })).toHaveLength(1)
    }
  )

  it("rejects a session whose second year doesn't follow the first", () => {
    expect(
      checkSiteConfig({ ...valid, currentSession: "2026-28-odd" })
    ).toHaveLength(1)
  })

  it("rejects semesters outside 1–8", () => {
    expect(checkSiteConfig({ ...valid, openSemesters: [1, 9] })).toHaveLength(1)
    expect(
      checkSiteConfig({ ...valid, gradeEntrySemesters: [0] })
    ).toHaveLength(1)
    expect(
      checkSiteConfig({ ...valid, gradeEntrySemesters: [2.5] })
    ).toHaveLength(1)
  })

  it("rejects a semester listed twice", () => {
    expect(checkSiteConfig({ ...valid, openSemesters: [3, 3] })).toHaveLength(1)
  })

  it("rejects open semesters that don't match the session type", () => {
    expect(checkSiteConfig({ ...valid, openSemesters: [1, 2] })).toEqual([
      "OPEN_SEMESTERS has semester 2, but the session is odd.",
    ])
    expect(
      checkSiteConfig({
        ...valid,
        currentSession: "2026-27-even",
        openSemesters: [3],
      })
    ).toHaveLength(1)
  })

  it("rejects grade-entry semesters that don't match the session type", () => {
    expect(checkSiteConfig({ ...valid, gradeEntrySemesters: [3, 4] })).toEqual([
      "GRADE_ENTRY_SEMESTERS has semester 4, but the session is odd.",
    ])
  })

  it("allows grade entry without marks entry, and the other way round", () => {
    expect(
      checkSiteConfig({ ...valid, openSemesters: [], gradeEntrySemesters: [3] })
    ).toEqual([])
    expect(
      checkSiteConfig({ ...valid, openSemesters: [3], gradeEntrySemesters: [] })
    ).toEqual([])
  })
})

describe("reading the settings", () => {
  it("uses CURRENT_SESSION as the current session", () => {
    expect(getCurrentSession()).toBe(CURRENT_SESSION)
  })

  it("opens marks entry only for OPEN_SEMESTERS", () => {
    for (let sem = 1; sem <= 8; sem++) {
      expect(isSemesterOpen(sem)).toBe(OPEN_SEMESTERS.includes(sem))
    }
  })

  it("opens grade entry only for GRADE_ENTRY_SEMESTERS", () => {
    for (let sem = 1; sem <= 8; sem++) {
      expect(isGradeEntryOpen(sem)).toBe(GRADE_ENTRY_SEMESTERS.includes(sem))
    }
  })
})

describe("entryClosedReason", () => {
  // Semester 3: marks closed, grades open. Semester 5: marks open, grades closed.
  const config = { openSemesters: [5], gradeEntrySemesters: [3] }
  const marksOnly = { marks: true, grade: false }
  const gradeOnly = { marks: false, grade: true }
  const both = { marks: true, grade: true }

  it("checks only OPEN_SEMESTERS for marks", () => {
    expect(entryClosedReason(5, marksOnly, config)).toBeNull()
    expect(entryClosedReason(3, marksOnly, config)).toBe(
      "Submissions for semester 3 aren't open right now."
    )
  })

  it("checks only GRADE_ENTRY_SEMESTERS for a grade on its own", () => {
    expect(entryClosedReason(3, gradeOnly, config)).toBeNull()
    expect(entryClosedReason(5, gradeOnly, config)).toBe(
      "Grade entry for semester 5 isn't open right now."
    )
  })

  it("needs both open when marks and a grade come together", () => {
    expect(entryClosedReason(3, both, config)).not.toBeNull()
    expect(entryClosedReason(5, both, config)).not.toBeNull()
    expect(
      entryClosedReason(7, both, {
        openSemesters: [7],
        gradeEntrySemesters: [7],
      })
    ).toBeNull()
  })

  it("uses lib/site-config.ts by default", () => {
    for (let sem = 1; sem <= 8; sem++) {
      expect(entryClosedReason(sem, marksOnly) === null).toBe(
        OPEN_SEMESTERS.includes(sem)
      )
      expect(entryClosedReason(sem, gradeOnly) === null).toBe(
        GRADE_ENTRY_SEMESTERS.includes(sem)
      )
    }
  })
})

describe("sessionLabel", () => {
  it("turns a session into readable text", () => {
    expect(sessionLabel("2026-27-odd")).toBe("2026-27 odd semester")
    expect(sessionLabel("2026-27-even")).toBe("2026-27 even semester")
  })
})
