// Extra privacy for subjects with only a few submissions.
//
// Stats are hidden entirely below MIN_SUBMISSIONS (15, see lib/stats.ts).
// Between 15 and 29 submissions, the exact highest and lowest marks could
// still point at one particular student ("the topper got 97"), so we round
// them to the nearest 5. From 30 submissions on, they're shown exactly.

import type { SubjectStats } from "@/lib/stats"

export const EXACT_EXTREMES_FROM = 30

// e.g. 72 → 70, 73 → 75, 98 → 100
export function roundToNearest5(n: number): number {
  return Math.round(n / 5) * 5
}

export type PrivateStats = SubjectStats & {
  extremesRounded: boolean // true when highest/lowest were rounded
}

export function applyPrivacy(stats: SubjectStats): PrivateStats {
  if (stats.count >= EXACT_EXTREMES_FROM) {
    return { ...stats, extremesRounded: false }
  }

  return {
    ...stats,
    highest: roundToNearest5(stats.highest),
    lowest: roundToNearest5(stats.lowest),
    extremesRounded: true,
  }
}
