// Tests for lib/electives.ts. Most use the real data (through
// lib/subjects.ts); a few use small made-up lists to check one rule.
// Run with `npm test`.
import { describe, expect, it } from "vitest"

import subjectsData from "@/data/subjects.json"
import {
  type Fixes,
  type Programme,
  classifySlot,
  mergeSubjects,
  tidyGroupName,
  tidySlotName,
} from "@/lib/electives"
import { slugify } from "@/lib/slug"
import {
  findBranch,
  getBranches,
  getCoreSubjects,
  getSubjects,
  isRemovedSubject,
  SEMESTERS,
} from "@/lib/subjects"

const data: Record<string, Record<string, number>> = subjectsData

// Every semester + branch, with its merged subjects.
const allPages = SEMESTERS.flatMap((sem) =>
  getBranches(sem).map((branch) => ({
    sem,
    branch,
    subjects: getSubjects(sem, branch),
  }))
)

function page(sem: number, branchSlug: string) {
  const branch = findBranch(sem, branchSlug)
  if (!branch) throw new Error(`no branch ${sem}/${branchSlug}`)
  return getSubjects(sem, branch)
}

function slugs(sem: number, branchSlug: string) {
  return page(sem, branchSlug).map((s) => s.slug)
}

const noFixes: Fixes = {
  names: [],
  extra_slots: [],
  minor_headings: {},
  remove_courses: [],
}

describe("flexible-core slots are replaced by their options", () => {
  it("sem 5 IT: one page per Flexible Core 1 option", () => {
    const options = page(5, "it").filter((s) => s.group)
    // Data Structures for Databases (ICT 3124) isn't running this session,
    // so it's removed in fixes.json.
    expect(options.map((s) => s.slug)).toEqual([
      "software-project-management",
      "web-technologies",
    ])
    expect(options[0].code).toBe("ICT 3125")
    expect(options[0].group?.title).toBe("Flexible Core 1: pick yours")
    expect(options[0].group?.collapsed).toBe(false)
    expect(slugs(5, "it")).not.toContain("flexible-core-1-a1-b1-c1-d1")
  })

  it("no replaced branch has a 'Flexible Core' subject left", () => {
    for (const { sem, branch, subjects } of allPages) {
      if (["CS", "AIML"].includes(branch.code)) continue
      for (const s of subjects) {
        expect(s.name, `${sem}-${branch.code}`).not.toMatch(/flexible core/i)
      }
    }
  })

  it("picks the slot from the (A2)/(A3) labels", () => {
    // Mech sem 6 has Flexible Core 2 and Flexible Core 3.
    const mech = page(6, "mech")
    const fc3 = mech.filter((s) => s.group?.title.startsWith("Flexible Core 3"))
    expect(fc3.map((s) => s.code)).toEqual([
      "MIE 3224",
      "MIE 3225",
      "MIE 3226",
      "MIE 3231",
    ])
  })

  it("falls back to the course code when there is no label", () => {
    // ECE's group D lists ELE 3127 (31xx → sem 5) and ELE 3225 (32xx → sem 6).
    expect(page(5, "ece").map((s) => s.code)).toContain("ELE 3127")
    expect(page(6, "ece").map((s) => s.code)).toContain("ELE 3225")
    expect(page(5, "ece").map((s) => s.code)).not.toContain("ELE 3225")
  })

  it("MechX's combined-name entries count as flexible-core slots", () => {
    expect(slugs(5, "mechx")).toContain("manufacturing-technology")
    expect(slugs(5, "mechx")).not.toContain(
      "manufacturing-technology-foundations-of-ev-and-hybrid-vehicles"
    )
    expect(slugs(6, "mechx")).toContain("automobile-engineering")
  })
})

describe("credits", () => {
  it("options take the credits of the slot they replace", () => {
    const credits = (sem: number, b: string, slug: string) =>
      page(sem, b).find((s) => s.slug === slug)?.credits
    expect(credits(6, "mech", "mechanical-vibrations")).toBe(4) // FC 3
    expect(credits(6, "mech", "fatigue-and-fracture")).toBe(3) // FC 2
    expect(
      credits(
        6,
        "chem",
        "artificial-intelligence-and-machine-learning-in-chemical-engineering"
      )
    ).toBe(4)
    expect(credits(6, "civil", "advanced-mechanics-of-structures")).toBe(4)
  })
})

describe("program-elective / minor slots", () => {
  it("are replaced by one list, each course once per semester", () => {
    const aero6 = page(6, "aero")
    expect(aero6.some((s) => /program elective/i.test(s.name))).toBe(false)
    const codes = aero6.filter((s) => s.code).map((s) => s.code)
    expect(new Set(codes).size).toBe(codes.length)
    expect(aero6.find((s) => s.slug === "applied-aerodynamics")?.group).toEqual(
      expect.objectContaining({
        title: "Aerodynamics minor: pick yours",
        collapsed: true,
      })
    )
  })

  it("the same list appears in sem 6 and sem 7 (and MechX sem 8)", () => {
    const electiveSlugs = (sem: number, b: string) =>
      page(sem, b)
        .filter((s) => s.group?.collapsed)
        .map((s) => s.slug)
    expect(electiveSlugs(6, "aero").length).toBeGreaterThan(30)
    expect(electiveSlugs(7, "aero")).toEqual(electiveSlugs(6, "aero"))
    expect(electiveSlugs(8, "mechx")).toEqual(electiveSlugs(6, "mechx"))
  })
})

