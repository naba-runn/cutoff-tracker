// "Switch subject" at the top of a subject page: the branch's list, folded
// away, so picking the wrong subject doesn't mean going back to the start.
// A server component: <details> opens without any JavaScript.

import { ChevronDown } from "lucide-react"
import Link from "next/link"

import { SubjectList } from "@/components/subject-list"
import { pickerHref } from "@/lib/picker"
import type { Branch } from "@/lib/subjects"

export function SubjectSwitcher({
  sem,
  branch,
  showSheet, // marks are open: link to the all-subjects sheet
}: {
  sem: number
  branch: Branch
  showSheet: boolean
}) {
  return (
    <details className="group/switch border-2 border-primary">
      <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 px-3 text-sm font-semibold text-primary hover:bg-secondary [&::-webkit-details-marker]:hidden">
        Switch subject
        <ChevronDown
          aria-hidden="true"
          className="size-4 transition-transform group-open/switch:rotate-180"
        />
      </summary>
      <div className="border-t border-border">
        {showSheet && (
          <Link
            href={pickerHref(sem, branch)}
            prefetch={false}
            className="flex min-h-12 items-center border-b border-border px-3 font-semibold text-primary underline hover:bg-secondary"
          >
            Enter all your marks together
          </Link>
        )}
        <SubjectList sem={sem} branch={branch} />
      </div>
    </details>
  )
}
