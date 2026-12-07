"use client"

// Loads GET /api/stats for one subject and shows either:
//   - "X of 15 submissions needed" + a share button, or
//   - the stats and a histogram.
// It reloads whenever `refreshKey` changes (the panel bumps it after a submit).

import { useEffect, useState } from "react"

import { MarksHistogram } from "@/components/marks-histogram"
import { PredictedCutoffs } from "@/components/predicted-cutoffs"
import { ShareButton } from "@/components/share-button"
import { EXACT_EXTREMES_FROM } from "@/lib/privacy"
import type { StatsResponse } from "@/lib/stats"

type SubjectStatsProps = {
  sem: number
  branch: string
  subject: string
  subjectName: string // e.g. "Data Structures", for the share message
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
      />
    )
  }
  return <StatsView stats={stats} yourTotal={yourTotal} />
}

function NotEnoughYet({
  count,
  needed,
  subjectName,
}: {
  count: number
  needed: number
  subjectName: string
}) {
  return (
    <div className="flex flex-col gap-4">
      <div>
        <p className="text-2xl font-semibold tabular-nums">
          {count} of {needed}
        </p>
        <p className="text-sm text-muted-foreground">
          submissions needed before stats are shown. Share this page with your
          classmates to get there faster.
        </p>
      </div>
      {/* Progress bar */}
      <div className="h-2 overflow-hidden rounded-full bg-muted">
        <div
          className="h-full rounded-full bg-primary transition-all"
          style={{ width: `${Math.min(count / needed, 1) * 100}%` }}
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
