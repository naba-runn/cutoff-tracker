// Limits how often one IP address can submit: at most 10 saves per hour.
//
// IPs are never stored. Each one is turned into a hash (a scrambled code)
// using a secret, so the database only holds codes like "3fa9…" that can't be
// turned back into an IP. The table is kept separate from submissions, so a
// code can't be linked to anyone's marks either.
import "server-only"

import { createHmac } from "node:crypto"

import { getSupabase } from "@/lib/supabase-server"

export const MAX_SUBMITS_PER_HOUR = 10

const ONE_HOUR_MS = 60 * 60 * 1000

// The visitor's IP address: the first entry of the "x-forwarded-for" header.
//
// This is only trustworthy behind a host that overwrites the header with the
// real address (Vercel does). Otherwise a client can send its own
// "x-forwarded-for" and pick any IP it likes, getting around the limit.
// Locally, Next.js fills it in as "::1", so all local requests share one limit.
export function getClientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for")
  if (forwarded) return forwarded.split(",")[0].trim()
  return request.headers.get("x-real-ip") ?? "unknown"
}

// Scrambles the IP with a secret so the stored code can't be reversed by
// trying every possible IP. Reuses the Supabase secret key as that secret,
// so there's nothing extra to configure.
export function hashIp(ip: string): string {
  const secret = process.env.SUPABASE_SECRET_KEY ?? ""
  return createHmac("sha256", secret).update(ip).digest("hex")
}

function oneHourAgo(): string {
  return new Date(Date.now() - ONE_HOUR_MS).toISOString()
}

// True if this IP has already saved MAX_SUBMITS_PER_HOUR times in the last hour.
export async function isRateLimited(ipHash: string): Promise<boolean> {
  const { count, error } = await getSupabase()
    .from("submit_attempts")
    .select("*", { count: "exact", head: true }) // count only, no rows
    .eq("ip_hash", ipHash)
    .gte("created_at", oneHourAgo())

  if (error) {
    // If the check itself breaks, let the student through rather than
    // blocking everyone. This is light protection, not a security wall.
    console.error("Rate limit check failed:", error)
    return false
  }
  return (count ?? 0) >= MAX_SUBMITS_PER_HOUR
}

// Records one successful save, and clears out entries older than an hour
// (they no longer count towards anyone's limit).
export async function recordSubmit(ipHash: string): Promise<void> {
  const supabase = getSupabase()
  const { error } = await supabase
    .from("submit_attempts")
    .insert({ ip_hash: ipHash })
  if (error) console.error("Failed to record submit attempt:", error)

  await supabase.from("submit_attempts").delete().lt("created_at", oneHourAgo())
}
