// The predicted cutoffs as a grade sheet (A+ 88 and above, A 80–87, ...),
// how confident that is, and the working behind them. Once this browser has submitted, the student's likely
// grade comes first, big (<YourResult>), and their row is marked in the table.
// The numbers come from GET /api/stats; see lib/prediction.ts for how.

import { ChevronDown } from "lucide-react"

import { ShareButton } from "@/components/share-button"
import { YourResult } from "@/components/your-result"
import {
  HIGH_CONFIDENCE_FROM,
  MEDIUM_CONFIDENCE_FROM,
  gradeBands,
  predictedGrade,
  workingText,
  type GradeBand,
  type Confidence,
  type Grade,
  type Prediction,
} from "@/lib/prediction"

const RULE_SOURCE_URL = "https://www.desmos.com/calculator/lpjvq1sdv4"

const CONFIDENCE_TEXT: Record<Confidence, string> = {
  low: `Low confidence: fewer than ${MEDIUM_CONFIDENCE_FROM} submissions`,
  medium: `Medium confidence: ${MEDIUM_CONFIDENCE_FROM}–${HIGH_CONFIDENCE_FROM - 1} submissions`,
  high: `High confidence: ${HIGH_CONFIDENCE_FROM}+ submissions`,
}

type PredictedCutoffsProps = {
  prediction: Prediction
  yourTotal: number | null // set once this browser has submitted
  yourPercentile?: number | null // from the student's last submit
  // False when a card title above already says "Likely cutoffs".
  showTitle?: boolean
  // Given when this is the page's main answer: adds a Share button.
  subjectName?: string
}

export function PredictedCutoffs({
  prediction,
  yourTotal,
  yourPercentile = null,
  showTitle = true,
  subjectName,
}: PredictedCutoffsProps) {
  const yourGrade: Grade | null =
    yourTotal === null ? null : predictedGrade(yourTotal, prediction.cutoffs)

  return (
    <div className="flex flex-col gap-3">
      {/* Your likely grade first: it's what you came for. */}
      {yourTotal !== null && yourGrade !== null && (
        <YourResult
          grade={yourGrade}
          exact={false}
          total={yourTotal}
          percentile={yourPercentile}
        />
      )}

      <div className="flex flex-col gap-1">
        {showTitle && (
          <h3 className="text-sm font-medium">Predicted cutoffs</h3>
        )}
        <p className="text-sm text-pretty text-muted-foreground">
          {CONFIDENCE_TEXT[prediction.confidence]}
        </p>
      </div>

      <GradeBands bands={gradeBands(prediction.cutoffs)} yours={yourGrade} />

      {subjectName && (
        <ShareButton subjectName={subjectName} variant="default" />
      )}

      <p className="text-sm text-pretty text-muted-foreground">
        Unofficial estimate based on self-reported marks; people who did well
        submit more often, so cutoffs may be overestimated.
      </p>
      <p className="text-sm text-muted-foreground">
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

      <details className="group/how text-sm text-muted-foreground">
        <summary className="flex min-h-11 cursor-pointer list-none items-center gap-1 font-semibold text-primary [&::-webkit-details-marker]:hidden">
          How this works
          <ChevronDown
            aria-hidden="true"
            className="size-4 transition-transform group-open/how:rotate-180"
          />
        </summary>
        <div className="flex max-w-[65ch] flex-col gap-2 text-pretty">
          <p>
            Each grade&apos;s cutoff follows the class average and spread:
            cutoff = average + k × spread, kept between a minimum and a maximum
            for that grade, then rounded up. For example, A+ uses k = 2, between
            75 and 90.
          </p>
          <p>
            Before that, any total far outside the middle half of the submitted
            totals is pulled in to a fence (not removed), so a few mistyped or
            extreme entries can&apos;t drag the cutoffs. The average and spread
            (standard deviation) are then worked out from every total.
          </p>
          <p className="font-medium text-foreground tabular-nums">
            {workingText(prediction)}
          </p>
        </div>
      </details>
    </div>
  )
}

// The cutoffs as a grade sheet: one row per grade with the totals it
// covers, e.g. A+ | 88 and above, A | 80–87, ... F | below 48.
// The student's own row is filled in, like their bubble. Also used by the
// lab cutoffs (components/lab-cutoffs.tsx).
export function GradeBands({
  bands,
  yours,
}: {
  bands: GradeBand[] // from gradeBands()
  yours: Grade | null // the row to fill in (none before submitting)
}) {
  return (
    <table className="w-full max-w-xs border-2 border-primary text-left">
      <caption className="sr-only">Total out of 100 for each grade</caption>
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
        {bands.map(({ grade, band, limit }) => {
          const mine = grade === yours
          return (
            <tr
              key={grade}
              className={`border-b border-border last:border-b-0 ${mine ? "bg-primary text-primary-foreground" : ""}`}
            >
              <th scope="row" className="px-3 py-1.5 font-extrabold">
                {grade}
                {mine && <span className="sr-only"> (your grade)</span>}
              </th>
              <td className="px-3 py-1.5 font-medium tabular-nums">
                {band}
                {limit && (
                  <span
                    className={`block text-xs font-normal ${mine ? "" : "text-muted-foreground"}`}
                  >
                    {limit} the rule allows
                  </span>
                )}
              </td>
            </tr>
          )
        })}
      </tbody>
    </table>
  )
}
