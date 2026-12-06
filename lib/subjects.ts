// Everything the app knows about semesters, branches and subjects comes from
// data/subjects.json. Pages should use these helpers instead of reading the
// JSON directly, so URL rules (slugs, casing) live in one place.

import subjectsData from "@/data/subjects.json"

// Shape of the JSON: { "3-CS": { "Data Structures": 4, ... }, ... }
const data: Record<string, Record<string, number>> = subjectsData

export const SEMESTERS = [1, 2, 3, 4, 5, 6, 7, 8]

export type Branch = {
  code: string // as written in the JSON, e.g. "CS-PHY" or "AIML"
  slug: string // used in the URL, e.g. "cs-phy" or "aiml"
  label: string // shown to students, e.g. "CS · Physics cycle"
}

export type Subject = {
  name: string // e.g. "Signals & Systems"
  slug: string // e.g. "signals-and-systems"
  credits: number
}

// Turns a subject name into a readable URL piece:
// "Engineering Mathematics – III" → "engineering-mathematics-iii"
export function slugify(text: string): string {
  return text
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, "-") // anything that isn't a letter/number → "-"
    .replace(/^-+|-+$/g, "") // trim dashes at the start and end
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

export function getSubjects(sem: number, branch: Branch): Subject[] {
  const subjects = data[`${sem}-${branch.code}`] ?? {}
  return Object.entries(subjects).map(([name, credits]) => ({
    name: name.trim(),
    slug: slugify(name),
    credits,
  }))
}

export function findSubject(
  sem: number,
  branch: Branch,
  subjectSlug: string
): Subject | null {
  return getSubjects(sem, branch).find((s) => s.slug === subjectSlug) ?? null
}
