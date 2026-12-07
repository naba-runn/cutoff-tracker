import { afterEach, describe, expect, it, vi } from "vitest"

import { PRODUCTION_URL, siteUrl } from "@/lib/site-url"

afterEach(() => vi.unstubAllEnvs())

describe("siteUrl", () => {
  it("uses the pinned address in production, not Vercel's pick", () => {
    vi.stubEnv("VERCEL_ENV", "production")
    vi.stubEnv("VERCEL_PROJECT_PRODUCTION_URL", "cutoff-tracker.vercel.app")
    expect(siteUrl()).toBe(PRODUCTION_URL)
  })

  it("uses the branch's own address on previews", () => {
    vi.stubEnv("VERCEL_ENV", "preview")
    vi.stubEnv("VERCEL_BRANCH_URL", "cutoff-tracker-git-x.vercel.app")
    expect(siteUrl()).toBe("https://cutoff-tracker-git-x.vercel.app")
  })

  it("uses localhost when running locally", () => {
    vi.stubEnv("VERCEL_ENV", "")
    vi.stubEnv("PORT", "3000")
    expect(siteUrl()).toBe("http://localhost:3000")
  })
})
