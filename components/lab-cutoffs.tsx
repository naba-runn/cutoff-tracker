// Grade cutoffs for a lab subject. Labs are graded on fixed cutoffs (A+ 90,
// A 80, … E 40), not on the class average, so there's nothing to predict:
// the table shows straight away, with no minimum number of submissions, and
// a student who has submitted sees the exact grade their total gets.
// See LAB_CUTOFFS in lib/prediction.ts.

import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { GradeChips } from "@/components/predicted-cutoffs"
import { ShareButton } from "@/components/share-button"
import { YourResult } from "@/components/your-result"
import { LAB_CUTOFFS, labGrade } from "@/lib/prediction"

type LabCutoffsProps = {
  yourTotal: number | null // set once this browser has submitted
  yourPercentile?: number | null // from the student's last submit
  // Given when this card is the page's main answer: adds a Share button.
  subjectName?: string
}

export function LabCutoffs({
  yourTotal,
  yourPercentile = null,
  subjectName,
}: LabCutoffsProps) {
  const yourGrade = yourTotal === null ? null : labGrade(yourTotal)

  return (
    <Card>
      <CardHeader>
        <CardTitle>Grade cutoffs</CardTitle>
        <CardDescription>
          Lab subjects use fixed cutoffs, not the class average.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        {/* Your grade first: it's what you came for. */}
        {yourTotal !== null && yourGrade !== null && (
          <YourResult
            grade={yourGrade}
            exact
            total={yourTotal}
            percentile={yourPercentile}
          />
        )}
        <GradeChips
          label="Cutoff for each grade (total out of 100)"
          chips={[
            ...LAB_CUTOFFS.map((c) => ({
              grade: c.grade,
              cutoff: String(c.cutoff),
            })),
            { grade: "F" as const, cutoff: "below 40" },
          ]}
          yours={yourGrade ? [yourGrade] : []}
        />

        {subjectName && (
          <ShareButton subjectName={subjectName} variant="default" />
        )}
      </CardContent>
    </Card>
  )
}
