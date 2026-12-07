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
//
// Bot check: Cloudflare Turnstile runs invisibly in the background when the
// form appears and hands us a token. The token is sent with the marks and
// checked by the server (lib/turnstile.ts). Each token works only once, so
// after every submit we ask Turnstile for a fresh one.

import Script from "next/script"
import { useEffect, useRef, useState } from "react"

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
  breakdownTotal,
  roundUp,
  validateMarkText,
  type ComponentKey,
  type Mode,
} from "@/lib/marks"
import type { SavedSubmission } from "@/lib/saved-submission"

// The parts of Cloudflare's Turnstile script (loaded below with <Script>)
// that we use. The script puts them on `window.turnstile`.
// Docs: https://developers.cloudflare.com/turnstile/get-started/client-side-rendering/
type Turnstile = {
  // Starts a check inside `container`; returns an ID for the widget.
  render: (
    container: HTMLElement,
    options: {
      sitekey: string
      callback: (token: string) => void // got a token
      "expired-callback": () => void // token too old (it auto-refreshes)
      "error-callback": () => void // the check failed
    }
  ) => string | undefined
  reset: (widgetId: string) => void // throw away the token, get a new one
  remove: (widgetId: string) => void // remove the widget completely
}

declare global {
  interface Window {
    turnstile?: Turnstile
  }
}

const TURNSTILE_SCRIPT =
  "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit"

// Public on purpose: the widget needs it (see .env.example).
const TURNSTILE_SITE_KEY = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY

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

  // Turnstile: the invisible widget lives in this <div>. `turnstileToken`
  // is null until the check has finished (usually about a second).
  const turnstileContainer = useRef<HTMLDivElement>(null)
  const turnstileWidgetId = useRef<string | null>(null)
  const [turnstileToken, setTurnstileToken] = useState<string | null>(null)

  // Runs once Cloudflare's script has loaded (and again if the form is shown
  // again later): starts the check.
  function startTurnstile() {
    const container = turnstileContainer.current
    if (!window.turnstile || !container || turnstileWidgetId.current) return
    if (!TURNSTILE_SITE_KEY) {
      console.error(
        "Missing NEXT_PUBLIC_TURNSTILE_SITE_KEY (see .env.example)."
      )
      return
    }
    turnstileWidgetId.current =
      window.turnstile.render(container, {
        sitekey: TURNSTILE_SITE_KEY,
        callback: (token) => setTurnstileToken(token),
        "expired-callback": () => setTurnstileToken(null),
        "error-callback": () => setTurnstileToken(null),
      }) ?? null
  }

  // Remove the widget when the form goes away.
  useEffect(() => {
    return () => {
      if (turnstileWidgetId.current) {
        window.turnstile?.remove(turnstileWidgetId.current)
        turnstileWidgetId.current = null
      }
    }
  }, [])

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
  const liveTotal = breakdownTotal(rounded)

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

    // The bot check hasn't finished yet (or failed): nothing to send.
    if (turnstileToken === null) {
      setStatus({
        kind: "error",
        message:
          "Still checking your browser. Please try again in a second (or refresh the page).",
      })
      return
    }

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
          turnstileToken,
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
    } finally {
      // The token has been used up either way: get a fresh one for next time.
      setTurnstileToken(null)
      if (turnstileWidgetId.current) {
        window.turnstile?.reset(turnstileWidgetId.current)
      }
    }
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-6">
      {/* Cloudflare's bot check. In "Invisible" mode it draws nothing here. */}
      <Script src={TURNSTILE_SCRIPT} onReady={startTurnstile} />
      <div ref={turnstileContainer} />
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
              {liveTotal}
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
