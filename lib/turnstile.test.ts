import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

// "server-only" refuses to load outside Next.js's server build; in tests
// replace it with an empty module.
vi.mock("server-only", () => ({}))

import { verifyTurnstileToken } from "./turnstile"

// A fake fetch() that answers with the given status and JSON body.
function fakeFetch(status: number, body: unknown) {
  return vi.fn(async () => Response.json(body, { status }))
}

beforeEach(() => {
  vi.stubEnv("TURNSTILE_SECRET_KEY", "test-secret")
  // Keep expected error logs out of the test output.
  vi.spyOn(console, "error").mockImplementation(() => {})
})

afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe("verifyTurnstileToken", () => {
  it("accepts a token Cloudflare says is valid", async () => {
    const fetch = fakeFetch(200, { success: true })
    vi.stubGlobal("fetch", fetch)

    expect(await verifyTurnstileToken("good-token")).toBe(true)

    // Sends the secret and the token to Cloudflare.
    const [, init] = fetch.mock.calls[0] as unknown as [string, RequestInit]
    const sent = init.body as URLSearchParams
    expect(sent.get("secret")).toBe("test-secret")
    expect(sent.get("response")).toBe("good-token")
  })

  it("rejects a token Cloudflare says is invalid", async () => {
    vi.stubGlobal(
      "fetch",
      fakeFetch(200, {
        success: false,
        "error-codes": ["invalid-input-response"],
      })
    )
    expect(await verifyTurnstileToken("bad-token")).toBe(false)
  })

  it("rejects a missing or non-text token without asking Cloudflare", async () => {
    const fetch = fakeFetch(200, { success: true })
    vi.stubGlobal("fetch", fetch)

    expect(await verifyTurnstileToken(undefined)).toBe(false)
    expect(await verifyTurnstileToken("")).toBe(false)
    expect(await verifyTurnstileToken(123)).toBe(false)
    expect(fetch).not.toHaveBeenCalled()
  })

  it("rejects everything when the secret key isn't set", async () => {
    vi.stubEnv("TURNSTILE_SECRET_KEY", "")
    const fetch = fakeFetch(200, { success: true })
    vi.stubGlobal("fetch", fetch)

    expect(await verifyTurnstileToken("good-token")).toBe(false)
    expect(fetch).not.toHaveBeenCalled()
  })

  it("rejects when Cloudflare can't be reached", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new TypeError("fetch failed")
      })
    )
    expect(await verifyTurnstileToken("good-token")).toBe(false)
  })

  it("rejects when Cloudflare returns an error status", async () => {
    vi.stubGlobal("fetch", fakeFetch(500, { success: true }))
    expect(await verifyTurnstileToken("good-token")).toBe(false)
  })
})
