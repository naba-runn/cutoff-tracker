"use client"

// The grade a student got, picked like an answer on the sheet: one row of
// seven bubbles, A+ to F, with the letter printed inside each. Tapping one
// fills it (the pencil stroke). Real radio buttons underneath, so keyboard
// and screen readers work as for any choice of one.
//
// Theory subjects only (labs have fixed cutoffs; lib/grade-check.ts).

import { Bubble } from "@/components/omr"
import { GRADES, type Grade } from "@/lib/grade-check"
import { cn } from "@/lib/utils"

export function GradeBubbles({
  name,
  value,
  onChange,
  invalid = false,
  labelledBy,
  onTap,
}: {
  name: string // the radio group's name, unique on the page
  value: Grade | null
  onChange: (grade: Grade) => void
  invalid?: boolean
  labelledBy: string // id of the visible label ("Grade you got")
  // A grade was tapped (not reached with the arrow keys), e.g. to close the
  // row of bubbles.
  onTap?: () => void
}) {
  return (
    <div
      role="radiogroup"
      aria-labelledby={labelledBy}
      aria-invalid={invalid || undefined}
      className={cn(
        "grid grid-cols-7 border-2 border-primary",
        invalid && "border-destructive"
      )}
    >
      {GRADES.map((grade) => {
        const chosen = value === grade
        return (
          <label
            key={grade}
            onClick={(event) => {
              if (event.detail > 0 && onTap) setTimeout(onTap)
            }}
            className="relative flex min-h-14 cursor-pointer items-center justify-center px-0.5 hover:bg-secondary has-[:focus-visible]:outline-2 has-[:focus-visible]:-outline-offset-4 has-[:focus-visible]:outline-ring"
          >
            <input
              type="radio"
              name={name}
              value={grade}
              checked={chosen}
              onChange={() => onChange(grade)}
              className="sr-only"
            />
            <Bubble
              fill={chosen ? "you" : "empty"}
              stroke={chosen}
              className="h-8 w-full max-w-11 text-base font-bold"
            >
              {grade}
            </Bubble>
            <span className="sr-only">{grade}</span>
          </label>
        )
      })}
    </div>
  )
}
