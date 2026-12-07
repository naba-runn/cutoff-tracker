// Tests for lib/marks.ts. Run with `npm test`.
import { describe, expect, it } from "vitest"

import subjectsData from "@/data/subjects.json"
import {
  MARK_STRUCTURES,
  breakdownProgress,
  breakdownTotal,
  checkBreakdown,
  isLabSubject,
  roundUp,
  structureFor,
  validateMarkText,
} from "@/lib/marks"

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

  it("adds a lab row's internal and end-sem (mid-sem is null)", () => {
    // 56 + 39 = 95
    expect(breakdownTotal({ internal: 55.5, midsem: null, endsem: 38.2 })).toBe(
      95
    )
    expect(breakdownTotal({ internal: 60, endsem: 40 })).toBe(100)
  })
})

describe("breakdownProgress", () => {
  const theory = MARK_STRUCTURES.theory
  const lab = MARK_STRUCTURES.lab

  it("is final when every component is valid", () => {
    expect(
      breakdownProgress(theory, {
        internal: "17.5",
        midsem: "24",
        endsem: "40",
      })
    ).toEqual({ total: 82, toFix: 0, toFill: 0 })
  })

  it("leaves invalid components out of the total and counts them to fix", () => {
    // The critique's example: 25/20 and "abc" used to show a confident 41.
    expect(
      breakdownProgress(theory, {
        internal: "25",
        midsem: "abc",
        endsem: "40.3",
      })
    ).toEqual({ total: 41, toFix: 2, toFill: 0 })
  })

  it("counts empty and blank components to fill", () => {
    expect(
      breakdownProgress(theory, { internal: "18", midsem: "  ", endsem: "" })
    ).toEqual({ total: 18, toFix: 0, toFill: 2 })
    expect(breakdownProgress(theory, {})).toEqual({
      total: 0,
      toFix: 0,
      toFill: 3,
    })
  })

  it("only looks at the structure's own components (no mid-sem for labs)", () => {
    expect(
      breakdownProgress(lab, { internal: "55.5", midsem: "", endsem: "38.2" })
    ).toEqual({ total: 95, toFix: 0, toFill: 0 })
  })
})

describe("data/mark-structure.json", () => {
  it("only uses known component keys, each once", () => {
    for (const components of Object.values(MARK_STRUCTURES)) {
      const keys = components.map((c) => c.key)
      expect(new Set(keys).size).toBe(keys.length)
      for (const key of keys) {
        expect(["internal", "midsem", "endsem"]).toContain(key)
      }
    }
  })

  it("adds up to 100 for every structure", () => {
    for (const components of Object.values(MARK_STRUCTURES)) {
      expect(components.reduce((sum, c) => sum + c.max, 0)).toBe(100)
    }
  })

  it("has theory 20/30/50 and lab 60/40 with no mid-sem", () => {
    expect(MARK_STRUCTURES.theory.map((c) => [c.key, c.max])).toEqual([
      ["internal", 20],
      ["midsem", 30],
      ["endsem", 50],
    ])
    expect(MARK_STRUCTURES.lab.map((c) => [c.key, c.max])).toEqual([
      ["internal", 60],
      ["endsem", 40],
    ])
  })
})

describe("isLabSubject / structureFor", () => {
  it("spots lab subjects by the word Lab", () => {
    expect(isLabSubject("Data Structures Lab")).toBe(true)
    expect(isLabSubject("Automobile Lab – II")).toBe(true)
    expect(structureFor("Operating Systems Lab")).toBe("lab")
  })

  it("treats everything else as theory", () => {
    expect(isLabSubject("Data Structures")).toBe(false)
    expect(structureFor("Signals & Systems")).toBe("theory")
  })

  it("doesn't match 'lab' inside another word", () => {
    expect(isLabSubject("Collaborative Robotics")).toBe(false)
    expect(isLabSubject("Label Printing")).toBe(false)
    expect(isLabSubject("Laboratory Safety")).toBe(false)
  })

  it("matches exactly the subjects that have 'lab' in their name", () => {
    // Guards against a new kind of lab name in data/subjects.json that the
    // rule would miss (e.g. "Labs" or "LAB").
    const data = subjectsData as Record<string, Record<string, number>>
    for (const subjects of Object.values(data)) {
      for (const name of Object.keys(subjects)) {
        expect(isLabSubject(name), name).toBe(/lab/i.test(name))
      }
    }
  })
})

describe("checkBreakdown", () => {
  it("accepts and rounds a theory breakdown", () => {
    expect(
      checkBreakdown("theory", { internal: 17.5, midsem: 24.4, endsem: 38.5 })
    ).toEqual({
      ok: true,
      marks: { internal: 18, midsem: 25, endsem: 39 },
      total: 82,
    })
  })

  it("accepts a lab breakdown and leaves mid-sem null", () => {
    expect(checkBreakdown("lab", { internal: 55.5, endsem: 38 })).toEqual({
      ok: true,
      marks: { internal: 56, midsem: null, endsem: 38 },
      total: 94,
    })
  })

  it("ignores a mid-sem sent for a lab subject", () => {
    const result = checkBreakdown("lab", {
      internal: 50,
      midsem: 25,
      endsem: 30,
    })
    expect(result).toEqual({
      ok: true,
      marks: { internal: 50, midsem: null, endsem: 30 },
      total: 80,
    })
  })

  it("uses each structure's own max marks", () => {
    // 45 internal is fine for a lab (/60) but not for theory (/20).
    expect(checkBreakdown("lab", { internal: 45, endsem: 40 }).ok).toBe(true)
    expect(
      checkBreakdown("theory", { internal: 45, midsem: 10, endsem: 10 })
    ).toEqual({
      ok: false,
      error: "Internal must be a number between 0 and 20.",
    })
    // 45 end-sem is fine for theory (/50) but not for a lab (/40).
    expect(checkBreakdown("lab", { internal: 50, endsem: 45 })).toEqual({
      ok: false,
      error: "End-sem must be a number between 0 and 40.",
    })
  })

  it("requires every component of the structure", () => {
    expect(checkBreakdown("theory", { internal: 18, endsem: 39 })).toEqual({
      ok: false,
      error: "Mid-sem must be a number between 0 and 30.",
    })
    expect(checkBreakdown("lab", { internal: 50 })).toEqual({
      ok: false,
      error: "End-sem must be a number between 0 and 40.",
    })
  })

  it("rejects values that aren't numbers", () => {
    expect(checkBreakdown("lab", { internal: "50", endsem: 30 }).ok).toBe(false)
    expect(checkBreakdown("lab", { internal: NaN, endsem: 30 }).ok).toBe(false)
    expect(checkBreakdown("lab", { internal: -1, endsem: 30 }).ok).toBe(false)
  })
})
