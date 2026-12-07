// The predicted cutoffs: the likely range of each grade's cutoff, how
// confident that is, and (once this browser has submitted) the grades the
// student's own total would likely get, shown first.
// The numbers come from GET /api/stats; see lib/prediction.ts for how.

import {
  HIGH_CONFIDENCE_FROM,
  MEDIUM_CONFIDENCE_FROM,
  predictedGradeRange,
  type Confidence,
  type CutoffRange,
  type Prediction,
} from "@/lib/prediction"

const RULE_SOURCE_URL = "https://www.desmos.com/calculator/lpjvq1sdv4"

const CONFIDENCE_TEXT: Record<Confidence, string> = {
  low: `Low confidence: fewer than ${MEDIUM_CONFIDENCE_FROM} submissions`,
  medium: `Medium confidence: ${MEDIUM_CONFIDENCE_FROM}–${HIGH_CONFIDENCE_FROM - 1} submissions`,
  high: `High confidence: ${HIGH_CONFIDENCE_FROM}+ submissions`,
}

// e.g. "78–83", or "80" when both ends are the same.
function rangeText(range: CutoffRange): string {
  return range.low === range.high
    ? String(range.low)
    : `${range.low}–${range.high}`
}

type PredictedCutoffsProps = {
  prediction: Prediction
  yourTotal: number | null // set once this browser has submitted
  // False when a card title above already says "Likely cutoffs".
  showTitle?: boolean
}

export function PredictedCutoffs({
  prediction,
  yourTotal,
  showTitle = true,
}: PredictedCutoffsProps) {
  const yourGrades =
    yourTotal === null
      ? null
      : predictedGradeRange(yourTotal, prediction.cutoffs)

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-col gap-1">
        {showTitle && (
          <h3 className="text-sm font-medium">Predicted cutoffs</h3>
        )}
        <p className="text-xs text-muted-foreground">
          {CONFIDENCE_TEXT[prediction.confidence]}
        </p>
      </div>

      {/* Your likely grade first: it's what you came for. */}
      {yourTotal !== null && yourGrades !== null && (
        <p className="rounded-lg bg-muted px-3 py-2 text-sm">
          Your total {yourTotal}: likely{" "}
          <strong>
            {yourGrades.best === yourGrades.worst
              ? yourGrades.best
              : `${yourGrades.worst} to ${yourGrades.best}`}
          </strong>
        </p>
      )}

      {/* Rounded corners don't apply to a <table>'s own border, so the
          border and rounding go on a box around it. */}
      <div className="overflow-hidden rounded-lg border">
        <table className="w-full text-sm">
          <thead className="bg-muted text-xs text-muted-foreground">
            <tr>
              <th className="px-3 py-2 text-left font-medium">Grade</th>
              <th className="px-3 py-2 text-right font-medium">
                Likely cutoff (total)
              </th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {prediction.cutoffs.map((range) => (
              <tr key={range.grade}>
                <td className="px-3 py-2 font-medium">{range.grade}</td>
                <td className="px-3 py-2 text-right tabular-nums">
                  {rangeText(range)}
                </td>
              </tr>
            ))}
            <tr>
              <td className="px-3 py-2 font-medium">F</td>
              <td className="px-3 py-2 text-right text-muted-foreground">
                below E
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <p className="text-xs text-muted-foreground">
        Unofficial estimate based on self-reported marks; people who did well
        submit more often, so cutoffs may be overestimated.
      </p>
      <p className="text-xs text-muted-foreground">
        Grading rule from a{" "}
        <a
          href={RULE_SOURCE_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="underline underline-offset-2"
        >
          Desmos graph by u/Super382946
        </a>
        .
      </p>

      <details className="text-xs text-muted-foreground">
        <summary className="cursor-pointer">How this works</summary>
        <div className="mt-2 flex flex-col gap-2">
          <p>
            Each grade&apos;s cutoff follows the class average and spread:
            cutoff = average + k × standard deviation, kept between a minimum
            and a maximum for that grade, then rounded up. For example, A+ uses
            k = 2, between 75 and 90.
          </p>
          <p>
            Only some students submit, so we try 1000 &quot;what if&quot;
            classes made by picking from the submitted totals at random, and
            show the range where the middle 80% of their cutoffs fall. More
            submissions make the ranges narrower.
          </p>
        </div>
      </details>
    </div>
  )
}
