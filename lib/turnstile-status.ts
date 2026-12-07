// What the marks form should tell the student about the Turnstile bot check.
//
// Kept separate from lib/turnstile.ts because that file is server-only, and
// this one is used in the browser (components/marks-form.tsx).

// How often to look for Cloudflare's script, and how long to wait for a token
// before telling the student something is wrong.
export const TURNSTILE_POLL_MS = 200
export const TURNSTILE_TIMEOUT_MS = 10_000

export const TURNSTILE_BLOCKED_MESSAGE =
  "Couldn't verify your browser. If you use an ad blocker, allow this site or try another browser."

export const TURNSTILE_CHECKING_MESSAGE =
  "Still checking your browser. Please try again in a second (or refresh the page)."

type TurnstileState = {
  hasToken: boolean // the check finished and we have a token
  errorCode: string | null // set when Turnstile called its error callback
  timedOut: boolean // TURNSTILE_TIMEOUT_MS passed without a token
}

// The problem to show next to the form, or null if there isn't one (yet).
export function turnstileProblem(state: TurnstileState): string | null {
  if (state.hasToken) return null
  if (state.errorCode !== null || state.timedOut)
    return TURNSTILE_BLOCKED_MESSAGE
  return null
}

// The message to show when the student presses Submit without a token.
export function missingTokenMessage(state: TurnstileState): string {
  return turnstileProblem(state) ?? TURNSTILE_CHECKING_MESSAGE
}
