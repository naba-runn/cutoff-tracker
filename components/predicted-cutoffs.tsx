// The predicted cutoffs: the likely range of each grade's cutoff and how
// confident that is. Once this browser has submitted, the student's likely
// grade comes first, big (<YourResult>), and their row is marked in the table.
// The numbers come from GET /api/stats; see lib/prediction.ts for how.

import { ShareButton } from "@/components/share-button"
import { YourResult } from "@/components/your-result"
import {
  HIGH_CONFIDENCE_FROM,
  MEDIUM_CONFIDENCE_FROM,
  gradeRangeText,
  gradesBetween,
  predictedGradeRange,
  type Grade,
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
  const yourGrades =
    yourTotal === null
      ? null
      : predictedGradeRange(yourTotal, prediction.cutoffs)
  // The table rows to mark as "you" (one, or two on a boundary).
  const yourRows: Grade[] = yourGrades ? gradesBetween(yourGrades) : []

  return (
    <div className="flex flex-col gap-3">
      {/* Your likely grade first: it's what you came for. */}
      {yourTotal !== null && yourGrades !== null && (
        <YourResult
          grade={gradeRangeText(yourGrades)}
          exact={false}
          total={yourTotal}
          percentile={yourPercentile}
        />
      )}

      <div className="flex flex-col gap-1">
        {showTitle && (
          <h3 className="text-sm font-medium">Predicted cutoffs</h3>
        )}
        <p className="text-xs text-muted-foreground">
          {CONFIDENCE_TEXT[prediction.confidence]}
        </p>
      </div>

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
              <GradeRow
                key={range.grade}
                grade={range.grade}
                yours={yourRows.includes(range.grade)}
              >
                <span className="tabular-nums">{rangeText(range)}</span>
              </GradeRow>
            ))}
            <GradeRow grade="F" yours={yourRows.includes("F")}>
              <span className="text-muted-foreground">below E</span>
            </GradeRow>
          </tbody>
        </table>
      </div>

      {subjectName && (
        <ShareButton subjectName={subjectName} variant="default" />
      )}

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

// One row of a cutoff table. The student's own grade gets the accent tint
// and a "you" tag, like their bar in the histogram. Also used by the lab
// table (components/lab-cutoffs.tsx).
export function GradeRow({
  grade,
  yours,
  children,
}: {
  grade: Grade
  yours: boolean
  children: React.ReactNode // the cutoff cell's contents
}) {
  return (
    <tr className={yours ? "bg-primary/10" : undefined}>
      <td className="px-3 py-2 font-medium">
        {grade}
        {yours && (
          <span className="ml-2 text-xs font-semibold text-primary">you</span>
        )}
      </td>
      <td className="px-3 py-2 text-right">{children}</td>
    </tr>
  )
}
