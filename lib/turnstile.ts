// Checks a Cloudflare Turnstile token on the server.
//
// Turnstile is an invisible "are you a bot?" check. The marks form runs it in
// the student's browser and gets back a token (a long code). The browser
// sends that token with the marks, and here we ask Cloudflare whether it's
// genuine. Each token works only once and expires after 5 minutes.
//
// We don't send the student's IP address to Cloudflare (it's optional).
import "server-only"

const SITEVERIFY_URL =
  "https://challenges.cloudflare.com/turnstile/v0/siteverify"

// True if Cloudflare says the token is valid, false otherwise.
//
// Anything going wrong (no token, missing secret, Cloudflare unreachable)
// counts as "not verified": the student sees an error and can try again,
// which is better than letting bots through.
export async function verifyTurnstileToken(token: unknown): Promise<boolean> {
  if (typeof token !== "string" || token === "") return false

  const secret = process.env.TURNSTILE_SECRET_KEY
  if (!secret) {
    console.error(
      "Missing TURNSTILE_SECRET_KEY. Add it to .env.local (see .env.example)."
    )
    return false
  }

  try {
    const response = await fetch(SITEVERIFY_URL, {
      method: "POST",
      body: new URLSearchParams({ secret, response: token }),
    })
    if (!response.ok) {
      console.error("Turnstile check failed with status", response.status)
      return false
    }
    // Cloudflare answers with JSON like { success: true, ... }.
    const data = await response.json()
    return data.success === true
  } catch (error) {
    console.error("Couldn't reach Turnstile:", error)
    return false
  }
}
