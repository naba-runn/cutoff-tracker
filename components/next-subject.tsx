"use client"

// Under the "Saved" message: one tap to the next subject still to fill in,
// or to the table with all of them. Only shown after a save, so reading
// localStorage happens in the browser.

import { ArrowRight } from "lucide-react"
import Link from "next/link"
import { useEffect, useState } from "react"

import { Button } from "@/components/ui/button"
import { loadSubmission } from "@/lib/saved-submission"
import { nextSubject } from "@/lib/sheet"

type Listed = { slug: string; name: string }

export function NextSubject({
  sem,
  branch,
  current,
  subjects,
}: {
  sem: number
  branch: string
  current: string // this page's subject slug
  subjects: Listed[] // the branch's core subjects, in list order
}) {
  const [next, setNext] = useState<Listed | null>(null)

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- localStorage can only be read after mount
    setNext(
      nextSubject(
        subjects,
        current,
        (slug) => loadSubmission(sem, branch, slug) !== null
      )
    )
  }, [sem, branch, current, subjects])

  return (
    <div className="flex flex-col gap-1">
      {next && (
        <Button
          className="h-auto min-h-12 w-full text-base whitespace-normal"
          nativeButton={false}
          // #add opens the next page at its form (subject-panel.tsx).
          render={<Link href={`/sem/${sem}/${branch}/${next.slug}#add`} />}
        >
          Next: {next.name}
          <ArrowRight aria-hidden="true" />
        </Button>
      )}
      <Link
        href={`/?sem=${sem}&branch=${branch}`}
        // Visiting it sets the "last_pick" cookie, so only load it when tapped.
        prefetch={false}
        className="inline-flex min-h-11 items-center justify-center font-semibold text-primary underline"
      >
        All subjects
      </Link>
    </div>
  )
}
