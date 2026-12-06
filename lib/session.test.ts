// Tests for lib/session.ts. Run with `npm test`.
import { describe, expect, it } from "vitest"

import { getCurrentSession } from "@/lib/session"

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
