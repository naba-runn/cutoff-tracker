"use client"

// Everything below the subject's title: the marks form and the stats.
// It lives in one component because the two talk to each other: after a
// student submits, the stats reload and show where their total falls.

import { useState } from "react"

import { MarksForm, type SubmitResult } from "@/components/marks-form"
import { SubjectStats } from "@/components/subject-stats"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"

type SubjectPanelProps = {
  sem: number
  branch: string
  subject: string
}

export function SubjectPanel({ sem, branch, subject }: SubjectPanelProps) {
  // Bumped after every submit, which makes <SubjectStats> fetch again.
  const [refreshKey, setRefreshKey] = useState(0)
  // This student's latest result (null until they submit).
  const [result, setResult] = useState<SubmitResult | null>(null)

  function handleSubmitted(newResult: SubmitResult) {
    setResult(newResult)
    setRefreshKey((k) => k + 1)
  }

  return (
    <>
      <Card>
        <CardHeader>
          <CardTitle>Add your marks</CardTitle>
          <CardDescription>
            Anonymous. Only totals across all students are ever shown.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <MarksForm
            sem={sem}
            branch={branch}
            subject={subject}
            onSubmitted={handleSubmitted}
          />
        </CardContent>
      </Card>

      {result && <YourPosition result={result} />}

      <Card>
        <CardHeader>
          <CardTitle>Class stats</CardTitle>
        </CardHeader>
        <CardContent>
          <SubjectStats
            sem={sem}
            branch={branch}
            subject={subject}
            refreshKey={refreshKey}
            yourTotal={result?.total ?? null}
          />
        </CardContent>
      </Card>
    </>
  )
}

function YourPosition({ result }: { result: SubmitResult }) {
  return (
    <Card>
      <CardContent className="flex flex-col gap-1">
        <p className="text-sm text-muted-foreground">Your total</p>
        <p className="text-3xl font-semibold tabular-nums">
          {result.total}
          <span className="text-base font-normal text-muted-foreground">
            {" "}
            / 100
          </span>
        </p>
        {result.percentile !== null ? (
          <p className="text-sm">
            Higher than <strong>{result.percentile}%</strong> of other
            submissions.
          </p>
        ) : (
          <p className="text-sm text-muted-foreground">
            Your position will show once this subject has enough submissions.
          </p>
        )}
      </CardContent>
    </Card>
  )
}
