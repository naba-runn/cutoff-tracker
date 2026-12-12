// Logic for the marks table on the home page (components/subject-sheet.tsx):
// what saving a row means, and which subject sits in each elective slot.
// Plain functions, so they're easy to test.

import type { Grade } from "@/lib/grade-check"
import { TOTAL_MAX, roundUp, validateMarkText } from "@/lib/marks"
import type { SavedSubmission } from "@/lib/saved-submission"

// What the sheet's total box starts with for a saved subject: what was typed
// if it was typed as a total, otherwise the total of the breakdown.
export function sheetTotal(saved: SavedSubmission | null): string {
  if (saved === null) return ""
  return saved.mode === "total" ? saved.total : String(saved.savedTotal)
}

// What saving one row of the sheet means.
export type RowPlan =
  | { kind: "skip" } // empty, or nothing changed
  | { kind: "error"; field: "total" | "grade"; message: string }
  | { kind: "marks"; total: number; grade: Grade | null }
  | { kind: "grade"; grade: Grade } // add a grade to the saved marks

export function planRow({
  total,
  grade,
  saved,
  askGrade,
}: {
  total: string // the total box, as typed
  grade: Grade | null
  saved: SavedSubmission | null // this browser's entry, if any
  askGrade: boolean // results are out and this is a theory subject
}): RowPlan {
  if (total.trim() === "") {
    return grade !== null && saved === null
      ? {
          kind: "error",
          field: "total",
          message: "Add the total for this grade.",
        }
      : { kind: "skip" }
  }
  const problem = validateMarkText(total, TOTAL_MAX)
  if (problem !== null) {
    return { kind: "error", field: "total", message: problem }
  }

  // An unchanged total is never sent again: it would replace a saved
  // breakdown with a bare total.
  if (saved !== null && roundUp(Number(total)) === saved.savedTotal) {
    return askGrade && grade !== null && grade !== saved.finalGrade
      ? { kind: "grade", grade }
      : { kind: "skip" }
  }

  if (askGrade && grade === null) {
    return { kind: "error", field: "grade", message: "Pick the grade you got." }
  }
  return {
    kind: "marks",
    total: Number(total),
    grade: askGrade ? grade : null,
  }
}

// Which subject sits in each elective slot, when the page opens: what this
// browser had there before, then any other saved elective in the first free
// slot that offers it. A subject is never put in two slots.
export function fillSlots(
  slots: { name: string; options: string[] }[],
  remembered: Record<string, string>, // slot name → subject slug
  savedSlugs: string[]
): Record<string, string> {
  const filled: Record<string, string> = {}
  const used = new Set<string>()
  const put = (slot: string, slug: string) => {
    filled[slot] = slug
    used.add(slug)
  }

  for (const slot of slots) {
    const slug = remembered[slot.name]
    if (slug && slot.options.includes(slug) && !used.has(slug)) {
      put(slot.name, slug)
    }
  }
  for (const slug of savedSlugs) {
    if (used.has(slug)) continue
    const free = slots.find((s) => !filled[s.name] && s.options.includes(slug))
    if (free) put(free.name, slug)
  }
  return filled
}

// Changing an elective slot after its marks were saved moves the entry: the
// old subject's entry is removed once the new one is saved. This returns the
// subject whose saved entry is waiting to be removed after switching a slot
// from `current` to `next` (undefined: none).
export function replacedSubject(
  waiting: string | undefined, // already waiting to be removed
  current: string | null, // what the slot shows now
  next: string,
  isSaved: (slug: string) => boolean
): string | undefined {
  // The first saved subject stays the one to remove, however often the slot
  // is changed before saving. Going back to it removes nothing.
  const old =
    waiting ?? (current !== null && isSaved(current) ? current : undefined)
  return old === next ? undefined : old
}

// What a row holds: the total as typed and the grade.
export type RowValues = { total: string; grade: Grade | null }

// Something typed but not saved yet, kept between visits. `base` records
// what was saved when it was typed.
export type RowEdit = RowValues & { base?: string }

// A saved entry in one string, to notice when it has changed.
export function savedSignature(saved: SavedSubmission | null): string {
  return saved === null ? "" : `${sheetTotal(saved)}|${saved.finalGrade ?? ""}`
}

// What a row shows: what was typed, unless the saved entry has changed since
// (on the subject's own page, say). Then the saved one wins, so saving the
// table can never put an old number back.
export function rowValues(
  edit: RowEdit | undefined,
  saved: SavedSubmission | null
): RowValues {
  if (edit && edit.base === savedSignature(saved)) {
    return { total: edit.total, grade: edit.grade }
  }
  return { total: sheetTotal(saved), grade: saved?.finalGrade ?? null }
}
