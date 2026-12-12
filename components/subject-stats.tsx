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
import { Bubble, FieldRow } from "@/components/omr"
import { PredictedCutoffs } from "@/components/predicted-cutoffs"
import { RealCutoffsView } from "@/components/real-cutoffs"
import { ShareButton } from "@/components/share-button"
import { Button } from "@/components/ui/button"
import type { Grade } from "@/lib/grade-check"
import type { Structure } from "@/lib/marks"
import { EXACT_EXTREMES_FROM } from "@/lib/privacy"
import { hasRealCutoff } from "@/lib/real-cutoffs"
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
  yourGrade?: Grade | null // the grade this browser added after results
  resultsOut?: boolean // grade entry is open for this (theory) subject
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
  yourGrade = null,
  resultsOut = false,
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
      yourGrade={yourGrade}
      resultsOut={resultsOut}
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

  return (
    <div className="flex flex-col gap-3">
      <div>
        <p className="text-lg font-extrabold">{more} more to unlock</p>
        <p className="text-sm text-pretty text-muted-foreground">
          {count} of {needed} submissions so far. Share this page with your
          class to unlock {unlocks} sooner.
        </p>
      </div>
      {/* One bubble per submission needed, filled in as the class adds
          theirs: the unlock counter as a row of the answer sheet. */}
      <div
        role="progressbar"
        aria-label="Submissions so far"
        aria-valuemin={0}
        aria-valuemax={needed}
        aria-valuenow={count}
        aria-valuetext={`${count} of ${needed} submissions`}
        className="grid gap-1"
        style={{ gridTemplateColumns: `repeat(${needed}, minmax(0, 1fr))` }}
      >
        {Array.from({ length: needed }, (_, i) => (
          <Bubble
            key={i}
            fill={i < count ? "class" : "empty"}
            className="h-3.5 w-full"
          />
        ))}
      </div>
      <ShareButton subjectName={subjectName} />
    </div>
  )
}

function StatsView({
  stats,
  yourTotal,
  showPrediction,
  yourGrade,
  resultsOut,
}: {
  stats: EnoughStats
  yourTotal: number | null
  showPrediction: boolean
  yourGrade: Grade | null
  resultsOut: boolean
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
      {/* After results, real cutoffs (when there are any) take the
          prediction's place. */}
      {showPrediction &&
        (stats.realCutoffs && hasRealCutoff(stats.realCutoffs) ? (
          <RealCutoffsView
            real={stats.realCutoffs}
            prediction={stats.prediction}
            yourGrade={yourGrade}
            yourTotal={yourTotal}
          />
        ) : (
          stats.prediction && (
            <PredictedCutoffs
              prediction={stats.prediction}
              yourTotal={yourTotal}
              reportedGrade={yourGrade}
              gradesSoFar={
                resultsOut ? (stats.realCutoffs?.graded ?? null) : null
              }
            />
          )
        ))}

      <Tiles tiles={mainTiles} />

      <div>
        <h3 className="mb-3 font-label text-sm font-bold tracking-[0.08em] text-primary uppercase">
          How the class&apos;s totals spread
        </h3>
        <MarksHistogram buckets={stats.histogram} yourTotal={yourTotal} />
      </div>

      <details className="group">
        <summary className="flex min-h-11 cursor-pointer list-none items-center gap-1 text-sm font-semibold text-primary [&::-webkit-details-marker]:hidden">
          More stats
          <ChevronDown
            aria-hidden="true"
            className="size-4 transition-transform group-open:rotate-180 motion-reduce:transition-none"
          />
        </summary>
        <div className="flex flex-col gap-4 pt-2">
          <Tiles tiles={moreTiles} />
          {stats.extremesRounded && (
            <p className="-mt-2 text-sm text-muted-foreground">
              Highest and lowest are rounded to the nearest 5 until there are{" "}
              {EXACT_EXTREMES_FROM} submissions, to protect individual students.
            </p>
          )}
          <div>
            <h3 className="mb-2 font-label text-sm font-bold tracking-[0.08em] text-primary uppercase">
              Percentiles
            </h3>
            <ul className="divide-y divide-border border-2 border-primary">
              {percentiles.map((p) => (
                <li
                  key={p.label}
                  className="flex items-center justify-between gap-4 px-3 py-2"
                >
                  <div>
                    <p className="text-sm">{p.label}</p>
                    <p className="text-sm text-muted-foreground">{p.hint}</p>
                  </div>
                  <p className="text-lg font-bold">{p.value}</p>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </details>

      <p className="text-sm text-muted-foreground">
        Based on {stats.count} self-reported submissions; may lean high.
      </p>
    </div>
  )
}

// The headline numbers as a row of printed boxes (see components/omr.tsx).
function Tiles({
  tiles,
}: {
  tiles: { label: string; value: string | number }[]
}) {
  return <FieldRow fields={tiles} />
}
