// Tests for lib/privacy.ts. Run with `npm test`.
import { describe, expect, it } from "vitest"

import { applyPrivacy, roundToNearest5 } from "@/lib/privacy"
import { computeStats } from "@/lib/stats"

describe("roundToNearest5", () => {
  it("rounds to the nearest multiple of 5", () => {
    expect(roundToNearest5(72)).toBe(70)
    expect(roundToNearest5(73)).toBe(75)
    expect(roundToNearest5(2)).toBe(0)
    expect(roundToNearest5(98)).toBe(100)
    expect(roundToNearest5(85)).toBe(85)
  })
})

// `count` totals: one 97 (highest), one 31 (lowest), the rest 60.
function totals(count: number): number[] {
  return [97, 31, ...Array(count - 2).fill(60)]
}

describe("applyPrivacy", () => {
  it("rounds highest and lowest below 30 submissions", () => {
    const result = applyPrivacy(computeStats(totals(29)))
    expect(result.highest).toBe(95)
    expect(result.lowest).toBe(30)
    expect(result.extremesRounded).toBe(true)
  })

  it("shows exact highest and lowest from 30 submissions", () => {
    const result = applyPrivacy(computeStats(totals(30)))
    expect(result.highest).toBe(97)
    expect(result.lowest).toBe(31)
    expect(result.extremesRounded).toBe(false)
  })

  it("leaves every other stat untouched", () => {
    const stats = computeStats(totals(20))
    expect(applyPrivacy(stats)).toEqual({
      ...stats,
      highest: 95,
      lowest: 30,
      extremesRounded: true,
    })
  })
})
