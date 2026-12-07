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
    // Ruled off like the foot of the sheet.
    <footer className="mt-4 flex flex-col gap-1 border-t-2 border-primary pt-2 pb-6 text-sm text-muted-foreground">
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
      <p className="text-pretty">
        Unofficial student project, not affiliated with MIT Manipal.
      </p>
    </footer>
  )
}
