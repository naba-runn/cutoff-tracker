// The site's name and its small mark, and the sheet header that carries them
// at the top of every page.
//
// Most students arrive on a subject page straight from a WhatsApp link, so
// the top of every page says which site this is, links home, and says it's
// unofficial. The mark is three rising bars (marks) crossed by a line (a
// cutoff), with the line in the print colour.

import Link from "next/link"

import { FieldRow, type Field } from "@/components/omr"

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
        className="fill-muted-foreground"
      />
      <rect
        x="6.25"
        y="5"
        width="3.5"
        height="10"
        className="fill-muted-foreground"
      />
      <rect
        x="11.5"
        y="2"
        width="3.5"
        height="13"
        className="fill-muted-foreground"
      />
      <line
        x1="0"
        y1="7"
        x2="16"
        y2="7"
        strokeWidth="2"
        className="stroke-primary"
      />
    </svg>
  )
}

// The printed header box at the top of the sheet: the name (linking home)
// on the left, "Unofficial · anonymous" on the right. On the home page the
// name is the page's <h1>. `fields` adds a row of boxes under it, e.g.
// Semester / Branch / Credits on a subject page.
export function SheetHeader({
  isHome = false,
  fields,
}: {
  isHome?: boolean
  fields?: Field[]
}) {
  const name = (
    <Link
      href="/"
      className="inline-flex min-h-11 items-center gap-2 font-extrabold tracking-[0.04em] whitespace-nowrap text-primary uppercase hover:underline"
    >
      <SiteMark className="size-5" />
      Cutoff Tracker
    </Link>
  )
  return (
    <header>
      <div className="flex items-center justify-between gap-3 border-2 border-primary px-3">
        {isHome ? <h1 className="text-base">{name}</h1> : name}
        {/* Two unbreakable halves: on narrow phones it wraps at the dot. */}
        <p className="print-label text-right">
          <span className="whitespace-nowrap">Unofficial ·</span>{" "}
          <span className="whitespace-nowrap">anonymous</span>
        </p>
      </div>
      {fields && <FieldRow fields={fields} attached />}
    </header>
  )
}
