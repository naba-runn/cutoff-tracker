// Everything the app knows about semesters, branches and subjects comes from
// data/subjects.json (core subjects) plus data/electives/ (the real options
// behind slots like "Flexible Core - 1"; merged in by lib/electives.ts).
// Pages should use these helpers instead of reading the JSON directly, so
// URL rules (slugs, casing) live in one place.

import electives2024Batch from "@/data/electives/2024-batch.json"
import courseCodesData from "@/data/course-codes.json"
import electives2025to26 from "@/data/electives/2025-26.json"
import fixesData from "@/data/electives/fixes.json"
import retiredData from "@/data/retired-subjects.json"
import subjectsData from "@/data/subjects.json"
import unconfirmedData from "@/data/unconfirmed-credits.json"
import {
  type ElectiveSlot,
  type Fixes,
  type MergeResult,
  type MergedSubject,
  type Programme,
  type SubjectGroup,
  mergeSubjects,
} from "@/lib/electives"
import { slugify } from "@/lib/slug"

export { slugify }
export type { ElectiveSlot, SubjectGroup }

// Shape of the JSON: { "3-CS": { "Data Structures": 4, ... }, ... }
const data: Record<string, Record<string, number>> = subjectsData

// The three small lists below share the same "semester-BRANCH" keys. Each
// file also has a "_note" entry explaining it, which is skipped here.
// Course codes of core subjects: { "5-CS": { "Machine Learning": "CSE 3148" } }
const courseCodes = courseCodesData as unknown as Record<
  string,
  Record<string, string>
>
// Subjects taken off the site (not running): { "5-MNC": ["software-engineering"] }
// Their rows stay in the database; old links redirect to the branch page.
const retired = retiredData as unknown as Record<string, string[]>
// Subjects whose credits are a guess for now: { "5-DSE": ["Big Data Analytics"] }
const unconfirmed = unconfirmedData as unknown as Record<string, string[]>

export const SEMESTERS = [1, 2, 3, 4, 5, 6, 7, 8]

export type Branch = {
  code: string // as written in the JSON, e.g. "CS-PHY" or "AIML"
  slug: string // used in the URL, e.g. "cs-phy" or "aiml"
  label: string // shown to students, e.g. "CS · Physics cycle"
}

// name, slug, credits; options also have code, group and unofficial.
// Core subjects get a code from data/course-codes.json when it lists one.
// e.g. { name: "Signals & Systems", slug: "signals-and-systems", credits: 4 }
export type Subject = MergedSubject

// Which option lists apply: semesters 3–4 are the 2025 batch (2025-26
// handbook), semesters 5–8 the 2024 batch.
const programmes2024Batch = electives2024Batch.programmes as Programme[]
const programmes2025to26 = electives2025to26.programmes as Programme[]
const fixes: Fixes = fixesData

function programmeFor(sem: number, code: string): Programme | undefined {
  const list = sem <= 4 ? programmes2025to26 : programmes2024Batch
  return list.find((p) => p.code === code)
}

// Semesters 1 and 2 are split into physics/chemistry cycles rather than
// branches, so give those codes friendlier names.
function branchLabel(code: string): string {
  const cycles: Record<string, string> = {
    "CS-PHY": "CS · Physics cycle",
    "CS-CHM": "CS · Chemistry cycle",
    "NONCS-PHY": "Non-CS · Physics cycle",
    "NONCS-CHM": "Non-CS · Chemistry cycle",
  }
  return cycles[code] ?? code
}

// Reads a semester from the URL. Returns null for anything that isn't 1–8.
export function parseSemester(value: string): number | null {
  const sem = Number(value)
  return SEMESTERS.includes(sem) ? sem : null
}

export function getBranches(sem: number): Branch[] {
  const prefix = `${sem}-`
  return Object.keys(data)
    .filter((key) => key.startsWith(prefix))
    .map((key) => {
      const code = key.slice(prefix.length)
      return { code, slug: code.toLowerCase(), label: branchLabel(code) }
    })
    .sort((a, b) => a.label.localeCompare(b.label))
}

export function findBranch(sem: number, branchSlug: string): Branch | null {
  return getBranches(sem).find((b) => b.slug === branchSlug) ?? null
}

// Merging is cheap, but pages ask for the same list many times, so keep
// each result once it has been worked out.
const merged = new Map<string, MergeResult>()

function mergedFor(sem: number, branch: Branch): MergeResult {
  const key = `${sem}-${branch.code}`
  let result = merged.get(key)
  if (!result) {
    result = mergeSubjects(
      sem,
      branch.code,
      data[key] ?? {},
      programmeFor(sem, branch.code),
      fixes
    )
    for (const subject of result.subjects) {
      // Options already carry a code from their option list.
      if (subject.group === undefined) {
        const code = courseCodes[key]?.[subject.name]
        if (code) subject.code = code
      }
      if (unconfirmed[key]?.includes(subject.name)) {
        subject.creditsUnconfirmed = true
      }
    }
    result.removedSlugs.push(...(retired[key] ?? []))
    merged.set(key, result)
  }
  return result
}

export function getSubjects(sem: number, branch: Branch): Subject[] {
  return mergedFor(sem, branch).subjects
}

// The elective slots (e.g. "Flexible Core 1") and what can fill each.
export function getSlots(sem: number, branch: Branch): ElectiveSlot[] {
  return mergedFor(sem, branch).slots
}

// Core subjects only (no elective options): these pages are built ahead of
// time; option pages are rendered on their first visit.
export function getCoreSubjects(sem: number, branch: Branch): Subject[] {
  return getSubjects(sem, branch).filter((s) => s.group === undefined)
}

// True for the old URL of a slot that has been replaced by its options, of
// an open elective (not tracked), or of a subject that isn't running any
// more (data/retired-subjects.json). Those URLs redirect to the branch page.
export function isRemovedSubject(
  sem: number,
  branch: Branch,
  subjectSlug: string
): boolean {
  return mergedFor(sem, branch).removedSlugs.includes(subjectSlug)
}

export function findSubject(
  sem: number,
  branch: Branch,
  subjectSlug: string
): Subject | null {
  return getSubjects(sem, branch).find((s) => s.slug === subjectSlug) ?? null
}
