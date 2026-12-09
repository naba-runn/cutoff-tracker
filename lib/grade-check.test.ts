// Tests for lib/grade-check.ts. Run with `npm test`.
import { describe, expect, it } from "vitest"

import {
  GRADES,
  GRADE_TOTAL_LIMITS,
  checkGrade,
  isGrade,
  takesGrade,
} from "@/lib/grade-check"

describe("isGrade", () => {
  it("accepts the seven grades", () => {
    for (const grade of GRADES) expect(isGrade(grade)).toBe(true)
  })

  it("rejects anything else", () => {
    for (const value of ["a+", "O", "", " A", null, undefined, 1]) {
      expect(isGrade(value)).toBe(false)
    }
  })
})

describe("takesGrade", () => {
  it("theory subjects take a grade, labs don't", () => {
    expect(takesGrade("Machine Learning")).toBe(true)
    expect(takesGrade("Machine Learning Lab")).toBe(false)
    expect(takesGrade("Automobile Lab – III")).toBe(false)
  })
})

describe("checkGrade: A+ to E use the loose limits", () => {
  it("allows every total inside a grade's limits, edges included", () => {
    for (const [grade, { min, max }] of Object.entries(GRADE_TOTAL_LIMITS)) {
      for (let total = min; total <= max; total++) {
        expect(
          checkGrade(grade as never, total, null),
          `${grade} ${total}`
        ).toBeNull()
      }
    }
  })

  it("refuses one mark outside either edge", () => {
    expect(checkGrade("A+", 69, null)).not.toBeNull()
    expect(checkGrade("A", 98, null)).not.toBeNull()
    expect(checkGrade("E", 29, null)).not.toBeNull()
    expect(checkGrade("E", 66, null)).not.toBeNull()
  })

  it("refuses 100 with a C, with a message the student can act on", () => {
    expect(checkGrade("C", 100, 50)).toBe(
      "C isn't possible with 100 marks. Check your marks and grade."
    )
  })

  it("the end-sem doesn't matter for grades other than F", () => {
    expect(checkGrade("C", 100, 10)).not.toBeNull()
    expect(checkGrade("A+", 90, 10)).toBeNull()
  })

  it("matches the numbers agreed in the plan", () => {
    expect(GRADE_TOTAL_LIMITS).toEqual({
      "A+": { min: 70, max: 100 },
      A: { min: 62, max: 97 },
      B: { min: 54, max: 89 },
      C: { min: 46, max: 81 },
      D: { min: 38, max: 73 },
      E: { min: 30, max: 65 },
    })
  })
})

describe("checkGrade: F", () => {
  it("allows F at any total when the end-sem is 18 or less", () => {
    // 20 + 30 + 18 = 68 is the most such a breakdown can add up to.
    expect(checkGrade("F", 68, 18)).toBeNull()
    expect(checkGrade("F", 50, 0)).toBeNull()
  })

  it("total-only: allows F up to 68", () => {
    expect(checkGrade("F", 68, null)).toBeNull()
    expect(checkGrade("F", 69, null)).toBe(
      "F isn't possible with 69 marks. Check your marks and grade."
    )
  })

  it("end-sem above 18: F needs a total of 65 or less", () => {
    expect(checkGrade("F", 65, 19)).toBeNull()
    expect(checkGrade("F", 66, 19)).not.toBeNull()
    expect(checkGrade("F", 100, 50)).not.toBeNull()
  })

  it("allows F with a low total", () => {
    expect(checkGrade("F", 0, null)).toBeNull()
    expect(checkGrade("F", 20, 30)).toBeNull()
  })
})
