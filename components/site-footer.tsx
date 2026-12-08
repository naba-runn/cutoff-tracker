// The footer at the bottom of every page (added in app/layout.tsx): the
// privacy link and the "unofficial" note.
import Link from "next/link"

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
      </nav>

      {/* Said on every page: students arrive from shared links and may
          assume a site with the college's name on it is official. */}
      <p className="text-pretty">
        Unofficial student project, not affiliated with MIT Manipal.
      </p>
    </footer>
  )
}
