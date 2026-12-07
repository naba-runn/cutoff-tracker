// The site's full address, e.g. "https://mit-cutoff-tracker.vercel.app".
// Link previews (WhatsApp etc.) need full URLs for images, so app/layout.tsx
// uses this as `metadataBase`.
//
// On Vercel these come from its built-in environment variables:
//   - production: the main domain
//   - preview deploys: that branch's own URL, so previews of a PR show
//     their own images
// Locally it's localhost.
export function siteUrl(): string {
  const env = process.env.VERCEL_ENV
  if (env === "production" && process.env.VERCEL_PROJECT_PRODUCTION_URL) {
    return `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
  }
  if (env === "preview" && process.env.VERCEL_BRANCH_URL) {
    return `https://${process.env.VERCEL_BRANCH_URL}`
  }
  return `http://localhost:${process.env.PORT ?? 3000}`
}
