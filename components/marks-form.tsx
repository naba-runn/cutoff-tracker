"use client"

// The form where a student enters their marks for one subject.
//
// Two ways to enter marks (switch with one tap on the toggle at the top):
//   - "breakdown": internal (/20) + mid-sem (/30) + end-sem (/50)
//   - "total":     just the final total (/100)
//
// Rounding follows the university's system:
//   - breakdown: each component is rounded UP to a whole number first,
//     and only then are they added up (17.5 + 24.4 + 38.5 → 18 + 25 + 39 = 82)
//   - total: a decimal total is rounded UP (80.2 → 81)
//
// For now the submission is only logged to the browser console.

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

type Mode = "breakdown" | "total"

// The three components of the breakdown, with their maximum marks.
const COMPONENTS = [
  { key: "internal", label: "Internal", max: 20 },
  { key: "midsem", label: "Mid-sem", max: 30 },
  { key: "endsem", label: "End-sem", max: 50 },
] as const

type ComponentKey = (typeof COMPONENTS)[number]["key"]

const TOTAL_MAX = 100

// Checks one typed-in value. Returns an error message, or null if it's fine.
function validateMark(raw: string, max: number): string | null {
  if (raw.trim() === "") return "Required"
  const value = Number(raw)
  if (!Number.isFinite(value)) return "Enter a number"
  if (value < 0 || value > max) return `Must be between 0 and ${max}`
  return null
}

type MarksFormProps = {
  sem: number
  branch: string // branch slug, e.g. "cs"
  subject: string // subject slug, e.g. "data-structures"
}

export function MarksForm({ sem, branch, subject }: MarksFormProps) {
  const [mode, setMode] = useState<Mode>("breakdown")

  // Values are kept as the raw text the student typed, and each mode keeps its
  // own values, so switching modes back and forth doesn't lose anything.
  const [marks, setMarks] = useState<Record<ComponentKey, string>>({
    internal: "",
    midsem: "",
    endsem: "",
  })
  const [total, setTotal] = useState("")

  // Only show an error once the student has left a field (or tried to submit),
  // so they don't see "Required" before they've even started typing.
  const [touched, setTouched] = useState<Record<string, boolean>>({})
  const [submitted, setSubmitted] = useState(false)

  const errors: Record<ComponentKey, string | null> = {
    internal: validateMark(marks.internal, 20),
    midsem: validateMark(marks.midsem, 30),
    endsem: validateMark(marks.endsem, 50),
  }
  const totalError = validateMark(total, TOTAL_MAX)

  // Each component rounded UP to a whole number (null if not valid yet).
  const rounded: Record<ComponentKey, number | null> = {
    internal:
      errors.internal === null ? Math.ceil(Number(marks.internal)) : null,
    midsem: errors.midsem === null ? Math.ceil(Number(marks.midsem)) : null,
    endsem: errors.endsem === null ? Math.ceil(Number(marks.endsem)) : null,
  }

  // Live total for the breakdown: adds up the rounded values that are valid so far.
  const breakdownTotal = COMPONENTS.reduce(
    (sum, c) => sum + (rounded[c.key] ?? 0),
    0
  )

  // A decimal total is rounded up (null if not valid yet).
  const totalRoundedUp = totalError === null ? Math.ceil(Number(total)) : null
  const breakdownComplete = COMPONENTS.every((c) => errors[c.key] === null)

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setSubmitted(false)

    if (mode === "breakdown") {
      if (!breakdownComplete) {
        setTouched((t) => ({
          ...t,
          internal: true,
          midsem: true,
          endsem: true,
        }))
        return
      }
      console.log("Marks submission", {
        sem,
        branch,
        subject,
        mode,
        internal: rounded.internal,
        midsem: rounded.midsem,
        endsem: rounded.endsem,
        total: breakdownTotal,
      })
    } else {
      if (totalError !== null) {
        setTouched((t) => ({ ...t, total: true }))
        return
      }
      console.log("Marks submission", {
        sem,
        branch,
        subject,
        mode,
        total: totalRoundedUp,
      })
    }

    setSubmitted(true)
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-6">
      {/* Two-option switch: tapping the other option switches immediately. */}
      <ToggleGroup
        value={[mode]}
        onValueChange={(value) => {
          // Tapping the already-selected option would un-select it; ignore that
          // so one option is always selected.
          if (value.length > 0) {
            setMode(value[0] as Mode)
            setSubmitted(false)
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
                    setSubmitted(false)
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
                setSubmitted(false)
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

      <Button type="submit" className="h-11 w-full text-base">
        Submit anonymously
      </Button>

      {submitted && (
        <p role="status" className="text-center text-sm text-muted-foreground">
          Thanks! Your marks were logged (saving to the database comes later).
        </p>
      )}
    </form>
  )
}
