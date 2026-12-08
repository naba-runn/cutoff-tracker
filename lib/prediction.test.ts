// Tests for lib/prediction.ts. Run with `npm test`.
import { describe, expect, it } from "vitest"

import {
  gradePhrase,
  confidenceLabel,
  cutoffs,
  LAB_CUTOFFS,
  labGrade,
  meanAndSd,
  gradeBands,
  predictCutoffs,
  predictedGrade,
  winsorize,
  cappedCount,
  workingText,
  type Cutoff,
} from "@/lib/prediction"

// cutoffs() as a plain object, e.g. { "A+": 83, A: 72, ... }, for readable tests.
function asObject(mean: number, sd: number) {
  return Object.fromEntries(cutoffs(mean, sd).map((c) => [c.grade, c.cutoff]))
}

describe("cutoffs", () => {
  it("matches the worked example: mean 57, sd 13 → A+ 83", () => {
    expect(asObject(57, 13)).toEqual({
      "A+": 83, // 57 + 2.0 × 13 = 83
      A: 72, // 57 + 1.1 × 13 = 71.3 → rounded up
      B: 60, // 57 + 0.2 × 13 = 59.6 → rounded up
      C: 51, // 57 - 0.7 × 13 = 47.9 → raised to C's minimum, 51
      D: 43, // 36.2 → raised to 43
      E: 35, // 24.5 → raised to 35
    })
  })

  it("never goes above each grade's maximum (a high-scoring class)", () => {
    expect(asObject(85, 10)).toEqual({
      "A+": 90,
      A: 82,
      B: 74,
      C: 66,
      D: 58,
      E: 50,
    })
  })

  it("never goes below each grade's minimum (a low-scoring class)", () => {
    expect(asObject(30, 5)).toEqual({
      "A+": 75,
      A: 67,
      B: 59,
      C: 51,
      D: 43,
      E: 35,
    })
  })

  it("rounds up anything that isn't a whole number", () => {
    // B: 60 + 0.2 × 10.05 = 62.01 → 63
    expect(asObject(60, 10.05).B).toBe(63)
  })

  it("keeps exact whole numbers despite floating-point errors", () => {
    // C: 64.4 - 0.7 × 12 = 56 exactly, but JavaScript computes
    // 56.00000000000001, which a plain Math.ceil would turn into 57.
    expect(64.4 - 0.7 * 12).not.toBe(56)
    expect(asObject(64.4, 12).C).toBe(56)
    // A whole-number result stays as it is.
    expect(asObject(60, 10).B).toBe(62) // 60 + 2 = 62
  })

  it("lands on the limit itself when the formula hits it exactly", () => {
    // A+: 70 + 2 × 10 = 90 = A+'s maximum.
    expect(asObject(70, 10)["A+"]).toBe(90)
  })
})

describe("meanAndSd", () => {
  it("uses the population standard deviation", () => {
    // mean 5; squared differences 9, 1, 1, 9 → variance 20 / 4 = 5
    const { mean, sd } = meanAndSd([2, 4, 6, 8])
    expect(mean).toBe(5)
    expect(sd).toBeCloseTo(Math.sqrt(5))
  })

  it("gives sd 0 when everyone has the same total", () => {
    expect(meanAndSd([70, 70, 70])).toEqual({ mean: 70, sd: 0 })
  })
})

// A made-up class of 40 totals, spread from about 30 to about 95.
const CLASS = Array.from({ length: 40 }, (_, i) => 30 + ((i * 37) % 66))

// A middling class of 40 whose cutoffs don't hit the limits: totals 50–74.
const MID = Array.from({ length: 40 }, (_, i) => 50 + ((i * 7) % 25))

