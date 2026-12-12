"use client"

// The form where a student enters their marks for one subject.
//
// Two ways to enter marks (switch with one tap on the toggle at the top):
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
// Bot check: Cloudflare Turnstile runs invisibly in the background when the
// form appears and hands us a token. The token is sent with the marks and
// checked by the server (lib/turnstile.ts). Each token works only once, so
// after every submit we ask Turnstile for a fresh one.
//
// We start the widget from a useEffect that waits for Cloudflare's script,
// not from <Script onReady>: onReady can be skipped when the script finished
// loading before React hydrated the page, and then nothing would ever render.

import { Check } from "lucide-react"
import Script from "next/script"
import { useEffect, useRef, useState } from "react"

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
import {
  TURNSTILE_POLL_MS,
  TURNSTILE_TIMEOUT_MS,
  missingTokenMessage,
  turnstileProblem,
} from "@/lib/turnstile-status"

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
      // The check failed. Returning true tells Turnstile we handled it, so it
      // doesn't throw the error as well.
      "error-callback": (errorCode: string) => boolean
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

// How long Submit waits for a bot-check token before giving up.
const TOKEN_WAIT_MS = 8000

// Resolves with the token as soon as `ref` has one, or null after `ms`.
function waitForToken(
  ref: { current: string | null },
  ms: number
): Promise<string | null> {
  return new Promise((resolve) => {
    const started = Date.now()
    const timer = setInterval(() => {
      if (ref.current !== null || Date.now() - started >= ms) {
        clearInterval(timer)
        resolve(ref.current)
      }
    }, 200)
  })
}

const TURNSTILE_SCRIPT =
  "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit"

