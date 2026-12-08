// The predicted cutoffs: the lowest total for each grade, and how
// confident that is. Once this browser has submitted, the student's likely
// grade comes first, big (<YourResult>), and their row is marked in the table.
// The numbers come from GET /api/stats; see lib/prediction.ts for how.

import { ChevronDown } from "lucide-react"

import { ShareButton } from "@/components/share-button"
import { YourResult } from "@/components/your-result"
import {
  HIGH_CONFIDENCE_FROM,
  MEDIUM_CONFIDENCE_FROM,
  predictedGrade,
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
        <p className="text-sm text-muted-foreground">
          {CONFIDENCE_TEXT[prediction.confidence]}
        </p>
      </div>

      <div className="flex flex-col gap-1.5">
        <p className="print-label text-muted-foreground">
          Lowest total for each grade, out of 100
        </p>
        <GradeChips
          label="Lowest total for each grade, out of 100"
          chips={[
            ...prediction.cutoffs.map((c) => ({
              grade: c.grade,
              cutoff: String(c.cutoff),
            })),
            // F is anything under E's cutoff: say the number, not "below E".
            {
              grade: "F" as const,
              cutoff: `below ${prediction.cutoffs.at(-1)?.cutoff ?? 35}`,
            },
          ]}
          yours={yourGrade ? [yourGrade] : []}
        />
      </div>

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
            cutoff = average + k × standard deviation, kept between a minimum
            and a maximum for that grade, then rounded up. For example, A+ uses
            k = 2, between 75 and 90.
          </p>
          <p>
            We only know the totals students submitted, so we use their average
            and spread in place of the whole class&apos;s. The fewer
            submissions, the more the real cutoffs could differ by a few marks.
          </p>
        </div>
      </details>
    </div>
  )
}

// The cutoffs as a row of printed chips, e.g. [A+ 88] [A 80] ...
// The student's own grade is filled in, like their bubble. Also used by the
// lab cutoffs (components/lab-cutoffs.tsx).
export function GradeChips({
  label,
  chips,
  yours,
}: {
  label: string // what the numbers are, for screen readers
  chips: { grade: Grade; cutoff: string }[]
  yours: Grade[] // the grades to fill in (none before submitting)
}) {
  return (
    <ul aria-label={label} className="flex flex-wrap gap-1.5">
      {chips.map(({ grade, cutoff }) => {
        const mine = yours.includes(grade)
        return (
          <li
            key={grade}
            className={`flex items-baseline gap-1.5 border-2 border-primary px-2.5 py-1.5 ${mine ? "bg-primary text-primary-foreground" : ""}`}
          >
            <span className="font-extrabold">{grade}</span>
            <span className="text-sm font-medium">{cutoff}</span>
            {mine && <span className="sr-only">(your grade)</span>}
          </li>
        )
      })}
    </ul>
  )
}
