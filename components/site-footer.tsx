// The footer at the bottom of every page (added in app/layout.tsx).
import Link from "next/link"

// Opens a new issue on the project's GitHub page. Students need a GitHub
// account to post one.
const REPORT_PROBLEM_URL =
  "https://github.com/naba-runn/cutoff-tracker/issues/new"

// Each link is at least 44px tall, so it's easy to tap on a phone.
const LINK =
  "inline-flex min-h-11 items-center underline-offset-4 hover:underline"

export function SiteFooter() {
  return (
    <footer className="mx-auto flex w-full max-w-2xl flex-col gap-1 p-4 text-sm text-muted-foreground sm:p-6">
      <nav aria-label="Footer" className="flex flex-wrap gap-x-6">
        <Link href="/privacy" className={LINK}>
          Privacy
        </Link>
        <a
          href={REPORT_PROBLEM_URL}
          target="_blank" // a new tab, so the student doesn't lose their place
          rel="noopener noreferrer"
          className={LINK}
        >
          Report a problem
        </a>
      </nav>
      {/* Said on every page: students arrive from shared links and may
          assume a site with the college's name on it is official. */}
      <p>Unofficial student project, not affiliated with MIT Manipal.</p>
    </footer>
  )
}
