import Link from "next/link"

import { Button } from "@/components/ui/button"

// Shown whenever a page calls notFound() (bad semester, branch or subject)
// and for any URL that doesn't match a route at all.
export default function NotFound() {
  return (
    <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col items-start justify-center gap-3 p-4 sm:p-6">
      <h1 className="text-2xl font-semibold">Page not found</h1>
      <p className="text-sm text-muted-foreground">
        That semester, branch or subject doesn&apos;t exist. The link may be
        mistyped or out of date.
      </p>
      <Button nativeButton={false} render={<Link href="/" />}>
        Back to home
      </Button>
    </main>
  )
}
