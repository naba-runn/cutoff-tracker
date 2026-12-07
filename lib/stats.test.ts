// Tests for lib/stats.ts. Run with `npm test`.
import { describe, expect, it } from "vitest"

import {
  MIN_SUBMISSIONS,
  computeStats,
  moreToUnlock,
  percentBelow,
} from "@/lib/stats"

describe("moreToUnlock", () => {
  it("counts the submissions still needed", () => {
    expect(moreToUnlock(0)).toBe(MIN_SUBMISSIONS)
    expect(moreToUnlock(2)).toBe(MIN_SUBMISSIONS - 2)
    expect(moreToUnlock(14)).toBe(1)
  })

  it("never goes below 0", () => {
    expect(moreToUnlock(MIN_SUBMISSIONS)).toBe(0)
    expect(moreToUnlock(40)).toBe(0)
  })

  it("uses the given threshold", () => {
    expect(moreToUnlock(3, 5)).toBe(2)
  })
})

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

  it("includes a 100 in a tightly bunched class", () => {
    // Nothing is left out as an "outlier": a real topper always counts.
    const stats = computeStats([40, 45, 48, 50, 52, 55, 58, 100])
    expect(stats.count).toBe(8)
    expect(stats.highest).toBe(100)
    expect(stats.mean).toBe(56) // 448 / 8
    // p90 sits between 58 and 100: 58 + 0.3 × 42 = 70.6
    expect(stats.percentiles).toEqual({
      p25: 47.3,
      p50: 51,
      p75: 55.8,
      p90: 70.6,
    })
    expect(stats.histogram[9].count).toBe(1)
  })

  it("does not change the array it was given", () => {
    const totals = [80, 20, 50]
    computeStats(totals)
    expect(totals).toEqual([80, 20, 50])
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
