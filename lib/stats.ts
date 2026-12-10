// Turns a list of totals (e.g. [72, 81, 64, ...]) into aggregate statistics.
// Plain functions with no database code, used by both the server and the browser.

import type { Prediction } from "@/lib/prediction"
import type { RealCutoffs } from "@/lib/real-cutoffs"

// Below this many submissions we show nothing but the count. With only a few
// entries, stats like "highest" would reveal individual students' marks.
export const MIN_SUBMISSIONS = 15

// How many more submissions a subject needs before its stats unlock, for
// copy like "13 more to unlock". Never below 0.
export function moreToUnlock(count: number, needed = MIN_SUBMISSIONS): number {
  return Math.max(needed - count, 0)
}

export type HistogramBucket = {
  label: string // e.g. "70–79"
  from: number
  to: number
  count: number
}

export type SubjectStats = {
  count: number // how many submissions the stats are based on (all of them)
  mean: number
  median: number
  stdDev: number
  highest: number
  lowest: number
  percentiles: { p25: number; p50: number; p75: number; p90: number }
  histogram: HistogramBucket[]
}

// What GET /api/stats returns. `prediction` is the predicted grade cutoffs
// (see lib/prediction.ts).
export type StatsResponse =
  | { enough: false; count: number; needed: number }
  | ({ enough: true } & SubjectStats & {
        extremesRounded: boolean
        prediction: Prediction | null // null for lab subjects (fixed cutoffs)
        // From students' grades after results (lib/real-cutoffs.ts). null
        // for labs, and while SHOW_REAL_CUTOFFS is off.
        realCutoffs: RealCutoffs | null
      })

// Rounds to 1 decimal place: 72.3456 → 72.3
function round1(n: number): number {
  return Math.round(n * 10) / 10
}

// The value below which `p`% of the sorted numbers fall, interpolating
// between neighbours (same method as Excel's PERCENTILE.INC).
// e.g. percentile([10, 20, 30, 40], 50) → 25
function percentile(sorted: number[], p: number): number {
  const position = (p / 100) * (sorted.length - 1)
  const below = Math.floor(position)
  const above = Math.ceil(position)
  const fraction = position - below
  return sorted[below] + (sorted[above] - sorted[below]) * fraction
}

// Totals grouped in 10-mark buckets: 0–9, 10–19, … , 90–100.
// (The last bucket includes 100, since nobody can score 100–109.)
function histogram(totals: number[]): HistogramBucket[] {
  const buckets: HistogramBucket[] = []
  for (let from = 0; from <= 90; from += 10) {
    const to = from === 90 ? 100 : from + 9
    buckets.push({ label: `${from}–${to}`, from, to, count: 0 })
  }
  for (const total of totals) {
    const index = Math.min(Math.floor(total / 10), 9) // 100 goes in the last bucket
    buckets[index].count++
  }
  return buckets
}

// Requires at least one total.
export function computeStats(totals: number[]): SubjectStats {
  const sorted = [...totals].sort((a, b) => a - b)
  const count = sorted.length
  const mean = sorted.reduce((sum, t) => sum + t, 0) / count

  // Population standard deviation: how spread out these students' totals are.
  const variance = sorted.reduce((sum, t) => sum + (t - mean) ** 2, 0) / count

  return {
    count,
    mean: round1(mean),
    median: round1(percentile(sorted, 50)),
    stdDev: round1(Math.sqrt(variance)),
    highest: sorted[count - 1],
    lowest: sorted[0],
    percentiles: {
      p25: round1(percentile(sorted, 25)),
      p50: round1(percentile(sorted, 50)),
      p75: round1(percentile(sorted, 75)),
      p90: round1(percentile(sorted, 90)),
    },
    histogram: histogram(sorted),
  }
}

// What percentage of `others` scored strictly below `yours`.
// `others` must NOT include your own submission.
// e.g. 0 → nobody scored lower; 90 → you beat 90% of the others.
export function percentBelow(others: number[], yours: number): number {
  if (others.length === 0) return 0
  const below = others.filter((t) => t < yours).length
  return Math.round((below / others.length) * 100)
}
