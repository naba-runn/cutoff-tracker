// Tests for lib/real-cutoffs.ts. Run with `npm test`.
import { describe, expect, it } from "vitest"

import type { Grade } from "@/lib/grade-check"
import { cutoffs } from "@/lib/prediction"
import {
  type GradedEntry,
  estimateFromRule,
  hasRealCutoff,
  readBoundary,
  realCutoffs,
} from "@/lib/real-cutoffs"

// Entries with one grade, total-only: e.g. many("A", 75, 76, 80).
function many(grade: Grade, ...totals: number[]): GradedEntry[] {
  return totals.map((total) => ({ total, endsem: null, grade }))
}

function cutoffFor(entries: GradedEntry[], grade: string) {
  return realCutoffs(entries).cutoffs.find((c) => c.grade === grade)
}

// Five Bs topping out at `highestB`, and five As starting at `lowestA`.
function aAndB(lowestA: number, highestB: number): GradedEntry[] {
  return [
    ...many("A", lowestA, 80, 82, 84, 90),
    ...many("B", 60, 62, 64, 66, highestB),
  ]
}

describe("one number per cutoff: the lowest total that got the grade", () => {
  it("gap of 1: shown as it is", () => {
    expect(cutoffFor(aAndB(75, 74), "A")).toEqual({
      grade: "A",
      kind: "real",
      value: 75,
      approx: false,
    })
  })

  it("gap of 2 or 3: shown with approx", () => {
    expect(cutoffFor(aAndB(75, 73), "A")).toMatchObject({
      kind: "real",
      value: 75,
      approx: true,
    })
    expect(cutoffFor(aAndB(75, 72), "A")).toMatchObject({
      kind: "real",
      value: 75,
      approx: true,
    })
  })

  it("gap of more than 3: not shown yet", () => {
    expect(cutoffFor(aAndB(75, 71), "A")).toEqual({
      grade: "A",
      kind: "unknown",
    })
  })

  it("needs at least 5 entries with each grade", () => {
    const fourAs = [
      ...many("A", 75, 80, 82, 84),
      ...many("B", 60, 62, 64, 66, 74),
    ]
    expect(cutoffFor(fourAs, "A")).toMatchObject({ kind: "unknown" })
    const fourBs = [
      ...many("A", 75, 80, 82, 84, 90),
      ...many("B", 60, 62, 66, 74),
    ]
    expect(cutoffFor(fourBs, "A")).toMatchObject({ kind: "unknown" })
  })
})

describe("entries that contradict the rest", () => {
  it("leaves out one, and counts it", () => {
    // An A at 66, below most Bs.
    const entries = [...aAndB(75, 74), ...many("A", 66)]
    expect(cutoffFor(entries, "A")).toMatchObject({ kind: "real", value: 75 })
    expect(realCutoffs(entries).leftOut).toBe(1)
  })

  it("hides the cutoff when more than one contradicts the rest", () => {
    const entries = [...aAndB(75, 74), ...many("A", 66, 67)]
    expect(cutoffFor(entries, "A")).toMatchObject({ kind: "unknown" })
  })

  it("covers both choices when either of two entries could be the odd one", () => {
    // An A at 70 and a B at 71: one of them is wrong, but which?
    const result = readBoundary(
      many("A", 70, 75, 78, 80, 84, 90),
      many("B", 60, 62, 64, 66, 68, 71)
    )
    // Without the A at 70 the cutoff is 72–75; without the B at 71, 69–70.
    expect(result?.from).toBe(69)
    expect(result?.to).toBe(75)
    expect(result?.contradicting).toHaveLength(2)
  })
})

describe("F entries", () => {
  it("leaves out an F that failed on the end-sem rule", () => {
    const entries: GradedEntry[] = [
      ...many("E", 36, 38, 40, 42, 44),
      ...many("F", 20, 25, 28, 30, 35),
      { total: 60, endsem: 15, grade: "F" },
      { total: 65, endsem: 18, grade: "F" },
    ]
    expect(cutoffFor(entries, "E")).toMatchObject({
      kind: "real",
      value: 36,
      approx: false,
    })
    expect(realCutoffs(entries).leftOut).toBe(2)
  })
})

describe("estimated cutoffs, from the grading rule", () => {
  // A class graded by the rule with average 64 and spread 12:
  // A+ 89, A 78, B 67, C 56, D 45, E 35 (floor).
  const truth = cutoffs(64, 12)
  const at = (grade: string) => truth.find((c) => c.grade === grade)!.cutoff

  // Exact A, B and C cutoffs (a gap of 1 each); only 4 A+ entries.
  const entries: GradedEntry[] = [
    ...many("A+", 90, 92, 94, 96),
    ...many("A", at("A"), at("A") + 1, at("A") + 3, 85, at("A+") - 1),
    ...many("B", at("B"), at("B") + 2, 70, 73, at("A") - 1),
    ...many("C", at("C"), 58, 60, 63, at("B") - 1),
    ...many("D", 46, 48, 50, 52, at("C") - 1),
  ]

  it("reads A, B and C off the grades", () => {
    for (const grade of ["A", "B", "C"]) {
      expect(cutoffFor(entries, grade)).toEqual({
        grade,
        kind: "real",
        value: at(grade),
        approx: false,
      })
    }
  })

  it("fills in the others close to the truth, as one number", () => {
    for (const grade of ["A+", "D", "E"]) {
      const c = cutoffFor(entries, grade)
      if (c?.kind === "unknown") continue // too loosely pinned to show
      expect(c?.kind, grade).toBe("estimated")
      expect(
        Math.abs(c!.kind === "estimated" ? c!.value - at(grade) : 0)
      ).toBeLessThanOrEqual(1)
    }
    // At least the grades next to the real ones are pinned down.
    expect(cutoffFor(entries, "D")?.kind).toBe("estimated")
  })

  it("needs at least 2 known cutoffs", () => {
    expect(estimateFromRule([{ grade: "A", from: 78, to: 78 }])).toBeNull()
  })

  it("gives nothing when no average and spread fits", () => {
    // 60 for A+ is below its lowest possible cutoff (75).
    expect(
      estimateFromRule([
        { grade: "A+", from: 60, to: 60 },
        { grade: "A", from: 59, to: 59 },
      ])
    ).toBeNull()
  })
})

describe("hasRealCutoff", () => {
  it("is false with no grades, or with real cutoffs switched off", () => {
    expect(hasRealCutoff(realCutoffs([]))).toBe(false)
    expect(hasRealCutoff(null)).toBe(false)
  })

  it("is true once one cutoff is read off the grades", () => {
    expect(hasRealCutoff(realCutoffs(aAndB(75, 74)))).toBe(true)
  })
})
