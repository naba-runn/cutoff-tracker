// One subject's stats, cached for STATS_CACHE_SECONDS so repeated visits
// don't each ask the database. Used by the subject page (so the stats
// arrive with the HTML) and by GET /api/stats (the refresh after a submit).
//
// The cache holds the finished aggregates (buildStatsResponse), never the
// individual totals. Submitting marks clears that subject's copy straight
// away: see revalidateTag in app/api/submit/route.ts.
//
// unstable_cache is Next.js's cache for things that aren't fetch() calls,
// like this database query. (Its newer replacement, "use cache", needs the
// Cache Components setting, which this project doesn't use.)
import "server-only"

import { unstable_cache } from "next/cache"

import type { StatsResponse } from "@/lib/stats"
import {
  STATS_CACHE_SECONDS,
  buildStatsResponse,
  statsTag,
} from "@/lib/subject-stats"
import { poolBranches, poolKey } from "@/lib/shared-subjects"
import { SHOW_REAL_CUTOFFS } from "@/lib/site-config"
import { getGradedEntries, getTotals } from "@/lib/submissions"

export function getSubjectStats(
  session: string,
  sem: number,
  branch: string,
  subject: string,
  isLab: boolean
): Promise<StatsResponse> {
  // A shared subject reads every branch in its pool, and all those branches'
  // pages share one cached copy (same key and tag).
  const branches = poolBranches(sem, branch, subject)
  const pool = poolKey(branches)
  const load = unstable_cache(
    async () =>
      buildStatsResponse(
        await getTotals(session, sem, branches, subject),
        isLab,
        // Grades are only read once real cutoffs are switched on (and
        // never for labs), so nothing needs the final_grade column before.
        SHOW_REAL_CUTOFFS && !isLab
          ? await getGradedEntries(session, sem, branches, subject)
          : null
      ),
    // The cache key: one entry per subject (or pool) per session. "v4" is
    // the shape of the result (v4 added realCutoffs): bumping it stops
    // copies cached by an older version from being served.
    ["subject-stats", "v4", session, String(sem), pool, subject, String(isLab)],
    {
      revalidate: STATS_CACHE_SECONDS,
      tags: [statsTag(session, sem, pool, subject)],
    }
  )
  return load()
}
