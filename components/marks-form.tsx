"use client"

// The form where a student enters their marks for one subject.
//
// Two ways to enter marks (switch with one tap on the toggle at the top):
//   - "breakdown": internal (/20) + mid-sem (/30) + end-sem (/50)
//   - "total":     just the final total (/100)
//
// Every mark is rounded UP to a whole number (see lib/marks.ts). The rounding
// shown here is just a preview: the server redoes it before saving.
//
// Submitting sends the marks to POST /api/submit, which saves them to Supabase.
// If `saved` is given (this browser submitted before), the form starts filled
// in with those marks and the button says "Update".

import { useState } from "react"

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
import {
  COMPONENTS,
  TOTAL_MAX,
  roundUp,
  validateMarkText,
  type ComponentKey,
  type Mode,
} from "@/lib/marks"
import type { SavedSubmission } from "@/lib/saved-submission"

// Where the form is in the submit process.
type Status =
  | { kind: "idle" }
  | { kind: "sending" }
  | { kind: "success"; wasUpdate: boolean }
  | { kind: "error"; message: string }

// What POST /api/submit sends back after saving.
type SubmitResponse = {
  total: number // the total that was saved, after rounding up
  percentile: number | null // % of other submissions below yours (null if < 15)
}

type MarksFormProps = {
  sem: number
  branch: string // branch slug, e.g. "cs"
  subject: string // subject slug, e.g. "data-structures"
  saved: SavedSubmission | null // what this browser submitted before, if anything
  onSubmitted: (saved: SavedSubmission) => void
}

export function MarksForm({
  sem,
  branch,
  subject,
  saved,
  onSubmitted,
}: MarksFormProps) {
  const [mode, setMode] = useState<Mode>(saved?.mode ?? "breakdown")

  // Values are kept as the raw text the student typed, and each mode keeps its
  // own values, so switching modes back and forth doesn't lose anything.
  const [marks, setMarks] = useState<Record<ComponentKey, string>>(
    saved?.marks ?? { internal: "", midsem: "", endsem: "" }
  )
  const [total, setTotal] = useState(saved?.total ?? "")

  // True once this browser has an entry for this subject, so the next submit
  // replaces it.
  const [alreadySubmitted, setAlreadySubmitted] = useState(saved !== null)

  // Only show an error once the student has left a field (or tried to submit),
  // so they don't see "Required" before they've even started typing.
  const [touched, setTouched] = useState<Record<string, boolean>>({})
  const [status, setStatus] = useState<Status>({ kind: "idle" })

  // Clears the success/error message once the student changes something.
  function resetStatus() {
    if (status.kind !== "sending") setStatus({ kind: "idle" })
  }

  const errors: Record<ComponentKey, string | null> = {
    internal: validateMarkText(marks.internal, 20),
    midsem: validateMarkText(marks.midsem, 30),
    endsem: validateMarkText(marks.endsem, 50),
  }
  const totalError = validateMarkText(total, TOTAL_MAX)

  // Each component rounded UP to a whole number (null if not valid yet).
  const rounded: Record<ComponentKey, number | null> = {
    internal: errors.internal === null ? roundUp(Number(marks.internal)) : null,
    midsem: errors.midsem === null ? roundUp(Number(marks.midsem)) : null,
    endsem: errors.endsem === null ? roundUp(Number(marks.endsem)) : null,
  }

  // Live total for the breakdown: adds up the rounded values that are valid so far.
  const breakdownTotal = COMPONENTS.reduce(
    (sum, c) => sum + (rounded[c.key] ?? 0),
    0
  )

  // A decimal total is rounded up (null if not valid yet).
  const totalRoundedUp = totalError === null ? roundUp(Number(total)) : null
  const breakdownComplete = COMPONENTS.every((c) => errors[c.key] === null)

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (status.kind === "sending") return

    // Don't send anything until every field in the current mode is valid.
    if (mode === "breakdown" && !breakdownComplete) {
      setTouched((t) => ({ ...t, internal: true, midsem: true, endsem: true }))
      return
    }
    if (mode === "total" && totalError !== null) {
      setTouched((t) => ({ ...t, total: true }))
      return
    }

    // Send the numbers as typed; the server checks and rounds them itself.
    const marksToSend =
      mode === "breakdown"
        ? {
            internal: Number(marks.internal),
            midsem: Number(marks.midsem),
            endsem: Number(marks.endsem),
          }
        : { total: Number(total) }

    setStatus({ kind: "sending" })
    try {
      const response = await fetch("/api/submit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sem,
          branch,
          subject,
          browserId: getBrowserId(),
          mode,
          ...marksToSend,
        }),
      })

      if (response.ok) {
        const result: SubmitResponse = await response.json()
        setStatus({ kind: "success", wasUpdate: alreadySubmitted })
        setAlreadySubmitted(true)
        onSubmitted({
          mode,
          marks,
          total,
          savedTotal: result.total,
          percentile: result.percentile,
        })
      } else {
        // The API sends { error: "..." } explaining what went wrong.
        const data = await response.json().catch(() => null)
        setStatus({
          kind: "error",
          message: data?.error ?? "Something went wrong. Please try again.",
        })
      }
    } catch {
      // fetch() itself failed: usually no internet connection.
      setStatus({
        kind: "error",
        message:
          "Couldn't reach the server. Check your connection and try again.",
      })
    }
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-6">
      {alreadySubmitted && (
        <p className="rounded-lg border px-4 py-3 text-sm">
          You&apos;ve already submitted — editing replaces your entry.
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
        <ToggleGroupItem value="breakdown" className="h-10 flex-1">
          Breakdown
        </ToggleGroupItem>
        <ToggleGroupItem value="total" className="h-10 flex-1">
          Total only
        </ToggleGroupItem>
      </ToggleGroup>

      {mode === "breakdown" ? (
        <FieldGroup>
          {COMPONENTS.map((c) => {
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
                  className="h-11"
                  value={marks[c.key]}
                  onChange={(e) => {
                    setMarks({ ...marks, [c.key]: e.target.value })
                    resetStatus()
                  }}
                  onBlur={() => setTouched({ ...touched, [c.key]: true })}
                  aria-invalid={error !== null}
                />
                {wasRounded && (
                  <FieldDescription>Counts as {value}</FieldDescription>
                )}
                {error && <FieldError>{error}</FieldError>}
              </Field>
            )
          })}

          <div className="flex items-baseline justify-between rounded-lg bg-muted px-4 py-3">
            <span className="text-sm text-muted-foreground">Total</span>
            <span className="text-2xl font-semibold tabular-nums">
              {breakdownTotal}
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
              className="h-11"
              value={total}
              onChange={(e) => {
                setTotal(e.target.value)
                resetStatus()
              }}
              onBlur={() => setTouched({ ...touched, total: true })}
              aria-invalid={touched.total === true && totalError !== null}
            />
            <FieldDescription>
              Enter a whole number, since that&apos;s what counts. A decimal is
              rounded up
              {totalRoundedUp !== null && totalRoundedUp !== Number(total)
                ? `, so this counts as ${totalRoundedUp}.`
                : " (e.g. 80.2 → 81)."}
            </FieldDescription>
            {touched.total && totalError && (
              <FieldError>{totalError}</FieldError>
            )}
          </Field>
        </FieldGroup>
      )}

      <Button
        type="submit"
        className="h-11 w-full text-base"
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
        <p
          role="status"
          className="rounded-lg bg-muted px-4 py-3 text-center text-sm"
        >
          {status.wasUpdate
            ? "✓ Updated. Your earlier entry was replaced."
            : "✓ Thanks! Your marks were saved."}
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