describe("slots without data keep their placeholder", () => {
  it("CS and AIML (no option lists for the 2024 batch)", () => {
    expect(slugs(6, "cs")).toContain("program-elective-1-minor-specialization")
    expect(slugs(7, "aiml")).toContain("program-elective-v")
  })

  it("IT and CCE program electives (only flexible cores are known)", () => {
    expect(slugs(6, "it")).toContain("program-elective-i-minor-specialization")
    expect(slugs(7, "cce")).toContain("program-elective-vii")
  })

  it("a flexible-core slot with no matching options is kept", () => {
    const result = mergeSubjects(
      5,
      "X",
      { "Flexible Core 1": 3 },
      { code: "X", option_lists: [] },
      noFixes
    )
    expect(result.subjects.map((s) => s.slug)).toEqual(["flexible-core-1"])
    expect(result.removedSlugs).toEqual([])
  })
})

describe("core subjects are unchanged", () => {
  it("every non-slot subject keeps its name, slug and credits", () => {
    for (const { sem, branch, subjects } of allPages) {
      const key = `${sem}-${branch.code}`
      for (const [rawName, credits] of Object.entries(data[key])) {
        const name = rawName.trim()
        if (classifySlot(name, sem) !== null) continue
        if (isRemovedSubject(sem, branch, slugify(name))) continue // MechX
        // (Core subjects may also carry a course code from
        // data/course-codes.json, hence objectContaining.)
        expect(subjects, key).toContainEqual(
          expect.objectContaining({ name, slug: slugify(name), credits })
        )
      }
    }
  })

  it("Mini Project and Honours entries are unchanged", () => {
    let checked = 0
    for (const { sem, branch, subjects } of allPages) {
      for (const [rawName, credits] of Object.entries(
        data[`${sem}-${branch.code}`]
      )) {
        const name = rawName.trim()
        if (!/mini project|honou?rs/i.test(name)) continue
        expect(subjects).toContainEqual(
          expect.objectContaining({ name, slug: slugify(name), credits })
        )
        checked++
      }
    }
    expect(checked).toBeGreaterThan(50)
  })

  it("semesters 3 and 4 are exactly subjects.json (no slots there yet)", () => {
    for (const { sem, branch, subjects } of allPages) {
      if (sem > 4) continue
      const expected = Object.entries(data[`${sem}-${branch.code}`]).map(
        ([name, credits]) => ({
          name: name.trim(),
          slug: slugify(name),
          credits,
        })
      )
      expect(subjects).toEqual(expected)
    }
  })
})

describe("slugs", () => {
  it("every subject in a semester + branch has a unique slug", () => {
    for (const { sem, branch, subjects } of allPages) {
      const all = subjects.map((s) => s.slug)
      expect(new Set(all).size, `${sem}-${branch.code}`).toBe(all.length)
    }
  })

  it("an option never takes a core subject's slug", () => {
    const result = mergeSubjects(
      5,
      "X",
      { "Web Technologies": 4, "Flexible Core 1": 3 },
      {
        code: "X",
        option_lists: [
          {
            group: "FLEXIBLE CORE 1",
            kind: "flexible_core",
            courses: [{ code: "ICT 3131", name: "Web Technologies (C1)" }],
          },
        ],
      },
      noFixes
    )
    expect(result.subjects.map((s) => s.slug)).toEqual([
      "web-technologies",
      "web-technologies-ict-3131",
    ])
  })

  it("core pages are a subset; options are not prerendered", () => {
    const branch = findBranch(5, "it")!
    const core = getCoreSubjects(5, branch).map((s) => s.slug)
    expect(core).not.toContain("web-technologies")
    expect(core).toContain("software-engineering")
  })
})

describe("open electives", () => {
  it("no subject containing 'Open Elective' remains anywhere", () => {
    for (const { subjects } of allPages) {
      for (const s of subjects) expect(s.name).not.toMatch(/open elective/i)
    }
  })

  it("plain open electives are removed; '/ Minor Specialization' ones become elective slots", () => {
    const programme: Programme = {
      code: "X",
      option_lists: [
        {
          group: "I. ROBOTICS",
          kind: "minor_specialization",
          courses: [{ code: "MTE 4401", name: "Robot Dynamics" }],
        },
        {
          group: "OPEN ELECTIVES",
          kind: "open_elective_offered_by_this_department",
          courses: [{ code: "MTE 4301", name: "Intro to Robots" }],
        },
      ],
    }
    const result = mergeSubjects(
      7,
      "X",
      {
        "Open Elective-1 Creativity, Problem Solving and Innovation": 3,
        "Open Elective - III / Minor Specialization": 3,
        "Mini Project (Minor Specialization)": 8,
      },
      programme,
      noFixes
    )
    expect(result.subjects.map((s) => s.name)).toEqual([
      "Robot Dynamics",
      "Mini Project (Minor Specialization)",
    ])
    expect(result.removedSlugs).toEqual([
      "open-elective-1-creativity-problem-solving-and-innovation",
      "open-elective-iii-minor-specialization",
    ])
  })
})