describe("winsorize", () => {
  it("pulls a total outside a fence in to the fence", () => {
    // Quartiles of 10, 20, ..., 90 are 30 and 70 (IQR 40): fences −30 and
    // 130, so nothing moves. Add a 400 and it is pulled in to its fence.
    const totals = [10, 20, 30, 40, 50, 60, 70, 80, 90]
    expect(winsorize(totals)).toEqual(totals)
    const withOutlier = winsorize([...totals, 400])
    const sorted = [...totals, 400].sort((a, b) => a - b)
    expect(withOutlier.at(-1)).toBeLessThan(400)
    expect(withOutlier.at(-1)).toBeGreaterThanOrEqual(sorted.at(-2)!)
  })

  it("clamps an extreme total but keeps a real 100 that is within range", () => {
    // A wide class (45–95): Q1 ≈ 57.5, Q3 ≈ 82.5, high fence ≈ 120, so a
    // real 100 stays 100.
    const wide = Array.from({ length: 40 }, (_, i) => 45 + ((i * 13) % 51))
    expect(winsorize([...wide, 100]).at(-1)).toBe(100)

    // A bunched class (60–70): high fence ≈ 78, so a 100 here is extreme
    // and is pulled in to the fence.
    const bunched = Array.from({ length: 40 }, (_, i) => 60 + (i % 11))
    const clamped = winsorize([...bunched, 100]).at(-1)!
    expect(clamped).toBeLessThan(100)
    expect(clamped).toBeGreaterThan(70)
  })

  it("never drops a total: the count stays the same", () => {
    const junk = [...MID, 0, 0, 100]
    expect(winsorize(junk)).toHaveLength(junk.length)
  })

  it("moves a junk 0 up to the low fence", () => {
    const clamped = winsorize([...MID, 0])
    expect(clamped.at(-1)).toBeGreaterThan(30)
  })
})

describe("predictCutoffs", () => {
  it("uses the mean and SD of the winsorized totals, each to 1 decimal", () => {
    const junk = [...MID, 0, 0]
    const result = predictCutoffs(junk)
    const { mean, sd } = meanAndSd(winsorize(junk))
    expect(result.mean).toBe(Math.round(mean * 10) / 10)
    expect(result.spread).toBe(Math.round(sd * 10) / 10)
    expect(result.cutoffs).toEqual(cutoffs(result.mean, result.spread))
  })

  it("gives one cutoff for every grade from A+ to E, in order", () => {
    expect(predictCutoffs(CLASS).cutoffs.map((c) => c.grade)).toEqual([
      "A+",
      "A",
      "B",
      "C",
      "D",
      "E",
    ])
  })

  it("keeps cutoffs in grade order (A+ ≥ A ≥ … ≥ E)", () => {
    const list = predictCutoffs(CLASS).cutoffs
    for (let g = 1; g < list.length; g++) {
      expect(list[g - 1].cutoff).toBeGreaterThanOrEqual(list[g].cutoff)
    }
  })

  it("barely moves A+ when two junk low totals are added", () => {
    const before = predictCutoffs(MID).cutoffs[0].cutoff
    const after = predictCutoffs([...MID, 0, 0]).cutoffs[0].cutoff
    // The zeros are pulled in to the low fence, so they only nudge the
    // average and spread.
    expect(Math.abs(after - before)).toBeLessThanOrEqual(2)

    // With the plain standard deviation the same two zeros would push A+
    // up by over 10 marks: what the robust spread is there to stop.
    const sdBefore = cutoffs(meanAndSd(MID).mean, meanAndSd(MID).sd)[0].cutoff
    const junk = meanAndSd([...MID, 0, 0])
    const sdAfter = cutoffs(junk.mean, junk.sd)[0].cutoff
    expect(sdAfter - sdBefore).toBeGreaterThan(10)
  })
})

describe("genuine tails", () => {
  // A bunched middle (55–75) with a few students genuinely further out,
  // inside the fences (about 40 and 90): 42, 45, 48 and 85, 88.
  const middle = Array.from({ length: 30 }, (_, i) => 55 + ((i * 7) % 21))
  const totals = [...middle, 42, 45, 48, 85, 88]

  it("keeps the spread close to the plain SD when the tails are real", () => {
    const plain = meanAndSd(totals).sd
    expect(Math.abs(predictCutoffs(totals).spread - plain)).toBeLessThan(0.1)
  })

  it("does clamp tails beyond 1.5 × IQR, even real ones", () => {
    // The same middle squeezed to 60–70 puts its fences near 52 and 78,
    // so 45 and 85 are pulled in: the spread drops below the plain SD.
    const tight = [
      ...Array.from({ length: 30 }, (_, i) => 60 + (i % 11)),
      45,
      85,
    ]
    expect(predictCutoffs(tight).spread).toBeLessThan(meanAndSd(tight).sd)
  })
})

