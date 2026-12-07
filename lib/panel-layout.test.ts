// Tests for lib/panel-layout.ts. Run with `npm test`.
import { describe, expect, it } from "vitest"

import { chooseLayout } from "@/lib/panel-layout"

describe("chooseLayout", () => {
  it("leads with the cutoffs once the stats are unlocked", () => {
    expect(chooseLayout({ kind: "loaded", enough: true })).toBe("cutoffs-first")
  })

  it("leads with the form while the subject needs more submissions", () => {
    expect(chooseLayout({ kind: "loaded", enough: false })).toBe("form-first")
  })

  it("falls back to the form when the stats fail or are too slow", () => {
    expect(chooseLayout({ kind: "error" })).toBe("form-first")
    expect(chooseLayout({ kind: "timeout" })).toBe("form-first")
  })
})
