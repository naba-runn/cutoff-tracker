// Tests for lib/sheet.ts. Run with `npm test`.
import { describe, expect, it } from "vitest"

import type { SavedSubmission } from "@/lib/saved-submission"
import { nextSubject, planRow, sheetTotal, slotLabel } from "@/lib/sheet"

const subjects = [{ slug: "a" }, { slug: "b" }, { slug: "c" }]

const breakdown: SavedSubmission = {
  mode: "breakdown",
  marks: { internal: "17.5", midsem: "24", endsem: "38" },
  total: "",
  savedTotal: 80,
  percentile: null,
}

describe("nextSubject", () => {
  it("goes down the list, skipping saved subjects", () => {
    expect(nextSubject(subjects, "a", (slug) => slug === "b")?.slug).toBe("c")
  })

  it("wraps to the top", () => {
    expect(nextSubject(subjects, "c", () => false)?.slug).toBe("a")
  })

  it("starts from the top after a subject that isn't listed", () => {
    expect(nextSubject(subjects, "elective", () => false)?.slug).toBe("a")
  })

  it("is null when nothing else is left", () => {
    expect(nextSubject(subjects, "b", (slug) => slug !== "b")).toBeNull()
  })
})

describe("sheetTotal", () => {
  it("shows the total of a saved breakdown", () => {
    expect(sheetTotal(breakdown)).toBe("80")
    expect(sheetTotal(null)).toBe("")
  })
})

describe("planRow", () => {
  const row = {
    total: "72",
    grade: null,
    saved: null,
    askGrade: false,
  } as const

  it("sends new marks", () => {
    expect(planRow(row)).toEqual({ kind: "marks", total: 72, grade: null })
  })

  it("skips an empty row", () => {
    expect(planRow({ ...row, total: " " })).toEqual({ kind: "skip" })
  })

  it("asks for the total when only a grade is picked", () => {
    expect(
      planRow({ ...row, total: "", grade: "A", askGrade: true }).kind
    ).toBe("error")
  })

  it("refuses a total out of range", () => {
    expect(planRow({ ...row, total: "101" }).kind).toBe("error")
  })

  it("needs a grade with new marks after results", () => {
    expect(planRow({ ...row, askGrade: true }).kind).toBe("error")
  })

  it("leaves an unchanged saved breakdown alone", () => {
    expect(planRow({ ...row, total: "80", saved: breakdown })).toEqual({
      kind: "skip",
    })
  })

  it("adds only the grade when the total is unchanged", () => {
    expect(
      planRow({
        total: "80",
        grade: "A",
        saved: breakdown,
        askGrade: true,
      })
    ).toEqual({ kind: "grade", grade: "A" })
  })

  it("sends marks again when the total changes", () => {
    expect(planRow({ ...row, total: "81", saved: breakdown }).kind).toBe(
      "marks"
    )
  })
})

describe("slotLabel", () => {
  it("drops the instruction from a group title", () => {
    expect(slotLabel("Flexible Core 1: pick yours")).toBe("Flexible Core 1")
    expect(slotLabel("Aerodynamics minor: pick yours")).toBe(
      "Aerodynamics minor"
    )
  })
})