// Public on purpose: the widget needs it (see .env.example).
const TURNSTILE_SITE_KEY = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY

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
}: MarksFormProps) {
  // The boxes to show in breakdown mode, e.g. Internal /60 and End-sem /40.
  const components = MARK_STRUCTURES[structure]

  const [mode, setMode] = useState<Mode>(saved?.mode ?? "breakdown")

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

  // Turnstile: the invisible widget lives in this <div>. `turnstileToken`
  // is null until the check has finished (usually about a second).
  const turnstileContainer = useRef<HTMLDivElement>(null)
  const turnstileWidgetId = useRef<string | null>(null)
  const turnstileTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const [turnstileToken, setTurnstileToken] = useState<string | null>(null)
  // The same token, readable inside handleSubmit while it waits for one
  // (state read there would be stuck at its value when Submit was pressed).
  const turnstileTokenRef = useRef<string | null>(null)
  useEffect(() => {
    turnstileTokenRef.current = turnstileToken
  }, [turnstileToken])
  const [turnstileError, setTurnstileError] = useState<string | null>(null)
  const [turnstileTimedOut, setTurnstileTimedOut] = useState(false)

  const turnstileState = {
    hasToken: turnstileToken !== null,
    errorCode: turnstileError,
    timedOut: turnstileTimedOut,
  }

  // Start the bot check once Cloudflare's script is ready, and remove the
  // widget when the form goes away.
  useEffect(() => {
    if (!TURNSTILE_SITE_KEY) {
      console.error(
        "Missing NEXT_PUBLIC_TURNSTILE_SITE_KEY (see .env.example)."
      )
      return
    }
    const sitekey = TURNSTILE_SITE_KEY

    // Renders the widget if the script has loaded. Returns true when there's
    // nothing left to wait for (rendered now, or already rendered).
    function tryRender(): boolean {
      if (turnstileWidgetId.current) return true
      const container = turnstileContainer.current
      if (!window.turnstile || !container) return false
      turnstileWidgetId.current =
        window.turnstile.render(container, {
          sitekey,
          callback: (token) => {
            setTurnstileToken(token)
            setTurnstileError(null)
            setTurnstileTimedOut(false)
            if (turnstileTimer.current) clearTimeout(turnstileTimer.current)
          },
          "expired-callback": () => setTurnstileToken(null),
          "error-callback": (errorCode) => {
            console.warn("Turnstile error:", errorCode)
            setTurnstileToken(null)
            setTurnstileError(errorCode)
            return true
          },
        }) ?? null
      return true
    }

    // The script may already be there (e.g. it loaded before hydration), so
    // check right away; otherwise keep checking every TURNSTILE_POLL_MS.
    let poll: ReturnType<typeof setInterval> | null = null
    if (!tryRender()) {
      poll = setInterval(() => {
        if (tryRender() && poll) clearInterval(poll)
      }, TURNSTILE_POLL_MS)
    }

    // No token after TURNSTILE_TIMEOUT_MS: tell the student (usually an ad
    // blocker stopped Cloudflare's script).
    turnstileTimer.current = setTimeout(() => {
      if (poll) clearInterval(poll)
      setTurnstileTimedOut(true)
    }, TURNSTILE_TIMEOUT_MS)

    return () => {
      if (poll) clearInterval(poll)
      if (turnstileTimer.current) clearTimeout(turnstileTimer.current)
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

    // No bot-check token yet: still running (slow phone), or it failed
    // (a network hiccup, sometimes an ad blocker). Give it another go and
    // wait a few seconds before telling the student anything.
    let token = turnstileToken
    if (token === null) {
      if (
        (turnstileError !== null || turnstileTimedOut) &&
        turnstileWidgetId.current
      ) {
        setTurnstileError(null)
        setTurnstileTimedOut(false)
        window.turnstile?.reset(turnstileWidgetId.current)
      }
      token = await waitForToken(turnstileTokenRef, TOKEN_WAIT_MS)
    }
    if (token === null) {
      setStatus({
        kind: "error",
        message: missingTokenMessage({ ...turnstileState, timedOut: true }),
      })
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
      setTurnstileToken(null)
      if (turnstileWidgetId.current) {
        window.turnstile?.reset(turnstileWidgetId.current)
      }
    }
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-6">
      {/* Cloudflare's bot check. In "Invisible" mode it draws nothing here. */}
      <Script src={TURNSTILE_SCRIPT} />
      <div ref={turnstileContainer} />
      {/* For returning visitors only (the form opened with their saved
          entry), not straight after a first submit: then it read like a
          warning at the moment of thanks. */}
      {saved !== null && (
        <p className="border-2 border-primary bg-secondary px-4 py-3 text-sm">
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
        <ToggleGroupItem value="breakdown" className={TOGGLE_ITEM}>
          <Bubble
            fill={mode === "breakdown" ? "you" : "empty"}
            stroke={mode === "breakdown"}
            className="h-5 w-8"
          />
          Breakdown
        </ToggleGroupItem>
        <ToggleGroupItem value="total" className={`${TOGGLE_ITEM} border-l-0`}>
          <Bubble
            fill={mode === "total" ? "you" : "empty"}
            stroke={mode === "total"}
            className="h-5 w-8"
          />
          Total only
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
            <FieldDescription>
              Enter a whole number, since that&apos;s what counts. A decimal is
              rounded up
              {totalRoundedUp !== null && totalRoundedUp !== Number(total)
                ? `, so this counts as ${totalRoundedUp}.`
                : " (e.g. 80.2 → 81)."}
            </FieldDescription>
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
          {touched.grade && gradeMissing ? (
            <FieldError>Pick the grade you got.</FieldError>
          ) : (
            <FieldDescription>
              Needed so cutoffs can come from real grades.
            </FieldDescription>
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

      {status.kind === "success" &&
        (status.count !== null && status.count < MIN_SUBMISSIONS ? (
          // Not enough submissions for stats yet: this is the moment the
          // student most wants them, so ask them to share right here.
          <div
            role="status"
            className="flex flex-col gap-3 border-2 border-primary bg-secondary px-4 py-3 text-center text-sm"
          >
            <p>
              <strong>
                <Check
                  aria-hidden="true"
                  className="mr-1 inline size-4 align-[-0.125em]"
                />
                {status.wasUpdate ? "Updated" : "Saved"} · {status.count} of{" "}
                {MIN_SUBMISSIONS}
              </strong>
              <br />
              Share to unlock the{" "}
              {structure === "lab" ? "class stats" : "cutoffs"}
              {askGrade && (
                <>
                  <br />
                  Real cutoffs will show on this page once enough grades are in.
                </>
              )}
            </p>
            <ShareButton subjectName={subjectName} variant="default" />
          </div>
        ) : (
          // Stats are unlocked: say what the total means, and offer to share.
          <div
            role="status"
            className="flex flex-col gap-3 border-2 border-primary bg-secondary px-4 py-3 text-center text-sm"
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
              {status.wasUpdate && (
                <>
                  <br />
                  Your earlier entry was replaced.
                </>
              )}
              {askGrade && (
                <>
                  <br />
                  Real cutoffs will show on this page once enough grades are in.
                </>
              )}
            </p>
            <ShareButton subjectName={subjectName} variant="default" />
          </div>
        ))}
      {status.kind !== "error" && turnstileProblem(turnstileState) && (
        <p role="alert" className="text-center text-sm text-destructive">
          {turnstileProblem(turnstileState)}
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
