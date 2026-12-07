// fetch(), tried once more if it fails to reach the server at all.
//
// On phones the connection often drops for a moment (switching between
// Wi-Fi and mobile data, a weak signal). fetch() then throws without the
// request ever arriving, so one quiet retry after a short pause usually
// succeeds and the student never sees an error.
//
// Only a thrown fetch() is retried. Any reply from the server, even an
// error like 400 or 500, is returned as it is.
//
// Safe for /api/submit: a student has one entry per subject (keyed by their
// browser ID), so even if the first try did arrive, the retry can't add a
// second entry.

export async function fetchWithRetry(
  url: string,
  init: RequestInit,
  // Passed in so tests can use fakes instead of the network and real time.
  doFetch: typeof fetch = fetch,
  waitMs = 1000
): Promise<Response> {
  try {
    return await doFetch(url, init)
  } catch {
    await new Promise((resolve) => setTimeout(resolve, waitMs))
    return doFetch(url, init) // if this throws too, the caller reports it
  }
}
