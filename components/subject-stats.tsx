"use client"

// The inside of the "Class stats" card. Shows one of:
//   - loading / couldn't load,
//   - "13 more to unlock" + a progress bar + a share button, or
//   - the stats: the answer first (predicted cutoffs, when this card is the
//     one showing them), then the three numbers most people want, the
//     histogram, and everything else folded under "More stats".
// The stats themselves are loaded by components/subject-panel.tsx, which
// also uses them to decide what the page leads with.

import { ChevronDown } from "lucide-react"

import { MarksHistogram } from "@/components/marks-histogram"
import { PredictedCutoffs } from "@/components/predicted-cutoffs"
import { ShareButton } from "@/components/share-button"
import { Button } from "@/components/ui/button"
import type { Structure } from "@/lib/marks"
import { EXACT_EXTREMES_FROM } from "@/lib/privacy"
import { moreToUnlock, type StatsResponse } from "@/lib/stats"

// null while the first request is still on its way.
export type LoadedStats = { data: StatsResponse } | { error: true } | null

type SubjectStatsProps = {
  loaded: LoadedStats
  onRetry: () => void // loads the stats again (after an error)
  subjectName: string // e.g. "Data Structures", for the share message
  structure: Structure // labs unlock class stats; theory also unlocks cutoffs
  yourTotal: number | null // set once this student has submitted
  // False when the page already shows the predicted cutoffs in their own
  // card at the top (the "cutoffs-first" layout), so they aren't shown twice.
  showPrediction: boolean
}

// The response once a subject has enough submissions to show stats.
type EnoughStats = Extract<StatsResponse, { enough: true }>

export function SubjectStats({
  loaded,
  onRetry,
  subjectName,
  structure,
  yourTotal,
  showPrediction,
}: SubjectStatsProps) {
  if (loaded === null) {
    return <p className="text-sm text-muted-foreground">Loading stats…</p>
  }
  if ("error" in loaded) {
    return (
      <div className="flex flex-col items-start gap-3">
        <p className="text-sm text-destructive">Couldn&apos;t load stats.</p>
        <Button
          type="button"
          variant="outline"
          className="h-11"
          onClick={onRetry}
        >
          Try again
        </Button>
      </div>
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
  return (
    <StatsView
      stats={stats}
      yourTotal={yourTotal}
      showPrediction={showPrediction}
    />
  )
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
  showPrediction,
}: {
  stats: EnoughStats
  yourTotal: number | null
  showPrediction: boolean
}) {
  // While there are few submissions the server rounds highest/lowest to the
  // nearest 5 (see lib/privacy.ts); "≈" shows they aren't exact.
  const approx = stats.extremesRounded ? "≈" : ""

  // The three numbers most students look for. The rest is under "More stats".
  const mainTiles = [
    { label: "Mean", value: stats.mean },
    { label: "Median", value: stats.median },
    { label: "Submissions", value: stats.count },
  ]
  const moreTiles = [
    { label: "Std dev", value: stats.stdDev },
    { label: "Highest", value: `${approx}${stats.highest}` },
    { label: "Lowest", value: `${approx}${stats.lowest}` },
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
      {/* The answer first. Lab subjects have fixed cutoffs instead
          (components/lab-cutoffs.tsx), so stats.prediction is null. */}
      {showPrediction && stats.prediction && (
        <PredictedCutoffs prediction={stats.prediction} yourTotal={yourTotal} />
      )}

      <Tiles tiles={mainTiles} />

      <div>
        <h3 className="mb-2 text-sm font-medium">Distribution of totals</h3>
        <MarksHistogram buckets={stats.histogram} yourTotal={yourTotal} />
        {yourTotal !== null && (
          <p className="mt-1 text-xs text-muted-foreground">
            The highlighted bar is the range your total falls in.
          </p>
        )}
      </div>

      <details className="group">
        <summary className="flex min-h-11 cursor-pointer list-none items-center gap-1 text-sm font-medium underline-offset-4 hover:underline [&::-webkit-details-marker]:hidden">
          More stats
          <ChevronDown
            aria-hidden="true"
            className="size-4 transition-transform group-open:rotate-180 motion-reduce:transition-none"
          />
        </summary>
        <div className="flex flex-col gap-4 pt-2">
          <Tiles tiles={moreTiles} />
          {stats.extremesRounded && (
            <p className="-mt-2 text-xs text-muted-foreground">
              Highest and lowest are rounded to the nearest 5 until there are{" "}
              {EXACT_EXTREMES_FROM} submissions, to protect individual students.
            </p>
          )}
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
                  <p className="text-lg font-semibold tabular-nums">
                    {p.value}
                  </p>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </details>

      <p className="text-xs text-muted-foreground">
        Based on {stats.count} self-reported submissions; may lean high.
      </p>
    </div>
  )
}

function Tiles({
  tiles,
}: {
  tiles: { label: string; value: string | number }[]
}) {
  return (
    <div className="grid grid-cols-3 gap-2">
      {tiles.map((tile) => (
        <div key={tile.label} className="rounded-lg bg-muted px-3 py-2">
          <p className="text-xs text-muted-foreground">{tile.label}</p>
          <p className="text-lg font-semibold tabular-nums">{tile.value}</p>
        </div>
      ))}
    </div>
  )
}
