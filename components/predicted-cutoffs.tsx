// The predicted cutoffs as a grade sheet (A+ 88 and above, A 80–87, ...),
// how confident that is, and the working behind them. A cutoff held at its
// cap or floor says "(max)" or "(min)". Once this browser has submitted, the
// student's likely grade comes first, big (<YourResult>), and their row is
// marked in the table.
// After results (`gradesSoFar` given), a box above the table says these are
// still predictions, and a student who added their grade sees that grade
// instead of a likely one.
// The numbers come from GET /api/stats; see lib/prediction.ts for how.

import { ChevronDown } from "lucide-react"

import { ShareButton } from "@/components/share-button"
import { YourResult } from "@/components/your-result"
import {
  HIGH_CONFIDENCE_FROM,
  MEDIUM_CONFIDENCE_FROM,
  cappedCount,
  gradeBands,
  predictedGrade,
  workingText,
  type Clamp,
  type GradeBand,
  type Confidence,
  type Grade,
  type Prediction,
} from "@/lib/prediction"
import type { Grade as FinalGrade } from "@/lib/grade-check"

const RULE_SOURCE_URL = "https://www.desmos.com/calculator/lpjvq1sdv4"

// From this many grades at their cap, one note explains why (rather than
// leaving students to wonder why everything says "max").
const MOSTLY_CAPPED_FROM = 3

const CONFIDENCE_TEXT: Record<Confidence, string> = {
  low: `Low confidence: fewer than ${MEDIUM_CONFIDENCE_FROM} submissions`,
  medium: `Medium confidence: ${MEDIUM_CONFIDENCE_FROM}–${HIGH_CONFIDENCE_FROM - 1} submissions`,
  high: `High confidence: ${HIGH_CONFIDENCE_FROM}+ submissions`,
}

type PredictedCutoffsProps = {
  prediction: Prediction
  yourTotal: number | null // set once this browser has submitted
  yourPercentile?: number | null // from the student's last submit
  // False when a card title above already says "Predicted cutoffs".
  showTitle?: boolean
  // Given when this is the page's main answer: adds a Share button.
  subjectName?: string
  // The grade this browser reported after results, if any.
  reportedGrade?: FinalGrade | null
  // How many students have added a grade. null before results (and while
  // real cutoffs are switched off): then nothing is promised.
  gradesSoFar?: number | null
}

export function PredictedCutoffs({
  prediction,
  yourTotal,
  yourPercentile = null,
  showTitle = true,
  subjectName,
  reportedGrade = null,
  gradesSoFar = null,
}: PredictedCutoffsProps) {
  // A reported grade beats a guess: no likely grade, and no row filled in
  // (the predicted row could disagree with what they actually got).
  const likelyGrade: Grade | null =
    yourTotal === null || reportedGrade !== null
      ? null
      : predictedGrade(yourTotal, prediction.cutoffs)

  return (
    <div className="flex flex-col gap-3">
      {/* Your likely grade first: it's what you came for. */}
      {yourTotal !== null && (
        <YourResult
          grade={reportedGrade ?? likelyGrade!}
          exact={reportedGrade !== null}
          total={yourTotal}
          percentile={yourPercentile}
        />
      )}

      {gradesSoFar !== null && <StillPredicted gradesSoFar={gradesSoFar} />}

      <div className="flex flex-col gap-1">
        {showTitle && (
          <h3 className="text-sm font-medium">Predicted cutoffs</h3>
        )}
        <p className="text-sm text-pretty text-muted-foreground">
          {CONFIDENCE_TEXT[prediction.confidence]}
        </p>
      </div>

      {cappedCount(prediction.cutoffs) >= MOSTLY_CAPPED_FROM && (
        <p className="border-2 border-dashed border-primary px-3 py-2 text-sm text-pretty">
          Most cutoffs here are at their maximum. That usually means scores here
          run high, or mostly high scorers have submitted so far. Real cutoffs
          may be lower.
        </p>
      )}

      <GradeBands bands={gradeBands(prediction.cutoffs)} yours={likelyGrade} />

      {/* The bias note sits right under the table, readable, not small print. */}
      <p className="bg-secondary px-3 py-2 text-sm text-pretty">
        <span className="font-bold">Unofficial estimate</span> from
        self-reported marks. People who did well submit more often, so these
        cutoffs may be higher than the real ones.
      </p>

      {subjectName && (
        <ShareButton subjectName={subjectName} variant="default" />
      )}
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
          <p>
            The formula&apos;s multipliers come from MIT&apos;s former ADA at
            orientation. The upper limits (A+ 90 … E 50) come from students, not
            an official document.
          </p>
        </div>
      </details>
    </div>
  )
}

// After results, before there are real cutoffs: says what the table below
// is, what will replace it, and that added grades are being counted.
function StillPredicted({ gradesSoFar }: { gradesSoFar: number }) {
  return (
    <div className="border-2 border-primary px-3 py-2 text-sm text-pretty">
      <p className="font-bold">
        These are predictions from marks, not real cutoffs
      </p>
      <p>
        Real cutoffs, worked out from students&apos; actual grades, will replace
        this table once enough grades come in.{" "}
        {gradesSoFar === 0
          ? "No grades added yet."
          : gradesSoFar === 1
            ? "1 grade added so far."
            : `${gradesSoFar} grades added so far.`}
      </p>
    </div>
  )
}

// The cutoffs as a grade sheet: one row per grade with the totals it
// covers, e.g. A+ | 88 and above, A | 80–87, ... F | below 48. A cutoff held
// at its cap reads "90 (max)", at its floor "35 (min)", in a muted style.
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
        {bands.map(({ grade, from, to, clamp }) => {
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
                {from === null && to === null && "none"}
                {from === null && to !== null && `below ${to + 1}`}
                {from !== null && (
                  <>
                    <CutoffNumber value={from} clamp={clamp} mine={mine} />
                    {to === null ? " and above" : to > from ? `–${to}` : ""}
                  </>
                )}
              </td>
            </tr>
          )
        })}
      </tbody>
    </table>
  )
}

// A cutoff number, with "(max)" / "(min)" when it was held at a limit.
function CutoffNumber({
  value,
  clamp,
  mine,
}: {
  value: number
  clamp: Clamp
  mine: boolean // on the filled-in row: keep the row's text colour
}) {
  if (clamp === null) return <>{value}</>
  const muted = mine ? "opacity-80" : "text-muted-foreground"
  return (
    <span className={muted}>
      {value}{" "}
      <span className="text-xs font-semibold">
        ({clamp === "cap" ? "max" : "min"})
      </span>
    </span>
  )
}
