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
import { LAB_CUTOFFS, labGrade } from "@/lib/prediction"

export function LabCutoffs({ yourTotal }: { yourTotal: number | null }) {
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
        {yourTotal !== null && (
          <p className="rounded-lg bg-muted px-3 py-2 text-sm">
            Your total {yourTotal}: <strong>{labGrade(yourTotal)}</strong>
          </p>
        )}
        <div className="overflow-hidden rounded-lg border">
          <table className="w-full text-sm">
            <thead className="bg-muted text-xs text-muted-foreground">
              <tr>
                <th className="px-3 py-2 text-left font-medium">Grade</th>
                <th className="px-3 py-2 text-right font-medium">
                  Cutoff (total)
                </th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {LAB_CUTOFFS.map((c) => (
                <tr key={c.grade}>
                  <td className="px-3 py-2 font-medium">{c.grade}</td>
                  <td className="px-3 py-2 text-right tabular-nums">
                    {c.cutoff}
                  </td>
                </tr>
              ))}
              <tr>
                <td className="px-3 py-2 font-medium">F</td>
                <td className="px-3 py-2 text-right text-muted-foreground">
                  below 40
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </CardContent>
    </Card>
  )
}
