import Link from "next/link"
import { notFound } from "next/navigation"

import { Button } from "@/components/ui/button"
import {
  Card,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import {
  SEMESTERS,
  findBranch,
  getBranches,
  getSubjects,
  parseSemester,
  type Subject,
  type SubjectGroup,
} from "@/lib/subjects"

// Pre-build every semester + branch combination, e.g. /sem/3/cs.
export function generateStaticParams() {
  return SEMESTERS.flatMap((sem) =>
    getBranches(sem).map((branch) => ({
      sem: String(sem),
      branch: branch.slug,
    }))
  )
}

export default async function BranchPage(
  props: PageProps<"/sem/[sem]/[branch]">
) {
  const params = await props.params

  const sem = parseSemester(params.sem)
  if (sem === null) notFound()

  const branch = findBranch(sem, params.branch)
  if (branch === null) notFound()

  return (
    <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-6 p-4 sm:p-6">
      <header className="flex flex-col items-start gap-2">
        <Button
          variant="ghost"
          size="sm"
          nativeButton={false}
          render={<Link href={`/sem/${sem}`} />}
        >
          ← Semester {sem}
        </Button>
        <h1 className="text-2xl font-semibold">{branch.label}</h1>
        <p className="text-sm text-muted-foreground">
          Semester {sem} · Pick a subject.
        </p>
      </header>

      <div className="flex flex-col gap-3">
        {groupSubjects(getSubjects(sem, branch)).map((section) =>
          section.group === null ? (
            section.subjects.map((subject) => (
              <SubjectCard
                key={subject.slug}
                href={`/sem/${sem}/${branch.slug}/${subject.slug}`}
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
              <summary className="flex cursor-pointer list-none items-center justify-between gap-2 font-medium [&::-webkit-details-marker]:hidden">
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
                    href={`/sem/${sem}/${branch.slug}/${subject.slug}`}
                    subject={subject}
                  />
                ))}
              </div>
            </details>
          )
        )}
      </div>
    </main>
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
