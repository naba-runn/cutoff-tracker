// The footer at the bottom of every page (added in app/layout.tsx): the
// privacy link, credits to the people whose work the site is built on, and
// the "unofficial" note.
import Link from "next/link"

// Each link is at least 44px tall, so it's easy to tap on a phone.
const LINK =
  "inline-flex min-h-11 items-center underline-offset-4 hover:underline"

// Credit links sit inside a sentence, so they're underlined to show they're
// links.
const CREDIT_LINK = "font-medium text-foreground underline underline-offset-2"

// Where the grading rule and the subject lists came from. The Desmos ones
// are also used next to the cutoffs (components/predicted-cutoffs.tsx).
export const DESMOS_GRAPH_URL = "https://www.desmos.com/calculator/lpjvq1sdv4"
export const DESMOS_AUTHOR_URL = "https://www.reddit.com/user/Super382946/"
const RANKPREDICTOR_URL = "https://github.com/PixelHalide/rankpredictor"
const SUBREDDIT_URL = "https://www.reddit.com/r/Manipal_Academics/"

// A link that opens in a new tab, so the student doesn't lose their place.
export function CreditLink({
  href,
  children,
}: {
  href: string
  children: string
}) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className={CREDIT_LINK}
    >
      {children}
    </a>
  )
}

export function SiteFooter() {
  return (
    // Ruled off like the foot of the sheet.
    <footer className="mt-4 flex flex-col gap-3 border-t-2 border-primary pt-2 pb-6 text-sm text-muted-foreground">
      <nav aria-label="Footer" className="flex flex-wrap gap-x-6">
        <Link href="/privacy" className={LINK}>
          Privacy
        </Link>
      </nav>

      <section
        aria-labelledby="credits-heading"
        className="flex flex-col gap-1"
      >
        <h2 id="credits-heading" className="print-label">
          Credits
        </h2>
        <p className="max-w-[65ch] text-pretty">
          Grading rule from a{" "}
          <CreditLink href={DESMOS_GRAPH_URL}>Desmos graph</CreditLink> by{" "}
          <CreditLink href={DESMOS_AUTHOR_URL}>u/Super382946</CreditLink>.
        </p>
        <p className="max-w-[65ch] text-pretty">
          Subject lists from{" "}
          <CreditLink href={RANKPREDICTOR_URL}>rankpredictor</CreditLink> by
          PixelHalide, the MIT UG Academic Handbook 2025-26, and students
          posting on{" "}
          <CreditLink href={SUBREDDIT_URL}>r/Manipal_Academics</CreditLink>.
        </p>
      </section>

      {/* Said on every page: students arrive from shared links and may
          assume a site with the college's name on it is official. */}
      <p className="text-pretty">
        Unofficial student project, not affiliated with MIT Manipal.
      </p>
    </footer>
  )
}
