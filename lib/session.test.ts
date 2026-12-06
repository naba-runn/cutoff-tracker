// Tests for lib/session.ts. Run with `npm test`.
import { describe, expect, it } from "vitest"

import {
  getCurrentSession,
  isSemesterOpen,
  semesterOpensIn,
  sessionMonths,
} from "@/lib/session"

// Times are written in Indian time (+05:30) so the dates read naturally.
function ist(dateTime: string): Date {
  return new Date(`${dateTime}+05:30`)
}

describe("getCurrentSession", () => {
  it("puts July in the odd semester", () => {
    expect(getCurrentSession(ist("2026-07-01T00:00:00"))).toBe("2026-27-odd")
  })

  it("puts December in the odd semester", () => {
    expect(getCurrentSession(ist("2026-12-31T23:59:59"))).toBe("2026-27-odd")
  })

  it("puts January in the even semester of the same academic year", () => {
    expect(getCurrentSession(ist("2027-01-01T00:00:00"))).toBe("2026-27-even")
  })

  it("puts June in the even semester", () => {
    expect(getCurrentSession(ist("2027-06-30T23:59:59"))).toBe("2026-27-even")
  })

  it("starts a new academic year in July", () => {
    expect(getCurrentSession(ist("2027-07-01T00:00:00"))).toBe("2027-28-odd")
  })

  it("uses Indian time, not UTC, at the new-year boundary", () => {
    // 19:00 UTC on 31 Dec is already 00:30 on 1 Jan in India.
    expect(getCurrentSession(new Date("2026-12-31T19:00:00Z"))).toBe(
      "2026-27-even"
    )
    // 18:00 UTC on 31 Dec is still 23:30 on 31 Dec in India.
    expect(getCurrentSession(new Date("2026-12-31T18:00:00Z"))).toBe(
      "2026-27-odd"
    )
  })

  it("uses Indian time, not UTC, at the July boundary", () => {
    // 18:29 UTC on 30 Jun = 23:59 on 30 Jun in India.
    expect(getCurrentSession(new Date("2026-06-30T18:29:00Z"))).toBe(
      "2025-26-even"
    )
    // 18:31 UTC on 30 Jun = 00:01 on 1 Jul in India.
    expect(getCurrentSession(new Date("2026-06-30T18:31:00Z"))).toBe(
      "2026-27-odd"
    )
  })

  it("pads the second year to two digits", () => {
    expect(getCurrentSession(ist("2009-08-15T12:00:00"))).toBe("2009-10-odd")
    expect(getCurrentSession(ist("2099-08-15T12:00:00"))).toBe("2099-00-odd")
  })
})

describe("sessionMonths", () => {
  it("covers July–December in an odd session", () => {
    expect(sessionMonths(ist("2026-09-10T12:00:00"))).toBe("Jul–Dec 2026")
  })

  it("covers January–June of the next calendar year in an even session", () => {
    expect(sessionMonths(ist("2027-03-10T12:00:00"))).toBe("Jan–Jun 2027")
  })
})

describe("isSemesterOpen", () => {
  const odd = ist("2026-09-10T12:00:00")
  const even = ist("2027-03-10T12:00:00")

  it("opens odd semesters in an odd session", () => {
    for (const sem of [1, 3, 5, 7]) expect(isSemesterOpen(sem, odd)).toBe(true)
    for (const sem of [2, 4, 6, 8]) expect(isSemesterOpen(sem, odd)).toBe(false)
  })

  it("opens even semesters in an even session", () => {
    for (const sem of [2, 4, 6, 8]) expect(isSemesterOpen(sem, even)).toBe(true)
    for (const sem of [1, 3, 5, 7])
      expect(isSemesterOpen(sem, even)).toBe(false)
  })

  it("switches at midnight on 1 January, Indian time", () => {
    // 23:30 on 31 Dec in India → still odd.
    expect(isSemesterOpen(3, new Date("2026-12-31T18:00:00Z"))).toBe(true)
    // 00:30 on 1 Jan in India → even.
    expect(isSemesterOpen(3, new Date("2026-12-31T19:00:00Z"))).toBe(false)
    expect(isSemesterOpen(4, new Date("2026-12-31T19:00:00Z"))).toBe(true)
  })

  it("switches at midnight on 1 July, Indian time", () => {
    // 23:59 on 30 Jun in India → still even.
    expect(isSemesterOpen(4, new Date("2026-06-30T18:29:00Z"))).toBe(true)
    // 00:01 on 1 Jul in India → odd.
    expect(isSemesterOpen(4, new Date("2026-06-30T18:31:00Z"))).toBe(false)
    expect(isSemesterOpen(5, new Date("2026-06-30T18:31:00Z"))).toBe(true)
  })
})

describe("semesterOpensIn", () => {
  it("opens odd semesters in July and even ones in January", () => {
    expect(semesterOpensIn(1)).toBe("July")
    expect(semesterOpensIn(7)).toBe("July")
    expect(semesterOpensIn(2)).toBe("January")
    expect(semesterOpensIn(8)).toBe("January")
  })
})
