// The list of subjects for one semester + branch, as shown in the last step
// of the home-page picker: ruled rows, like the lines of a printed list.
// Elective options are grouped under headings like "Flexible Core 1: pick
// yours".
// A server component: the list is in the HTML, no JavaScript needed.
import { ChevronDown, ChevronRight } from "lucide-react"
import Link from "next/link"

import {
  type Branch,
  type Subject,
  type SubjectGroup,
  getSubjects,
} from "@/lib/subjects"

export function SubjectList({ sem, branch }: { sem: number; branch: Branch }) {
  const href = (subject: Subject) =>
    `/sem/${sem}/${branch.slug}/${subject.slug}`

  return (
    <ul className="divide-y divide-border">
      {groupSubjects(getSubjects(sem, branch)).map((section) =>
        section.group === null ? (
          section.subjects.map((subject) => (
            <li key={subject.slug}>
              <SubjectRow href={href(subject)} subject={subject} />
            </li>
          ))
        ) : (
          // Options for one slot, e.g. "Flexible Core 1: pick yours".
          // <details> opens and closes without any JavaScript. Long
          // elective/minor lists start closed; flexible cores start open.
          <li key={section.group.id}>
            <details
              open={!section.group.collapsed}
              className="group/options bg-muted"
            >
              <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-2 px-3 font-semibold hover:bg-secondary [&::-webkit-details-marker]:hidden">
                <span>{section.group.title}</span>
                <span className="flex shrink-0 items-center gap-1 text-sm font-normal text-muted-foreground">
                  {section.subjects.length}{" "}
                  {section.subjects.length === 1 ? "option" : "options"}
                  <ChevronDown
                    aria-hidden="true"
                    className="size-4 transition-transform group-open/options:rotate-180"
                  />
                </span>
              </summary>
              <ul className="divide-y divide-border border-t border-border bg-background pl-4">
                {section.subjects.map((subject) => (
                  <li key={subject.slug}>
                    <SubjectRow href={href(subject)} subject={subject} />
                  </li>
                ))}
              </ul>
            </details>
          </li>
        )
      )}
    </ul>
  )
}

// Splits the list into runs: core subjects (group null) and option groups,
// keeping the order from lib/subjects.ts.
function groupSubjects(subjects: Subject[]) {
  const sections: { group: SubjectGroup | null; subjects: Subject[] }[] = []
  for (const subject of subjects) {
    const group = subject.group ?? null
    const last = sections.at(-1)
    if (last && last.group?.id === group?.id) {
      last.subjects.push(subject)
    } else {
      sections.push({ group, subjects: [subject] })
    }
  }
  return sections
}

function SubjectRow({ href, subject }: { href: string; subject: Subject }) {
  const credits = `${subject.credits} ${subject.credits === 1 ? "credit" : "credits"}`
  return (
    <Link
      href={href}
      className="flex min-h-14 items-center justify-between gap-3 px-3 py-2 hover:bg-secondary"
    >
      <span className="flex flex-col">
        <span className="font-semibold">{subject.name}</span>
        <span className="text-sm text-muted-foreground">
          {subject.code ? `${subject.code} · ${credits}` : credits}
        </span>
      </span>
      <ChevronRight
        aria-hidden="true"
        className="size-5 shrink-0 text-primary"
      />
    </Link>
  )
}
