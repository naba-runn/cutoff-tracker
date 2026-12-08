// What GET /api/stats (and the subject page) shows for one subject, built
// from its submitted totals. Plain functions, no database code: the cached
// loader that calls these lives in lib/stats-cache.ts.
//
//   - fewer than 15 submissions: { enough: false, count, needed: 15 }
//   - otherwise: { enough: true, count, mean, median, ..., histogram }
//     based on every valid submission (no outliers are removed).
//     Under 30 submissions, highest/lowest are rounded to the nearest 5
//     (see lib/privacy.ts) and `extremesRounded` is true.
//     Also `prediction`: each grade's predicted cutoff, the average and
//     spread behind them, and how confident that is (see lib/prediction.ts).
//     Each cutoff says whether it was held at its cap or floor (`clamp`).
//     null for lab subjects: their cutoffs are fixed (LAB_CUTOFFS), not
//     worked out from marks.
//
// Only aggregates come out of here, never individual marks.

import { applyPrivacy } from "@/lib/privacy"
import { confidenceLabel, predictCutoffs } from "@/lib/prediction"
import { MIN_SUBMISSIONS, computeStats, type StatsResponse } from "@/lib/stats"

// How long a subject's stats are reused before the database is asked
// again. A submit clears that subject's copy straight away (revalidateTag
// in app/api/submit/route.ts), so this only limits how often the page
// re-reads the database between submits.
export const STATS_CACHE_SECONDS = 60

export function buildStatsResponse(
  totals: number[],
  isLab: boolean
): StatsResponse {
  // Not enough data yet: only reveal how many submissions there are.
  if (totals.length < MIN_SUBMISSIONS) {
    return { enough: false, count: totals.length, needed: MIN_SUBMISSIONS }
  }

  return {
    enough: true,
    ...applyPrivacy(computeStats(totals)),
    // Only cutoffs worked out from everyone's totals: no individual marks.
    prediction: isLab
      ? null
      : {
          ...predictCutoffs(totals),
          confidence: confidenceLabel(totals.length),
        },
  }
}

// The cache tag for one subject's stats in one session, e.g.
// "stats:2026-27-odd:5:it:software-engineering". Submitting marks clears
// the cached stats (and cached pages) carrying this tag.
export function statsTag(
  session: string,
  sem: number,
  branch: string,
  subject: string
): string {
  return `stats:${session}:${sem}:${branch}:${subject}`
}
