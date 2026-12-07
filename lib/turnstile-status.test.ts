import { describe, expect, it } from "vitest"

import {
  TURNSTILE_BLOCKED_MESSAGE,
  TURNSTILE_CHECKING_MESSAGE,
  missingTokenMessage,
  turnstileProblem,
} from "./turnstile-status"

const waiting = { hasToken: false, errorCode: null, timedOut: false }

describe("turnstileProblem", () => {
  it("shows nothing while the check is still running", () => {
    expect(turnstileProblem(waiting)).toBeNull()
  })

  it("shows nothing once there's a token", () => {
    expect(turnstileProblem({ ...waiting, hasToken: true })).toBeNull()
  })

  it("explains the problem when Turnstile reports an error", () => {
    expect(turnstileProblem({ ...waiting, errorCode: "110200" })).toBe(
      TURNSTILE_BLOCKED_MESSAGE
    )
  })

  it("explains the problem when no token arrives in time", () => {
    expect(turnstileProblem({ ...waiting, timedOut: true })).toBe(
      TURNSTILE_BLOCKED_MESSAGE
    )
  })

  it("ignores an old error or timeout once a token arrives", () => {
    expect(
      turnstileProblem({ hasToken: true, errorCode: "110200", timedOut: true })
    ).toBeNull()
  })
})

describe("missingTokenMessage", () => {
  it("says 'still checking' before the timeout", () => {
    expect(missingTokenMessage(waiting)).toBe(TURNSTILE_CHECKING_MESSAGE)
  })

  it("gives the ad blocker hint after the timeout", () => {
    expect(missingTokenMessage({ ...waiting, timedOut: true })).toBe(
      TURNSTILE_BLOCKED_MESSAGE
    )
  })

  it("gives the ad blocker hint after an error", () => {
    expect(missingTokenMessage({ ...waiting, errorCode: "300030" })).toBe(
      TURNSTILE_BLOCKED_MESSAGE
    )
  })
})
