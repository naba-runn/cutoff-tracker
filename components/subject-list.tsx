// The list of subjects for one semester + branch, as shown in the last step
// of the home-page picker. Core subjects are plain cards; elective options
// are grouped under headings like "Flexible Core 1: pick yours".
// A server component: the list is in the HTML, no JavaScript needed.
import Link from "next/link"

import {
  Card,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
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
    <div className="flex flex-col gap-3">
      {groupSubjects(getSubjects(sem, branch)).map((section) =>
        section.group === null ? (
          section.subjects.map((subject) => (
            <SubjectCard
              key={subject.slug}
              href={href(subject)}
              subject={subject}
            />
          ))
        ) : (
          // Options for one slot, e.g. "Flexible Core 1: pick yours".
          // <details> opens and closes without any JavaScript. Long
          // elective/minor lists start closed; flexible cores start open.
          <details
            key={section.group.id}
            open={!section.group.collapsed}
            className="group/options rounded-xl border p-3"
          >
            <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 font-medium [&::-webkit-details-marker]:hidden">
              <span>{section.group.title}</span>
              <span className="shrink-0 text-sm font-normal text-muted-foreground">
                {section.subjects.length}{" "}
                {section.subjects.length === 1 ? "option" : "options"}
                <span className="ml-1 inline-block transition-transform group-open/options:rotate-90">
                  ›
                </span>
              </span>
            </summary>
            <div className="mt-3 flex flex-col gap-3">
              {section.subjects.map((subject) => (
                <SubjectCard
                  key={subject.slug}
                  href={href(subject)}
                  subject={subject}
                />
              ))}
            </div>
          </details>
        )
      )}
    </div>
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

function SubjectCard({ href, subject }: { href: string; subject: Subject }) {
  const credits = `${subject.credits} ${subject.credits === 1 ? "credit" : "credits"}`
  return (
    <Link href={href} className="rounded-xl">
      <Card size="sm" className="transition-colors hover:bg-muted">
        <CardHeader>
          <CardTitle>{subject.name}</CardTitle>
          <CardDescription>
            {subject.code ? `${subject.code} · ${credits}` : credits}
          </CardDescription>
        </CardHeader>
      </Card>
    </Link>
  )
}
