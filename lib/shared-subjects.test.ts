import { describe, expect, it } from "vitest"

import { allSharedSubjects, poolBranches, poolKey } from "@/lib/shared-subjects"
import { findBranch, findSubject } from "@/lib/subjects"

describe("poolBranches", () => {
  it("gives every branch in a pool the same list", () => {
    const fromIt = poolBranches(5, "it", "essentials-of-management")
    const fromCs = poolBranches(5, "cs", "essentials-of-management")
    expect(fromIt).toEqual(["aiml", "cce", "cs", "it"])
    expect(fromCs).toEqual(fromIt)
  })

  it("leaves out a branch that isn't in the pool", () => {
    expect(poolBranches(5, "eee", "essentials-of-management")).toEqual(["eee"])
  })

  it("leaves other subjects unpooled", () => {
    expect(poolBranches(5, "it", "information-security")).toEqual(["it"])
  })
})

describe("data/shared-subjects.json", () => {
  it("lists each subject only once per semester", () => {
    const keys = allSharedSubjects().map((s) => `${s.semester}:${s.subject}`)
    expect(new Set(keys).size).toBe(keys.length)
  })

  it("never puts a branch in two pools for the same subject", () => {
    // (Guaranteed by the check above, but spelled out: a branch can only
    // be in one pool per subject.)
    for (const s of allSharedSubjects()) {
      expect(new Set(s.branches).size).toBe(s.branches.length)
    }
  })
})

describe("poolKey", () => {
  it("joins the branches", () => {
    expect(poolKey(["aiml", "cs"])).toBe("aiml+cs")
    expect(poolKey(["it"])).toBe("it")
  })
})

describe("data/shared-subjects.json", () => {
  it("only names subjects that every listed branch really has", () => {
    for (const shared of allSharedSubjects()) {
      for (const slug of shared.branches) {
        const branch = findBranch(shared.semester, slug)
        expect(branch, `${slug} in sem ${shared.semester}`).not.toBeNull()
        expect(
          findSubject(shared.semester, branch!, shared.subject),
          `${shared.subject} for ${slug}`
        ).not.toBeNull()
      }
    }
  })
})
