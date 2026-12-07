import { describe, expect, it, vi } from "vitest"

import { fetchWithRetry } from "@/lib/fetch-retry"

const ok = new Response("{}", { status: 200 })

describe("fetchWithRetry", () => {
  it("returns the first reply without retrying", async () => {
    const doFetch = vi.fn().mockResolvedValue(ok)
    await expect(fetchWithRetry("/x", {}, doFetch, 0)).resolves.toBe(ok)
    expect(doFetch).toHaveBeenCalledTimes(1)
  })

  it("retries once when the request doesn't reach the server", async () => {
    const doFetch = vi
      .fn()
      .mockRejectedValueOnce(new TypeError("Failed to fetch"))
      .mockResolvedValueOnce(ok)
    await expect(fetchWithRetry("/x", {}, doFetch, 0)).resolves.toBe(ok)
    expect(doFetch).toHaveBeenCalledTimes(2)
  })

  it("doesn't retry an error reply from the server", async () => {
    const serverError = new Response("{}", { status: 500 })
    const doFetch = vi.fn().mockResolvedValue(serverError)
    await expect(fetchWithRetry("/x", {}, doFetch, 0)).resolves.toBe(
      serverError
    )
    expect(doFetch).toHaveBeenCalledTimes(1)
  })

  it("gives up after the second failure", async () => {
    const doFetch = vi.fn().mockRejectedValue(new TypeError("Failed to fetch"))
    await expect(fetchWithRetry("/x", {}, doFetch, 0)).rejects.toThrow(
      "Failed to fetch"
    )
    expect(doFetch).toHaveBeenCalledTimes(2)
  })
})
