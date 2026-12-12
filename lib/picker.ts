// Rules for the home-page picker (semester → branch → subjects).
//
// The URL is the source of truth: /?sem=5&branch=it. Semesters 1–2 pick a
// cycle, then a stream: /?sem=1&cycle=phy, then /?sem=1&branch=cs-phy (the
// branch codes there are stream + cycle). The only other input is
// the "last_pick" cookie (e.g. "5:it"), set by proxy.ts, which lets "/"
// show your last semester + branch straight away on a return visit.
// Everything here is a plain function, so it is easy to test.

import { type Branch, findBranch } from "@/lib/subjects"

export const LAST_PICK_COOKIE = "last_pick"
export const LAST_PICK_MAX_AGE = 60 * 60 * 24 * 365 // 1 year, in seconds

// What Next.js gives a page as searchParams (and what URLSearchParams turns
// into with Object.fromEntries): a value can be missing or repeated.
export type SearchParams = Record<string, string | string[] | undefined>

// Semesters 1–2 only: Physics or Chemistry cycle, CS or Non-CS stream.
export type Cycle = "phy" | "chm"
export type Stream = "cs" | "noncs"
export const CYCLES: { value: Cycle; label: string }[] = [
  { value: "phy", label: "Physics cycle" },
  { value: "chm", label: "Chemistry cycle" },
]
export const STREAMS: { value: Stream; label: string }[] = [
  { value: "cs", label: "CS stream" },
  { value: "noncs", label: "Non-CS stream" },
]

export type Pick = {
  sem: number | null
  branch: Branch | null // only ever set together with sem
  // Semesters 1–2: the chosen cycle, from ?cycle= or from the branch
  // ("cs-phy" → "phy"). Always null in other semesters.
  cycle: Cycle | null
}

// Semesters 1 and 2 are split by cycle and stream instead of branch.
export function isFirstYear(sem: number): boolean {
  return sem <= 2
}

// "cs-phy" → { stream: "cs", cycle: "phy" }; null for other branches.
export function splitFirstYearBranch(
  branch: Branch
): { stream: Stream; cycle: Cycle } | null {
  const match = branch.slug.match(/^(cs|noncs)-(phy|chm)$/)
  return match ? { stream: match[1] as Stream, cycle: match[2] as Cycle } : null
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

// Reads ?sem=, ?branch= and (semesters 1–2) ?cycle=. Anything invalid is
// ignored, never an error: a bad branch keeps the semester, a branch without
// a semester is dropped, and a valid branch wins over ?cycle=.
export function parsePickerParams(params: SearchParams): Pick {
  const sem = parseSem(params.sem)
  if (sem === null) return { sem: null, branch: null, cycle: null }
  const branchSlug = params.branch
  const branch =
    typeof branchSlug === "string" ? findBranch(sem, branchSlug) : null
  return { sem, branch, cycle: cycleFor(sem, branch, params.cycle) }
}

function cycleFor(
  sem: number,
  branch: Branch | null,
  cycleParam: string | string[] | undefined
): Cycle | null {
  if (!isFirstYear(sem)) return null
  if (branch) return splitFirstYearBranch(branch)?.cycle ?? null
  return cycleParam === "phy" || cycleParam === "chm" ? cycleParam : null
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
// - "?change=1" (from "Change") never restores, so you can get back to an
//   empty picker.
export function resolvePick(
  params: SearchParams,
  cookieValue: string | undefined | null
): ResolvedPick {
  const plainHome = Object.keys(params).length === 0
  if (plainHome) {
    const saved = parseSavedPick(cookieValue)
    if (saved) {
      return {
        ...saved,
        cycle: cycleFor(saved.sem, saved.branch, undefined),
        restored: true,
      }
    }
  }
  return { ...parsePickerParams(params), restored: false }
}

// URLs for each step. `change` stops "/" from restoring the saved pick;
// `cycle` is for semesters 1–2 before a stream is chosen.
export function pickerHref(
  sem: number | null = null,
  branch: Branch | null = null,
  {
    change = false,
    cycle = null,
  }: { change?: boolean; cycle?: Cycle | null } = {}
): string {
  const query = new URLSearchParams()
  if (sem !== null) query.set("sem", String(sem))
  if (sem !== null && branch !== null) query.set("branch", branch.slug)
  if (sem !== null && branch === null && cycle !== null) {
    query.set("cycle", cycle)
  }
  if (change) query.set("change", "1")
  const text = query.toString()
  return text ? `/?${text}` : "/"
}

// Semesters 1–2: where a cycle or stream button leads. With both chosen it
// is the full pick (?branch=cs-phy); with only a cycle, ?cycle=phy.
export function firstYearHref(
  sem: number,
  cycle: Cycle,
  stream: Stream | null
): string {
  const branch = stream ? findBranch(sem, `${stream}-${cycle}`) : null
  return branch ? pickerHref(sem, branch) : pickerHref(sem, null, { cycle })
}

// The semesters worth offering on the home page: those taking marks or
// grades right now (lib/site-config.ts), so closed ones don't get in the way.
// If nothing is open (between sessions), all of them, to look around.
export function pickerSemesters(
  semesters: number[],
  isOpen: (sem: number) => boolean
): number[] {
  const open = semesters.filter(isOpen)
  return open.length > 0 ? open : semesters
}
