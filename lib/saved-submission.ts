// Remembers, in this browser only, what the student submitted for a subject,
// so revisiting the page can prefill the form and say "you've already submitted".
// Nothing here comes from the server: the API never sends rows back.

import type { ComponentKey, Mode } from "@/lib/marks"

export type SavedSubmission = {
  mode: Mode
  marks: Record<ComponentKey, string> // exactly as typed, e.g. "17.5"
  total: string // the "Total only" field, as typed
  savedTotal: number // the total the server saved (after rounding up)
  percentile: number | null // from the server, at the time of submitting
}

// One localStorage entry per subject, e.g. "cutoff-submission:3:cs:data-structures".
function storageKey(sem: number, branch: string, subject: string): string {
  return `cutoff-submission:${sem}:${branch}:${subject}`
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
