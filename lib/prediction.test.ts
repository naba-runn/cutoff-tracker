// Tests for lib/prediction.ts. Run with `npm test`.
import { describe, expect, it } from "vitest"

import {
  bootstrapCutoffs,
  gradePhrase,
  gradeRangeText,
  gradesBetween,
  confidenceLabel,
  cutoffs,
  LAB_CUTOFFS,
  labGrade,
  meanAndSd,
  predictedGradeRange,
  seededRandom,
  type CutoffRange,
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

describe("seededRandom", () => {
  it("gives the same numbers for the same seed", () => {
    const a = seededRandom(42)
    const b = seededRandom(42)
    const first = [a(), a(), a()]
    expect([b(), b(), b()]).toEqual(first)
  })

  it("gives different numbers for different seeds", () => {
    expect(seededRandom(1)()).not.toBe(seededRandom(2)())
  })

  it("stays between 0 (inclusive) and 1 (exclusive)", () => {
    const random = seededRandom(7)
    for (let i = 0; i < 1000; i++) {
      const x = random()
      expect(x).toBeGreaterThanOrEqual(0)
      expect(x).toBeLessThan(1)
    }
  })
})

// A made-up class of 40 totals, spread from about 30 to about 95.
const CLASS = Array.from({ length: 40 }, (_, i) => 30 + ((i * 37) % 66))

describe("bootstrapCutoffs", () => {
  it("gives exactly the same ranges for the same seed", () => {
    expect(bootstrapCutoffs(CLASS, { seed: 123 })).toEqual(
      bootstrapCutoffs(CLASS, { seed: 123 })
    )
  })

  it("returns a range for every grade from A+ to E, in order", () => {
    const ranges = bootstrapCutoffs(CLASS)
    expect(ranges.map((r) => r.grade)).toEqual(["A+", "A", "B", "C", "D", "E"])
  })

  it("puts the cutoff from the real mean and sd inside each range", () => {
    const { mean, sd } = meanAndSd(CLASS)
    const direct = cutoffs(mean, sd)
    bootstrapCutoffs(CLASS).forEach((range, g) => {
      expect(range.low).toBeLessThanOrEqual(range.high)
      expect(direct[g].cutoff).toBeGreaterThanOrEqual(range.low)
      expect(direct[g].cutoff).toBeLessThanOrEqual(range.high)
    })
  })

  it("has no spread when every total is the same", () => {
    // mean 60, sd 0 → every resample gives the same cutoffs.
    const ranges = bootstrapCutoffs(Array(20).fill(60))
    expect(ranges.find((r) => r.grade === "B")).toEqual({
      grade: "B",
      low: 60,
      high: 60,
    })
  })

  it("keeps cutoffs in grade order (A+ ≥ A ≥ … ≥ E)", () => {
    const ranges = bootstrapCutoffs(CLASS)
    for (let g = 1; g < ranges.length; g++) {
      expect(ranges[g - 1].low).toBeGreaterThanOrEqual(ranges[g].low)
      expect(ranges[g - 1].high).toBeGreaterThanOrEqual(ranges[g].high)
    }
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
      { grade: "A+", cutoff: 90 },
      { grade: "A", cutoff: 80 },
      { grade: "B", cutoff: 70 },
      { grade: "C", cutoff: 60 },
      { grade: "D", cutoff: 50 },
      { grade: "E", cutoff: 40 },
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

describe("predictedGradeRange", () => {
  const ranges: CutoffRange[] = [
    { grade: "A+", low: 85, high: 88 },
    { grade: "A", low: 72, high: 76 },
    { grade: "B", low: 62, high: 65 },
    { grade: "C", low: 52, high: 54 },
    { grade: "D", low: 44, high: 46 },
    { grade: "E", low: 36, high: 38 },
  ]

  it("gives two grades when a total sits inside a cutoff's range", () => {
    expect(predictedGradeRange(74, ranges)).toEqual({ best: "A", worst: "B" })
  })

  it("gives one grade when a total is clear of every range", () => {
    expect(predictedGradeRange(80, ranges)).toEqual({ best: "A", worst: "A" })
  })

  it("counts a total exactly on a cutoff as that grade", () => {
    expect(predictedGradeRange(76, ranges)).toEqual({ best: "A", worst: "A" })
  })

  it("covers the top and bottom", () => {
    expect(predictedGradeRange(100, ranges)).toEqual({
      best: "A+",
      worst: "A+",
    })
    expect(predictedGradeRange(37, ranges)).toEqual({ best: "E", worst: "F" })
    expect(predictedGradeRange(10, ranges)).toEqual({ best: "F", worst: "F" })
  })
})

describe("gradeRangeText", () => {
  it("shows one grade when both ends agree", () => {
    expect(gradeRangeText({ best: "B", worst: "B" })).toBe("B")
  })
  it("shows worst to best otherwise", () => {
    expect(gradeRangeText({ best: "A", worst: "B" })).toBe("B to A")
  })
})

describe("gradesBetween", () => {
  it("lists the grades from best down to worst", () => {
    expect(gradesBetween({ best: "A", worst: "C" })).toEqual(["A", "B", "C"])
    expect(gradesBetween({ best: "F", worst: "F" })).toEqual(["F"])
  })
})

describe("gradePhrase", () => {
  const prediction = {
    confidence: "medium" as const,
    cutoffs: [
      { grade: "A+", low: 87, high: 90 },
      { grade: "A", low: 75, high: 82 },
      { grade: "B", low: 64, high: 69 },
      { grade: "C", low: 51, high: 57 },
      { grade: "D", low: 43, high: 46 },
      { grade: "E", low: 35, high: 35 },
    ] as CutoffRange[],
  }

  it("gives a lab's exact grade from the fixed cutoffs", () => {
    expect(gradePhrase(83, true, null)).toBe("grade A")
    expect(gradePhrase(39, true, null)).toBe("grade F")
  })

  it("gives a theory subject's likely grade (or range)", () => {
    expect(gradePhrase(71, false, prediction)).toBe("likely B")
    expect(gradePhrase(78, false, prediction)).toBe("likely B to A")
  })

  it("has nothing to say for theory without a prediction", () => {
    expect(gradePhrase(71, false, null)).toBeNull()
  })
})
