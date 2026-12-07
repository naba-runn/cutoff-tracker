"use client"

// Loads GET /api/stats for one subject and shows either:
//   - "13 more to unlock" + a progress bar + a share button, or
//   - the stats and a histogram.
// It reloads whenever `refreshKey` changes (the panel bumps it after a submit).

import { useEffect, useState } from "react"

import { MarksHistogram } from "@/components/marks-histogram"
import { PredictedCutoffs } from "@/components/predicted-cutoffs"
import { ShareButton } from "@/components/share-button"
import type { Structure } from "@/lib/marks"
import { EXACT_EXTREMES_FROM } from "@/lib/privacy"
import { moreToUnlock, type StatsResponse } from "@/lib/stats"

type SubjectStatsProps = {
  sem: number
  branch: string
  subject: string
  subjectName: string // e.g. "Data Structures", for the share message
  structure: Structure // labs unlock class stats; theory also unlocks cutoffs
  refreshKey: number
  yourTotal: number | null // set once this student has submitted
}

type Loaded = { data: StatsResponse } | { error: true }

// The response once a subject has enough submissions to show stats.
type EnoughStats = Extract<StatsResponse, { enough: true }>

export function SubjectStats({
  sem,
  branch,
  subject,
  subjectName,
  structure,
  refreshKey,
  yourTotal,
}: SubjectStatsProps) {
  // null until the first load finishes. On later reloads the old stats stay
  // on screen until the new ones arrive, so nothing flickers.
  const [loaded, setLoaded] = useState<Loaded | null>(null)

  useEffect(() => {
    // If the component re-renders before this request finishes, ignore its
    // result so an old response can't overwrite a newer one.
    let ignore = false
    const query = new URLSearchParams({ sem: String(sem), branch, subject })

    fetch(`/api/stats?${query}`)
      .then((response) => {
        if (!response.ok) throw new Error(`HTTP ${response.status}`)
        return response.json()
      })
      .then((data: StatsResponse) => {
        if (!ignore) setLoaded({ data })
      })
      .catch(() => {
        if (!ignore) setLoaded({ error: true })
      })

    return () => {
      ignore = true
    }
  }, [sem, branch, subject, refreshKey])

  if (loaded === null) {
    return <p className="text-sm text-muted-foreground">Loading stats…</p>
  }
  if ("error" in loaded) {
    return (
      <p className="text-sm text-destructive">
        Couldn&apos;t load stats. Refresh the page to try again.
      </p>
    )
  }

  const stats = loaded.data
  if (!stats.enough) {
    return (
      <NotEnoughYet
        count={stats.count}
        needed={stats.needed}
        subjectName={subjectName}
        unlocks={structure === "lab" ? "the class stats" : "the cutoffs"}
      />
    )
  }
  return <StatsView stats={stats} yourTotal={yourTotal} />
}

// Before a subject has MIN_SUBMISSIONS entries: how many more it needs, a
// progress bar, and the share button that gets it there.
function NotEnoughYet({
  count,
  needed,
  subjectName,
  unlocks,
}: {
  count: number
  needed: number
  subjectName: string
  unlocks: string // what appears at the end, e.g. "the cutoffs"
}) {
  const more = moreToUnlock(count, needed)
  // A sliver of bar from the first submission, so "1 of 15" doesn't look
  // like an empty track. 0 stays truly empty.
  const percent = count === 0 ? 0 : Math.max((count / needed) * 100, 4)

  return (
    <div className="flex flex-col gap-4">
      <div>
        <p className="text-2xl font-semibold tabular-nums">
          {more} more to unlock
        </p>
        <p className="text-sm text-muted-foreground">
          {count} of {needed} submissions so far. Share this page with your
          class to unlock {unlocks} sooner.
        </p>
      </div>
      <div
        role="progressbar"
        aria-label="Submissions so far"
        aria-valuemin={0}
        aria-valuemax={needed}
        aria-valuenow={count}
        aria-valuetext={`${count} of ${needed} submissions`}
        className="h-2 overflow-hidden rounded-full bg-muted"
      >
        <div
          className="h-full rounded-full bg-primary transition-[width] duration-500 ease-out"
          style={{ width: `${Math.min(percent, 100)}%` }}
        />
      </div>
      <ShareButton subjectName={subjectName} />
    </div>
  )
}

function StatsView({
  stats,
  yourTotal,
}: {
  stats: EnoughStats
  yourTotal: number | null
}) {
  // While there are few submissions the server rounds highest/lowest to the
  // nearest 5 (see lib/privacy.ts); "≈" shows they aren't exact.
  const approx = stats.extremesRounded ? "≈" : ""

  const tiles = [
    { label: "Mean", value: stats.mean },
    { label: "Median", value: stats.median },
    { label: "Std dev", value: stats.stdDev },
    { label: "Highest", value: `${approx}${stats.highest}` },
    { label: "Lowest", value: `${approx}${stats.lowest}` },
    { label: "Submissions", value: stats.count },
  ]

  const percentiles = [
    {
      label: "90th percentile",
      value: stats.percentiles.p90,
      hint: "Top 10% scored above",
    },
    {
      label: "75th percentile",
      value: stats.percentiles.p75,
      hint: "Top 25% scored above",
    },
    {
      label: "50th percentile",
      value: stats.percentiles.p50,
      hint: "Half scored above",
    },
    {
      label: "25th percentile",
      value: stats.percentiles.p25,
      hint: "Bottom 25% scored below",
    },
  ]

  return (
    <div className="flex flex-col gap-6">
      <div className="grid grid-cols-3 gap-2">
        {tiles.map((tile) => (
          <div key={tile.label} className="rounded-lg bg-muted px-3 py-2">
            <p className="text-xs text-muted-foreground">{tile.label}</p>
            <p className="text-lg font-semibold tabular-nums">{tile.value}</p>
          </div>
        ))}
      </div>
      {stats.extremesRounded && (
        <p className="-mt-4 text-xs text-muted-foreground">
          Highest and lowest are rounded to the nearest 5 until there are{" "}
          {EXACT_EXTREMES_FROM} submissions, to protect individual students.
        </p>
      )}

      <div>
        <h3 className="mb-2 text-sm font-medium">Distribution of totals</h3>
        <MarksHistogram buckets={stats.histogram} yourTotal={yourTotal} />
        {yourTotal !== null && (
          <p className="mt-1 text-xs text-muted-foreground">
            The highlighted bar is the range your total falls in.
          </p>
        )}
      </div>

      <div>
        <h3 className="mb-2 text-sm font-medium">Percentiles</h3>
        <ul className="divide-y rounded-lg border">
          {percentiles.map((p) => (
            <li
              key={p.label}
              className="flex items-center justify-between gap-4 px-3 py-2"
            >
              <div>
                <p className="text-sm">{p.label}</p>
                <p className="text-xs text-muted-foreground">{p.hint}</p>
              </div>
              <p className="text-lg font-semibold tabular-nums">{p.value}</p>
            </li>
          ))}
        </ul>
      </div>

      {/* Lab subjects have fixed cutoffs instead (components/lab-cutoffs.tsx). */}
      {stats.prediction && (
        <PredictedCutoffs prediction={stats.prediction} yourTotal={yourTotal} />
      )}

      <p className="text-xs text-muted-foreground">
        Based on {stats.count} self-reported submissions; may lean high.
      </p>
    </div>
  )
}
