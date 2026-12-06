"use client"

// Everything below the subject's title: the marks form and the stats.
// It lives in one component because the two talk to each other: after a
// student submits, the stats reload and show where their total falls.
//
// It also remembers (in this browser's localStorage) what the student
// submitted, so coming back to the page shows their entry again.
//
// Only used for semesters that are open this session: the page shows
// <SemesterClosed> instead for the others (see lib/session.ts).

import { useEffect, useState } from "react"

import { MarksForm } from "@/components/marks-form"
import { SubjectStats } from "@/components/subject-stats"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import {
  loadSubmission,
  saveSubmission,
  type SavedSubmission,
} from "@/lib/saved-submission"

type SubjectPanelProps = {
  sem: number
  branch: string
  subject: string
  months: string // the current session's months, e.g. "Jul–Dec 2026"
}

export function SubjectPanel({
  sem,
  branch,
  subject,
  months,
}: SubjectPanelProps) {
  // Bumped after every submit, which makes <SubjectStats> fetch again.
  const [refreshKey, setRefreshKey] = useState(0)

  // This student's entry for this subject (null if they haven't submitted).
  const [saved, setSaved] = useState<SavedSubmission | null>(null)

  // What the form should start with. Read from localStorage once, after the
  // page loads (localStorage doesn't exist while the page is being built on
  // the server, so it can't be read any earlier).
  const [initial, setInitial] = useState<{
    loaded: boolean
    saved: SavedSubmission | null
  }>({ loaded: false, saved: null })

  useEffect(() => {
    const stored = loadSubmission(sem, branch, subject)
    // eslint-disable-next-line react-hooks/set-state-in-effect -- localStorage can only be read after mount
    setInitial({ loaded: true, saved: stored })
    setSaved(stored)
  }, [sem, branch, subject])

  function handleSubmitted(newSaved: SavedSubmission) {
    saveSubmission(sem, branch, subject, newSaved)
    setSaved(newSaved)
    setRefreshKey((k) => k + 1)
  }

  return (
    <>
      <Card>
        <CardHeader>
          <CardTitle>Add your marks</CardTitle>
          <CardDescription>
            Marks for this semester ({months}). Anonymous. Only totals across
            all students are ever shown.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {/* `key` makes React rebuild the form once the saved entry has been
              read, so it starts with those values filled in. */}
          <MarksForm
            key={initial.loaded ? "loaded" : "loading"}
            sem={sem}
            branch={branch}
            subject={subject}
            saved={initial.saved}
            onSubmitted={handleSubmitted}
          />
        </CardContent>
      </Card>

      {saved && <YourPosition saved={saved} />}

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
            yourTotal={saved?.savedTotal ?? null}
          />
        </CardContent>
      </Card>
    </>
  )
}

function YourPosition({ saved }: { saved: SavedSubmission }) {
  return (
    <Card>
      <CardContent className="flex flex-col gap-1">
        <p className="text-sm text-muted-foreground">Your total</p>
        <p className="text-3xl font-semibold tabular-nums">
          {saved.savedTotal}
          <span className="text-base font-normal text-muted-foreground">
            {" "}
            / 100
          </span>
        </p>
        {saved.percentile !== null ? (
          <p className="text-sm">
            Higher than <strong>{saved.percentile}%</strong> of other
            submissions{" "}
            <span className="text-muted-foreground">
              (when you last submitted)
            </span>
            .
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
