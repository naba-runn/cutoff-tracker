// Tests for lib/picker.ts (uses the real data/subjects.json).
// Run with `npm test`.
import { describe, expect, it } from "vitest"

import {
  branchRows,
  lastPickToSave,
  parsePickerParams,
  parseSavedPick,
  pickerHref,
  resolvePick,
  toSearchParams,
} from "@/lib/picker"
import { findBranch } from "@/lib/subjects"

const it5 = findBranch(5, "it")!

describe("parsePickerParams", () => {
  it("reads a valid semester and branch", () => {
    expect(parsePickerParams({ sem: "5", branch: "it" })).toEqual({
      sem: 5,
      branch: it5,
    })
  })

  it("reads a semester alone", () => {
    expect(parsePickerParams({ sem: "3" })).toEqual({ sem: 3, branch: null })
  })

  it("ignores semesters that aren't exactly 1–8", () => {
    for (const sem of ["0", "9", "5.0", " 5", "05", "abc", "", "-1"]) {
      expect(parsePickerParams({ sem, branch: "it" })).toEqual({
        sem: null,
        branch: null,
      })
    }
  })

  it("ignores repeated parameters", () => {
    expect(parsePickerParams({ sem: ["5", "6"] }).sem).toBeNull()
    expect(parsePickerParams({ sem: "5", branch: ["it", "cce"] })).toEqual({
      sem: 5,
      branch: null,
    })
  })

  it("keeps the semester when the branch is invalid", () => {
    expect(parsePickerParams({ sem: "5", branch: "xyz" })).toEqual({
      sem: 5,
      branch: null,
    })
    // Slugs are lowercase only.
    expect(parsePickerParams({ sem: "5", branch: "IT" }).branch).toBeNull()
    // CS-PHY only exists in semesters 1–2.
    expect(parsePickerParams({ sem: "5", branch: "cs-phy" }).branch).toBeNull()
  })

  it("drops a branch without a semester", () => {
    expect(parsePickerParams({ branch: "it" })).toEqual({
      sem: null,
      branch: null,
    })
  })
})

describe("parseSavedPick (the last_pick cookie)", () => {
  it("reads 'sem:branch'", () => {
    expect(parseSavedPick("5:it")).toEqual({ sem: 5, branch: it5 })
    expect(parseSavedPick("1:noncs-chm")?.branch.code).toBe("NONCS-CHM")
  })

  it("rejects anything else", () => {
    for (const value of [
      undefined,
      null,
      "",
      "5",
      "5:",
      ":it",
      "9:it",
      "5:IT",
      "5:xyz",
      "5:cs-phy",
      "5:it:extra",
      " 5:it",
    ]) {
      expect(parseSavedPick(value)).toBeNull()
    }
  })
})

describe("toSearchParams", () => {
  it("keeps repeated keys as arrays, like Next.js does", () => {
    expect(toSearchParams(new URLSearchParams("sem=5&branch=it"))).toEqual({
      sem: "5",
      branch: "it",
    })
    expect(
      toSearchParams(new URLSearchParams("sem=5&sem=6&branch=it"))
    ).toEqual({ sem: ["5", "6"], branch: "it" })
    expect(
      lastPickToSave(
        toSearchParams(new URLSearchParams("sem=5&sem=6&branch=it"))
      )
    ).toBeNull()
  })
})

describe("lastPickToSave", () => {
  it("saves only a complete, valid pick", () => {
    expect(lastPickToSave({ sem: "5", branch: "it" })).toBe("5:it")
    expect(lastPickToSave({ sem: "5" })).toBeNull()
    expect(lastPickToSave({ sem: "5", branch: "xyz" })).toBeNull()
    expect(lastPickToSave({})).toBeNull()
  })
})

describe("resolvePick", () => {
  it("restores the cookie's pick on a plain '/'", () => {
    expect(resolvePick({}, "5:it")).toEqual({
      sem: 5,
      branch: it5,
      restored: true,
    })
  })

  it("does not restore with ?change=1", () => {
    expect(resolvePick({ change: "1" }, "5:it")).toEqual({
      sem: null,
      branch: null,
      restored: false,
    })
    expect(resolvePick({ sem: "5", change: "1" }, "5:it")).toEqual({
      sem: 5,
      branch: null,
      restored: false,
    })
  })

  it("lets the URL win over the cookie", () => {
    expect(resolvePick({ sem: "3" }, "5:it")).toEqual({
      sem: 3,
      branch: null,
      restored: false,
    })
    expect(resolvePick({ sem: "6", branch: "cce" }, "5:it").branch?.slug).toBe(
      "cce"
    )
  })

  it("shows the semester step when there's no valid cookie", () => {
    for (const cookie of [undefined, "", "garbage", "5:xyz"]) {
      expect(resolvePick({}, cookie)).toEqual({
        sem: null,
        branch: null,
        restored: false,
      })
    }
  })
})

describe("pickerHref", () => {
  it("builds each step's URL", () => {
    expect(pickerHref()).toBe("/")
    expect(pickerHref(5)).toBe("/?sem=5")
    expect(pickerHref(5, it5)).toBe("/?sem=5&branch=it")
    expect(pickerHref(null, null, { change: true })).toBe("/?change=1")
    expect(pickerHref(5, null, { change: true })).toBe("/?sem=5&change=1")
  })

  it("round-trips through parsePickerParams", () => {
    const query = new URLSearchParams(pickerHref(5, it5).slice(2))
    expect(parsePickerParams(Object.fromEntries(query))).toEqual({
      sem: 5,
      branch: it5,
    })
  })
})

describe("branchRows", () => {
  it("semesters 1–2 are a stream × cycle grid", () => {
    const rows = branchRows(1)
    expect(rows.map((r) => r.label)).toEqual(["CS", "Non-CS"])
    expect(
      rows.map((r) =>
        r.branches.map((b) => `${b.branch.slug}=${b.buttonLabel}`)
      )
    ).toEqual([
      ["cs-phy=Physics cycle", "cs-chm=Chemistry cycle"],
      ["noncs-phy=Physics cycle", "noncs-chm=Chemistry cycle"],
    ])
  })

  it("other semesters are one list of branches", () => {
    const rows = branchRows(5)
    expect(rows).toHaveLength(1)
    expect(rows[0].label).toBeNull()
    expect(rows[0].branches.map((b) => b.branch.slug)).toContain("it")
  })
})
