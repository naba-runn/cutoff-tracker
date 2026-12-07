// The answer-sheet pieces the whole site is built from (see the comment at
// the top of app/globals.css):
//   <Bubble>    the oval you fill in: for choosing, and for data
//   <FieldRow>  a row of printed boxes, each a small label over a value
import Link from "next/link"

import { cn } from "@/lib/utils"

// Who filled a bubble in: nobody (an empty printed outline), the class
// (pencil grey) or you (solid print colour).
export type BubbleFill = "empty" | "class" | "you"

export function Bubble({
  fill = "empty",
  stroke = false,
  className,
  children,
}: {
  fill?: BubbleFill
  // Play the pencil-stroke fill when it appears (for a choice just made).
  stroke?: boolean
  className?: string
  children?: React.ReactNode // e.g. the digit printed inside it
}) {
  return (
    <span
      aria-hidden="true" // the text next to it, or an sr-only label, says it
      className={cn("bubble", className)}
      data-fill={fill === "empty" ? undefined : fill}
      data-stroke={stroke ? "" : undefined}
    >
      {children}
    </span>
  )
}

export type Field = {
  label: string // e.g. "Semester"
  value: React.ReactNode // e.g. 5
  href?: string // makes the box a link (e.g. back to the subject list)
}

// A row of printed boxes, like the name / roll number / date row at the top
// of an answer sheet. A description list, so screen readers pair each label
// with its value. `attached` drops the top rule, to sit under another box.
export function FieldRow({
  fields,
  attached = false,
  className,
}: {
  fields: Field[]
  attached?: boolean
  className?: string
}) {
  return (
    <dl
      className={cn(
        "grid auto-cols-fr grid-flow-col divide-x-2 divide-primary border-2 border-primary",
        attached && "border-t-0",
        className
      )}
    >
      {fields.map((field) => {
        const inner = (
          <>
            <dt className="print-label">{field.label}</dt>
            <dd className="mt-0.5 text-lg font-bold">{field.value}</dd>
          </>
        )
        return field.href ? (
          <div key={field.label}>
            <Link
              href={field.href}
              className="block min-h-11 px-3 py-2 underline-offset-4 hover:bg-secondary [&_dd]:underline"
            >
              {inner}
            </Link>
          </div>
        ) : (
          <div key={field.label} className="min-h-11 px-3 py-2">
            {inner}
          </div>
        )
      })}
    </dl>
  )
}
