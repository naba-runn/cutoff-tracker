import Link from "next/link"
import { notFound } from "next/navigation"

import { SemesterClosed } from "@/components/semester-closed"
import { SubjectPanel } from "@/components/subject-panel"
import { Button } from "@/components/ui/button"
import {
  SEMESTERS,
  findBranch,
  findSubject,
  getBranches,
  getSubjects,
  parseSemester,
} from "@/lib/subjects"
import { isSemesterOpen, sessionMonths } from "@/lib/session"

// Rebuild each page at most once an hour (in seconds). The page depends on
// today's date (is this semester open? which months?), and pre-built pages
// would otherwise stay as they were on deploy day. Around midnight on 1 Jan
// and 1 Jul a page can be up to about an hour out of date; that's fine,
// because /api/submit checks the semester again on every submission.
export const revalidate = 3600

// Pre-build every subject page, e.g. /sem/5/cs/cloud-computing-and-devops.
export function generateStaticParams() {
  return SEMESTERS.flatMap((sem) =>
    getBranches(sem).flatMap((branch) =>
      getSubjects(sem, branch).map((subject) => ({
        sem: String(sem),
        branch: branch.slug,
        subject: subject.slug,
      }))
    )
  )
}

export default async function SubjectPage(
  props: PageProps<"/sem/[sem]/[branch]/[subject]">
) {
  const params = await props.params

  const sem = parseSemester(params.sem)
  if (sem === null) notFound()

  const branch = findBranch(sem, params.branch)
  if (branch === null) notFound()

  const subject = findSubject(sem, branch, params.subject)
  if (subject === null) notFound()

  return (
    <main className="mx-auto flex min-h-svh max-w-2xl flex-col gap-6 p-4 sm:p-6">
      <header className="flex flex-col items-start gap-2">
        <Button
          variant="ghost"
          size="sm"
          nativeButton={false}
          render={<Link href={`/sem/${sem}/${branch.slug}`} />}
        >
          ← {branch.label}
        </Button>
        <h1 className="text-2xl font-semibold">{subject.name}</h1>
        <p className="text-sm text-muted-foreground">
          Semester {sem} · {branch.label} · {subject.credits}{" "}
          {subject.credits === 1 ? "credit" : "credits"}
        </p>
      </header>

      {/* Only semesters running this session take submissions. */}
      {isSemesterOpen(sem) ? (
        <SubjectPanel
          sem={sem}
          branch={branch.slug}
          subject={subject.slug}
          months={sessionMonths()}
        />
      ) : (
        <SemesterClosed sem={sem} />
      )}
    </main>
  )
}
