// Tests for lib/subjects.ts. These use the real data/subjects.json.
// Run with `npm test`.
import { describe, expect, it } from "vitest"

import { findBranch, findSubject, parseSemester, slugify } from "@/lib/subjects"

describe("parseSemester", () => {
  it("accepts 1 to 8", () => {
    for (let sem = 1; sem <= 8; sem++) {
      expect(parseSemester(String(sem))).toBe(sem)
    }
  })

  it("rejects anything else", () => {
    expect(parseSemester("0")).toBeNull()
    expect(parseSemester("9")).toBeNull()
    expect(parseSemester("2.5")).toBeNull()
    expect(parseSemester("abc")).toBeNull()
    expect(parseSemester("")).toBeNull()
  })

  // Number() ignores spaces and a ".0", so these still mean semester 3.
  // Harmless: the page then shows the same semester.
  it("also reads '3.0' and ' 3' as 3", () => {
    expect(parseSemester("3.0")).toBe(3)
    expect(parseSemester(" 3")).toBe(3)
  })
})

describe("findBranch", () => {
  it("finds a branch by its slug", () => {
    expect(findBranch(1, "cs-phy")).toEqual({
      code: "CS-PHY",
      slug: "cs-phy",
      label: "CS · Physics cycle",
    })
  })

  it("is case-sensitive: slugs are always lowercase", () => {
    expect(findBranch(1, "CS-PHY")).toBeNull()
  })

  it("returns null for an unknown branch", () => {
    expect(findBranch(1, "not-a-branch")).toBeNull()
  })

  it("returns null for a branch from a different semester", () => {
    // CS-PHY only exists in semester 1.
    expect(findBranch(3, "cs-phy")).toBeNull()
  })
})

describe("findSubject", () => {
  const branch = findBranch(1, "cs-phy")!

  it("finds a subject by its slug", () => {
    expect(
      findSubject(1, branch, "programming-for-problem-solving-lab")
    ).toEqual({
      name: "Programming for Problem Solving Lab",
      slug: "programming-for-problem-solving-lab",
      credits: 1,
    })
  })

  it("returns null for an unknown subject", () => {
    expect(findSubject(1, branch, "not-a-subject")).toBeNull()
  })
})

describe("slugify", () => {
  it("lowercases and joins words with dashes", () => {
    expect(slugify("Data Structures")).toBe("data-structures")
  })

  it("spells out '&' as 'and'", () => {
    expect(slugify("Signals & Systems")).toBe("signals-and-systems")
  })

  it("collapses punctuation and trims dashes at the ends", () => {
    expect(slugify("Engineering Mathematics – III")).toBe(
      "engineering-mathematics-iii"
    )
    expect(slugify("  (Elective) ")).toBe("elective")
  })
})
