// Tests for lib/sheet.ts. Run with `npm test`.
import { describe, expect, it } from "vitest"

import type { SavedSubmission } from "@/lib/saved-submission"
import {
  fillSlots,
  planRow,
  replacedSubject,
  rowValues,
  savedSignature,
  sheetTotal,
} from "@/lib/sheet"

const breakdown: SavedSubmission = {
  mode: "breakdown",
  marks: { internal: "17.5", midsem: "24", endsem: "38" },
  total: "",
  savedTotal: 80,
  percentile: null,
}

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

describe("fillSlots", () => {
  const slots = [
    { name: "PE III", options: ["x", "y", "z"] },
    { name: "PE IV", options: ["x", "y", "z"] },
  ]

  it("puts remembered and saved electives in their slots", () => {
    expect(fillSlots(slots, { "PE IV": "y" }, ["x", "y"])).toEqual({
      "PE III": "x",
      "PE IV": "y",
    })
  })

  it("never puts one subject in two slots", () => {
    expect(fillSlots(slots, { "PE III": "x", "PE IV": "x" }, ["x"])).toEqual({
      "PE III": "x",
    })
  })

  it("ignores a subject the slot no longer offers", () => {
    expect(fillSlots(slots, { "PE III": "gone" }, [])).toEqual({})
  })
})

describe("replacedSubject", () => {
  const saved = (slug: string) => slug === "vlsi"

  it("remembers a saved subject that's switched away from", () => {
    expect(replacedSubject(undefined, "vlsi", "satellite", saved)).toBe("vlsi")
  })

  it("keeps it through further changes", () => {
    expect(replacedSubject("vlsi", "satellite", "ev", saved)).toBe("vlsi")
  })

  it("forgets it when the student goes back", () => {
    expect(replacedSubject("vlsi", "satellite", "vlsi", saved)).toBeUndefined()
  })

  it("has nothing to remove for an unsaved pick", () => {
    expect(replacedSubject(undefined, "ev", "satellite", saved)).toBeUndefined()
    expect(replacedSubject(undefined, null, "satellite", saved)).toBeUndefined()
  })
})

describe("rowValues", () => {
  const edit = { total: "81", grade: null, base: savedSignature(breakdown) }

  it("shows what was typed over the saved entry", () => {
    expect(rowValues(edit, breakdown).total).toBe("81")
  })

  it("drops it once the saved entry has changed elsewhere", () => {
    const newer = { ...breakdown, savedTotal: 75 }
    expect(rowValues(edit, newer)).toEqual({ total: "75", grade: null })
  })

  it("drops drafts that don't say what they were typed over", () => {
    expect(rowValues({ total: "81", grade: "A" }, breakdown).total).toBe("80")
  })

  it("keeps what was typed for a subject not saved yet", () => {
    const fresh = { total: "66", grade: null, base: savedSignature(null) }
    expect(rowValues(fresh, null).total).toBe("66")
  })
})
