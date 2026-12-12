"use client"

// The form where a student enters their marks for one subject.
//
// Two ways to enter marks (switch with one tap on the toggle at the top):
// "Total only" is the default: most students remember their total.
//   - "breakdown": the subject's components, which depend on its structure:
//       theory: internal (/20) + mid-sem (/30) + end-sem (/50)
//       lab:    internal (/60) + end-sem (/40), no separate mid-sem
//   - "total":     just the final total (/100)
//
// Every mark is rounded UP to a whole number (see lib/marks.ts). The rounding
// shown here is just a preview: the server redoes it before saving.
//
// After results (`askGrade`, theory subjects only), the form also asks for
// the grade the student got, as a row of bubbles, and sends it with the
// marks; the server refuses a grade that can't go with the total.
//
// Submitting sends the marks to POST /api/submit, which saves them to Supabase.
// If `saved` is given (this browser submitted before), the form starts filled
// in with those marks and the button says "Update".
//
// Bot check: see components/use-turnstile.tsx.

import { Check } from "lucide-react"
import { useState } from "react"

import { GradeBubbles } from "@/components/grade-bubbles"
import { ShareButton } from "@/components/share-button"
import { Button } from "@/components/ui/button"
import {
  Field,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { getBrowserId } from "@/lib/browser-id"
import type { Grade } from "@/lib/grade-check"
import {
  MARK_STRUCTURES,
  TOTAL_MAX,
  breakdownProgress,
  roundUp,
  validateMarkText,
  type ComponentKey,
  type Mode,
  type Structure,
} from "@/lib/marks"
import { Bubble } from "@/components/omr"
import { fetchWithRetry } from "@/lib/fetch-retry"
import type { SavedSubmission } from "@/lib/saved-submission"
import { MIN_SUBMISSIONS } from "@/lib/stats"
import { useTurnstile } from "@/components/use-turnstile"

// The Breakdown / Total only switch. The chosen option is filled in with the
// primary colour (like the Submit button), so it's obvious which mode is on,
// even on a dim phone screen in sunlight. The default faint grey tint was
// almost invisible.
// Each option is a bubble and its label, like the rest of the sheet; the
// chosen one is filled in.
const TOGGLE_ITEM =
  "h-12 flex-1 justify-start gap-3 border-2 border-primary px-3 text-base font-medium text-foreground hover:bg-secondary aria-pressed:bg-transparent aria-pressed:font-bold"

// Where the form is in the submit process.
type Status =
  | { kind: "idle" }
  | { kind: "sending" }
  // count: the subject's submissions now, yours included (null if unknown)
  // count: the subject's submissions now, yours included (null if unknown)
  // total: the total the server saved; grade: e.g. "likely A" (or null)
  | {
      kind: "success"
      wasUpdate: boolean
      count: number | null
      total: number
      grade: string | null
    }
  | { kind: "error"; message: string }

// What POST /api/submit sends back after saving.
type SubmitResponse = {
  total: number // the total that was saved, after rounding up
  percentile: number | null // % of other submissions below yours (null if < 15)
  count: number | null // the subject's submissions now, yours included
}

type MarksFormProps = {
  sem: number
  branch: string // branch slug, e.g. "cs"
  subject: string // subject slug, e.g. "data-structures"
  subjectName: string // e.g. "Data Structures", for the share message
  structure: Structure // theory or lab: decides which boxes to show
  saved: SavedSubmission | null // what this browser submitted before, if anything
  onSubmitted: (saved: SavedSubmission) => void
  // What a saved total means right now, e.g. "likely A" or "grade A" (null
  // when the stats can't say yet). Shown in the success message, so the
  // answer appears where the student is, not only at the top of the page.
  describeGrade: (total: number) => string | null
  // Results are out (GRADE_ENTRY_SEMESTERS) and this is a theory subject:
  // the grade is asked for, and required, with the marks.
  askGrade: boolean
  // Shown under the success message, e.g. the "Next subject" link.
  afterSave?: React.ReactNode
}

export function MarksForm({
  sem,
  branch,
  subject,
  subjectName,
  structure,
  saved,
  onSubmitted,
  describeGrade,
  askGrade,
  afterSave,
}: MarksFormProps) {
  // The boxes to show in breakdown mode, e.g. Internal /60 and End-sem /40.
  const components = MARK_STRUCTURES[structure]

  const [mode, setMode] = useState<Mode>(saved?.mode ?? "total")

  // Values are kept as the raw text the student typed, and each mode keeps its
  // own values, so switching modes back and forth doesn't lose anything.
  const [marks, setMarks] = useState<Record<ComponentKey, string>>(
    saved?.marks ?? { internal: "", midsem: "", endsem: "" }
  )
  const [total, setTotal] = useState(saved?.total ?? "")
  const [grade, setGrade] = useState<Grade | null>(saved?.finalGrade ?? null)

  // True once this browser has an entry for this subject, so the next submit
  // replaces it.
  const [alreadySubmitted, setAlreadySubmitted] = useState(saved !== null)

  // Only show an error once the student has left a field (or tried to submit),
  // so they don't see "Required" before they've even started typing.
  const [touched, setTouched] = useState<Record<string, boolean>>({})
  const [status, setStatus] = useState<Status>({ kind: "idle" })

  const turnstile = useTurnstile()

  // Clears the success/error message once the student changes something.
  function resetStatus() {
    if (status.kind !== "sending") setStatus({ kind: "idle" })
  }

  // For each component this subject has: an error message (null if the
  // value is fine) and the value rounded UP to a whole number (null if it
  // isn't valid yet).
  const errors: Partial<Record<ComponentKey, string | null>> = {}
  const rounded: Partial<Record<ComponentKey, number | null>> = {}
  for (const c of components) {
    errors[c.key] = validateMarkText(marks[c.key], c.max)
    rounded[c.key] =
      errors[c.key] === null ? roundUp(Number(marks[c.key])) : null
  }
  const totalError = validateMarkText(total, TOTAL_MAX)

  // Live total for the breakdown, plus how many boxes are still empty or
  // wrong. Until both are 0 the total is shown as "so far", so a half-filled
  // form (or one with a typo) never looks like a finished total.
  const progress = breakdownProgress(components, marks)
  const nothingEntered = progress.toFill === components.length

  // A decimal total is rounded up (null if not valid yet).
  const totalRoundedUp = totalError === null ? roundUp(Number(total)) : null
  const breakdownComplete = components.every((c) => errors[c.key] === null)
  const gradeMissing = askGrade && grade === null

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (status.kind === "sending") return

    // Don't send anything until every field in the current mode is valid
    // (and the grade is picked, when it's asked for). Show every problem at
    // once.
    const marksInvalid =
      mode === "breakdown" ? !breakdownComplete : totalError !== null
    if (marksInvalid || gradeMissing) {
      setTouched((t) => {
        const all: Record<string, boolean> = { ...t, grade: true }
        if (mode === "breakdown") {
          for (const c of components) all[c.key] = true
        } else {
          all.total = true
        }
        return all
      })
      return
    }

    // Send the numbers as typed; the server checks and rounds them itself.
    // In breakdown mode, only the components this subject has (no midsem
    // for labs).
    const marksToSend: Record<string, number> = {}
    if (mode === "breakdown") {
      for (const c of components) marksToSend[c.key] = Number(marks[c.key])
    } else {
      marksToSend.total = Number(total)
    }

    setStatus({ kind: "sending" })

    const token = await turnstile.getToken()
    if (token === null) {
      setStatus({ kind: "error", message: turnstile.missingMessage })
      return
    }

    // Whether the server answered. The catch below runs for any error, and
    // "couldn't reach the server" is only true if it didn't answer.
    let serverAnswered = false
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
          mode,
          ...marksToSend,
          ...(askGrade && { finalGrade: grade }),
          turnstileToken: token,
        }),
      })
      serverAnswered = true

      if (response.ok) {
        const result: SubmitResponse = await response.json()
        setStatus({
          kind: "success",
          wasUpdate: alreadySubmitted,
          count: result.count,
          total: result.total,
          // The grade they got, if asked for: never show a predicted one
          // next to it.
          grade: askGrade ? grade : describeGrade(result.total),
        })
        setAlreadySubmitted(true)
        onSubmitted({
          mode,
          marks,
          total,
          savedTotal: result.total,
          percentile: result.percentile,
          // Without a grade asked for, the server keeps any grade it had.
          finalGrade: askGrade ? (grade ?? undefined) : saved?.finalGrade,
        })
      } else {
        // The API sends { error: "..." } explaining what went wrong.
        const data = await response.json().catch(() => null)
        setStatus({
          kind: "error",
          message: data?.error ?? "Something went wrong. Please try again.",
        })
      }
    } catch (error) {
      // Logged so the real cause shows in the browser console.
      console.error("Submitting marks failed:", error)
      setStatus({
        kind: "error",
        message: serverAnswered
          ? // The server replied, but showing the result went wrong. The
            // entry may well be saved: reloading shows the saved form.
            "Something went wrong showing your result. Reload the page to check your entry."
          : // Both tries failed to reach the server: usually no
            // connection, sometimes an ad blocker or VPN.
            "Couldn't send your marks. If you use an ad blocker or VPN, pause it for this site and try again. Otherwise, check your connection.",
      })
    } finally {
      // The token has been used up either way: get a fresh one for next time.
      turnstile.renewToken()
    }
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-6">
      {turnstile.widget}
      {/* For returning visitors only (the form opened with their saved
          entry), not straight after a first submit: then it read like a
          warning at the moment of thanks. */}
      {saved !== null && (
        <p className="border-2 border-primary bg-secondary px-4 py-3 text-sm">
          Editing replaces your earlier entry.
        </p>
      )}

      {/* Two-option switch: tapping the other option switches immediately. */}
      <ToggleGroup
        value={[mode]}
        onValueChange={(value) => {
          // Tapping the already-selected option would un-select it; ignore that
          // so one option is always selected.
          if (value.length > 0) {
            setMode(value[0] as Mode)
            resetStatus()
          }
        }}
        variant="outline"
        spacing={0}
        aria-label="How do you want to enter marks?"
        className="w-full"
      >
        <ToggleGroupItem value="total" className={TOGGLE_ITEM}>
          <Bubble
            fill={mode === "total" ? "you" : "empty"}
            stroke={mode === "total"}
            className="h-5 w-8"
          />
          Total only
        </ToggleGroupItem>
        <ToggleGroupItem
          value="breakdown"
          className={`${TOGGLE_ITEM} border-l-0`}
        >
          <Bubble
            fill={mode === "breakdown" ? "you" : "empty"}
            stroke={mode === "breakdown"}
            className="h-5 w-8"
          />
          Breakdown
        </ToggleGroupItem>
      </ToggleGroup>

      {mode === "breakdown" ? (
        <FieldGroup>
          {components.map((c) => {
            const error = touched[c.key] ? errors[c.key] : null
            const value = rounded[c.key]
            // Only mention rounding when it actually changes the number.
            const wasRounded = value !== null && value !== Number(marks[c.key])
            return (
              <Field key={c.key} data-invalid={error !== null}>
                <FieldLabel htmlFor={c.key}>
                  {c.label}{" "}
                  <span className="text-muted-foreground">/ {c.max}</span>
                </FieldLabel>
                <Input
                  id={c.key}
                  name={c.key}
                  inputMode="decimal"
                  autoComplete="off"
                  placeholder={`0 – ${c.max}`}
                  className="h-12"
                  value={marks[c.key]}
                  onChange={(e) => {
                    setMarks({ ...marks, [c.key]: e.target.value })
                    resetStatus()
                  }}
                  onBlur={() => setTouched({ ...touched, [c.key]: true })}
                  aria-invalid={error !== null}
                />
                {structure === "lab" && c.key === "internal" && (
                  <FieldDescription>
                    Lab mid-sem is included in internal
                  </FieldDescription>
                )}
                {/* One line kept free under every box for its error or
                    rounding note, so a message appearing never pushes the
                    boxes below it down (a tap aimed at the next box would
                    land on the wrong spot). */}
                <div className="min-h-5">
                  {error ? (
                    <FieldError>{error}</FieldError>
                  ) : (
                    wasRounded && (
                      <FieldDescription>Counts as {value}</FieldDescription>
                    )
                  )}
                </div>
              </Field>
            )
          })}

          <div className="flex items-baseline justify-between gap-3 border-t border-border pt-3">
            <span className="text-sm text-muted-foreground">
              Total
              {!nothingEntered && !breakdownComplete && (
                <>
                  {" so far · "}
                  {progress.toFix > 0
                    ? `${progress.toFix} to fix`
                    : `${progress.toFill} to fill in`}
                </>
              )}
            </span>
            <span
              className={`text-2xl font-extrabold ${
                breakdownComplete ? "" : "text-muted-foreground"
              }`}
            >
              {nothingEntered ? "–" : progress.total}
              <span className="text-base font-normal text-muted-foreground">
                {" "}
                / {TOTAL_MAX}
              </span>
            </span>
          </div>
        </FieldGroup>
      ) : (
        <FieldGroup>
          <Field data-invalid={touched.total === true && totalError !== null}>
            <FieldLabel htmlFor="total">
              Total marks{" "}
              <span className="text-muted-foreground">/ {TOTAL_MAX}</span>
            </FieldLabel>
            <Input
              id="total"
              name="total"
              inputMode="decimal"
              autoComplete="off"
              placeholder={`0 – ${TOTAL_MAX}`}
              className="h-12"
              value={total}
              onChange={(e) => {
                setTotal(e.target.value)
                resetStatus()
              }}
              onBlur={() => setTouched({ ...touched, total: true })}
              aria-invalid={touched.total === true && totalError !== null}
            />
            {totalRoundedUp !== null && totalRoundedUp !== Number(total) && (
              <FieldDescription>Counts as {totalRoundedUp}.</FieldDescription>
            )}
            {/* Space kept free for the error, as in breakdown mode. */}
            <div className="min-h-5">
              {touched.total && totalError && (
                <FieldError>{totalError}</FieldError>
              )}
            </div>
          </Field>
        </FieldGroup>
      )}

      {askGrade && (
        <Field data-invalid={touched.grade === true && gradeMissing}>
          <FieldLabel id="marks-form-grade">Grade you got</FieldLabel>
          <GradeBubbles
            name="marks-form-grade"
            labelledBy="marks-form-grade"
            value={grade}
            onChange={(picked) => {
              setGrade(picked)
              resetStatus()
            }}
            invalid={touched.grade === true && gradeMissing}
          />
          {touched.grade && gradeMissing && (
            <FieldError>Pick the grade you got.</FieldError>
          )}
        </Field>
      )}

      {/* Right after a successful save, the next thing to do is share (or
          nothing), so this button steps back to an outline. It fills in again
          as soon as the student changes a mark. */}
      <Button
        type="submit"
        variant={status.kind === "success" ? "outline" : "default"}
        className="h-12 w-full text-base"
        disabled={status.kind === "sending"}
      >
        {status.kind === "sending"
          ? alreadySubmitted
            ? "Updating…"
            : "Submitting…"
          : alreadySubmitted
            ? "Update"
            : "Submit anonymously"}
      </Button>

      {status.kind === "success" && (
        <div
          role="status"
          className="flex flex-col gap-2 border-2 border-primary bg-secondary p-3 text-center text-sm"
        >
          <p>
            <strong>
              <Check
                aria-hidden="true"
                className="mr-1 inline size-4 align-[-0.125em]"
              />
              {status.wasUpdate ? "Updated" : "Saved"} · {status.total} / 100
              {status.grade && <> → {status.grade}</>}
            </strong>
            {status.count !== null && status.count < MIN_SUBMISSIONS && (
              <>
                <br />
                {status.count} of {MIN_SUBMISSIONS} needed for{" "}
                {structure === "lab" ? "class stats" : "cutoffs"}
              </>
            )}
          </p>
          {afterSave}
          <ShareButton subjectName={subjectName} />
        </div>
      )}
      {status.kind !== "error" && turnstile.problem && (
        <p role="alert" className="text-center text-sm text-destructive">
          {turnstile.problem}
        </p>
      )}
      {status.kind === "error" && (
        <p role="alert" className="text-center text-sm text-destructive">
          {status.message}
        </p>
      )}
    </form>
  )
}
