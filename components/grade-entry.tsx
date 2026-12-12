"use client"

// "Results out? Add your grade": shown on a theory subject's page, once
// results are out (GRADE_ENTRY_SEMESTERS in lib/site-config.ts), to a
// student who entered marks from this browser before results. Saving adds
// the grade to that same entry: POST /api/submit with only `finalGrade`,
// which the server checks against the marks it already has.
//
// (A student entering marks for the first time after results picks the
// grade inside the marks form instead.)

import { Check } from "lucide-react"
import { useEffect, useState } from "react"

import { GradeBubbles } from "@/components/grade-bubbles"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { getBrowserId } from "@/lib/browser-id"
import { fetchWithRetry } from "@/lib/fetch-retry"
import type { Grade } from "@/lib/grade-check"
import {
  loadSubmission,
  saveSubmission,
  type SavedSubmission,
} from "@/lib/saved-submission"

type Status =
  | { kind: "idle" }
  | { kind: "sending" }
  | { kind: "saved"; grade: Grade }
  | { kind: "error"; message: string }

export function GradeEntry({
  sem,
  branch,
  subject,
  saved,
  onSaved,
  afterSave,
}: {
  sem: number
  branch: string // branch slug, e.g. "cs"
  subject: string // subject slug, e.g. "machine-learning"
  saved: SavedSubmission // this browser's entry for the subject
  onSaved: (saved: SavedSubmission) => void // remember the new grade
  afterSave?: React.ReactNode // e.g. the "Next subject" link
}) {
  const total = saved.savedTotal
  const [grade, setGrade] = useState<Grade | null>(saved.finalGrade ?? null)
  // A grade saved on an earlier visit shows as saved straight away.
  const [status, setStatus] = useState<Status>(
    saved.finalGrade
      ? { kind: "saved", grade: saved.finalGrade }
      : { kind: "idle" }
  )
  const isSaved = status.kind === "saved" && status.grade === grade

  async function save() {
    if (status.kind === "sending") return
    if (grade === null) {
      setStatus({ kind: "error", message: "Pick the grade you got." })
      return
    }

    setStatus({ kind: "sending" })
    try {
      // Tried twice if the connection drops (lib/fetch-retry.ts).
      const response = await fetchWithRetry("/api/submit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sem,
          branch,
          subject,
          browserId: getBrowserId(),
          finalGrade: grade,
        }),
      })
      if (response.ok) {
        setStatus({ kind: "saved", grade })
        onSaved({ ...saved, finalGrade: grade })
      } else {
        // The API sends { error: "..." }, e.g. "C isn't possible with 100
        // marks. Check your marks and grade."
        const data = await response.json().catch(() => null)
        setStatus({
          kind: "error",
          message: data?.error ?? "Something went wrong. Please try again.",
        })
      }
    } catch (error) {
      console.error("Saving the grade failed:", error)
      setStatus({
        kind: "error",
        message:
          "Couldn't send your grade. If you use an ad blocker or VPN, pause it for this site and try again. Otherwise, check your connection.",
      })
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Results out? Add your grade</CardTitle>
        <CardDescription>
          For your total of {total}. Grades reveal the real cutoffs.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form
          noValidate
          className="flex flex-col gap-4"
          onSubmit={(event) => {
            event.preventDefault()
            save()
          }}
        >
          <div className="flex flex-col gap-2">
            <p id="grade-entry-label" className="print-label">
              Grade you got
            </p>
            <GradeBubbles
              name="grade-entry"
              labelledBy="grade-entry-label"
              value={grade}
              onChange={(picked) => {
                setGrade(picked)
                if (status.kind === "error") setStatus({ kind: "idle" })
              }}
              invalid={status.kind === "error"}
            />
          </div>

          {/* Once saved, the next thing to do is nothing (or share), so the
              button steps back to an outline, as in the marks form. */}
          <Button
            type="submit"
            variant={isSaved ? "outline" : "default"}
            className="h-12 w-full text-base"
            disabled={status.kind === "sending"}
          >
            {status.kind === "sending"
              ? "Saving…"
              : saved.finalGrade || status.kind === "saved"
                ? "Update grade"
                : "Save grade"}
          </Button>

          {isSaved && (
            <p
              role="status"
              className="border-2 border-primary bg-secondary px-4 py-3 text-center text-sm"
            >
              <strong>
                <Check
                  aria-hidden="true"
                  className="mr-1 inline size-4 align-[-0.125em]"
                />
                Saved · {total} / 100 → {status.grade}
              </strong>
              <br />
              Real cutoffs will show on this page once enough grades are in.
            </p>
          )}
          {isSaved && afterSave}
          {status.kind === "error" && (
            <p role="alert" className="text-center text-sm text-destructive">
              {status.message}
            </p>
          )}
        </form>
      </CardContent>
    </Card>
  )
}

// For a semester whose marks entry has closed but whose grade entry is open
// (the page shows <SemesterClosed> instead of the marks form): a student who
// entered marks from this browser can still add or change their grade.
// Shows nothing for anyone else. Only rendered for theory subjects.
export function GradeEntryWhenMarksClosed({
  sem,
  branch,
  subject,
}: {
  sem: number
  branch: string
  subject: string
}) {
  // undefined until localStorage has been read (only possible after the
  // page loads), then this browser's entry or null.
  const [saved, setSaved] = useState<SavedSubmission | null | undefined>()

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- localStorage can only be read after mount
    setSaved(loadSubmission(sem, branch, subject))
  }, [sem, branch, subject])

  if (!saved) return null
  return (
    <GradeEntry
      sem={sem}
      branch={branch}
      subject={subject}
      saved={saved}
      onSaved={(newSaved) => saveSubmission(sem, branch, subject, newSaved)}
    />
  )
}