describe("fixes and notes", () => {
  it("leaves out courses listed in remove_courses", () => {
    expect(slugs(5, "it")).not.toContain(
      "theoretical-foundations-of-computer-science"
    )
    expect(slugs(6, "it")).not.toContain("compiler-construction")
    expect(
      page(6, "it")
        .filter((s) => s.group)
        .map((s) => s.code)
    ).toEqual(["ICT 3222", "ICT 3223", "ICT 3230"])
  })

  it("spells each minor heading one way everywhere", () => {
    const headings = allPages.flatMap(({ subjects }) =>
      subjects.flatMap((s) => (s.group ? [s.group.title] : []))
    )
    expect(headings).toContain(
      "Multimodal Intelligent Systems minor: pick yours"
    )
    expect(headings).toContain("Fintech minor: pick yours")
    expect(headings).not.toContain(
      "Multimodal Intelligent System minor: pick yours"
    )
    expect(
      headings.some((h) => /fin ?tech/i.test(h) && !h.startsWith("Fintech "))
    ).toBe(false)
  })

  it("uses the full names from fixes.json", () => {
    expect(page(6, "chem").map((s) => s.name)).toContain(
      "Computer-Aided Simulations in Chemical Process Plants"
    )
    expect(slugs(6, "cce")).toContain("cloud-computing")
  })

  it("marks IT and CCE options unofficial (from student posts), not others", () => {
    expect(
      page(5, "it")
        .filter((s) => s.group)
        .every((s) => s.unofficial)
    ).toBe(true)
    expect(
      page(6, "cce").find((s) => s.slug === "cloud-computing")?.unofficial
    ).toBe(true)
    expect(page(6, "mech").some((s) => s.unofficial)).toBe(false)
  })

  it("old placeholder URLs are marked for redirect", () => {
    const it5 = findBranch(5, "it")!
    expect(isRemovedSubject(5, it5, "flexible-core-1-a1-b1-c1-d1")).toBe(true)
    expect(isRemovedSubject(5, it5, "software-engineering")).toBe(false)
  })
})

describe("classifySlot", () => {
  it("reads slot numbers in all the spellings used", () => {
    expect(classifySlot("Flexible Core - 1 (A1/B1/C1/D1)", 5)).toEqual({
      kind: "flexible_core",
      number: 1,
    })
    expect(classifySlot("Flexible Core-II (A2/B2/C2)", 6)).toEqual({
      kind: "flexible_core",
      number: 2,
    })
    expect(classifySlot("Flexible Core III", 6)).toEqual({
      kind: "flexible_core",
      number: 3,
    })
    expect(classifySlot("Flexible Core 1 (A1/B1)", 6)).toEqual({
      kind: "flexible_core",
      number: 1,
    })
    expect(classifySlot("Flexible Core", 6)).toEqual({
      kind: "flexible_core",
      number: 2,
    })
  })

  it("knows elective slots and leaves real subjects alone", () => {
    expect(classifySlot("PE – 1 / Minor Specialization", 6)).toEqual({
      kind: "elective",
    })
    expect(classifySlot("Program Elective-3", 7)).toEqual({ kind: "elective" })
    expect(classifySlot("Mini Project (Minor Specialization)", 7)).toBeNull()
    expect(
      classifySlot("B Tech – Honors Theory – 1 (V semester)", 8)
    ).toBeNull()
    expect(classifySlot("Operating Systems", 4)).toBeNull()
  })
})

describe("tidyGroupName", () => {
  it("turns handbook group names into short headings", () => {
    expect(tidyGroupName("I. AERODYNAMICS")).toBe("Aerodynamics")
    expect(tidyGroupName("I I. CONTROL SYSTEMS")).toBe("Control Systems")
    expect(tidyGroupName("IV NETWORK ANALYTICS")).toBe("Network Analytics")
    expect(tidyGroupName("III. EV TECHNOLOGY")).toBe("EV Technology")
    expect(tidyGroupName("I. INDUSTRIAL INTERNET OF THINGS")).toBe(
      "Industrial Internet of Things"
    )
    expect(tidyGroupName("STREAM: FINTECH (HUM)")).toBe("Fintech")
    expect(tidyGroupName("II. Industrial IoT Systems")).toBe(
      "Industrial IoT Systems"
    )
  })
})

describe("tidySlotName", () => {
  it("drops labels and the minor suffix", () => {
    expect(tidySlotName("Program Elective - III / Minor Specialization")).toBe(
      "Program Elective III"
    )
    expect(tidySlotName("Flexible Core - 1 (A1/B1/C1/D1)")).toBe(
      "Flexible Core 1"
    )
  })
})
