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
import { structureFor } from "@/lib/marks"
import { getCurrentSession, isSemesterOpen, sessionLabel } from "@/lib/session"

// Pre-build every subject page, e.g. /sem/5/cs/cloud-computing-and-devops.
// Whether a semester is open comes from lib/site-config.ts, which only
// changes with a deploy, so the pages can be fully static.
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
    <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-6 p-4 sm:p-6">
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

      {/* Only semesters in OPEN_SEMESTERS (lib/site-config.ts) take marks. */}
      {isSemesterOpen(sem) ? (
        <SubjectPanel
          sem={sem}
          branch={branch.slug}
          subject={subject.slug}
          structure={structureFor(subject.name)}
          sessionLabel={sessionLabel(getCurrentSession())}
        />
      ) : (
        <SemesterClosed />
      )}
    </main>
  )
}
