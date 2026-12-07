// The site's full address, e.g. "https://mit-cutoff-tracker.vercel.app".
// Link previews (WhatsApp etc.) need full URLs for images, so app/layout.tsx
// uses this as `metadataBase`.
//
//   - production: PRODUCTION_URL below. Written out rather than taken from
//     Vercel's VERCEL_PROJECT_PRODUCTION_URL, which picks the project's
//     shortest domain: that's the old cutoff-tracker.vercel.app, which now
//     only redirects here. Change this if the site moves again.
//   - preview deploys: that branch's own URL (from Vercel), so previews of
//     a PR show their own images
//   - locally: localhost
export const PRODUCTION_URL = "https://mit-cutoff-tracker.vercel.app"

export function siteUrl(): string {
  const env = process.env.VERCEL_ENV
  if (env === "production") return PRODUCTION_URL
  if (env === "preview" && process.env.VERCEL_BRANCH_URL) {
    return `https://${process.env.VERCEL_BRANCH_URL}`
  }
  return `http://localhost:${process.env.PORT ?? 3000}`
}