describe("cap and floor flags", () => {
  it("flags a cutoff held at its cap", () => {
    // 78 + 2 × 8 = 94, above A+'s 90.
    expect(cutoffs(78, 8)[0]).toEqual({ grade: "A+", cutoff: 90, clamp: "cap" })
  })

  it("flags a cutoff held at its floor", () => {
    // 40 + -2.5 × 10 = 15, below E's 35.
    expect(cutoffs(40, 10).at(-1)).toEqual({
      grade: "E",
      cutoff: 35,
      clamp: "floor",
    })
  })

  it("flags cutoffs straight from the formula as null", () => {
    // 57 + 2 × 13 = 83, inside A+'s 75–90.
    expect(cutoffs(57, 13)[0]).toEqual({ grade: "A+", cutoff: 83, clamp: null })
  })

  it("flags every grade in one class correctly", () => {
    // mean 57, sd 13: A+ 83, A 71.3 → 72, B 59.6 → 60, C 47.9 → floor 51,
    // D 36.2 → floor 43, E 24.5 → floor 35.
    expect(cutoffs(57, 13).map((c) => c.clamp)).toEqual([
      null,
      null,
      null,
      "floor",
      "floor",
      "floor",
    ])
  })

  it("gives all-cap flags for a high-scoring subject", () => {
    // Totals 80–95: average about 87, so every grade's formula is above
    // its cap.
    const high = Array.from({ length: 30 }, (_, i) => 80 + (i % 16))
    const { cutoffs: list } = predictCutoffs(high)
    expect(list.map((c) => c.clamp)).toEqual(Array(6).fill("cap"))
    expect(list.map((c) => c.cutoff)).toEqual([90, 82, 74, 66, 58, 50])
    expect(cappedCount(list)).toBe(6)
  })

  it("carries the flag into the grade sheet", () => {
    const bands = gradeBands(cutoffs(78, 8))
    expect(bands[0]).toEqual({ grade: "A+", from: 90, to: null, clamp: "cap" })
    expect(bands.at(-1)).toEqual({
      grade: "F",
      from: null,
      to: 49,
      clamp: null,
    })
  })
})

describe("workingText", () => {
  it("shows the A+ sum with this subject's numbers", () => {
    expect(
      workingText({ mean: 55.2, spread: 13.1, cutoffs: cutoffs(55.2, 13.1) })
    ).toBe("Average 55.2, spread 13.1 → A+ = 55.2 + 2 × 13.1 = 81.4 → 82")
  })

  it("says when A+ is held at its cap", () => {
    expect(
      workingText({ mean: 66.9, spread: 12.8, cutoffs: cutoffs(66.9, 12.8) })
    ).toBe(
      "Average 66.9, spread 12.8 → A+ = 66.9 + 2 × 12.8 = 92.5, above the maximum the rule allows → 90"
    )
  })

  it("says when A+ is held at its floor", () => {
    expect(
      workingText({ mean: 60.0, spread: 5.0, cutoffs: cutoffs(60, 5) })
    ).toBe(
      "Average 60.0, spread 5.0 → A+ = 60.0 + 2 × 5.0 = 70.0, below the minimum the rule allows → 75"
    )
  })

  it("matches the cutoff predictCutoffs gives", () => {
    const result = predictCutoffs(MID)
    expect(workingText(result).endsWith(`→ ${result.cutoffs[0].cutoff}`)).toBe(
      true
    )
  })
})

const PREDICTED: Cutoff[] = [
  { grade: "A+", cutoff: 88, clamp: null },
  { grade: "A", cutoff: 76, clamp: null },
  { grade: "B", cutoff: 65, clamp: null },
  { grade: "C", cutoff: 54, clamp: null },
  { grade: "D", cutoff: 46, clamp: null },
  { grade: "E", cutoff: 38, clamp: null },
]

