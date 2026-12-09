// Tests for lib/subjects.ts. These use the real data/subjects.json.
// Run with `npm test`.
import { describe, expect, it } from "vitest"

import courseCodesData from "@/data/course-codes.json"
import retiredData from "@/data/retired-subjects.json"
import unconfirmedData from "@/data/unconfirmed-credits.json"
import {
  findBranch,
  findSubject,
  getSubjects,
  isRemovedSubject,
  parseSemester,
  slugify,
} from "@/lib/subjects"

describe("parseSemester", () => {
  it("accepts 1 to 8", () => {
    for (let sem = 1; sem <= 8; sem++) {
      expect(parseSemester(String(sem))).toBe(sem)
    }
  })

  it("rejects anything else", () => {
    expect(parseSemester("0")).toBeNull()
    expect(parseSemester("9")).toBeNull()
    expect(parseSemester("2.5")).toBeNull()
    expect(parseSemester("abc")).toBeNull()
    expect(parseSemester("")).toBeNull()
  })

  // Number() ignores spaces and a ".0", so these still mean semester 3.
  // Harmless: the page then shows the same semester.
  it("also reads '3.0' and ' 3' as 3", () => {
    expect(parseSemester("3.0")).toBe(3)
    expect(parseSemester(" 3")).toBe(3)
  })
})

describe("findBranch", () => {
  it("finds a branch by its slug", () => {
    expect(findBranch(1, "cs-phy")).toEqual({
      code: "CS-PHY",
      slug: "cs-phy",
      label: "CS · Physics cycle",
    })
  })

  it("is case-sensitive: slugs are always lowercase", () => {
    expect(findBranch(1, "CS-PHY")).toBeNull()
  })

  it("returns null for an unknown branch", () => {
    expect(findBranch(1, "not-a-branch")).toBeNull()
  })

  it("returns null for a branch from a different semester", () => {
    // CS-PHY only exists in semester 1.
    expect(findBranch(3, "cs-phy")).toBeNull()
  })
})

describe("findSubject", () => {
  const branch = findBranch(1, "cs-phy")!

  it("finds a subject by its slug", () => {
    expect(
      findSubject(1, branch, "programming-for-problem-solving-lab")
    ).toEqual({
      name: "Programming for Problem Solving Lab",
      slug: "programming-for-problem-solving-lab",
      credits: 1,
    })
  })

  it("returns null for an unknown subject", () => {
    expect(findSubject(1, branch, "not-a-subject")).toBeNull()
  })
})

describe("slugify", () => {
  it("lowercases and joins words with dashes", () => {
    expect(slugify("Data Structures")).toBe("data-structures")
  })

  it("spells out '&' as 'and'", () => {
    expect(slugify("Signals & Systems")).toBe("signals-and-systems")
  })

  it("collapses punctuation and trims dashes at the ends", () => {
    expect(slugify("Engineering Mathematics – III")).toBe(
      "engineering-mathematics-iii"
    )
    expect(slugify("  (Elective) ")).toBe("elective")
  })
})

// ---- Sem 5 corrections (official V Sem exam timetable, Dec 2026) ----

// The three lists share "semester-BRANCH" keys plus a "_note" entry.
function entries<T>(json: object): [number, string, T][] {
  return Object.entries(json)
    .filter(([key]) => key !== "_note")
    .map(([key, value]) => {
      const [sem, ...rest] = key.split("-")
      return [Number(sem), rest.join("-"), value as T]
    })
}

function branchOf(sem: number, code: string) {
  const branch = findBranch(sem, code.toLowerCase())
  if (!branch) throw new Error(`no branch ${sem}-${code}`)
  return branch
}

function names(sem: number, code: string) {
  return getSubjects(sem, branchOf(sem, code)).map((s) => s.name)
}

