import type { Metadata } from "next"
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

// The page title and description, also used for link previews. The preview
// image itself comes from opengraph-image.tsx next to this file.
export async function generateMetadata(
  props: PageProps<"/sem/[sem]/[branch]/[subject]">
): Promise<Metadata> {
  const params = await props.params
  const sem = parseSemester(params.sem)
  const branch = sem === null ? null : findBranch(sem, params.branch)
  const subject =
    sem === null || branch === null
      ? null
      : findSubject(sem, branch, params.subject)
  if (sem === null || branch === null || subject === null) return {}

  const title = `${subject.name} cutoff · Sem ${sem} ${branch.label}`
  const description = `Anonymous marks from MIT Manipal students to estimate the ${subject.name} grade cutoffs. Add yours in 30 seconds.`
  return {
    title,
    description,
    openGraph: { title, description },
  }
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
          subjectName={subject.name}
          structure={structureFor(subject.name)}
          sessionLabel={sessionLabel(getCurrentSession())}
        />
      ) : (
        <SemesterClosed />
      )}
    </main>
  )
}
