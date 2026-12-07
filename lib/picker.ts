// Rules for the home-page picker (semester → branch → subjects).
//
// The URL is the source of truth: /?sem=5&branch=it. The only other input is
// the "last_pick" cookie (e.g. "5:it"), set by proxy.ts, which lets "/"
// show your last semester + branch straight away on a return visit.
// Everything here is a plain function, so it is easy to test.

import { type Branch, findBranch, getBranches } from "@/lib/subjects"

export const LAST_PICK_COOKIE = "last_pick"
export const LAST_PICK_MAX_AGE = 60 * 60 * 24 * 365 // 1 year, in seconds

// What Next.js gives a page as searchParams (and what URLSearchParams turns
// into with Object.fromEntries): a value can be missing or repeated.
export type SearchParams = Record<string, string | string[] | undefined>

export type Pick = {
  sem: number | null
  branch: Branch | null // only ever set together with sem
}

// URLSearchParams → the same shape Next.js gives pages, keeping repeated
// keys as arrays (so proxy.ts and the page agree on ?sem=5&sem=6).
export function toSearchParams(query: URLSearchParams): SearchParams {
  const result: SearchParams = {}
  for (const key of new Set(query.keys())) {
    const values = query.getAll(key)
    result[key] = values.length === 1 ? values[0] : values
  }
  return result
}

// "5" → 5. Only the exact strings "1" to "8": no "5.0", " 5", "05" or
// repeated ?sem=5&sem=6, so each choice has exactly one URL.
function parseSem(value: string | string[] | undefined): number | null {
  if (typeof value !== "string" || !/^[1-8]$/.test(value)) return null
  return Number(value)
}

// Reads ?sem= and ?branch=. Anything invalid is ignored, never an error:
// a bad branch keeps the semester, a branch without a semester is dropped.
export function parsePickerParams(params: SearchParams): Pick {
  const sem = parseSem(params.sem)
  if (sem === null) return { sem: null, branch: null }
  const branchSlug = params.branch
  const branch =
    typeof branchSlug === "string" ? findBranch(sem, branchSlug) : null
  return { sem, branch }
}

// "5:it" → { sem: 5, branch: IT }. Returns null for anything else: a
// missing cookie, a typo, or a branch that no longer exists.
export function parseSavedPick(
  text: string | undefined | null
): { sem: number; branch: Branch } | null {
  if (!text) return null
  const match = text.match(/^([1-8]):([a-z0-9-]+)$/)
  if (!match) return null
  const sem = Number(match[1])
  const branch = findBranch(sem, match[2])
  return branch ? { sem, branch } : null
}

export function savedPickValue(sem: number, branch: Branch): string {
  return `${sem}:${branch.slug}`
}

// The cookie value to save for this URL, or null to leave the cookie alone.
// Only a complete, valid pick (semester and branch) is saved.
export function lastPickToSave(params: SearchParams): string | null {
  const { sem, branch } = parsePickerParams(params)
  return sem !== null && branch !== null ? savedPickValue(sem, branch) : null
}

export type ResolvedPick = Pick & {
  restored: boolean // true when the pick came from the cookie, not the URL
}

// What the home page should show.
// - The URL decides whenever it says anything (sem, branch or change).
// - Only a plain "/" (no query at all) restores the cookie's pick.
// - "?change=1" (from the chips and "Change") never restores, so you can
//   get back to the semester step.
export function resolvePick(
  params: SearchParams,
  cookieValue: string | undefined | null
): ResolvedPick {
  const plainHome = Object.keys(params).length === 0
  if (plainHome) {
    const saved = parseSavedPick(cookieValue)
    if (saved) return { ...saved, restored: true }
  }
  return { ...parsePickerParams(params), restored: false }
}

// URLs for each step. `change` stops "/" from restoring the saved pick.
export function pickerHref(
  sem: number | null = null,
  branch: Branch | null = null,
  { change = false }: { change?: boolean } = {}
): string {
  const query = new URLSearchParams()
  if (sem !== null) query.set("sem", String(sem))
  if (sem !== null && branch !== null) query.set("branch", branch.slug)
  if (change) query.set("change", "1")
  const text = query.toString()
  return text ? `/?${text}` : "/"
}

export type BranchRow = {
  label: string | null // "CS" / "Non-CS" in sem 1–2, null otherwise
  branches: { branch: Branch; buttonLabel: string }[]
}

// Semesters 1–2 are a 2×2 grid: stream (CS / Non-CS) × cycle (Physics /
// Chemistry). Other semesters are one list of branches.
export function branchRows(sem: number): BranchRow[] {
  const branches = getBranches(sem)
  if (sem > 2) {
    return [
      {
        label: null,
        branches: branches.map((b) => ({ branch: b, buttonLabel: b.label })),
      },
    ]
  }
  const streams = [
    { label: "CS", prefix: "cs-" },
    { label: "Non-CS", prefix: "noncs-" },
  ]
  return streams.map(({ label, prefix }) => ({
    label,
    branches: ["phy", "chm"].flatMap((cycle) => {
      const branch = branches.find((b) => b.slug === `${prefix}${cycle}`)
      if (!branch) return []
      const buttonLabel = cycle === "phy" ? "Physics cycle" : "Chemistry cycle"
      return [{ branch, buttonLabel }]
    }),
  }))
}
