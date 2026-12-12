// Logic for entering several subjects in one go: the "Next subject" link
// (components/next-subject.tsx) and the all-subjects sheet
// (components/subject-sheet.tsx). Plain functions, so they're easy to test.

import type { Grade } from "@/lib/grade-check"
import { TOTAL_MAX, roundUp, validateMarkText } from "@/lib/marks"
import type { SavedSubmission } from "@/lib/saved-submission"

// The next subject after `current` that this browser hasn't saved yet, going
// down the list and wrapping to the top. null when none are left.
export function nextSubject<T extends { slug: string }>(
  subjects: T[],
  current: string,
  isSaved: (slug: string) => boolean
): T | null {
  // A subject that isn't in the list (an elective) starts from the top.
  const at = subjects.findIndex((s) => s.slug === current)
  const inOrder = [...subjects.slice(at + 1), ...subjects.slice(0, at + 1)]
  return inOrder.find((s) => s.slug !== current && !isSaved(s.slug)) ?? null
}

// What the sheet's total box starts with for a saved subject: what was typed
// if it was typed as a total, otherwise the total of the breakdown.
export function sheetTotal(saved: SavedSubmission | null): string {
  if (saved === null) return ""
  return saved.mode === "total" ? saved.total : String(saved.savedTotal)
}

// What saving one row of the sheet means.
export type RowPlan =
  | { kind: "skip" } // empty, or nothing changed
  | { kind: "error"; message: string }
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
      ? { kind: "error", message: "Add the total for this grade." }
      : { kind: "skip" }
  }
  const problem = validateMarkText(total, TOTAL_MAX)
  if (problem !== null) return { kind: "error", message: problem }

  // An unchanged total is never sent again: it would replace a saved
  // breakdown with a bare total.
  if (saved !== null && roundUp(Number(total)) === saved.savedTotal) {
    return askGrade && grade !== null && grade !== saved.finalGrade
      ? { kind: "grade", grade }
      : { kind: "skip" }
  }

  if (askGrade && grade === null) {
    return { kind: "error", message: "Pick the grade you got." }
  }
  return {
    kind: "marks",
    total: Number(total),
    grade: askGrade ? grade : null,
  }
}

// An elective group's heading without the instruction, for labels on the
// sheet: "Flexible Core 1: pick yours" → "Flexible Core 1".
export function slotLabel(groupTitle: string): string {
  return groupTitle.split(":")[0].trim()
}
