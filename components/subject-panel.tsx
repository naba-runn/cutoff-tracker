"use client"

// Everything below the subject's title: the marks form and the stats.
// It lives in one component because the two talk to each other: after a
// student submits, the stats reload and show where their total falls.
//
// The stats come with the page (rendered on the server, `initialStats`) and
// pick the page's order (lib/panel-layout.ts):
//   - under 15 submissions: the form leads, the stats card follows.
//   - 15 or more: the likely cutoffs (and your grade) lead, then the class
//     stats, and the form is folded into an "Add your marks" card at the end.
// The order is picked once per visit and never changes while the page is
// open. The stats are fetched again (GET /api/stats) only after a submit,
// on "Try again", or if the server couldn't load them.
//
// It also remembers (in this browser's localStorage) what the student
// submitted, so coming back to the page shows their entry again.
//
// After results (`gradeEntryOpen`, theory subjects only): the form also asks
// for the grade, and a student who entered marks before results gets a
// "Results out? Add your grade" box at the top (<GradeEntry>).
//
// Only used for semesters that are open (OPEN_SEMESTERS in
// lib/site-config.ts): the page shows <SemesterClosed> for the others.

import { useEffect, useState } from "react"

import { GradeEntry } from "@/components/grade-entry"
import { LabCutoffs } from "@/components/lab-cutoffs"
import { MarksForm } from "@/components/marks-form"
import { NextSubject } from "@/components/next-subject"
import { PredictedCutoffs } from "@/components/predicted-cutoffs"
import { RealCutoffsView } from "@/components/real-cutoffs"
import { SubjectStats, type LoadedStats } from "@/components/subject-stats"
import { DigitBoxes } from "@/components/your-result"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import type { Structure } from "@/lib/marks"
import { gradePhrase } from "@/lib/prediction"
import { hasRealCutoff } from "@/lib/real-cutoffs"
import { chooseLayout } from "@/lib/panel-layout"
import {
  loadSubmission,
  saveSubmission,
  type SavedSubmission,
} from "@/lib/saved-submission"
import type { StatsResponse } from "@/lib/stats"

type SubjectPanelProps = {
  sem: number
  branch: string
  subject: string
  subjectName: string // e.g. "Data Structures"
  structure: Structure // theory (20/30/50) or lab (60/40)
  sessionLabel: string // the current session, e.g. "2026-27 odd semester"
  // The stats as the server loaded them with the page, or null if it
  // couldn't (then the browser asks /api/stats itself).
  initialStats: StatsResponse | null
  // Results are out for this semester (GRADE_ENTRY_SEMESTERS).
  gradeEntryOpen: boolean
  // The branch's core subjects, for the "Next subject" link after saving.
  coreSubjects: { slug: string; name: string }[]
}

