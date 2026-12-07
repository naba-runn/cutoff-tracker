// The rules for marks, shared by the form (in the browser) and the
// /api/submit route (on the server), so both always agree.
//
// Rounding follows the university's system: every mark is rounded UP to a
// whole number. In the breakdown, each component is rounded up first and only
// then are they added (17.5 + 24.4 + 38.5 → 18 + 25 + 39 = 82).
//
// Every subject totals 100, but there are two ways it's split up
// (data/mark-structure.json):
//   - theory: internal 20 + mid-sem 30 + end-sem 50
//   - lab:    internal 60 + end-sem 40 (the lab mid-sem counts inside
//             internal, so there's no separate mid-sem)

import markStructures from "@/data/mark-structure.json"

// Every component a subject can have. Lab subjects don't use "midsem".
export type ComponentKey = "internal" | "midsem" | "endsem"

export type MarkComponent = {
  key: ComponentKey
  label: string // shown on the form, e.g. "Internal"
  max: number // maximum marks, e.g. 20
}

// Which way a subject's 100 marks are split up.
export type Structure = "theory" | "lab"

// The components of each structure, from data/mark-structure.json.
// (lib/marks.test.ts checks the file: valid keys, and each adds up to 100.)
export const MARK_STRUCTURES = markStructures as Record<
  Structure,
  MarkComponent[]
>

// How the student entered their marks: every component, or just the total.
export type Mode = "breakdown" | "total"

export const TOTAL_MAX = 100

// True for lab subjects: any subject with the word "Lab" in its name,
// e.g. "Data Structures Lab" or "Automobile Lab – II".
// (Integrated labs are part of their theory course, so they don't count.)
export function isLabSubject(subjectName: string): boolean {
  return /\bLab\b/.test(subjectName)
}

// The structure for a subject, worked out from its name.
export function structureFor(subjectName: string): Structure {
  return isLabSubject(subjectName) ? "lab" : "theory"
}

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
// A missing or null component (not filled in yet, or the lab's mid-sem)
// counts as 0, so the form can show a running total while the student is
// still typing.
export function breakdownTotal(
  values: Partial<Record<ComponentKey, number | null>>
): number {
  let total = 0
  for (const value of Object.values(values)) {
    if (value !== null && value !== undefined) total += roundUp(value)
  }
  return total
}

// How far along a breakdown is, for the form's live total.
//   total:  the running total of the components that are valid so far
//   toFix:  components with something typed that isn't a valid mark
//   toFill: components still empty
// The total is only final when toFix and toFill are both 0; until then the
// form shows it as "so far", so a half-filled form can't look finished.
export type BreakdownProgress = { total: number; toFix: number; toFill: number }

export function breakdownProgress(
  components: MarkComponent[],
  texts: Partial<Record<ComponentKey, string>>
): BreakdownProgress {
  const valid: Partial<Record<ComponentKey, number>> = {}
  let toFix = 0
  let toFill = 0
  for (const c of components) {
    const text = texts[c.key] ?? ""
    if (text.trim() === "") toFill++
    else if (validateMarkText(text, c.max) !== null) toFix++
    else valid[c.key] = Number(text)
  }
  return { total: breakdownTotal(valid), toFix, toFill }
}

// The result of checking a breakdown sent to /api/submit.
export type BreakdownCheck =
  | {
      ok: true
      // Rounded up. A component the structure doesn't have is null
      // (e.g. midsem for a lab subject).
      marks: Record<ComponentKey, number | null>
      total: number
    }
  | { ok: false; error: string }

// Checks the components in `body` against a structure's max marks, and
// rounds them up. Used by /api/submit, which gets `body` from the browser,
// so nothing in it is trusted. Any component the structure doesn't have
// (e.g. a midsem sent for a lab subject) is ignored.
export function checkBreakdown(
  structure: Structure,
  body: Record<string, unknown>
): BreakdownCheck {
  const marks: Record<ComponentKey, number | null> = {
    internal: null,
    midsem: null,
    endsem: null,
  }
  for (const c of MARK_STRUCTURES[structure]) {
    const value = body[c.key]
    if (typeof value !== "number" || !isValidMark(value, c.max)) {
      return {
        ok: false,
        error: `${c.label} must be a number between 0 and ${c.max}.`,
      }
    }
    marks[c.key] = roundUp(value) // round each component first…
  }
  return { ok: true, marks, total: breakdownTotal(marks) } // …then add them up
}
