// The footer at the bottom of every page (added in app/layout.tsx).
import Link from "next/link"

// Opens a new issue on the project's GitHub page. Students need a GitHub
// account to post one.
const REPORT_PROBLEM_URL =
  "https://github.com/naba-runn/cutoff-tracker/issues/new"

export function SiteFooter() {
  return (
    <footer className="mx-auto flex w-full max-w-2xl flex-wrap gap-x-6 gap-y-2 p-4 text-sm text-muted-foreground sm:p-6">
      <Link href="/privacy" className="underline-offset-4 hover:underline">
        Privacy
      </Link>
      <a
        href={REPORT_PROBLEM_URL}
        target="_blank" // a new tab, so the student doesn't lose their place
        rel="noopener noreferrer"
        className="underline-offset-4 hover:underline"
      >
        Report a problem
      </a>
    </footer>
  )
}
