import { describe, expect, it } from "vitest"

import { MIN_SUBMISSIONS } from "@/lib/stats"
import { buildStatsResponse, statsTag } from "@/lib/subject-stats"

// e.g. 20 totals spread from 50 to 88.
const totals = (n: number) => Array.from({ length: n }, (_, i) => 50 + i * 2)

describe("buildStatsResponse", () => {
  it("only reveals the count under the minimum", () => {
    expect(buildStatsResponse(totals(MIN_SUBMISSIONS - 1), false)).toEqual({
      enough: false,
      count: MIN_SUBMISSIONS - 1,
      needed: MIN_SUBMISSIONS,
    })
  })

  it("gives stats and a prediction for theory subjects", () => {
    const body = buildStatsResponse(totals(20), false)
    expect(body.enough).toBe(true)
    if (!body.enough) return
    expect(body.count).toBe(20)
    expect(body.prediction?.cutoffs).toHaveLength(6)
  })

  it("leaves the prediction out for labs (fixed cutoffs)", () => {
    const body = buildStatsResponse(totals(20), true)
    expect(body.enough && body.prediction).toBeNull()
  })

  it("has no real cutoffs unless graded entries are passed in", () => {
    const body = buildStatsResponse(totals(20), false)
    expect(body.enough && body.realCutoffs).toBeNull()
  })

  it("works out real cutoffs from graded entries (theory only)", () => {
    const graded = [
      ...[75, 78, 80, 84, 90].map((total) => ({
        total,
        endsem: null,
        grade: "A" as const,
      })),
      ...[60, 65, 68, 70, 74].map((total) => ({
        total,
        endsem: null,
        grade: "B" as const,
      })),
    ]
    const body = buildStatsResponse(totals(20), false, graded)
    if (!body.enough) throw new Error("expected stats")
    expect(body.realCutoffs?.graded).toBe(10)
    expect(body.realCutoffs?.cutoffs.find((c) => c.grade === "A")).toEqual({
      grade: "A",
      kind: "real",
      value: 75,
      approx: false,
    })
    const lab = buildStatsResponse(totals(20), true, graded)
    expect(lab.enough && lab.realCutoffs).toBeNull()
  })

  it("gives the same answer for the same totals (fixed seed)", () => {
    expect(buildStatsResponse(totals(40), false)).toEqual(
      buildStatsResponse(totals(40), false)
    )
  })
})

describe("statsTag", () => {
  it("names one subject in one session", () => {
    expect(statsTag("2026-27-odd", 5, "it", "software-engineering")).toBe(
      "stats:2026-27-odd:5:it:software-engineering"
    )
  })
})
