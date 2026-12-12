// Remembers, in this browser only, what the student submitted for a subject,
// so revisiting the page can prefill the form and say "you've already submitted".
// Nothing here comes from the server: the API never sends rows back.

import type { Grade } from "@/lib/grade-check"
import type { ComponentKey, Mode } from "@/lib/marks"
import { getCurrentSession } from "@/lib/session"

export type SavedSubmission = {
  mode: Mode
  marks: Record<ComponentKey, string> // exactly as typed, e.g. "17.5"
  total: string // the "Total only" field, as typed
  savedTotal: number // the total the server saved (after rounding up)
  percentile: number | null // from the server, at the time of submitting
  // The grade the student said they got, once saved (after results).
  // Missing from entries saved before grade entry existed.
  finalGrade?: Grade
}

// One localStorage entry per subject per session, e.g.
// "cutoff-submission:2026-27-odd:3:cs:data-structures".
// Including the session means last year's entry doesn't prefill this year's form.
function storageKey(sem: number, branch: string, subject: string): string {
  return `cutoff-submission:${getCurrentSession()}:${sem}:${branch}:${subject}`
}

export function loadSubmission(
  sem: number,
  branch: string,
  subject: string
): SavedSubmission | null {
  try {
    const raw = localStorage.getItem(storageKey(sem, branch, subject))
    return raw ? (JSON.parse(raw) as SavedSubmission) : null
  } catch {
    // Storage blocked (some private-browsing modes) or the entry is corrupted.
    return null
  }
}

export function saveSubmission(
  sem: number,
  branch: string,
  subject: string,
  saved: SavedSubmission
): void {
  try {
    localStorage.setItem(
      storageKey(sem, branch, subject),
      JSON.stringify(saved)
    )
  } catch {
    // Not being able to remember it isn't worth bothering the student about.
  }
}

// Forgets the entry, once it has been removed from the server.
export function removeSubmission(
  sem: number,
  branch: string,
  subject: string
): void {
  try {
    localStorage.removeItem(storageKey(sem, branch, subject))
  } catch {
    // Storage blocked: nothing was kept in the first place.
  }
}
