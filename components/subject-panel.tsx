"use client"

// Everything below the subject's title: the marks form and the stats.
// It lives in one component because the two talk to each other: after a
// student submits, the stats reload and show where their total falls.
//
// It also remembers (in this browser's localStorage) what the student
// submitted, so coming back to the page shows their entry again.
//
// Only semesters running this session take submissions (see lib/session.ts).
// For the others it shows "Submissions open in <month>" instead of the form.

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
import { isSemesterOpen, semesterOpensIn, sessionMonths } from "@/lib/session"

type SubjectPanelProps = {
  sem: number
  branch: string
  subject: string
}

export function SubjectPanel({ sem, branch, subject }: SubjectPanelProps) {
  // Bumped after every submit, which makes <SubjectStats> fetch again.
  const [refreshKey, setRefreshKey] = useState(0)

  // This student's entry for this subject (null if they haven't submitted).
  const [saved, setSaved] = useState<SavedSubmission | null>(null)

  // What the form should start with, worked out once after the page loads:
  //   - the saved entry from localStorage (which doesn't exist while the page
  //     is being built on the server, so it can't be read any earlier), and
  //   - whether this semester is open, and the current session's months.
  //     These depend on today's date, and the page is built ahead of time,
  //     so they must be worked out in the browser, not at build time.
  const [initial, setInitial] = useState<{
    loaded: boolean
    saved: SavedSubmission | null
    open: boolean
    months: string // e.g. "Jul–Dec 2026"
  }>({ loaded: false, saved: null, open: true, months: "" })

  useEffect(() => {
    const stored = loadSubmission(sem, branch, subject)
    // eslint-disable-next-line react-hooks/set-state-in-effect -- localStorage and today's date can only be read after mount
    setInitial({
      loaded: true,
      saved: stored,
      open: isSemesterOpen(sem),
      months: sessionMonths(),
    })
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
            {initial.open && initial.months && (
              <>Marks for this semester ({initial.months}). </>
            )}
            Anonymous. Only totals across all students are ever shown.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {initial.open ? (
            // `key` makes React rebuild the form once the saved entry has
            // been read, so it starts with those values filled in.
            <MarksForm
              key={initial.loaded ? "loaded" : "loading"}
              sem={sem}
              branch={branch}
              subject={subject}
              saved={initial.saved}
              onSubmitted={handleSubmitted}
            />
          ) : (
            <p className="text-sm text-muted-foreground">
              Submissions open in {semesterOpensIn(sem)}.
            </p>
          )}
        </CardContent>
      </Card>

      {saved && <YourPosition saved={saved} />}

      <Card>
        <CardHeader>
          <CardTitle>Class stats</CardTitle>
        </CardHeader>
        <CardContent>
          {initial.open ? (
            <SubjectStats
              sem={sem}
              branch={branch}
              subject={subject}
              refreshKey={refreshKey}
              yourTotal={saved?.savedTotal ?? null}
            />
          ) : (
            // Stats only cover the current session, and nobody can submit
            // for this semester yet, so there's nothing to show (or share).
            <p className="text-sm text-muted-foreground">
              Stats appear once submissions open.
            </p>
          )}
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