export function SubjectPanel({
  sem,
  branch,
  subject,
  subjectName,
  structure,
  sessionLabel,
  initialStats,
  gradeEntryOpen,
  coreSubjects,
}: SubjectPanelProps) {
  // Bumped after every submit (and on "Try again"), which fetches the stats
  // again. Starts at 1, so it fetches once straight away, only when the
  // server couldn't send stats with the page.
  const [refreshKey, setRefreshKey] = useState(initialStats === null ? 1 : 0)

  // This student's entry for this subject (null if they haven't submitted).
  const [saved, setSaved] = useState<SavedSubmission | null>(null)

  // What the form should start with. Read from localStorage once, after the
  // page loads (localStorage doesn't exist while the page is being built on
  // the server, so it can't be read any earlier).
  const [initial, setInitial] = useState<{
    loaded: boolean
    saved: SavedSubmission | null
  }>({ loaded: false, saved: null })

  // The stats: the server's to start with, then reloaded after every submit.
  const [stats, setStats] = useState<LoadedStats>(
    initialStats === null ? null : { data: initialStats }
  )

  // The page's order, picked from the server's stats and fixed for the rest
  // of the visit. Worked out from props alone, so the server and the
  // browser agree on it.
  const [layout] = useState(() =>
    chooseLayout(
      initialStats === null
        ? { kind: "error" }
        : { kind: "loaded", enough: initialStats.enough }
    )
  )

  // In the cutoffs-first order the form starts folded away. Once opened it
  // stays open, so a success message is never hidden.
  const [formOpen, setFormOpen] = useState(false)

  useEffect(() => {
    if (refreshKey === 0) return // the server's stats are still current

    // If the component re-renders before this request finishes, ignore its
    // result so an old response can't overwrite a newer one.
    let ignore = false
    const query = new URLSearchParams({ sem: String(sem), branch, subject })

    fetch(`/api/stats?${query}`)
      .then((response) => {
        if (!response.ok) throw new Error(`HTTP ${response.status}`)
        return response.json()
      })
      .then((data: StatsResponse) => {
        if (!ignore) setStats({ data })
      })
      .catch(() => {
        if (!ignore) setStats({ error: true })
      })

    return () => {
      ignore = true
    }
  }, [sem, branch, subject, refreshKey])

  useEffect(() => {
    const stored = loadSubmission(sem, branch, subject)
    // eslint-disable-next-line react-hooks/set-state-in-effect -- localStorage can only be read after mount
    setInitial({ loaded: true, saved: stored })
    setSaved(stored)
    // Results are out and this browser has no entry yet: open the form, so
    // the grade question is on the page, not behind a button.
    if (stored === null && gradeEntryOpen && structure === "theory") {
      setFormOpen(true)
    }
  }, [sem, branch, subject, gradeEntryOpen, structure])

  // Arriving from "Next subject" (…#add): go straight to the form.
  useEffect(() => {
    if (window.location.hash !== "#add") return
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the hash can only be read after mount
    setFormOpen(true)
    requestAnimationFrame(() => {
      document.getElementById("add")?.scrollIntoView({ block: "start" })
    })
  }, [])

  // Grades are for theory subjects only (labs have fixed cutoffs).
  const askGrade = gradeEntryOpen && structure === "theory"

  function handleGradeSaved(newSaved: SavedSubmission) {
    saveSubmission(sem, branch, subject, newSaved)
    setSaved(newSaved)
    setRefreshKey((k) => k + 1) // so the grade count includes this one
  }

  function handleSubmitted(newSaved: SavedSubmission) {
    saveSubmission(sem, branch, subject, newSaved)
    setSaved(newSaved)
    setFormOpen(true)
    setRefreshKey((k) => k + 1)
  }

  // Unfolds the form and puts the cursor in its first box, since the
  // student just asked to type their marks.
  function openForm() {
    setFormOpen(true)
    requestAnimationFrame(() => {
      document.querySelector<HTMLInputElement>("#marks-form input")?.focus()
    })
  }

  function retryStats() {
    setStats(null)
    setRefreshKey((k) => k + 1)
  }

  const yourTotal = saved?.savedTotal ?? null
  const yourPercentile = saved?.percentile ?? null
  const enoughStats =
    stats !== null && "data" in stats && stats.data.enough ? stats.data : null

  // For the form's success message: e.g. "likely A" (theory, once the
  // stats have a prediction) or "grade A" (labs).
  function describeGrade(total: number): string | null {
    if (structure !== "lab" && enoughStats === null) return null
    return gradePhrase(
      total,
      structure === "lab",
      enoughStats?.prediction ?? null
    )
  }

  const nextLink = (
    <NextSubject
      sem={sem}
      branch={branch}
      current={subject}
      subjects={coreSubjects}
    />
  )

  // The marks form. `key` makes React rebuild it once the saved entry has
  // been read, so it starts with those values filled in.
  const form = (
    <MarksForm
      key={initial.loaded ? "loaded" : "loading"}
      sem={sem}
      branch={branch}
      subject={subject}
      subjectName={subjectName}
      structure={structure}
      saved={initial.saved}
      onSubmitted={handleSubmitted}
      describeGrade={describeGrade}
      askGrade={askGrade}
      afterSave={nextLink}
    />
  )

  // For a student who entered marks before results and hasn't added the
  // grade yet: the one thing to do now, so it goes first. (Picked from the
  // entry as it was when the page opened, so it stays put once saved.)
  const gradeEntry = askGrade &&
    initial.saved !== null &&
    initial.saved.finalGrade === undefined && (
      <GradeEntry
        sem={sem}
        branch={branch}
        subject={subject}
        saved={initial.saved}
        onSaved={handleGradeSaved}
        afterSave={nextLink}
      />
    )
  const formIntro = (
    <CardDescription>
      {sessionLabel}. Anonymous: only class totals are shown.
    </CardDescription>
  )

  const statsCard = (
    <Card>
      <CardHeader>
        <CardTitle>Class stats</CardTitle>
      </CardHeader>
      <CardContent>
        <SubjectStats
          loaded={stats}
          onRetry={retryStats}
          subjectName={subjectName}
          structure={structure}
          yourTotal={yourTotal}
          // In the cutoffs-first order they have their own card at the top.
          showPrediction={layout !== "cutoffs-first"}
          yourGrade={saved?.finalGrade ?? null}
          resultsOut={askGrade}
        />
      </CardContent>
    </Card>
  )

  if (layout === "cutoffs-first") {
    const editing = saved !== null || initial.saved !== null
    return (
      <>
        {gradeEntry}

        {/* 1. The answer: your grade (once submitted), the likely cutoffs
            (fixed ones for labs) with your row marked, and Share. */}
        {structure === "lab" ? (
          <LabCutoffs
            yourTotal={yourTotal}
            yourPercentile={yourPercentile}
            subjectName={subjectName}
          />
        ) : enoughStats?.realCutoffs &&
          hasRealCutoff(enoughStats.realCutoffs) ? (
          // After results: the real cutoffs are the headline, with the
          // prediction folded away underneath.
          <Card>
            <CardHeader>
              <CardTitle>Real cutoffs</CardTitle>
            </CardHeader>
            <CardContent>
              <RealCutoffsView
                real={enoughStats.realCutoffs}
                prediction={enoughStats.prediction}
                yourGrade={saved?.finalGrade ?? null}
                yourTotal={yourTotal}
                yourPercentile={yourPercentile}
                subjectName={subjectName}
              />
            </CardContent>
          </Card>
        ) : (
          enoughStats?.prediction && (
            <Card>
              <CardHeader>
                <CardTitle>Predicted cutoffs</CardTitle>
              </CardHeader>
              <CardContent>
                <PredictedCutoffs
                  prediction={enoughStats.prediction}
                  yourTotal={yourTotal}
                  yourPercentile={yourPercentile}
                  showTitle={false}
                  subjectName={subjectName}
                  reportedGrade={saved?.finalGrade ?? null}
                  gradesSoFar={
                    askGrade ? (enoughStats.realCutoffs?.graded ?? null) : null
                  }
                />
              </CardContent>
            </Card>
          )
        )}

        {/* (No separate "Your total" card here: the answer card above
            already shows the total and percentile.) */}

        {/* 2. The class stats. */}
        {statsCard}

        {/* 3. The form, folded away until asked for. */}
        <Card id="add" className="scroll-mt-4">
          <CardHeader>
            <CardTitle>
              {editing
                ? "Update your marks"
                : askGrade
                  ? "Add your marks and grade"
                  : "Add your marks"}
            </CardTitle>
            {formIntro}
          </CardHeader>
          <CardContent>
            {formOpen ? (
              <div id="marks-form">{form}</div>
            ) : (
              // Outline when editing: a returning student most likely came
              // to check or share, and Share (above) has the accent colour.
              <Button
                type="button"
                variant={editing ? "outline" : "default"}
                className="h-11 w-full text-base"
                onClick={openForm}
              >
                {editing
                  ? "Update your marks"
                  : askGrade
                    ? "Add your marks and grade"
                    : "Add your marks"}
              </Button>
            )}
          </CardContent>
        </Card>
      </>
    )
  }

  // form-first: the subject needs more submissions, so adding yours leads.
  return (
    <>
      {gradeEntry}

      <Card id="add" className="scroll-mt-4">
        <CardHeader>
          <CardTitle>Add your marks</CardTitle>
          {formIntro}
        </CardHeader>
        <CardContent>{form}</CardContent>
      </Card>

      {/* Labs show the total in their cutoffs card below instead. */}
      {saved && structure !== "lab" && <YourPosition saved={saved} />}

      {/* Labs: fixed cutoffs and the student's exact grade. */}
      {structure === "lab" && (
        <LabCutoffs yourTotal={yourTotal} yourPercentile={yourPercentile} />
      )}

      {statsCard}
    </>
  )
}

function YourPosition({ saved }: { saved: SavedSubmission }) {
  return (
    <Card>
      <CardContent className="flex flex-col gap-2">
        <p className="print-label">Your total, out of 100</p>
        <DigitBoxes value={saved.savedTotal} />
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
