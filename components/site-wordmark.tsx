// The site's name and its small mark, plus the breadcrumb row that uses them.
//
// Most students arrive on a subject page straight from a WhatsApp link, so
// the top of every page says which site this is and links home. The mark is
// three rising bars (marks) crossed by a line (a cutoff), with the line in
// the accent colour.

import Link from "next/link"

export function SiteMark({ className = "size-4" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 16 16"
      aria-hidden="true"
      className={`shrink-0 ${className}`}
    >
      <rect
        x="1"
        y="9"
        width="3.5"
        height="6"
        rx="1"
        className="fill-muted-foreground"
      />
      <rect
        x="6.25"
        y="5"
        width="3.5"
        height="10"
        rx="1"
        className="fill-muted-foreground"
      />
      <rect
        x="11.5"
        y="2"
        width="3.5"
        height="13"
        rx="1"
        className="fill-muted-foreground"
      />
      <line
        x1="0"
        y1="7"
        x2="16"
        y2="7"
        strokeWidth="2"
        strokeLinecap="round"
        className="stroke-primary"
      />
    </svg>
  )
}

// "Cutoff Tracker / Sem 5 · IT": the name links home, the optional second
// part links back up a level. Each link is at least 44px tall, so it's easy
// to tap on a phone.
export function SiteCrumbs({
  back,
}: {
  back?: { href: string; label: string }
}) {
  return (
    <nav
      aria-label="Breadcrumb"
      className="-my-2 flex items-center gap-2 text-sm"
    >
      <Link
        href="/"
        className="inline-flex min-h-11 items-center gap-2 font-semibold underline-offset-4 hover:underline"
      >
        <SiteMark />
        Cutoff Tracker
      </Link>
      {back && (
        <>
          <span aria-hidden="true" className="text-muted-foreground">
            /
          </span>
          <Link
            href={back.href}
            className="inline-flex min-h-11 items-center text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
          >
            {back.label}
          </Link>
        </>
      )}
    </nav>
  )
}
