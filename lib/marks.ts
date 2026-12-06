// The rules for marks, shared by the form (in the browser) and the
// /api/submit route (on the server), so both always agree.
//
// Rounding follows the university's system: every mark is rounded UP to a
// whole number. In the breakdown, each component is rounded up first and only
// then are they added (17.5 + 24.4 + 38.5 → 18 + 25 + 39 = 82).

// The three components of the breakdown, with their maximum marks.
export const COMPONENTS = [
  { key: "internal", label: "Internal", max: 20 },
  { key: "midsem", label: "Mid-sem", max: 30 },
  { key: "endsem", label: "End-sem", max: 50 },
] as const

export type ComponentKey = (typeof COMPONENTS)[number]["key"]

// How the student entered their marks: all three components, or just the total.
export type Mode = "breakdown" | "total"

export const TOTAL_MAX = 100

// True if `value` is a real number between 0 and `max` (decimals allowed).
export function isValidMark(value: number, max: number): boolean {
  return Number.isFinite(value) && value >= 0 && value <= max
}

// Checks one typed-in value from a text box. Returns an error message, or
// null if it's fine.
export function validateMarkText(raw: string, max: number): string | null {
  if (raw.trim() === "") return "Required"
  const value = Number(raw)
  if (!Number.isFinite(value)) return "Enter a number"
  if (!isValidMark(value, max)) return `Must be between 0 and ${max}`
  return null
}

// 17.2 → 18. Whole numbers stay as they are.
export function roundUp(value: number): number {
  return Math.ceil(value)
}

// The breakdown total: each component is rounded up FIRST, then they're added.
// e.g. { internal: 17.5, midsem: 24.4, endsem: 38.5 } → 18 + 25 + 39 = 82
// A null component (not filled in yet) counts as 0, so the form can show a
// running total while the student is still typing.
export function breakdownTotal(
  values: Record<ComponentKey, number | null>
): number {
  let total = 0
  for (const c of COMPONENTS) {
    const value = values[c.key]
    if (value !== null) total += roundUp(value)
  }
  return total
}
