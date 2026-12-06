// Tests for lib/stats.ts. Run with `npm test`.
import { describe, expect, it } from "vitest"

import { computeStats, percentBelow, removeOutliers } from "@/lib/stats"

describe("computeStats", () => {
  it("handles a single value", () => {
    const stats = computeStats([72])
    expect(stats.count).toBe(1)
    expect(stats.mean).toBe(72)
    expect(stats.median).toBe(72)
    expect(stats.stdDev).toBe(0)
    expect(stats.highest).toBe(72)
    expect(stats.lowest).toBe(72)
    expect(stats.percentiles).toEqual({ p25: 72, p50: 72, p75: 72, p90: 72 })
  })

  it("handles identical values", () => {
    const stats = computeStats([60, 60, 60, 60, 60])
    expect(stats.mean).toBe(60)
    expect(stats.median).toBe(60)
    expect(stats.stdDev).toBe(0)
    expect(stats.percentiles).toEqual({ p25: 60, p50: 60, p75: 60, p90: 60 })
  })

  it("takes the middle value as the median for an odd count", () => {
    expect(computeStats([90, 10, 50]).median).toBe(50)
  })

  it("averages the two middle values as the median for an even count", () => {
    expect(computeStats([10, 20, 30, 40]).median).toBe(25)
  })

  it("interpolates percentiles like Excel's PERCENTILE.INC", () => {
    // Positions in [10, 20, 30, 40]: p25 → 0.75, p75 → 2.25, p90 → 2.7
    const { percentiles } = computeStats([10, 20, 30, 40])
    expect(percentiles).toEqual({ p25: 17.5, p50: 25, p75: 32.5, p90: 37 })
  })

  it("rounds mean and standard deviation to 1 decimal", () => {
    const stats = computeStats([70, 71, 73])
    expect(stats.mean).toBe(71.3) // 71.333…
    expect(stats.stdDev).toBe(1.2) // population SD = 1.247…
  })

  it("finds highest and lowest regardless of input order", () => {
    const stats = computeStats([55, 91, 12, 70])
    expect(stats.highest).toBe(91)
    expect(stats.lowest).toBe(12)
  })

  it("puts totals in 10-mark buckets, with 100 in the last one", () => {
    const { histogram } = computeStats([0, 9, 10, 89, 90, 99, 100])
    expect(histogram).toHaveLength(10)
    expect(histogram[0]).toEqual({ label: "0–9", from: 0, to: 9, count: 2 })
    expect(histogram[1].count).toBe(1) // 10
    expect(histogram[8].count).toBe(1) // 89
    expect(histogram[9]).toEqual({
      label: "90–100",
      from: 90,
      to: 100,
      count: 3,
    })
  })

  it("does not change the array it was given", () => {
    const totals = [80, 20, 50]
    computeStats(totals)
    expect(totals).toEqual([80, 20, 50])
  })
})

describe("removeOutliers", () => {
  it("keeps everything when there are fewer than 4 values", () => {
    expect(removeOutliers([0, 50, 100])).toEqual({
      kept: [0, 50, 100],
      excluded: 0,
    })
  })

  it("drops a joke entry far below everyone else", () => {
    // Middle half is 60–78 (IQR 18), so the low fence is 60 − 54 = 6.
    const totals = [2, 60, 62, 65, 70, 72, 75, 78, 80]
    const { kept, excluded } = removeOutliers(totals)
    expect(excluded).toBe(1)
    expect(kept).not.toContain(2)
  })

  it("keeps a student who simply did badly", () => {
    // Middle half is 62–75 (IQR 13), so the low fence is 62 − 39 = 23.
    const totals = [30, 60, 62, 65, 70, 72, 75, 78, 80]
    expect(removeOutliers(totals).excluded).toBe(0)
  })

  it("keeps low and high scorers in a normally spread class", () => {
    // IQR is about 20, so the fences (−4.5 and 137) are outside 0–100.
    const totals = [35, 48, 55, 60, 64, 68, 72, 78, 85, 97]
    expect(removeOutliers(totals).excluded).toBe(0)
  })

  it("can drop a real topper when everyone else is tightly bunched", () => {
    // Middle half is 47.25–55.75 (IQR 8.5), so the high fence is 81.25.
    // This is how the rule works, and docs/PLAN.md keeps it as it is.
    const totals = [40, 45, 48, 50, 52, 55, 58, 100]
    expect(removeOutliers(totals).excluded).toBe(1)
  })

  it("keeps values exactly on a fence", () => {
    // q1 = 10, q3 = 12, IQR = 2 → fences are 4 and 18.
    const totals = [4, 10, 10, 11, 12, 12, 18]
    expect(removeOutliers(totals).excluded).toBe(0)
  })

  it("with identical values (IQR 0), drops anything different", () => {
    // Everyone scored 70 except one: the fences are both 70.
    const totals = [70, 70, 70, 70, 70, 71]
    expect(removeOutliers(totals)).toEqual({
      kept: [70, 70, 70, 70, 70],
      excluded: 1,
    })
  })
})

describe("percentBelow", () => {
  it("returns 0 when there's nobody else", () => {
    expect(percentBelow([], 80)).toBe(0)
  })

  it("counts only strictly lower totals, not ties", () => {
    expect(percentBelow([50, 60, 70, 80], 70)).toBe(50)
  })

  it("is 0 for the lowest and 100 for the highest", () => {
    expect(percentBelow([50, 60, 70], 40)).toBe(0)
    expect(percentBelow([50, 60, 70], 90)).toBe(100)
  })

  it("rounds to a whole percentage", () => {
    expect(percentBelow([10, 20, 30], 25)).toBe(67) // 2 of 3 = 66.7%
  })
})
