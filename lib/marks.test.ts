// Tests for lib/marks.ts. Run with `npm test`.
import { describe, expect, it } from "vitest"

import { breakdownTotal, roundUp, validateMarkText } from "@/lib/marks"

describe("validateMarkText", () => {
  it("accepts whole numbers and decimals within range", () => {
    expect(validateMarkText("17", 20)).toBeNull()
    expect(validateMarkText("17.5", 20)).toBeNull()
  })

  it("accepts the boundaries 0 and max", () => {
    expect(validateMarkText("0", 20)).toBeNull()
    expect(validateMarkText("20", 20)).toBeNull()
  })

  it("requires a value", () => {
    expect(validateMarkText("", 20)).toBe("Required")
    expect(validateMarkText("   ", 20)).toBe("Required")
  })

  it("rejects things that aren't numbers", () => {
    expect(validateMarkText("abc", 20)).toBe("Enter a number")
    expect(validateMarkText("17,5", 20)).toBe("Enter a number")
  })

  it("rejects negative numbers and numbers above max", () => {
    expect(validateMarkText("-1", 20)).toBe("Must be between 0 and 20")
    expect(validateMarkText("20.1", 20)).toBe("Must be between 0 and 20")
  })

  // Number() is fairly relaxed. These all count as valid, which is harmless:
  // the server only ever receives real numbers.
  it("accepts spaces around a number and scientific notation", () => {
    expect(validateMarkText(" 5 ", 20)).toBeNull()
    expect(validateMarkText("1e1", 20)).toBeNull() // = 10
  })
})

describe("roundUp", () => {
  it("rounds any decimal up", () => {
    expect(roundUp(17.2)).toBe(18)
    expect(roundUp(17.5)).toBe(18)
    expect(roundUp(17.01)).toBe(18)
  })

  it("leaves whole numbers alone", () => {
    expect(roundUp(17)).toBe(17)
    expect(roundUp(0)).toBe(0)
  })
})

describe("breakdownTotal", () => {
  it("rounds each component up before adding", () => {
    // 18 + 25 + 39 = 82 (adding first would give 80.4 → 81)
    expect(breakdownTotal({ internal: 17.5, midsem: 24.4, endsem: 38.5 })).toBe(
      82
    )
  })

  it("adds full marks up to 100", () => {
    expect(breakdownTotal({ internal: 20, midsem: 30, endsem: 50 })).toBe(100)
  })

  it("counts components not filled in yet as 0", () => {
    expect(breakdownTotal({ internal: 17.5, midsem: null, endsem: null })).toBe(
      18
    )
    expect(breakdownTotal({ internal: null, midsem: null, endsem: null })).toBe(
      0
    )
  })
})
