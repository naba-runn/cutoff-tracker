"use client"

// Everything below the subject's title: the marks form and the stats.
// It lives in one component because the two talk to each other: after a
// student submits, the stats reload and show where their total falls.
//
// It also remembers (in this browser's localStorage) what the student
// submitted, so coming back to the page shows their entry again.
//
// Only used for semesters that are open (OPEN_SEMESTERS in
// lib/site-config.ts): the page shows <SemesterClosed> for the others.

import { useEffect, useState } from "react"

import { LabCutoffs } from "@/components/lab-cutoffs"
import { MarksForm } from "@/components/marks-form"
import { SubjectStats } from "@/components/subject-stats"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import type { Structure } from "@/lib/marks"
import {
  loadSubmission,
  saveSubmission,
  type SavedSubmission,
} from "@/lib/saved-submission"

type SubjectPanelProps = {
  sem: number
  branch: string
  subject: string
  subjectName: string // e.g. "Data Structures"
  structure: Structure // theory (20/30/50) or lab (60/40)
  sessionLabel: string // the current session, e.g. "2026-27 odd semester"
}

export function SubjectPanel({
  sem,
  branch,
  subject,
  subjectName,
  structure,
  sessionLabel,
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
            Marks for {sessionLabel}. Anonymous. Only totals across all students
            are ever shown.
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
            subjectName={subjectName}
            structure={structure}
            saved={initial.saved}
            onSubmitted={handleSubmitted}
          />
        </CardContent>
      </Card>

      {saved && <YourPosition saved={saved} />}

      {/* Labs: fixed cutoffs and the student's exact grade. */}
      {structure === "lab" && (
        <LabCutoffs yourTotal={saved?.savedTotal ?? null} />
      )}

      <Card>
        <CardHeader>
          <CardTitle>Class stats</CardTitle>
        </CardHeader>
        <CardContent>
          <SubjectStats
            sem={sem}
            branch={branch}
            subject={subject}
            subjectName={subjectName}
            structure={structure}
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
