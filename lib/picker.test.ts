// Tests for lib/picker.ts (uses the real data/subjects.json).
// Run with `npm test`.
import { describe, expect, it } from "vitest"

import {
  firstYearHref,
  lastPickToSave,
  parsePickerParams,
  parseSavedPick,
  pickerHref,
  pickerSemesters,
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
      cycle: null,
    })
  })

  it("reads a semester alone", () => {
    expect(parsePickerParams({ sem: "3" })).toEqual({
      sem: 3,
      branch: null,
      cycle: null,
    })
  })

  it("ignores semesters that aren't exactly 1–8", () => {
    for (const sem of ["0", "9", "5.0", " 5", "05", "abc", "", "-1"]) {
      expect(parsePickerParams({ sem, branch: "it" })).toEqual({
        sem: null,
        branch: null,
        cycle: null,
      })
    }
  })

  it("ignores repeated parameters", () => {
    expect(parsePickerParams({ sem: ["5", "6"] }).sem).toBeNull()
    expect(parsePickerParams({ sem: "5", branch: ["it", "cce"] })).toEqual({
      sem: 5,
      branch: null,
      cycle: null,
    })
  })

  it("keeps the semester when the branch is invalid", () => {
    expect(parsePickerParams({ sem: "5", branch: "xyz" })).toEqual({
      sem: 5,
      branch: null,
      cycle: null,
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
      cycle: null,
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
      cycle: null,
    })
  })

  it("does not restore with ?change=1", () => {
    expect(resolvePick({ change: "1" }, "5:it")).toEqual({
      sem: null,
      branch: null,
      restored: false,
      cycle: null,
    })
    expect(resolvePick({ sem: "5", change: "1" }, "5:it")).toEqual({
      sem: 5,
      branch: null,
      restored: false,
      cycle: null,
    })
  })

  it("lets the URL win over the cookie", () => {
    expect(resolvePick({ sem: "3" }, "5:it")).toEqual({
      sem: 3,
      branch: null,
      restored: false,
      cycle: null,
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
        cycle: null,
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
      cycle: null,
    })
  })
})

describe("semesters 1–2: cycle then stream", () => {
  const csPhy = findBranch(1, "cs-phy")!

  it("reads ?cycle= in semesters 1–2 only", () => {
    expect(parsePickerParams({ sem: "1", cycle: "phy" })).toEqual({
      sem: 1,
      branch: null,
      cycle: "phy",
    })
    expect(parsePickerParams({ sem: "2", cycle: "chm" }).cycle).toBe("chm")
    expect(parsePickerParams({ sem: "5", cycle: "phy" }).cycle).toBeNull()
  })

  it("ignores an invalid or repeated cycle", () => {
    for (const cycle of ["bio", "PHY", "", ["phy", "chm"]]) {
      expect(parsePickerParams({ sem: "1", cycle }).cycle).toBeNull()
    }
  })

  it("takes the cycle from the branch, which wins over ?cycle=", () => {
    expect(parsePickerParams({ sem: "1", branch: "cs-phy" })).toEqual({
      sem: 1,
      branch: csPhy,
      cycle: "phy",
    })
    expect(
      parsePickerParams({ sem: "1", branch: "cs-phy", cycle: "chm" }).cycle
    ).toBe("phy")
  })

  it("restores the cycle with a saved first-year pick", () => {
    expect(resolvePick({}, "1:noncs-chm")).toMatchObject({
      sem: 1,
      cycle: "chm",
      restored: true,
    })
  })

  it("cycle and stream buttons lead to the right URLs", () => {
    // Only a cycle so far.
    expect(firstYearHref(1, "phy", null)).toBe("/?sem=1&cycle=phy")
    // Both: the full pick, which the cookie and old links use.
    expect(firstYearHref(1, "phy", "cs")).toBe("/?sem=1&branch=cs-phy")
    expect(firstYearHref(2, "chm", "noncs")).toBe("/?sem=2&branch=noncs-chm")
  })

  it("a cycle alone doesn't set the cookie", () => {
    expect(lastPickToSave({ sem: "1", cycle: "phy" })).toBeNull()
    expect(lastPickToSave({ sem: "1", branch: "cs-phy" })).toBe("1:cs-phy")
  })

  it("pickerHref keeps ?cycle= only without a branch", () => {
    expect(pickerHref(1, null, { cycle: "chm" })).toBe("/?sem=1&cycle=chm")
    expect(pickerHref(1, csPhy, { cycle: "chm" })).toBe("/?sem=1&branch=cs-phy")
  })
})

describe("pickerSemesters", () => {
  it("offers only the open semesters", () => {
    expect(pickerSemesters([1, 2, 3, 4], (sem) => sem % 2 === 1)).toEqual([
      1, 3,
    ])
  })

  it("offers every semester when none is open", () => {
    expect(pickerSemesters([1, 2], () => false)).toEqual([1, 2])
  })
})
