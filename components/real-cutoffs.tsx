// The real cutoffs, read off the grades students added after results
// (lib/real-cutoffs.ts). Once a subject has at least one, they replace the
// prediction as the page's headline: one table, one number per grade (no
// ranges). Real cutoffs in ink, "approx" when the grades leave a 2–3 mark
// gap; estimated ones (filled in from the grading rule) look the same, with
// an "(estimated)" tag. The marks-based
// prediction moves into a folded "What we predicted before results"
// section underneath, dimmed: it is less reliable than anything above it.
// Only shown while SHOW_REAL_CUTOFFS (lib/site-config.ts) is on: the
// server leaves `realCutoffs` out of the stats otherwise.

import { ChevronDown } from "lucide-react"

import { PredictedCutoffs } from "@/components/predicted-cutoffs"
import { ShareButton } from "@/components/share-button"
import { YourResult } from "@/components/your-result"
import type { Grade } from "@/lib/grade-check"
import type { Prediction } from "@/lib/prediction"
import type { RealCutoff, RealCutoffs } from "@/lib/real-cutoffs"

export function RealCutoffsView({
  real,
  prediction,
  yourGrade,
  yourTotal,
  yourPercentile = null,
  subjectName,
}: {
  real: RealCutoffs
  prediction: Prediction | null // the marks-based one, for comparison
  yourGrade: Grade | null // the grade this browser added, if any
  yourTotal: number | null
  yourPercentile?: number | null
  subjectName?: string // given when this is the page's main answer
}) {
  return (
    <div className="flex flex-col gap-3">
      {yourGrade !== null && yourTotal !== null && (
        <YourResult
          grade={yourGrade}
          exact
          total={yourTotal}
          percentile={yourPercentile}
        />
      )}

      <div className="flex flex-col gap-2">
        <h3 id="real-cutoffs-label" className="text-sm font-medium text-pretty">
          Lowest total that got each grade, from {real.graded}{" "}
          {real.graded === 1 ? "student's" : "students'"} reported grades
        </h3>
        <RealCutoffTable cutoffs={real.cutoffs} yours={yourGrade} />
        {real.leftOut > 0 && (
          <p className="text-sm text-pretty text-muted-foreground">
            {real.leftOut} reported{" "}
            {real.leftOut === 1 ? "grade doesn't" : "grades don't"} fit the
            rest, so {real.leftOut === 1 ? "it isn't" : "they aren't"} used.
          </p>
        )}
      </div>

      <p className="bg-secondary px-3 py-2 text-sm text-pretty">
        <span className="font-bold">Approx:</span> the grades so far leave a gap
        of a mark or two, so the real cutoff may be slightly lower.{" "}
        <span className="font-bold">Estimated:</span> filled in from the grading
        rule, fitted to the reported grades.
      </p>

      {subjectName && (
        <ShareButton subjectName={subjectName} variant="default" />
      )}

      {prediction && (
        <details className="group/before text-sm">
          <summary className="flex min-h-11 cursor-pointer list-none items-center gap-1 font-medium text-muted-foreground [&::-webkit-details-marker]:hidden">
            What we predicted before results
            <ChevronDown
              aria-hidden="true"
              className="size-4 transition-transform group-open/before:rotate-180"
            />
          </summary>
          <div className="pt-2 opacity-70">
            <PredictedCutoffs
              prediction={prediction}
              yourTotal={null}
              showTitle={false}
            />
          </div>
        </details>
      )}
    </div>
  )
}

// One row per grade, A+ to E, with its cutoff: the lowest total that gets
// it. The student's own grade row is filled in, as in the predicted table.
function RealCutoffTable({
  cutoffs,
  yours,
}: {
  cutoffs: RealCutoff[]
  yours: Grade | null
}) {
  return (
    <table
      aria-labelledby="real-cutoffs-label"
      className="w-full max-w-xs border-2 border-primary text-left"
    >
      <thead>
        <tr className="border-b-2 border-primary">
          <th scope="col" className="print-label w-16 px-3 py-1.5">
            Grade
          </th>
          <th scope="col" className="print-label px-3 py-1.5">
            Total, out of 100
          </th>
        </tr>
      </thead>
      <tbody>
        {cutoffs.map((cutoff) => {
          const mine = cutoff.grade === yours
          return (
            <tr
              key={cutoff.grade}
              className={`border-b border-border last:border-b-0 ${mine ? "bg-primary text-primary-foreground" : ""}`}
            >
              <th scope="row" className="px-3 py-1.5 font-extrabold">
                {cutoff.grade}
                {mine && <span className="sr-only"> (your grade)</span>}
              </th>
              <td className="px-3 py-1.5 font-medium tabular-nums">
                <CutoffValue cutoff={cutoff} mine={mine} />
              </td>
            </tr>
          )
        })}
      </tbody>
    </table>
  )
}

function CutoffValue({ cutoff, mine }: { cutoff: RealCutoff; mine: boolean }) {
  const muted = mine ? "opacity-80" : "text-muted-foreground"
  if (cutoff.kind === "unknown") {
    return <span className={muted}>Need a few more grades</span>
  }
  // Real, approx and estimated numbers look the same: only the small tag
  // after the number says how sure it is.
  const tag =
    cutoff.kind === "estimated"
      ? "estimated"
      : cutoff.approx
        ? "approx"
        : null
  return (
    <>
      {cutoff.value}
      {tag && (
        <span className={muted}>
          {" "}
          <span className="text-xs font-semibold">({tag})</span>
        </span>
      )}
    </>
  )
}