describe("gradeBands", () => {
  it("shows each grade's totals like a grade sheet, with no gaps", () => {
    expect(gradeBands(PREDICTED)).toEqual([
      { grade: "A+", from: 88, to: null, clamp: null },
      { grade: "A", from: 76, to: 87, clamp: null },
      { grade: "B", from: 65, to: 75, clamp: null },
      { grade: "C", from: 54, to: 64, clamp: null },
      { grade: "D", from: 46, to: 53, clamp: null },
      { grade: "E", from: 38, to: 45, clamp: null },
      { grade: "F", from: null, to: 37, clamp: null },
    ])
  })

  it("works for the fixed lab cutoffs", () => {
    const bands = gradeBands(LAB_CUTOFFS)
    expect(bands[0]).toEqual({ grade: "A+", from: 90, to: null, clamp: null })
    expect(bands[1]).toEqual({ grade: "A", from: 80, to: 89, clamp: null })
    expect(bands.at(-1)).toEqual({
      grade: "F",
      from: null,
      to: 39,
      clamp: null,
    })
  })

  it("handles a grade with one total, or none", () => {
    const squeezed: Cutoff[] = [
      { grade: "A+", cutoff: 80, clamp: null },
      { grade: "A", cutoff: 79, clamp: null },
      { grade: "B", cutoff: 79, clamp: null },
      { grade: "C", cutoff: 60, clamp: null },
      { grade: "D", cutoff: 50, clamp: null },
      { grade: "E", cutoff: 40, clamp: null },
    ]
    const bands = gradeBands(squeezed)
    expect(bands[1]).toEqual({ grade: "A", from: 79, to: 79, clamp: null })
    expect(bands[2]).toEqual({ grade: "B", from: null, to: null, clamp: null })
  })
})

describe("confidenceLabel", () => {
  it("goes low → medium → high with more submissions", () => {
    expect(confidenceLabel(15)).toBe("low")
    expect(confidenceLabel(39)).toBe("low")
    expect(confidenceLabel(40)).toBe("medium")
    expect(confidenceLabel(99)).toBe("medium")
    expect(confidenceLabel(100)).toBe("high")
  })
})

describe("lab subjects (fixed cutoffs)", () => {
  it("lists A+ 90 down to E 40, in grade order", () => {
    expect(LAB_CUTOFFS).toEqual([
      { grade: "A+", cutoff: 90, clamp: null },
      { grade: "A", cutoff: 80, clamp: null },
      { grade: "B", cutoff: 70, clamp: null },
      { grade: "C", cutoff: 60, clamp: null },
      { grade: "D", cutoff: 50, clamp: null },
      { grade: "E", cutoff: 40, clamp: null },
    ])
  })

  it("gives the grade for a total, counting a total on a cutoff as that grade", () => {
    expect(labGrade(100)).toBe("A+")
    expect(labGrade(90)).toBe("A+")
    expect(labGrade(89)).toBe("A")
    expect(labGrade(80)).toBe("A")
    expect(labGrade(79.5)).toBe("B")
    expect(labGrade(60)).toBe("C")
    expect(labGrade(50)).toBe("D")
    expect(labGrade(40)).toBe("E")
    expect(labGrade(39)).toBe("F")
    expect(labGrade(0)).toBe("F")
  })

  it("doesn't depend on the class: same grade whatever the average", () => {
    // The class-average rule would give A+ for 83 in a weak class
    // (cutoffs(57, 13) → A+ 83); a lab still gives A.
    expect(cutoffs(57, 13)[0].cutoff).toBe(83)
    expect(labGrade(83)).toBe("A")
  })
})

describe("predictedGrade", () => {
  it("gives the grade whose cutoff the total reaches", () => {
    expect(predictedGrade(74, PREDICTED)).toBe("B")
    expect(predictedGrade(80, PREDICTED)).toBe("A")
  })

  it("counts a total exactly on a cutoff as that grade", () => {
    expect(predictedGrade(76, PREDICTED)).toBe("A")
  })

  it("covers the top and bottom", () => {
    expect(predictedGrade(100, PREDICTED)).toBe("A+")
    expect(predictedGrade(37, PREDICTED)).toBe("F")
  })
})

describe("gradePhrase", () => {
  const prediction = {
    confidence: "medium" as const,
    cutoffs: PREDICTED,
    mean: 60,
    spread: 10,
  }

  it("gives a lab's exact grade from the fixed cutoffs", () => {
    expect(gradePhrase(83, true, null)).toBe("grade A")
    expect(gradePhrase(39, true, null)).toBe("grade F")
  })

  it("gives a theory subject's likely grade", () => {
    expect(gradePhrase(71, false, prediction)).toBe("likely B")
    expect(gradePhrase(78, false, prediction)).toBe("likely A")
  })

  it("has nothing to say for theory without a prediction", () => {
    expect(gradePhrase(71, false, null)).toBeNull()
  })
})
