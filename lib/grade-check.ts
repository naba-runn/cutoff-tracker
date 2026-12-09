// Which final grades are possible for which marks, so obviously wrong
// entries (like 100 marks with a C) are refused before they're saved.
// Used by /api/submit; plain functions, so the form can use them too.
//
// Only theory subjects take a grade. Labs use fixed cutoffs (A+ 90, A 80…),
// so a lab's grade follows from its total and there's nothing to learn.
//
// The limits are deliberately LOOSE. Grading is relative, so the real
// cutoffs move every year; these only catch pairs that can't happen in any
// year. Entries that pass here but don't fit the other grades in the same
// class are handled later, when real cutoffs are worked out (Step 5): they
// are kept and counted, just not used.

import { isLabSubject } from "@/lib/marks"

export const GRADES = ["A+", "A", "B", "C", "D", "E", "F"] as const
export type Grade = (typeof GRADES)[number]

// The lowest and highest total (out of 100) allowed for each grade.
// Change the numbers here and nowhere else.
export const GRADE_TOTAL_LIMITS: Record<
  Exclude<Grade, "F">,
  { min: number; max: number }
> = {
  "A+": { min: 70, max: 100 },
  A: { min: 62, max: 97 },
  B: { min: 54, max: 89 },
  C: { min: 46, max: 81 },
  D: { min: 38, max: 73 },
  E: { min: 30, max: 65 },
}

// F (fail). A theory pass needs at least 35% of the end-sem, 17.5 out of 50
// (handbook §4.15.4), so a student can fail with a fairly high total.
// Marks are rounded up before they're saved, so a saved end-sem of 18 can
// be a real 17.5 or less: still a fail.
export const END_SEM_FAIL_MAX = 18
// Without an end-sem mark (total-only entries), the highest total a fail on
// the end-sem rule can give: 20 + 30 + 17.4, rounded up = 68.
export const F_TOTAL_ONLY_MAX = 68
// Otherwise F follows the total, with the same loose margin as E.
export const F_MAX = 65

export function isGrade(value: unknown): value is Grade {
  return GRADES.includes(value as Grade)
}

// Labs don't take a grade (see the top of this file).
export function takesGrade(subjectName: string): boolean {
  return !isLabSubject(subjectName)
}

// Checks a grade against the saved marks. Returns an error message to show
// the student, or null if the pair is possible.
// `endsem` is null for total-only entries (no breakdown).
export function checkGrade(
  grade: Grade,
  total: number,
  endsem: number | null
): string | null {
  if (grade === "F") {
    if (endsem !== null && endsem <= END_SEM_FAIL_MAX) return null
    const max = endsem === null ? F_TOTAL_ONLY_MAX : F_MAX
    if (total <= max) return null
    return gradeError(grade, total)
  }

  const { min, max } = GRADE_TOTAL_LIMITS[grade]
  if (total >= min && total <= max) return null
  return gradeError(grade, total)
}

// e.g. "C isn't possible with 100 marks. Check your marks and grade."
function gradeError(grade: Grade, total: number): string {
  return `${grade} isn't possible with ${total} marks. Check your marks and grade.`
}