describe("data/course-codes.json", () => {
  it("every name is a real core subject, and gets its code", () => {
    let checked = 0
    for (const [sem, code, codes] of entries<Record<string, string>>(
      courseCodesData
    )) {
      const subjects = getSubjects(sem, branchOf(sem, code))
      for (const [name, courseCode] of Object.entries(codes)) {
        const subject = subjects.find((s) => s.name === name)
        expect(subject, `${sem}-${code} ${name}`).toBeDefined()
        expect(subject?.group).toBeUndefined()
        expect(subject?.code).toBe(courseCode)
        checked++
      }
    }
    expect(checked).toBeGreaterThan(80)
  })

  it("the same course has the same code in every branch", () => {
    const cs = getSubjects(5, branchOf(5, "CS"))
    const it5 = getSubjects(5, branchOf(5, "IT"))
    const code = (list: typeof cs, name: string) =>
      list.find((s) => s.name === name)?.code
    expect(code(cs, "Essentials of Management")).toBe("HUM 3022")
    expect(code(it5, "Essentials of Management")).toBe("HUM 3022")
  })
})

describe("data/retired-subjects.json", () => {
  it("retired subjects have no page and their old links redirect", () => {
    let checked = 0
    for (const [sem, code, slugs] of entries<string[]>(retiredData)) {
      const branch = branchOf(sem, code)
      for (const slug of slugs) {
        expect(findSubject(sem, branch, slug), `${sem}-${code} ${slug}`).toBe(
          null
        )
        expect(isRemovedSubject(sem, branch, slug)).toBe(true)
        checked++
      }
    }
    expect(checked).toBe(18)
  })
})

describe("data/unconfirmed-credits.json", () => {
  it("every name is a real subject, and is flagged", () => {
    for (const [sem, code, list] of entries<string[]>(unconfirmedData)) {
      const subjects = getSubjects(sem, branchOf(sem, code))
      for (const name of list) {
        const subject = subjects.find((s) => s.name === name)
        expect(subject, `${sem}-${code} ${name}`).toBeDefined()
        expect(subject?.creditsUnconfirmed).toBe(true)
      }
    }
  })

  it("confirmed subjects are not flagged", () => {
    const dse = getSubjects(5, branchOf(5, "DSE"))
    const ml = dse.find((s) => s.name === "Fundamentals of Machine Learning")
    expect(ml?.credits).toBe(4)
    expect(ml?.creditsUnconfirmed).toBeUndefined()
  })
})

describe("Sem 5 subject lists match the timetable", () => {
  it("DSE", () => {
    expect(names(5, "DSE")).toEqual([
      "Essentials of Management",
      "Big Data Analytics",
      "Parallel Computer Architecture and Programming",
      "Fundamentals of Machine Learning",
      "Data Privacy and Security",
      "Parallel Computer Architecture and Programming Lab",
      "Machine Learning Lab",
    ])
  })

  it("MNC", () => {
    expect(names(5, "MNC")).toEqual([
      "Multivariate Analysis",
      "Algorithms and Computational Complexity",
      "Engineering Economics & Financial Management",
      "Artificial Intelligence",
      "Fundamentals of Machine Learning",
    ])
  })

  it("FinTech", () => {
    expect(names(5, "CSFT")).toEqual([
      "Software Application Design",
      "Insuretech",
      "Banking Technology",
      "Statistics for Finance",
      "AI in Finance",
      "Software Application Design Lab",
      "Banking Technology Lab",
    ])
  })

  it("flexi cores that aren't running are gone", () => {
    expect(names(5, "IT")).not.toContain("Data Structures for Databases")
    expect(names(5, "EEE")).not.toContain("Distributed Generation Systems")
    expect(names(5, "Mech")).not.toContain("Design for Manufacture & Assembly")
    expect(names(5, "Industrial")).not.toContain("Technology Management")
    expect(names(5, "Auto")).not.toContain("Advanced Engine Technology")
  })

  it("Industrial gains Product Design, Development and Management", () => {
    const option = getSubjects(5, branchOf(5, "Industrial")).find(
      (s) => s.code === "MIE 3133"
    )
    expect(option?.name).toBe("Product Design, Development and Management")
    expect(option?.credits).toBe(3)
  })

  it("CCE's flexi core options have their codes", () => {
    const codes = getSubjects(5, branchOf(5, "CCE"))
      .filter((s) => s.group)
      .map((s) => s.code)
    expect(codes).toEqual(["ICT 3129", "ICT 3130", "ICT 3131"])
  })
})
