"use client"

// Cloudflare's bot check (Turnstile), shared by the marks form and the
// all-subjects sheet. It runs invisibly and hands out a token, which is sent
// with the marks and checked by the server (lib/turnstile.ts). Each token
// works only once: call renewToken() after every submit.
//
// We start the widget from a useEffect that waits for Cloudflare's script,
// not from <Script onReady>: onReady can be skipped when the script finished
// loading before React hydrated the page, and then nothing would ever render.
//
// Use: put `widget` somewhere in the form, then `await getToken()` before
// sending.

import Script from "next/script"
import { useEffect, useRef, useState } from "react"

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

export function useTurnstile() {
  // The invisible widget lives in this <div>. `turnstileToken` is null until
  // the check has finished (usually about a second).
  const turnstileContainer = useRef<HTMLDivElement>(null)
  const turnstileWidgetId = useRef<string | null>(null)
  const turnstileTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const [turnstileToken, setTurnstileToken] = useState<string | null>(null)
  const [turnstileError, setTurnstileError] = useState<string | null>(null)
  const [turnstileTimedOut, setTurnstileTimedOut] = useState(false)
  // The same, readable inside a submit while it waits (state read there
  // would be stuck at its value when Submit was pressed).
  const tokenRef = useRef<string | null>(null)
  const failedRef = useRef(false)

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
            tokenRef.current = token
            failedRef.current = false
            setTurnstileToken(token)
            setTurnstileError(null)
            setTurnstileTimedOut(false)
            if (turnstileTimer.current) clearTimeout(turnstileTimer.current)
          },
          "expired-callback": () => {
            tokenRef.current = null
            setTurnstileToken(null)
          },
          "error-callback": (errorCode) => {
            console.warn("Turnstile error:", errorCode)
            tokenRef.current = null
            failedRef.current = true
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
      failedRef.current = true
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

  // The token to send, waiting a few seconds if there isn't one yet (slow
  // phone, or the check failed: then it gets another go). null if none came.
  async function getToken(): Promise<string | null> {
    if (tokenRef.current !== null) return tokenRef.current
    if (failedRef.current && turnstileWidgetId.current) {
      failedRef.current = false
      setTurnstileError(null)
      setTurnstileTimedOut(false)
      window.turnstile?.reset(turnstileWidgetId.current)
    }
    return waitForToken(tokenRef, TOKEN_WAIT_MS)
  }

  // Throws away a used token and asks for a fresh one.
  function renewToken() {
    tokenRef.current = null
    setTurnstileToken(null)
    if (turnstileWidgetId.current) {
      window.turnstile?.reset(turnstileWidgetId.current)
    }
  }

  const state = {
    hasToken: turnstileToken !== null,
    errorCode: turnstileError,
    timedOut: turnstileTimedOut,
  }

  return {
    widget: (
      <>
        {/* In "Invisible" mode this draws nothing. */}
        <Script src={TURNSTILE_SCRIPT} />
        <div ref={turnstileContainer} />
      </>
    ),
    getToken,
    renewToken,
    // What to tell the student now (null: nothing wrong), and why
    // getToken() came back empty.
    problem: turnstileProblem(state),
    missingMessage: missingTokenMessage({ ...state, timedOut: true }),
  }
}
