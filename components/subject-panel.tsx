"use client"

// Everything below the subject's title: the marks form and the stats.
// It lives in one component because the two talk to each other: after a
// student submits, the stats reload and show where their total falls.
//
// It also loads the stats (GET /api/stats) and uses the first response to
// pick the page's order (lib/panel-layout.ts):
//   - under 15 submissions: the form leads, the stats card follows.
//   - 15 or more: the likely cutoffs (and your grade) lead, then the class
//     stats, and the form is folded into an "Add your marks" card at the end.
// The order is picked once per visit and never changes while the page is
// open.
//
// It also remembers (in this browser's localStorage) what the student
// submitted, so coming back to the page shows their entry again.
//
// Only used for semesters that are open (OPEN_SEMESTERS in
// lib/site-config.ts): the page shows <SemesterClosed> for the others.

import { useEffect, useState } from "react"

import { LabCutoffs } from "@/components/lab-cutoffs"
import { MarksForm } from "@/components/marks-form"
import { PredictedCutoffs } from "@/components/predicted-cutoffs"
import { SubjectStats, type LoadedStats } from "@/components/subject-stats"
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
import {
  LAYOUT_WAIT_MS,
  chooseLayout,
  type PanelLayout,
} from "@/lib/panel-layout"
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

  // The stats, reloaded after every submit (and on "Try again").
  const [stats, setStats] = useState<LoadedStats>(null)

  // The page's order: null until the first stats response (or the wait runs
  // out), then fixed for the rest of the visit.
  const [layout, setLayout] = useState<PanelLayout | null>(null)

  // In the cutoffs-first order the form starts folded away. Once opened it
  // stays open, so a success message is never hidden.
  const [formOpen, setFormOpen] = useState(false)

  useEffect(() => {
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
        if (ignore) return
        setStats({ data })
        // Only the first answer picks the order (`current ??`).
        setLayout(
          (current) =>
            current ?? chooseLayout({ kind: "loaded", enough: data.enough })
        )
      })
      .catch(() => {
        if (ignore) return
        setStats({ error: true })
        setLayout((current) => current ?? chooseLayout({ kind: "error" }))
      })

    return () => {
      ignore = true
    }
  }, [sem, branch, subject, refreshKey])

  // Slow connection: after LAYOUT_WAIT_MS, show the form-first page anyway
  // (the stats card keeps waiting for its numbers).
  useEffect(() => {
    const timer = setTimeout(() => {
      setLayout((current) => current ?? chooseLayout({ kind: "timeout" }))
    }, LAYOUT_WAIT_MS)
    return () => clearTimeout(timer)
  }, [])

  useEffect(() => {
    const stored = loadSubmission(sem, branch, subject)
    // eslint-disable-next-line react-hooks/set-state-in-effect -- localStorage can only be read after mount
    setInitial({ loaded: true, saved: stored })
    setSaved(stored)
  }, [sem, branch, subject])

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
    />
  )
  const formIntro = (
    <CardDescription>
      Marks for {sessionLabel}. Anonymous. Only totals across all students are
      ever shown.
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
        />
      </CardContent>
    </Card>
  )

  // Waiting for the first stats response (at most LAYOUT_WAIT_MS).
  if (layout === null) {
    return <PanelSkeleton />
  }

  if (layout === "cutoffs-first") {
    const editing = saved !== null || initial.saved !== null
    return (
      <>
        {/* 1. The answer: your grade (once submitted), the likely cutoffs
            (fixed ones for labs) with your row marked, and Share. */}
        {structure === "lab" ? (
          <LabCutoffs
            yourTotal={yourTotal}
            yourPercentile={yourPercentile}
            subjectName={subjectName}
          />
        ) : (
          enoughStats?.prediction && (
            <Card>
              <CardHeader>
                <CardTitle>Likely cutoffs</CardTitle>
              </CardHeader>
              <CardContent>
                <PredictedCutoffs
                  prediction={enoughStats.prediction}
                  yourTotal={yourTotal}
                  yourPercentile={yourPercentile}
                  showTitle={false}
                  subjectName={subjectName}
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
        <Card>
          <CardHeader>
            <CardTitle>
              {editing ? "Update your marks" : "Add your marks"}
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
                {editing ? "Update your marks" : "Add your marks"}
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
      <Card>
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

// A quiet placeholder while the first stats response is on its way, about
// the height of the form card, so the page doesn't start out empty.
function PanelSkeleton() {
  return (
    <Card aria-busy="true" aria-label="Loading">
      <CardContent className="flex flex-col gap-4">
        <div className="h-5 w-1/3 rounded bg-muted motion-safe:animate-pulse" />
        <div className="h-4 w-2/3 rounded bg-muted motion-safe:animate-pulse" />
        <div className="h-10 rounded-lg bg-muted motion-safe:animate-pulse" />
        <div className="h-11 rounded-lg bg-muted motion-safe:animate-pulse" />
        <div className="h-11 rounded-lg bg-muted motion-safe:animate-pulse" />
        <div className="h-11 rounded-lg bg-muted motion-safe:animate-pulse" />
      </CardContent>
    </Card>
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
