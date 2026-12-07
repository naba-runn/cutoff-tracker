// Tests for lib/share.ts. Run with `npm test`.
import { describe, expect, it } from "vitest"

import { previewStatsLine, shareMessage } from "@/lib/share"

describe("shareMessage", () => {
  it("puts the subject and the link in one message", () => {
    expect(
      shareMessage("Data Structures", "https://example.com/sem/3/cs/ds")
    ).toBe(
      "Help predict the Data Structures cutoff — anonymous, 30 seconds: https://example.com/sem/3/cs/ds"
    )
  })
})

describe("previewStatsLine", () => {
  it("shows progress towards 15 while there aren't enough submissions", () => {
    expect(previewStatsLine({ open: true, count: 0, mean: null })).toBe(
      "0 of 15 needed"
    )
    expect(previewStatsLine({ open: true, count: 14, mean: null })).toBe(
      "14 of 15 needed"
    )
  })

  it("never shows an average under 15, even if one is passed", () => {
    expect(previewStatsLine({ open: true, count: 6, mean: 70 })).toBe(
      "6 of 15 needed"
    )
  })

  it("shows the count and average from 15 submissions", () => {
    expect(previewStatsLine({ open: true, count: 15, mean: 68.4 })).toBe(
      "15 submissions — avg 68.4"
    )
  })

  it("says so when the semester isn't open", () => {
    expect(previewStatsLine({ open: false })).toBe(
      "Submissions aren't open right now"
    )
  })
})
